import * as Location from 'expo-location';
import { Platform } from 'react-native';

import {
  GOOGLE_MAPS_API_KEY,
  hasGoogleMapsApiKey,
  hasMapplsApiKey,
  MAPPLS_API_KEY,
} from '@/config/api';
import type { LocationSelectionType, SelectedLocationData } from '@/types';

const MAPPLS_API_BASE = 'https://api.mappls.world/v1';
const MAPPLS_GL_CSS_URLS = [
  'https://cdn.jsdelivr.net/npm/@mapplsworld/maps-gl@1.8.0/dist/mappls-maps-gl.css',
  'https://unpkg.com/@mapplsworld/maps-gl@1.8.0/dist/mappls-maps-gl.css',
];
const MAPPLS_GL_SCRIPT_URLS = [
  'https://cdn.jsdelivr.net/npm/@mapplsworld/maps-gl@1.8.0/dist/mappls-maps-gl.umd.js',
  'https://unpkg.com/@mapplsworld/maps-gl@1.8.0/dist/mappls-maps-gl.umd.js',
];

export class GoogleMapsConfigError extends Error {
  constructor(message?: string) {
    super(
      message ??
        'Maps API key is not configured. Set EXPO_PUBLIC_MAPPLS_API_KEY (or EXPO_PUBLIC_GOOGLE_MAPS_API_KEY) in .env to enable interactive maps, place search, geocoding, and route directions.'
    );
    this.name = 'GoogleMapsConfigError';
  }
}

export interface PlaceSuggestion {
  placeId: string;
  primaryText: string;
  secondaryText: string;
  description: string;
}

export interface LatLngPoint {
  latitude: number;
  longitude: number;
}

export interface RouteDirectionsResult {
  distanceKm: number;
  distanceText: string;
  durationMinutes: number;
  durationText: string;
  polyline: LatLngPoint[];
}

// Viewport center used only when centering an unselected map canvas (Visakhapatnam).
// Never persisted or submitted as a user-selected pickup/drop coordinate.
export const INITIAL_MAP_VIEWPORT: LatLngPoint = {
  latitude: 17.6868,
  longitude: 83.2185,
};

interface GoogleMapsGlobal {
  maps: {
    Map: new (
      el: unknown,
      opts: Record<string, unknown>
    ) => {
      setCenter: (pos: { lat: number; lng: number }) => void;
      panTo: (pos: { lat: number; lng: number }) => void;
      setZoom: (zoom: number) => void;
      getZoom: () => number | undefined;
      fitBounds: (bounds: unknown, padding?: number) => void;
      addListener: (eventName: string, handler: (event?: any) => void) => { remove: () => void };
    };
    Marker: new (opts: Record<string, unknown>) => {
      setMap: (map: unknown | null) => void;
      setPosition: (pos: { lat: number; lng: number }) => void;
      setIcon: (icon: unknown) => void;
      setDraggable: (draggable: boolean) => void;
      addListener: (eventName: string, handler: (event?: any) => void) => { remove: () => void };
    };
    Polyline: new (opts: Record<string, unknown>) => {
      setMap: (map: unknown | null) => void;
      setPath: (path: { lat: number; lng: number }[]) => void;
    };
    LatLngBounds: new () => {
      extend: (pos: { lat: number; lng: number }) => void;
    };
    SymbolPath: {
      CIRCLE: unknown;
    };
    Geocoder: new () => {
      geocode: (
        req: Record<string, unknown>,
        cb: (results: any[] | null, status: string) => void
      ) => void;
    };
    DirectionsService: new () => {
      route: (
        req: Record<string, unknown>,
        cb: (result: any, status: string) => void
      ) => void;
    };
    TravelMode: {
      DRIVING: string;
    };
    places: {
      AutocompleteService: new () => {
        getPlacePredictions: (
          req: Record<string, unknown>,
          cb: (predictions: any[] | null, status: string) => void
        ) => void;
      };
      PlacesService: new (container: unknown) => {
        getDetails: (
          req: Record<string, unknown>,
          cb: (place: any | null, status: string) => void
        ) => void;
      };
    };
  };
}

