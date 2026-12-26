import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';

import {
  GOOGLE_MAPS_API_KEY,
  hasGoogleMapsApiKey,
  hasMapplsApiKey,
} from '@/config/api';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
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
  const mapRef = useRef<MapView | null>(null);
  const [currentDelta, setCurrentDelta] = useState(
    Math.max(0.004, 0.08 / Math.pow(2, Math.max(0, zoom - 12)))
  );

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (routeCoordinates && routeCoordinates.length > 1) {
      map.fitToCoordinates(routeCoordinates, {
        edgePadding: { top: 48, right: 48, bottom: 48, left: 48 },
        animated: true,
      });
      return;
    }

    map.animateToRegion(
      {
        latitude: center.latitude,
        longitude: center.longitude,
        latitudeDelta: currentDelta,
        longitudeDelta: currentDelta,
      },
      280
    );
  }, [center.latitude, center.longitude, routeCoordinates, currentDelta]);

  const adjustZoom = (factor: number) => {
    const nextDelta = Math.max(0.002, Math.min(2.0, currentDelta * factor));
    setCurrentDelta(nextDelta);
    mapRef.current?.animateToRegion(
      {
        latitude: center.latitude,
        longitude: center.longitude,
        latitudeDelta: nextDelta,
        longitudeDelta: nextDelta,
      },
      200
    );
  };

  if (!hasGoogleMapsApiKey()) {
    return (
      <View style={[styles.errorOverlay, style]}>
        <View style={styles.errorIconCircle}>
          <Ionicons name="map-outline" size={24} color={COLORS.brandGoldText} />
        </View>
        <Text style={styles.errorTitle}>Maps Unavailable</Text>
        <Text style={styles.errorMessage}>
          Set EXPO_PUBLIC_MAPPLS_API_KEY or EXPO_PUBLIC_GOOGLE_MAPS_API_KEY in .env to enable maps, search autocomplete, geocoding, and route directions.
        </Text>
      </View>
    );
  }

  const useGoogleNativeProvider =
    Boolean(GOOGLE_MAPS_API_KEY) || !hasMapplsApiKey();

  return (
    <View style={[styles.container, style]}>
      <MapView
        ref={mapRef}
        provider={useGoogleNativeProvider ? PROVIDER_GOOGLE : undefined}
        style={StyleSheet.absoluteFill}
        initialRegion={{
          latitude: center.latitude,
          longitude: center.longitude,
          latitudeDelta: currentDelta,
          longitudeDelta: currentDelta,
        }}
        scrollEnabled={interactive}
        zoomEnabled={interactive}
        rotateEnabled={interactive}
        onPress={(event) => {
          if (!interactive) return;
          const coord = event.nativeEvent.coordinate;
          onSelectCoordinates?.({
            latitude: coord.latitude,
            longitude: coord.longitude,
          });
        }}
      >
        {selectedMarker ? (
          <Marker
            coordinate={{
              latitude: selectedMarker.latitude,
              longitude: selectedMarker.longitude,
            }}
            title={selectedMarker.title}
            draggable={interactive}
            pinColor={
              selectedMarker.variant === 'pickup'
                ? COLORS.successGreen
                : COLORS.brandYellow
            }
            onDragEnd={(event) => {
              const coord = event.nativeEvent.coordinate;
              onSelectCoordinates?.({
                latitude: coord.latitude,
                longitude: coord.longitude,
              });
            }}
          />
        ) : null}

        {pickupMarker ? (
          <Marker
            coordinate={pickupMarker}
            title="Pickup"
            pinColor={COLORS.successGreen}
          />
        ) : null}

        {dropMarker ? (
          <Marker
            coordinate={dropMarker}
            title="Drop"
            pinColor={COLORS.brandYellow}
          />
        ) : null}

        {routeCoordinates && routeCoordinates.length > 1 ? (
          <Polyline
            coordinates={routeCoordinates}
            strokeColor="#111827"
            strokeWidth={4}
          />
        ) : null}
      </MapView>

      {showControls ? (
        <View style={styles.controlsCol}>
          {interactive ? (
            <>
              <Pressable
                onPress={() => adjustZoom(0.55)}
                accessibilityLabel="Zoom in map"
                style={({ pressed }) => [styles.controlBtn, pressed && styles.pressed]}
              >
                <Ionicons name="add" size={18} color={COLORS.textInk} />
              </Pressable>
              <Pressable
                onPress={() => adjustZoom(1.8)}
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
  errorOverlay: {
    flex: 1,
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
