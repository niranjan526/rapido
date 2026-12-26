import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { hasMapplsApiKey, MAPPLS_API_KEY } from '@/config/api';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import {
  ensureGoogleMapsJsLoaded,
  ensureMapplsGlLoaded,
  GoogleMapsConfigError,
  type MapplsGlGlobal,
} from '@/services/googleMapsService';
import { SHADOWS } from '@/styles/shadows';
import type { GoogleMapViewProps } from './GoogleMapView.types';

export type { GoogleMapMarkerSpec, GoogleMapViewProps } from './GoogleMapView.types';

export function GoogleMapView({
  center,
  zoom = 15,
  selectedMarker,
  pickupMarker,
  dropMarker,
  routeCoordinates,
  interactive = true,
  showControls = true,
  onSelectCoordinates,
  onRequestCurrentLocation,
  currentLocationLoading = false,
  style,
}: GoogleMapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const providerModeRef = useRef<'mappls' | 'google' | null>(null);
  const mapplsMapRef = useRef<InstanceType<MapplsGlGlobal['MapplsMap']> | null>(null);
  const mapRef = useRef<any>(null);
  const googleRef = useRef<any>(null);
  const selectedMarkerRef = useRef<any>(null);
  const pickupMarkerRef = useRef<any>(null);
  const dropMarkerRef = useRef<any>(null);
  const polylineRef = useRef<any>(null);
  const onSelectRef = useRef(onSelectCoordinates);
  const initialViewportRef = useRef({ center, zoom });
  const hasRouteRef = useRef(Boolean(routeCoordinates && routeCoordinates.length > 1));

  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);

  useEffect(() => {
    onSelectRef.current = onSelectCoordinates;
  }, [onSelectCoordinates]);

  useEffect(() => {
    hasRouteRef.current = Boolean(routeCoordinates && routeCoordinates.length > 1);
  }, [routeCoordinates]);

  useEffect(() => {
    let active = true;

    if (hasMapplsApiKey()) {
      let offClick: (() => void) | null = null;
      let offDrag: (() => void) | null = null;
      let localMap: InstanceType<MapplsGlGlobal['MapplsMap']> | null = null;

      void ensureMapplsGlLoaded()
        .then(async (mapplsSdk) => {
          if (!active || !containerRef.current) return;
          const { center: initCenter, zoom: initZoom } = initialViewportRef.current;

          const map = new mapplsSdk.MapplsMap(containerRef.current, {
            apiKey: MAPPLS_API_KEY,
            style: 'day',
            theme: 'light',
            center: { lat: initCenter.latitude, lng: initCenter.longitude },
            zoom: initZoom,
            interactive,
            credit: { position: 'bottom-left', press: 'open' },
          });
          localMap = map;
          await map.ready();
          if (!active) {
            map.destroy();
            return;
          }

          providerModeRef.current = 'mappls';
          mapplsMapRef.current = map;
          setMapError(null);
          setMapReady(true);

          if (interactive) {
            offClick = map.on('click', (event: any) => {
              const lat = event?.location?.lat;
              const lng = event?.location?.lng;
              if (typeof lat === 'number' && typeof lng === 'number') {
                onSelectRef.current?.({ latitude: lat, longitude: lng });
              }
            });
            offDrag = map.on('marker-dragend', (event: any) => {
              if (event?.id !== 'selected') return;
              const lat = event?.location?.lat;
              const lng = event?.location?.lng;
              if (typeof lat === 'number' && typeof lng === 'number') {
                onSelectRef.current?.({ latitude: lat, longitude: lng });
              }
            });
          }
        })
        .catch((error) => {
          if (!active) return;
          setMapReady(false);
          setMapError(
            error instanceof GoogleMapsConfigError || error instanceof Error
              ? error.message
              : 'Unable to load Mappls Maps.'
          );
        });

      return () => {
        active = false;
        offClick?.();
        offDrag?.();
        if (mapplsMapRef.current) {
          mapplsMapRef.current.destroy();
          mapplsMapRef.current = null;
        } else if (localMap && providerModeRef.current === 'mappls') {
          localMap.destroy();
        }
        providerModeRef.current = null;
      };
    }

    let mapClickListener: { remove: () => void } | null = null;

    void ensureGoogleMapsJsLoaded()
      .then((google) => {
        if (!active || !containerRef.current) return;
        googleRef.current = google;
        const { center: initCenter, zoom: initZoom } = initialViewportRef.current;

        const map = new google.maps.Map(containerRef.current, {
          center: { lat: initCenter.latitude, lng: initCenter.longitude },
          zoom: initZoom,
          disableDefaultUI: true,
          gestureHandling: interactive ? 'greedy' : 'cooperative',
          clickableIcons: true,
        });

        providerModeRef.current = 'google';
        mapRef.current = map;
        setMapError(null);
        setMapReady(true);

        if (interactive) {
          mapClickListener = map.addListener('click', (event: any) => {
            const lat = event?.latLng?.lat?.();
            const lng = event?.latLng?.lng?.();
            if (typeof lat === 'number' && typeof lng === 'number') {
              onSelectRef.current?.({ latitude: lat, longitude: lng });
            }
          });
        }
      })
      .catch((error) => {
        if (!active) return;
        setMapReady(false);
        setMapError(
          error instanceof GoogleMapsConfigError || error instanceof Error
            ? error.message
            : 'Unable to load Maps.'
        );
      });

    return () => {
      active = false;
      mapClickListener?.remove();
      selectedMarkerRef.current?.setMap(null);
      pickupMarkerRef.current?.setMap(null);
      dropMarkerRef.current?.setMap(null);
      polylineRef.current?.setMap(null);
      mapRef.current = null;
      providerModeRef.current = null;
    };
  }, [interactive]);

  useEffect(() => {
    if (!mapReady || hasRouteRef.current) return;
    if (providerModeRef.current === 'mappls' && mapplsMapRef.current) {
      mapplsMapRef.current.easeTo({
        center: { lat: center.latitude, lng: center.longitude },
        duration: 250,
      });
      return;
    }
    const map = mapRef.current;
    if (!map) return;
    map.panTo({ lat: center.latitude, lng: center.longitude });
  }, [center.latitude, center.longitude, mapReady]);

  useEffect(() => {
    if (!mapReady || hasRouteRef.current) return;
    if (providerModeRef.current === 'mappls' && mapplsMapRef.current) {
      mapplsMapRef.current.easeTo({ zoom, duration: 200 });
      return;
    }
    const map = mapRef.current;
    if (!map) return;
    map.setZoom(zoom);
  }, [zoom, mapReady]);

  useEffect(() => {
    if (!mapReady) return;
    if (providerModeRef.current === 'mappls' && mapplsMapRef.current) {
      const mMap = mapplsMapRef.current;
      mMap.removeMarker('selected');
      if (selectedMarker) {
        const colour =
          selectedMarker.variant === 'pickup'
            ? COLORS.successGreen
            : COLORS.brandYellow;
        mMap.addMarker({
          id: 'selected',
          location: { lat: selectedMarker.latitude, lng: selectedMarker.longitude },
          kind: 'pin',
          colour,
          title: selectedMarker.title,
          draggable: interactive,
          selected: true,
        });
      }
      return;
    }

    const map = mapRef.current;
    const google = googleRef.current;
    if (!map || !google) return;

    let dragListener: { remove: () => void } | null = null;

    if (selectedMarker) {
      const fillColor =
        selectedMarker.variant === 'pickup' ? COLORS.successGreen : COLORS.brandYellow;
      const strokeColor =
        selectedMarker.variant === 'pickup' ? '#FFFFFF' : COLORS.textInk;

      if (!selectedMarkerRef.current) {
        selectedMarkerRef.current = new google.maps.Marker({
          map,
          position: { lat: selectedMarker.latitude, lng: selectedMarker.longitude },
          draggable: interactive,
          title: selectedMarker.title,
          icon: {
            path: google.maps.SymbolPath.CIRCLE,
            scale: 10,
            fillColor,
            fillOpacity: 1,
            strokeColor,
            strokeWeight: 3,
          },
        });
      } else {
        selectedMarkerRef.current.setMap(map);
        selectedMarkerRef.current.setPosition({
          lat: selectedMarker.latitude,
          lng: selectedMarker.longitude,
        });
        selectedMarkerRef.current.setDraggable(interactive);
      }

      if (interactive) {
        dragListener = selectedMarkerRef.current.addListener('dragend', (event: any) => {
          const lat = event?.latLng?.lat?.();
          const lng = event?.latLng?.lng?.();
          if (typeof lat === 'number' && typeof lng === 'number') {
            onSelectRef.current?.({ latitude: lat, longitude: lng });
          }
        });
      }
    } else {
      selectedMarkerRef.current?.setMap(null);
    }

    return () => {
      dragListener?.remove();
    };
  }, [selectedMarker, interactive, mapReady]);

  useEffect(() => {
    if (!mapReady) return;
    if (providerModeRef.current === 'mappls' && mapplsMapRef.current) {
      const mMap = mapplsMapRef.current;
      mMap.removeMarker('pickup');
      if (pickupMarker) {
        mMap.addMarker({
          id: 'pickup',
          location: { lat: pickupMarker.latitude, lng: pickupMarker.longitude },
          kind: 'you',
          colour: COLORS.successGreen,
          title: 'Pickup',
        });
      }

      mMap.removeMarker('drop');
      if (dropMarker) {
        mMap.addMarker({
          id: 'drop',
          location: { lat: dropMarker.latitude, lng: dropMarker.longitude },
          kind: 'destination',
          colour: COLORS.brandYellow,
          title: 'Drop',
        });
      }

      if (routeCoordinates && routeCoordinates.length > 1) {
        const path = routeCoordinates.map((pt) => ({
          lat: pt.latitude,
          lng: pt.longitude,
        }));
        mMap.drawLine('route', path, {
          colour: '#111827',
          width: 4,
          opacity: 0.9,
        });
        mMap.fitBounds(path, { padding: 48, maxZoom: 16 });
      } else {
        mMap.removeShape('route');
      }
      return;
    }

    const map = mapRef.current;
    const google = googleRef.current;
    if (!map || !google) return;

    if (pickupMarker) {
      if (!pickupMarkerRef.current) {
        pickupMarkerRef.current = new google.maps.Marker({
          map,
          position: { lat: pickupMarker.latitude, lng: pickupMarker.longitude },
          title: 'Pickup',
          icon: {
            path: google.maps.SymbolPath.CIRCLE,
            scale: 8,
            fillColor: COLORS.successGreen,
            fillOpacity: 1,
            strokeColor: '#FFFFFF',
            strokeWeight: 2.5,
          },
        });
      } else {
        pickupMarkerRef.current.setMap(map);
        pickupMarkerRef.current.setPosition({
          lat: pickupMarker.latitude,
          lng: pickupMarker.longitude,
        });
      }
    } else {
      pickupMarkerRef.current?.setMap(null);
    }

    if (dropMarker) {
      if (!dropMarkerRef.current) {
        dropMarkerRef.current = new google.maps.Marker({
          map,
          position: { lat: dropMarker.latitude, lng: dropMarker.longitude },
          title: 'Drop',
          icon: {
            path: google.maps.SymbolPath.CIRCLE,
            scale: 8,
            fillColor: COLORS.brandYellow,
            fillOpacity: 1,
            strokeColor: COLORS.textInk,
            strokeWeight: 2.5,
          },
        });
      } else {
        dropMarkerRef.current.setMap(map);
        dropMarkerRef.current.setPosition({
          lat: dropMarker.latitude,
          lng: dropMarker.longitude,
        });
      }
    } else {
      dropMarkerRef.current?.setMap(null);
    }

    if (routeCoordinates && routeCoordinates.length > 1) {
      const path = routeCoordinates.map((pt) => ({
        lat: pt.latitude,
        lng: pt.longitude,
      }));
      if (!polylineRef.current) {
        polylineRef.current = new google.maps.Polyline({
          map,
          path,
          strokeColor: '#111827',
          strokeOpacity: 0.9,
          strokeWeight: 4,
        });
      } else {
        polylineRef.current.setMap(map);
        polylineRef.current.setPath(path);
      }

      const bounds = new google.maps.LatLngBounds();
      path.forEach((pt) => bounds.extend(pt));
      map.fitBounds(bounds, 48);
    } else {
      polylineRef.current?.setMap(null);
    }
  }, [pickupMarker, dropMarker, routeCoordinates, mapReady]);

  const handleZoomChange = (delta: number) => {
    if (providerModeRef.current === 'mappls' && mapplsMapRef.current) {
      if (delta > 0) {
        mapplsMapRef.current.zoomIn();
      } else {
        mapplsMapRef.current.zoomOut();
      }
      return;
    }
    const map = mapRef.current;
    if (!map) return;
    const current = map.getZoom() ?? zoom;
    map.setZoom(Math.max(4, Math.min(20, current + delta)));
  };

  return (
    <View style={[styles.container, style]}>
      {React.createElement('div', {
        ref: containerRef,
        style: {
          width: '100%',
          height: '100%',
          position: 'relative',
          backgroundColor: '#EEF2F6',
        },
      })}

      {!mapReady && !mapError ? (
        <View style={styles.overlayCenter}>
          <ActivityIndicator size="small" color={COLORS.textInk} />
          <Text style={styles.loadingText}>
            {hasMapplsApiKey() ? 'Loading Mappls Maps...' : 'Loading Google Maps...'}
          </Text>
        </View>
      ) : null}

      {mapError ? (
        <View style={styles.errorOverlay}>
          <View style={styles.errorIconCircle}>
            <Ionicons name="map-outline" size={24} color={COLORS.brandGoldText} />
          </View>
          <Text style={styles.errorTitle}>Maps Unavailable</Text>
          <Text style={styles.errorMessage}>{mapError}</Text>
        </View>
      ) : null}

      {showControls && !mapError ? (
        <View style={styles.controlsCol}>
          {interactive ? (
            <>
              <Pressable
                onPress={() => handleZoomChange(1)}
                accessibilityLabel="Zoom in map"
                style={({ pressed }) => [styles.controlBtn, pressed && styles.pressed]}
              >
                <Ionicons name="add" size={18} color={COLORS.textInk} />
              </Pressable>
              <Pressable
                onPress={() => handleZoomChange(-1)}
                accessibilityLabel="Zoom out map"
                style={({ pressed }) => [styles.controlBtn, pressed && styles.pressed]}
              >
                <Ionicons name="remove" size={18} color={COLORS.textInk} />
              </Pressable>
            </>
          ) : null}

          {onRequestCurrentLocation ? (
            <Pressable
              onPress={onRequestCurrentLocation}
              disabled={currentLocationLoading}
              accessibilityLabel="Use current location"
              style={({ pressed }) => [
                styles.controlBtn,
                styles.locationBtn,
                pressed && styles.pressed,
              ]}
            >
              {currentLocationLoading ? (
                <ActivityIndicator size="small" color={COLORS.textInk} />
              ) : (
                <Ionicons name="locate" size={18} color={COLORS.textInk} />
              )}
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: '#EEF2F6',
  },
  overlayCenter: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.85)',
    gap: 8,
  },
  loadingText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  errorOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFBEB',
    paddingHorizontal: SPACING.xl,
    gap: 8,
  },
  errorIconCircle: {
    width: 48,
    height: 48,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.creamTag,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 15,
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
  errorMessage: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    lineHeight: 18,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  controlsCol: {
    position: 'absolute',
    right: SPACING.md,
    bottom: SPACING.md,
    gap: SPACING.xs,
  },
  controlBtn: {
    width: 40,
    height: 40,
    borderRadius: RADII.md,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    ...SHADOWS.card,
  },
  locationBtn: {
    backgroundColor: COLORS.brandYellow,
    borderColor: COLORS.brandYellow,
  },
  pressed: {
    opacity: 0.78,
  },
});