export interface MapplsGlGlobal {
  MapplsMap: new (
    container: string | HTMLElement,
    options: Record<string, unknown>
  ) => {
    ready: () => Promise<void>;
    destroy: () => void;
    resize: () => void;
    easeTo: (o: Record<string, unknown>) => void;
    jumpTo: (o: Record<string, unknown>) => void;
    fitBounds: (
      target: { lat: number; lng: number }[] | [number, number, number, number],
      o?: Record<string, unknown>
    ) => void;
    zoomIn: () => void;
    zoomOut: () => void;
    getCamera: () => { center: { lat: number; lng: number }; zoom: number };
    addMarker: (o: Record<string, unknown>) => unknown;
    moveMarker: (id: string, location: { lat: number; lng: number }) => void;
    removeMarker: (id: string) => unknown;
    drawLine: (
      id: string,
      path: string | { lat: number; lng: number }[],
      o?: Record<string, unknown>
    ) => void;
    removeShape: (id: string) => void;
    on: (type: string, handler: (event?: any) => void) => () => void;
  };
}

interface MapplsAddressPayload {
  line?: string;
  locality?: string;
  city?: string;
  district?: string;
  state?: string;
  pincode?: string;
  context?: string;
  where?: string;
  formatted?: string;
}

interface MapplsPlacePayload {
  id?: string;
  pin?: string;
  kind?: string;
  name?: string;
  location?: { lat?: number; lng?: number };
  address?: MapplsAddressPayload;
}

let googleScriptPromise: Promise<GoogleMapsGlobal> | null = null;
let googleAuthFailed = false;
let mapplsScriptPromise: Promise<MapplsGlGlobal> | null = null;
const mapplsPlaceCache = new Map<string, MapplsPlacePayload>();

function getWindowWithGoogle():
  | (Window & {
      google?: GoogleMapsGlobal;
      gm_authFailure?: () => void;
      mapplsworld?: MapplsGlGlobal;
    })
  | null {
  if (typeof window === 'undefined') return null;
  return window as Window & {
    google?: GoogleMapsGlobal;
    gm_authFailure?: () => void;
    mapplsworld?: MapplsGlGlobal;
  };
}

function assertApiKeyConfigured(): string {
  if (!hasGoogleMapsApiKey()) {
    throw new GoogleMapsConfigError();
  }
  return MAPPLS_API_KEY || GOOGLE_MAPS_API_KEY;
}

function assertMapplsKeyConfigured(): string {
  if (!hasMapplsApiKey()) {
    throw new GoogleMapsConfigError(
      'Mappls API key is not configured. Set EXPO_PUBLIC_MAPPLS_API_KEY in .env.'
    );
  }
  return MAPPLS_API_KEY;
}

async function mapplsFetchJson<T>(pathAndQuery: string, init?: RequestInit): Promise<T> {
  const apiKey = assertMapplsKeyConfigured();
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Mappls-Key': apiKey,
  };
  if (init?.body) {
    headers['Content-Type'] = 'application/json';
  }
  const response = await fetch(`${MAPPLS_API_BASE}${pathAndQuery}`, {
    ...init,
    headers: {
      ...headers,
      ...((init?.headers as Record<string, string> | undefined) ?? {}),
    },
  });
  const payload = (await response.json().catch(() => ({}))) as {
    error?: { message?: string; code?: string };
    message?: string;
  };
  if (!response.ok) {
    const detail =
      payload?.error?.message ||
      payload?.message ||
      `Mappls API request failed (${response.status}).`;
    throw new Error(detail);
  }
  return payload as T;
}

function formatMapplsPlace(place: MapplsPlacePayload, fallbackTitle?: string) {
  const addr = place.address ?? {};
  const rawName = (place.name || '').trim();
  const line = (addr.line || '').trim();
  const locality = (addr.locality || '').trim();
  const formatted = (
    addr.formatted ||
    [line, locality, addr.city, addr.state, addr.pincode].filter(Boolean).join(', ')
  ).trim();
  const where = (addr.where || addr.context || formatted).trim();

  const looksLikeHouseOnly =
    place.kind === 'address' && /^[0-9A-Za-z/-]{1,14}$/.test(rawName);
  const locationName = looksLikeHouseOnly
    ? [rawName && line ? `${rawName}, ${line}` : line, locality?.split(',')[0]?.trim()]
        .filter(Boolean)
        .join(', ') || rawName
    : rawName || line || locality || addr.city || fallbackTitle || 'Selected Location';

  const secondaryText =
    formatted && formatted.toLowerCase() !== locationName.toLowerCase()
      ? formatted
      : where;

  const fullAddress =
    formatted && !formatted.toLowerCase().includes(locationName.toLowerCase()) && rawName && !looksLikeHouseOnly
      ? `${locationName}, ${formatted}`
      : formatted || locationName;

  return {
    primaryText: locationName,
    secondaryText,
    description: secondaryText && !fullAddress ? `${locationName}, ${secondaryText}` : fullAddress,
    formatted: fullAddress,
    locationName,
  };
}

