import React, { createContext, useContext, useState } from 'react';

import {
  DEFAULT_PICKUP_ADDRESS,
  INITIAL_SAVED_PLACES,
} from '@/constants/rideCatalog';
import type { GeoLocation } from '@/types';

interface BookingState {
  pickupAddress: string;
  dropAddress: string;
  stops: string[];
  savedPlaces: GeoLocation[];
  favoriteIds: string[];
  scheduledTime: string;
  scheduledActive: boolean;
  promoApplied: boolean;
  setPickupAddress: (address: string) => void;
  setDropAddress: (address: string) => void;
  setStops: (stops: string[]) => void;
  addSavedPlace: (place: Omit<GeoLocation, 'id'>) => void;
  toggleFavorite: (id: string) => void;
  setScheduledTime: (time: string) => void;
  cancelScheduledRide: () => void;
  setPromoApplied: (applied: boolean) => void;
}

const BookingContext = createContext<BookingState | null>(null);

export function BookingProvider({ children }: { children: React.ReactNode }) {
  const [pickupAddress, setPickupAddress] = useState(DEFAULT_PICKUP_ADDRESS);
  const [dropAddress, setDropAddress] = useState('');
  const [stops, setStops] = useState<string[]>([]);
  const [savedPlaces, setSavedPlaces] = useState<GeoLocation[]>(INITIAL_SAVED_PLACES);
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [scheduledTime, setScheduledTimeState] = useState('10:30 AM');
  const [scheduledActive, setScheduledActive] = useState(true);
  const [promoApplied, setPromoApplied] = useState(false);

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
        stops,
        savedPlaces,
        favoriteIds,
        scheduledTime,
        scheduledActive,
        promoApplied,
        setPickupAddress,
        setDropAddress,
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
