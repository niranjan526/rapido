import React, { createContext, useContext, useRef, useState } from 'react';

import { hasGoogleMapsApiKey } from '@/config/api';
import { INITIAL_SAVED_PLACES } from '@/constants/rideCatalog';
import {
  fetchRouteDirections,
  type RouteDirectionsResult,
} from '@/services/googleMapsService';
import type { GeoLocation, SelectedLocationData } from '@/types';

interface BookingState {
  pickupAddress: string;
  dropAddress: string;
  pickupLocation: SelectedLocationData | null;
  dropLocation: SelectedLocationData | null;
  routeMetrics: RouteDirectionsResult | null;
  routeLoading: boolean;
  routeError: string | null;
  stops: string[];
  savedPlaces: GeoLocation[];
  favoriteIds: string[];
  scheduledTime: string;
  scheduledActive: boolean;
  promoApplied: boolean;
  setPickupAddress: (address: string) => void;
  setDropAddress: (address: string) => void;
  setSelectedLocation: (location: SelectedLocationData) => void;
  setStops: (stops: string[]) => void;
  addSavedPlace: (place: Omit<GeoLocation, 'id'>) => void;
  toggleFavorite: (id: string) => void;
  setScheduledTime: (time: string) => void;
  cancelScheduledRide: () => void;
  setPromoApplied: (applied: boolean) => void;
}

const BookingContext = createContext<BookingState | null>(null);

export function BookingProvider({ children }: { children: React.ReactNode }) {
  const [pickupAddress, setPickupAddressState] = useState('');
  const [dropAddress, setDropAddressState] = useState('');
  const [pickupLocation, setPickupLocation] = useState<SelectedLocationData | null>(
    null
  );
  const [dropLocation, setDropLocation] = useState<SelectedLocationData | null>(
    null
  );
  const [routeMetrics, setRouteMetrics] = useState<RouteDirectionsResult | null>(
    null
  );
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [stops, setStops] = useState<string[]>([]);
  const [savedPlaces, setSavedPlaces] = useState<GeoLocation[]>(
    INITIAL_SAVED_PLACES
  );
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [scheduledTime, setScheduledTimeState] = useState('10:30 AM');
  const [scheduledActive, setScheduledActive] = useState(true);
  const [promoApplied, setPromoApplied] = useState(false);
  const routeRequestSeqRef = useRef(0);

  const syncRouteDirections = (
    nextPickup: SelectedLocationData | null,
    nextDrop: SelectedLocationData | null
  ) => {
    routeRequestSeqRef.current += 1;
    const seq = routeRequestSeqRef.current;

    if (!nextPickup || !nextDrop) {
      setRouteMetrics(null);
      setRouteError(null);
      setRouteLoading(false);
      return;
    }

    if (!hasGoogleMapsApiKey()) {
      setRouteMetrics(null);
      setRouteLoading(false);
      setRouteError(
        'Route distance and polyline require EXPO_PUBLIC_GOOGLE_MAPS_API_KEY.'
      );
      return;
    }

    setRouteLoading(true);
    setRouteError(null);

    void fetchRouteDirections(
      {
        latitude: nextPickup.latitude,
        longitude: nextPickup.longitude,
      },
      {
        latitude: nextDrop.latitude,
        longitude: nextDrop.longitude,
      }
    )
      .then((result) => {
        if (routeRequestSeqRef.current !== seq) return;
        setRouteMetrics(result);
        setRouteError(null);
      })
      .catch((error) => {
        if (routeRequestSeqRef.current !== seq) return;
        setRouteMetrics(null);
        setRouteError(
          error instanceof Error
            ? error.message
            : 'Unable to fetch route directions from Google Maps.'
        );
      })
      .finally(() => {
        if (routeRequestSeqRef.current === seq) {
          setRouteLoading(false);
        }
      });
  };

  const setPickupAddress = (address: string) => {
    setPickupAddressState(address);
    const preserved =
      pickupLocation && pickupLocation.address === address.trim()
        ? pickupLocation
        : null;
    if (preserved !== pickupLocation) {
      setPickupLocation(preserved);
      syncRouteDirections(preserved, dropLocation);
    }
  };

  const setDropAddress = (address: string) => {
    setDropAddressState(address);
    const preserved =
      dropLocation && dropLocation.address === address.trim()
        ? dropLocation
        : null;
    if (preserved !== dropLocation) {
      setDropLocation(preserved);
      syncRouteDirections(pickupLocation, preserved);
    }
  };

  const setSelectedLocation = (location: SelectedLocationData) => {
    if (location.locationType === 'pickup') {
      setPickupLocation(location);
      setPickupAddressState(location.address);
      syncRouteDirections(location, dropLocation);
    } else {
      setDropLocation(location);
      setDropAddressState(location.address);
      syncRouteDirections(pickupLocation, location);
    }
  };

  const addSavedPlace = (place: Omit<GeoLocation, 'id'>) => {
    const newPlace: GeoLocation = {
      ...place,
      id: `sav-${Date.now()}`,
    };
    setSavedPlaces((prev) => [newPlace, ...prev]);
  };

  const toggleFavorite = (id: string) => {
    setFavoriteIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const setScheduledTime = (time: string) => {
    setScheduledTimeState(time);
    setScheduledActive(true);
  };

  const cancelScheduledRide = () => {
    setScheduledActive(false);
  };

  return (
    <BookingContext.Provider
      value={{
        pickupAddress,
        dropAddress,
        pickupLocation,
        dropLocation,
        routeMetrics,
        routeLoading,
        routeError,
        stops,
        savedPlaces,
        favoriteIds,
        scheduledTime,
        scheduledActive,
        promoApplied,
        setPickupAddress,
        setDropAddress,
        setSelectedLocation,
        setStops,
        addSavedPlace,
        toggleFavorite,
        setScheduledTime,
        cancelScheduledRide,
        setPromoApplied,
      }}
    >
      {children}
    </BookingContext.Provider>
  );
}

export function useBookingState(): BookingState {
  const ctx = useContext(BookingContext);
  if (!ctx) {
    throw new Error('useBookingState must be used within BookingProvider');
  }
  return ctx;
}