function loadStylesheetOnce(urls: string[], datasetKey: string): void {
  if (typeof document === 'undefined') return;
  if (document.querySelector(`link[data-ultra-rapido-css="${datasetKey}"]`)) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = urls[0];
  link.dataset.ultraRapidoCss = datasetKey;
  let fallbackIdx = 0;
  link.onerror = () => {
    fallbackIdx += 1;
    if (fallbackIdx < urls.length) {
      link.href = urls[fallbackIdx];
    }
  };
  document.head.appendChild(link);
}

function loadScriptWithFallback(urls: string[], datasetKey: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[data-ultra-rapido-sdk="${datasetKey}"]`
    );
    if (existing) {
      if (existing.dataset.loaded === 'true') {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () =>
        reject(new Error('Unable to load Mappls web SDK script.'))
      );
      return;
    }

    let idx = 0;
    const script = document.createElement('script');
    script.async = true;
    script.defer = true;
    script.dataset.ultraRapidoSdk = datasetKey;

    const tryLoad = () => {
      script.src = urls[idx];
    };
    script.onload = () => {
      script.dataset.loaded = 'true';
      resolve();
    };
    script.onerror = () => {
      idx += 1;
      if (idx < urls.length) {
        tryLoad();
        return;
      }
      reject(
        new Error('Unable to load Mappls web map SDK. Check your internet connection.')
      );
    };

    tryLoad();
    document.head.appendChild(script);
  });
}

export async function ensureMapplsGlLoaded(): Promise<MapplsGlGlobal> {
  if (Platform.OS !== 'web') {
    throw new Error('Mappls Web GL SDK loader is only available on web.');
  }
  assertMapplsKeyConfigured();
  const win = getWindowWithGoogle();
  if (!win || typeof document === 'undefined') {
    throw new Error('Browser DOM is unavailable for Mappls Maps.');
  }
  if (win.mapplsworld?.MapplsMap) {
    return win.mapplsworld;
  }
  if (mapplsScriptPromise) {
    return mapplsScriptPromise;
  }

  loadStylesheetOnce(MAPPLS_GL_CSS_URLS, 'mappls-maps-gl');
  mapplsScriptPromise = loadScriptWithFallback(MAPPLS_GL_SCRIPT_URLS, 'mappls-maps-gl')
    .then(() => {
      if (win.mapplsworld?.MapplsMap) {
        return win.mapplsworld;
      }
      throw new Error('Mappls Maps SDK loaded without MapplsMap constructor.');
    })
    .catch((err) => {
      mapplsScriptPromise = null;
      throw err;
    });

  return mapplsScriptPromise;
}

export async function ensureGoogleMapsJsLoaded(): Promise<GoogleMapsGlobal> {
  if (Platform.OS !== 'web') {
    throw new Error('Google Maps JS SDK loader is only available on web.');
  }

  const key = assertApiKeyConfigured();
  const win = getWindowWithGoogle();
  if (!win || typeof document === 'undefined') {
    throw new Error('Browser DOM is unavailable for Google Maps.');
  }

  if (googleAuthFailed) {
    throw new Error(
      'Google Maps rejected the configured API key. Verify billing, enabled APIs (Maps JS, Places, Geocoding, Directions), and HTTP referrer restrictions.'
    );
  }

  if (win.google?.maps?.places) {
    return win.google;
  }

  if (googleScriptPromise) {
    return googleScriptPromise;
  }

  googleScriptPromise = new Promise<GoogleMapsGlobal>((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[data-ultra-rapido-gmaps="true"]'
    );

    win.gm_authFailure = () => {
      googleAuthFailed = true;
      googleScriptPromise = null;
      reject(
        new Error(
          'Google Maps authentication failed. Check API key permissions and HTTP referrer restrictions.'
        )
      );
    };

    if (existingScript) {
      existingScript.addEventListener('load', () => {
        if (win.google?.maps?.places) {
          resolve(win.google);
        } else {
          googleScriptPromise = null;
          reject(new Error('Google Maps script loaded without Places library.'));
        }
      });
      existingScript.addEventListener('error', () => {
        googleScriptPromise = null;
        reject(new Error('Unable to load Google Maps. Check your internet connection.'));
      });
      return;
    }

    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
      key
    )}&libraries=places,geometry&v=weekly`;
    script.async = true;
    script.defer = true;
    script.dataset.ultraRapidoGmaps = 'true';
    script.onload = () => {
      if (win.google?.maps?.places && !googleAuthFailed) {
        resolve(win.google);
      } else {
        googleScriptPromise = null;
        reject(
          new Error(
            'Google Maps loaded without the Places library. Verify Maps JavaScript API & Places API.'
          )
        );
      }
    };
    script.onerror = () => {
      googleScriptPromise = null;
      reject(
        new Error('Network error while loading Google Maps. Check your internet connection.')
      );
    };

    document.head.appendChild(script);
  });

  return googleScriptPromise;
}

function deriveLocationNameFromComponents(
  components: { long_name?: string; short_name?: string; types?: string[] }[] | undefined,
  formattedAddress: string,
  fallbackName?: string
): string {
  if (fallbackName && fallbackName.trim()) {
    return fallbackName.trim();
  }
  if (components?.length) {
    const priorityTypes = [
      'point_of_interest',
      'establishment',
      'premise',
      'sublocality_level_2',
      'sublocality_level_1',
      'sublocality',
      'neighborhood',
      'route',
      'locality',
    ];
    for (const type of priorityTypes) {
      const match = components.find((c) => c.types?.includes(type) && c.long_name);
      if (match?.long_name) {
        return match.long_name;
      }
    }
  }
  return formattedAddress.split(',')[0]?.trim() || 'Selected Location';
}

function decodeEncodedPolyline(encoded: string, precision = 5): LatLngPoint[] {
  const factor = Math.pow(10, precision);
  const points: LatLngPoint[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let byte: number;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);
    const dLat = result & 1 ? ~(result >> 1) : result >> 1;
    lat += dLat;

    shift = 0;
    result = 0;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);
    const dLng = result & 1 ? ~(result >> 1) : result >> 1;
    lng += dLng;

    points.push({ latitude: lat / factor, longitude: lng / factor });
  }
  return points;
}

function mapGoogleApiStatusError(status: string, context: string): Error {
  if (status === 'REQUEST_DENIED') {
    return new Error(
      `Google ${context} request denied. Verify API key permissions and enabled Google Maps APIs.`
    );
  }
  if (status === 'OVER_QUERY_LIMIT') {
    return new Error(`Google ${context} quota exceeded. Please try again shortly.`);
  }
  if (status === 'INVALID_REQUEST') {
    return new Error(`Invalid Google ${context} query.`);
  }
  return new Error(`Google ${context} failed (${status}). Check your connection and try again.`);
}

export async function searchPlacesAutocomplete(
  query: string,
  locationBias?: LatLngPoint
): Promise<PlaceSuggestion[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  if (hasMapplsApiKey()) {
    const params = new URLSearchParams({ q: trimmed, limit: '8' });
    if (locationBias) {
      params.set('near', `${locationBias.latitude},${locationBias.longitude}`);
    }
    const data = await mapplsFetchJson<{
      items?: { type?: string; place?: MapplsPlacePayload }[];
    }>(`/search/autosuggest?${params.toString()}`);

    const suggestions: PlaceSuggestion[] = [];
    for (const item of data.items ?? []) {
      const place = item.place;
      if (!place?.id) continue;
      mapplsPlaceCache.set(place.id, place);
      const labels = formatMapplsPlace(place, trimmed);
      suggestions.push({
        placeId: place.id,
        primaryText: labels.primaryText,
        secondaryText: labels.secondaryText,
        description: labels.description,
      });
    }
    return suggestions;
  }

  const key = assertApiKeyConfigured();

  if (Platform.OS === 'web') {
    const google = await ensureGoogleMapsJsLoaded();
    const service = new google.maps.places.AutocompleteService();

    return new Promise<PlaceSuggestion[]>((resolve, reject) => {
      const req: Record<string, unknown> = {
        input: trimmed,
        componentRestrictions: { country: 'in' },
      };
      if (locationBias) {
        req.locationBias = {
          center: { lat: locationBias.latitude, lng: locationBias.longitude },
          radius: 50000,
        };
      }
      service.getPlacePredictions(req, (predictions, status) => {
        if (status === 'ZERO_RESULTS') {
          resolve([]);
          return;
        }
        if (status !== 'OK' || !predictions) {
          reject(mapGoogleApiStatusError(status, 'Places Autocomplete'));
          return;
        }
        resolve(
          predictions.map((p) => ({
            placeId: String(p.place_id),
            primaryText:
              p.structured_formatting?.main_text ||
              String(p.description || '').split(',')[0]?.trim() ||
              trimmed,
            secondaryText:
              p.structured_formatting?.secondary_text ||
              String(p.description || '')
                .split(',')
                .slice(1)
                .join(',')
                .trim(),
            description: String(p.description || ''),
          }))
        );
      });
    });
  }

  const params = new URLSearchParams({
    input: trimmed,
    components: 'country:in',
    key,
  });
  if (locationBias) {
    params.set('location', `${locationBias.latitude},${locationBias.longitude}`);
    params.set('radius', '50000');
  }

  const response = await fetch(
    `https://maps.googleapis.com/maps/api/place/autocomplete/json?${params.toString()}`
  );
  if (!response.ok) {
    throw new Error(`Places search failed with HTTP ${response.status}.`);
  }
  const data = (await response.json()) as {
    status: string;
    error_message?: string;
    predictions?: {
      place_id: string;
      description: string;
      structured_formatting?: { main_text?: string; secondary_text?: string };
    }[];
  };

  if (data.status === 'ZERO_RESULTS') return [];
  if (data.status !== 'OK' || !data.predictions) {
    throw new Error(
      data.error_message || mapGoogleApiStatusError(data.status, 'Places Autocomplete').message
    );
  }

  return data.predictions.map((p) => ({
    placeId: p.place_id,
    primaryText:
      p.structured_formatting?.main_text || p.description.split(',')[0]?.trim() || trimmed,
    secondaryText:
      p.structured_formatting?.secondary_text ||
      p.description.split(',').slice(1).join(',').trim(),
    description: p.description,
  }));
}

export async function getPlaceDetails(
  placeId: string,
  locationType: LocationSelectionType
): Promise<SelectedLocationData> {
  if (hasMapplsApiKey()) {
    const cached = mapplsPlaceCache.get(placeId);
    let place = cached;
    if (typeof place?.location?.lat !== 'number' || typeof place?.location?.lng !== 'number') {
      const data = await mapplsFetchJson<MapplsPlacePayload>(
        `/places/${encodeURIComponent(placeId)}`
      );
      place = data;
      if (place?.id) {
        mapplsPlaceCache.set(place.id, place);
      }
    }
    const lat = place?.location?.lat;
    const lng = place?.location?.lng;
    if (typeof lat !== 'number' || typeof lng !== 'number') {
      throw new Error('Selected Mappls place does not have valid coordinates.');
    }
    const labels = formatMapplsPlace(place);
    return {
      placeId: place.id || placeId,
      locationName: labels.locationName,
      address: labels.formatted,
      latitude: lat,
      longitude: lng,
      locationType,
    };
  }

  const key = assertApiKeyConfigured();

  if (Platform.OS === 'web') {
    const google = await ensureGoogleMapsJsLoaded();
    const dummyNode = document.createElement('div');
    const service = new google.maps.places.PlacesService(dummyNode);

    return new Promise<SelectedLocationData>((resolve, reject) => {
      service.getDetails(
        {
          placeId,
          fields: ['place_id', 'name', 'formatted_address', 'geometry', 'address_components'],
        },
        (place, status) => {
          if (status !== 'OK' || !place?.geometry?.location) {
            reject(mapGoogleApiStatusError(status, 'Place Details'));
            return;
          }
          const latitude = place.geometry.location.lat();
          const longitude = place.geometry.location.lng();
          const address = place.formatted_address || place.name || '';
          const locationName = deriveLocationNameFromComponents(
            place.address_components,
            address,
            place.name
          );
          resolve({
            placeId: place.place_id || placeId,
            locationName,
            address,
            latitude,
            longitude,
            locationType,
          });
        }
      );
    });
  }

  const params = new URLSearchParams({
    place_id: placeId,
    fields: 'place_id,name,formatted_address,geometry,address_component',
    key,
  });
  const response = await fetch(
    `https://maps.googleapis.com/maps/api/place/details/json?${params.toString()}`
  );
  if (!response.ok) {
    throw new Error(`Place details failed with HTTP ${response.status}.`);
  }
  const data = (await response.json()) as {
    status: string;
    error_message?: string;
    result?: {
      place_id?: string;
      name?: string;
      formatted_address?: string;
      address_components?: { long_name?: string; types?: string[] }[];
      geometry?: { location?: { lat: number; lng: number } };
    };
  };

  const loc = data.result?.geometry?.location;
  if (data.status !== 'OK' || !loc) {
    throw new Error(
      data.error_message || mapGoogleApiStatusError(data.status, 'Place Details').message
    );
  }

  const address = data.result?.formatted_address || data.result?.name || '';
  return {
    placeId: data.result?.place_id || placeId,
    locationName: deriveLocationNameFromComponents(
      data.result?.address_components,
      address,
      data.result?.name
    ),
    address,
    latitude: loc.lat,
    longitude: loc.lng,
    locationType,
  };
}

export async function geocodeAddress(
  addressQuery: string,
  locationType: LocationSelectionType
): Promise<SelectedLocationData | null> {
  const trimmed = addressQuery.trim();
  if (!trimmed) return null;

  if (hasMapplsApiKey()) {
    const params = new URLSearchParams({ q: trimmed, limit: '1' });
    const data = await mapplsFetchJson<{ items?: MapplsPlacePayload[] }>(
      `/geocode?${params.toString()}`
    );
    const top = data.items?.[0];
    const lat = top?.location?.lat;
    const lng = top?.location?.lng;
    if (!top || typeof lat !== 'number' || typeof lng !== 'number') {
      return null;
    }
    if (top.id) {
      mapplsPlaceCache.set(top.id, top);
    }
    const labels = formatMapplsPlace(top, trimmed);
    return {
      placeId: top.id,
      locationName: labels.locationName,
      address: labels.formatted,
      latitude: lat,
      longitude: lng,
      locationType,
    };
  }

  const key = assertApiKeyConfigured();

  if (Platform.OS === 'web') {
    const google = await ensureGoogleMapsJsLoaded();
    const geocoder = new google.maps.Geocoder();

    return new Promise<SelectedLocationData | null>((resolve, reject) => {
      geocoder.geocode(
        { address: trimmed, componentRestrictions: { country: 'IN' } },
        (results, status) => {
          if (status === 'ZERO_RESULTS' || !results?.length) {
            resolve(null);
            return;
          }
          if (status !== 'OK') {
            reject(mapGoogleApiStatusError(status, 'Geocoding'));
            return;
          }
          const top = results[0];
          const lat = top.geometry?.location?.lat?.();
          const lng = top.geometry?.location?.lng?.();
          if (typeof lat !== 'number' || typeof lng !== 'number') {
            resolve(null);
            return;
          }
          const formatted = top.formatted_address || trimmed;
          resolve({
            placeId: top.place_id,
            locationName: deriveLocationNameFromComponents(
              top.address_components,
              formatted
            ),
            address: formatted,
            latitude: lat,
            longitude: lng,
            locationType,
          });
        }
      );
    });
  }

  const params = new URLSearchParams({
    address: trimmed,
    components: 'country:IN',
    key,
  });
  const response = await fetch(
    `https://maps.googleapis.com/maps/api/geocode/json?${params.toString()}`
  );
  if (!response.ok) {
    throw new Error(`Geocoding failed with HTTP ${response.status}.`);
  }
  const data = (await response.json()) as {
    status: string;
    error_message?: string;
    results?: {
      place_id?: string;
      formatted_address?: string;
      address_components?: { long_name?: string; types?: string[] }[];
      geometry?: { location?: { lat: number; lng: number } };
    }[];
  };

  if (data.status === 'ZERO_RESULTS' || !data.results?.length) return null;
  if (data.status !== 'OK') {
    throw new Error(
      data.error_message || mapGoogleApiStatusError(data.status, 'Geocoding').message
    );
  }

  const top = data.results[0];
  const loc = top.geometry?.location;
  if (!loc) return null;
  const formatted = top.formatted_address || trimmed;
  return {
    placeId: top.place_id,
    locationName: deriveLocationNameFromComponents(top.address_components, formatted),
    address: formatted,
    latitude: loc.lat,
    longitude: loc.lng,
    locationType,
  };
}

export async function reverseGeocodeCoordinates(
  latitude: number,
  longitude: number,
  locationType: LocationSelectionType
): Promise<SelectedLocationData> {
  if (hasMapplsApiKey()) {
    const params = new URLSearchParams({
      lat: String(latitude),
      lng: String(longitude),
    });
    const data = await mapplsFetchJson<{ place?: MapplsPlacePayload }>(
      `/reverse?${params.toString()}`
    );
    if (!data.place) {
      throw new Error('No address found for the selected map coordinates.');
    }
    const labels = formatMapplsPlace(
      data.place,
      `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`
    );
    return {
      placeId: data.place.id,
      locationName: labels.locationName,
      address: labels.formatted,
      latitude,
      longitude,
      locationType,
    };
  }

  const key = assertApiKeyConfigured();

  if (Platform.OS === 'web') {
    const google = await ensureGoogleMapsJsLoaded();
    const geocoder = new google.maps.Geocoder();

    return new Promise<SelectedLocationData>((resolve, reject) => {
      geocoder.geocode(
        { location: { lat: latitude, lng: longitude } },
        (results, status) => {
          if (status === 'ZERO_RESULTS' || !results?.length) {
            reject(new Error('No address found for the selected map coordinates.'));
            return;
          }
          if (status !== 'OK') {
            reject(mapGoogleApiStatusError(status, 'Reverse Geocoding'));
            return;
          }
          const top = results[0];
          const formatted = top.formatted_address || `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
          resolve({
            placeId: top.place_id,
            locationName: deriveLocationNameFromComponents(
              top.address_components,
              formatted
            ),
            address: formatted,
            latitude,
            longitude,
            locationType,
          });
        }
      );
    });
  }

  const params = new URLSearchParams({
    latlng: `${latitude},${longitude}`,
    key,
  });
  const response = await fetch(
    `https://maps.googleapis.com/maps/api/geocode/json?${params.toString()}`
  );
  if (!response.ok) {
    throw new Error(`Reverse geocoding failed with HTTP ${response.status}.`);
  }
  const data = (await response.json()) as {
    status: string;
    error_message?: string;
    results?: {
      place_id?: string;
      formatted_address?: string;
      address_components?: { long_name?: string; types?: string[] }[];
    }[];
  };

  if (data.status === 'ZERO_RESULTS' || !data.results?.length) {
    throw new Error('No address found for the selected map coordinates.');
  }
  if (data.status !== 'OK') {
    throw new Error(
      data.error_message || mapGoogleApiStatusError(data.status, 'Reverse Geocoding').message
    );
  }

  const top = data.results[0];
  const formatted = top.formatted_address || `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
  return {
    placeId: top.place_id,
    locationName: deriveLocationNameFromComponents(top.address_components, formatted),
    address: formatted,
    latitude,
    longitude,
    locationType,
  };
}

export async function fetchRouteDirections(
  origin: LatLngPoint,
  destination: LatLngPoint
): Promise<RouteDirectionsResult> {
  if (hasMapplsApiKey()) {
    const data = await mapplsFetchJson<{
      routes?: {
        distanceM?: number;
        durationS?: number;
        geometry?: string;
      }[];
    }>('/routes', {
      method: 'POST',
      body: JSON.stringify({
        origin: { lat: origin.latitude, lng: origin.longitude },
        destination: { lat: destination.latitude, lng: destination.longitude },
        profile: 'car',
      }),
    });

    const route = data.routes?.[0];
    if (!route || typeof route.distanceM !== 'number' || typeof route.durationS !== 'number') {
      throw new Error('Mappls Routes did not return a valid route between those locations.');
    }

    const distanceKm = Math.max(0.1, Number((route.distanceM / 1000).toFixed(1)));
    const durationMinutes = Math.max(1, Math.round(route.durationS / 60));
    const polyline = route.geometry
      ? decodeEncodedPolyline(route.geometry, 6)
      : [origin, destination];

    return {
      distanceKm,
      distanceText: `${distanceKm} km`,
      durationMinutes,
      durationText: `${durationMinutes} mins`,
      polyline: polyline.length > 1 ? polyline : [origin, destination],
    };
  }

  const key = assertApiKeyConfigured();

  if (Platform.OS === 'web') {
    const google = await ensureGoogleMapsJsLoaded();
    const service = new google.maps.DirectionsService();

    return new Promise<RouteDirectionsResult>((resolve, reject) => {
      service.route(
        {
          origin: { lat: origin.latitude, lng: origin.longitude },
          destination: { lat: destination.latitude, lng: destination.longitude },
          travelMode: google.maps.TravelMode.DRIVING,
        },
        (result, status) => {
          if (status !== 'OK' || !result?.routes?.length) {
            reject(mapGoogleApiStatusError(status, 'Directions'));
            return;
          }
          const route = result.routes[0];
          const leg = route.legs?.[0];
          if (!leg?.distance || !leg?.duration) {
            reject(new Error('Google Directions returned an incomplete route leg.'));
            return;
          }
          const distanceKm = Math.max(0.1, Number((leg.distance.value / 1000).toFixed(1)));
          const durationMinutes = Math.max(1, Math.round(leg.duration.value / 60));
          const overviewPath = Array.isArray(route.overview_path)
            ? route.overview_path.map((pt: any) => ({
                latitude: pt.lat(),
                longitude: pt.lng(),
              }))
            : [origin, destination];

          resolve({
            distanceKm,
            distanceText: leg.distance.text || `${distanceKm} km`,
            durationMinutes,
            durationText: leg.duration.text || `${durationMinutes} mins`,
            polyline: overviewPath,
          });
        }
      );
    });
  }

  const params = new URLSearchParams({
    origin: `${origin.latitude},${origin.longitude}`,
    destination: `${destination.latitude},${destination.longitude}`,
    mode: 'driving',
    key,
  });
  const response = await fetch(
    `https://maps.googleapis.com/maps/api/directions/json?${params.toString()}`
  );
  if (!response.ok) {
    throw new Error(`Directions request failed with HTTP ${response.status}.`);
  }
  const data = (await response.json()) as {
    status: string;
    error_message?: string;
    routes?: {
      overview_polyline?: { points?: string };
      legs?: {
        distance?: { value: number; text: string };
        duration?: { value: number; text: string };
      }[];
    }[];
  };

  if (data.status !== 'OK' || !data.routes?.length) {
    throw new Error(
      data.error_message || mapGoogleApiStatusError(data.status, 'Directions').message
    );
  }

  const route = data.routes[0];
  const leg = route.legs?.[0];
  if (!leg?.distance || !leg?.duration) {
    throw new Error('Google Directions returned an incomplete route leg.');
  }

  const distanceKm = Math.max(0.1, Number((leg.distance.value / 1000).toFixed(1)));
  const durationMinutes = Math.max(1, Math.round(leg.duration.value / 60));
  const encoded = route.overview_polyline?.points;

  return {
    distanceKm,
    distanceText: leg.distance.text || `${distanceKm} km`,
    durationMinutes,
    durationText: leg.duration.text || `${durationMinutes} mins`,
    polyline: encoded ? decodeEncodedPolyline(encoded) : [origin, destination],
  };
}

export async function getCurrentUserCoordinates(): Promise<LatLngPoint> {
  const servicesEnabled = await Location.hasServicesEnabledAsync().catch(() => true);
  if (!servicesEnabled) {
    throw new Error(
      'Location services are turned off. Turn on GPS or search for a location manually.'
    );
  }

  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') {
    throw new Error(
      'Location permission denied. Enable location access in settings or search manually above.'
    );
  }

  try {
    const position = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });
    return {
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
    };
  } catch (error) {
    throw new Error(
      error instanceof Error && error.message
        ? `Unable to detect current location: ${error.message}`
        : 'Unable to detect your current location right now.'
    );
  }
}
