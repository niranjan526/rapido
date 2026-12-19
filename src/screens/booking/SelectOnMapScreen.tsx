import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { GoogleMapView, PrimaryButton } from '@/components';
import { hasGoogleMapsApiKey } from '@/config/api';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useBookingState } from '@/hooks/BookingContext';
import {
  geocodeAddress,
  getCurrentUserCoordinates,
  getPlaceDetails,
  INITIAL_MAP_VIEWPORT,
  type LatLngPoint,
  type PlaceSuggestion,
  reverseGeocodeCoordinates,
  searchPlacesAutocomplete,
} from '@/services/googleMapsService';
import { SHADOWS } from '@/styles/shadows';
import type { RootStackParamList, SelectedLocationData } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'SelectOnMap'>;

export function SelectOnMapScreen({ navigation, route }: Props) {
  const {
    field,
    initialAddress,
    initialLatitude,
    initialLongitude,
    initialPlaceId,
    initialTitle,
  } = route.params;
  const { pickupLocation, dropLocation, setSelectedLocation } = useBookingState();
  const isPickup = field === 'pickup';
  const existingForField = isPickup ? pickupLocation : dropLocation;

  const initialCoords: LatLngPoint =
    typeof initialLatitude === 'number' && typeof initialLongitude === 'number'
      ? { latitude: initialLatitude, longitude: initialLongitude }
      : existingForField
        ? {
            latitude: existingForField.latitude,
            longitude: existingForField.longitude,
          }
        : INITIAL_MAP_VIEWPORT;

  const [mapCenter, setMapCenter] = useState<LatLngPoint>(initialCoords);
  const [selectedLoc, setSelectedLoc] = useState<SelectedLocationData | null>(() => {
    if (
      typeof initialLatitude === 'number' &&
      typeof initialLongitude === 'number' &&
      initialAddress
    ) {
      return {
        placeId: initialPlaceId,
        locationName:
          initialTitle || initialAddress.split(',')[0]?.trim() || 'Selected Location',
        address: initialAddress,
        latitude: initialLatitude,
        longitude: initialLongitude,
        locationType: field,
      };
    }
    return existingForField ?? null;
  });

  const [searchQuery, setSearchQuery] = useState(
    initialAddress || existingForField?.address || ''
  );
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchEmpty, setSearchEmpty] = useState(false);
  const [resolvingPin, setResolvingPin] = useState(false);
  const [locatingUser, setLocatingUser] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  const skipNextAutocompleteRef = useRef(Boolean(searchQuery));
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const apiKeyReady = hasGoogleMapsApiKey();

  // If we were launched with an initial text address (e.g. from PassConfig) but no coords yet, geocode it once.
  useEffect(() => {
    if (!apiKeyReady || selectedLoc || !initialAddress?.trim()) {
      return;
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      setResolvingPin(true);
      void geocodeAddress(initialAddress.trim(), field)
        .then((resolved) => {
          if (cancelled || !resolved) return;
          setSelectedLoc(resolved);
          setMapCenter({ latitude: resolved.latitude, longitude: resolved.longitude });
          skipNextAutocompleteRef.current = true;
          setSearchQuery(resolved.address);
        })
        .catch(() => {
          // User can still search or move the map pin manually.
        })
        .finally(() => {
          if (!cancelled) setResolvingPin(false);
        });
    }, 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [apiKeyReady, field, initialAddress, selectedLoc]);

  const handleSearchTextChange = (text: string) => {
    setSearchQuery(text);
    setShowSuggestions(true);
    if (statusError) setStatusError(null);

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    const trimmed = text.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setSearchEmpty(false);
      setSearchLoading(false);
      return;
    }

    if (!apiKeyReady) {
      setSuggestions([]);
      setSearchEmpty(false);
      setSearchLoading(false);
      setStatusError(
        'Google Maps API key is not configured. Set EXPO_PUBLIC_GOOGLE_MAPS_API_KEY in .env to enable live location search.'
      );
      return;
    }

    setSearchLoading(true);
    setSearchEmpty(false);

    debounceTimerRef.current = setTimeout(() => {
      void searchPlacesAutocomplete(trimmed, mapCenter)
        .then((results) => {
          setSuggestions(results);
          setShowSuggestions(true);
          setSearchEmpty(results.length === 0);
        })
        .catch((error) => {
          setSuggestions([]);
          setSearchEmpty(false);
          setStatusError(
            error instanceof Error
              ? error.message
              : 'Location search failed. Check your internet connection.'
          );
        })
        .finally(() => {
          setSearchLoading(false);
        });
    }, 300);
  };

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  const handleSelectSuggestion = async (item: PlaceSuggestion) => {
    Keyboard.dismiss();
    setShowSuggestions(false);
    setStatusError(null);
    setResolvingPin(true);
    try {
      const details = await getPlaceDetails(item.placeId, field);
      setSelectedLoc(details);
      setMapCenter({ latitude: details.latitude, longitude: details.longitude });
      skipNextAutocompleteRef.current = true;
      setSearchQuery(details.address);
    } catch (error) {
      setStatusError(
        error instanceof Error
          ? error.message
          : 'Could not load details for the selected location.'
      );
    } finally {
      setResolvingPin(false);
    }
  };

  const handleMapSelectCoordinates = async (coords: LatLngPoint) => {
    setShowSuggestions(false);
    setMapCenter(coords);
    setStatusError(null);
    setResolvingPin(true);
    try {
      const resolved = await reverseGeocodeCoordinates(
        coords.latitude,
        coords.longitude,
        field
      );
      setSelectedLoc(resolved);
      skipNextAutocompleteRef.current = true;
      setSearchQuery(resolved.address);
    } catch (error) {
      setSelectedLoc({
        locationName: 'Selected Pin',
        address: `${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`,
        latitude: coords.latitude,
        longitude: coords.longitude,
        locationType: field,
      });
      setStatusError(
        error instanceof Error
          ? error.message
          : 'Reverse geocoding failed for this map pin.'
      );
    } finally {
      setResolvingPin(false);
    }
  };

  const handleUseCurrentLocation = async () => {
    Keyboard.dismiss();
    setShowSuggestions(false);
    setStatusError(null);
    setLocatingUser(true);
    try {
      const coords = await getCurrentUserCoordinates();
      setMapCenter(coords);
      if (apiKeyReady) {
        const resolved = await reverseGeocodeCoordinates(
          coords.latitude,
          coords.longitude,
          field
        );
        setSelectedLoc(resolved);
        skipNextAutocompleteRef.current = true;
        setSearchQuery(resolved.address);
      } else {
        setSelectedLoc({
          locationName: 'Current Location',
          address: `GPS (${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)})`,
          latitude: coords.latitude,
          longitude: coords.longitude,
          locationType: field,
        });
      }
    } catch (error) {
      setStatusError(
        error instanceof Error
          ? error.message
          : 'Unable to fetch your current location.'
      );
    } finally {
      setLocatingUser(false);
    }
  };

  const handleConfirm = () => {
    if (!selectedLoc) {
      setStatusError(
        `Search and select a ${isPickup ? 'pickup' : 'drop'} location or place a pin on the map first.`
      );
      return;
    }
    setSelectedLocation(selectedLoc);
    navigation.goBack();
  };

  return (
    <View style={styles.root}>
      {/* Interactive Google Map Canvas */}
      <View style={styles.mapContainer}>
        <GoogleMapView
          center={mapCenter}
          zoom={15}
          selectedMarker={
            selectedLoc
              ? {
                  latitude: selectedLoc.latitude,
                  longitude: selectedLoc.longitude,
                  title: selectedLoc.locationName,
                  variant: field,
                }
              : null
          }
          interactive
          showControls
          onSelectCoordinates={(coords) => void handleMapSelectCoordinates(coords)}
          onRequestCurrentLocation={() => void handleUseCurrentLocation()}
          currentLocationLoading={locatingUser}
        />

        {/* Top Search Bar Overlay Inside Mobile Frame */}
        <SafeAreaView style={styles.topOverlay} edges={['top']} pointerEvents="box-none">
          <View style={styles.searchBarRow}>
            <Pressable
              onPress={() => navigation.goBack()}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
            >
              <Ionicons name="arrow-back" size={20} color={COLORS.textInk} />
            </Pressable>

            <View style={styles.searchInputWrap}>
              <Ionicons name="search" size={16} color={COLORS.textSecondary} />
              <TextInput
                value={searchQuery}
                onChangeText={handleSearchTextChange}
                onFocus={() => {
                  if (suggestions.length > 0) setShowSuggestions(true);
                }}
                placeholder={
                  isPickup
                    ? 'Search pickup area, street, or PIN'
                    : 'Search drop place, landmark, or PIN'
                }
                placeholderTextColor={COLORS.textPlaceholder}
                returnKeyType="search"
                style={styles.searchInput}
              />
              {searchLoading ? (
                <ActivityIndicator size="small" color={COLORS.brandGoldText} />
              ) : searchQuery.length > 0 ? (
                <Pressable
                  onPress={() => {
                    setSearchQuery('');
                    setSuggestions([]);
                    setSearchEmpty(false);
                    setShowSuggestions(false);
                  }}
                  hitSlop={8}
                  accessibilityLabel="Clear search"
                >
                  <Ionicons name="close-circle" size={18} color={COLORS.textMuted} />
                </Pressable>
              ) : null}
            </View>
          </View>

          {/* Autocomplete Dropdown */}
          {showSuggestions && (suggestions.length > 0 || searchEmpty) ? (
            <View style={styles.suggestionsCard}>
              {searchEmpty ? (
                <View style={styles.emptySuggestionRow}>
                  <Ionicons name="search-outline" size={18} color={COLORS.textMuted} />
                  <Text style={styles.emptySuggestionText}>
                    No locations found. Try a nearby landmark, street, area, or PIN code.
                  </Text>
                </View>
              ) : (
                <ScrollView
                  keyboardShouldPersistTaps="handled"
                  style={styles.suggestionsScroll}
                  nestedScrollEnabled
                >
                  {suggestions.map((item, idx) => (
                    <Pressable
                      key={item.placeId}
                      onPress={() => void handleSelectSuggestion(item)}
                      style={({ pressed }) => [
                        styles.suggestionRow,
                        idx < suggestions.length - 1 && styles.suggestionDivider,
                        pressed && styles.pressed,
                      ]}
                    >
                      <View style={styles.suggestionIconWrap}>
                        <Ionicons
                          name="location-outline"
                          size={16}
                          color={COLORS.textInk}
                        />
                      </View>
                      <View style={styles.suggestionTextCol}>
                        <Text style={styles.suggestionPrimary} numberOfLines={1}>
                          {item.primaryText}
                        </Text>
                        {item.secondaryText ? (
                          <Text style={styles.suggestionSecondary} numberOfLines={2}>
                            {item.secondaryText}
                          </Text>
                        ) : null}
                      </View>
                    </Pressable>
                  ))}
                </ScrollView>
              )}
            </View>
          ) : null}

          {statusError ? (
            <View style={styles.errorBanner}>
              <Ionicons name="alert-circle" size={16} color="#991B1B" />
              <Text style={styles.errorBannerText}>{statusError}</Text>
            </View>
          ) : null}
        </SafeAreaView>
      </View>

      {/* Bottom Selected Address Confirmation Sheet */}
      <SafeAreaView style={styles.sheet} edges={['bottom']}>
        <View style={styles.handleWrap}>
          <View style={styles.handle} />
        </View>

        <View style={styles.sheetHeader}>
          <View>
            <Text style={styles.sheetEyebrow}>
              {isPickup ? 'PICKUP LOCATION' : 'DROP LOCATION'}
            </Text>
            <Text style={styles.sheetTitle}>
              {isPickup ? 'Confirm Pickup Pin' : 'Confirm Drop Pin'}
            </Text>
          </View>

          <Pressable
            onPress={() => void handleUseCurrentLocation()}
            disabled={locatingUser}
            style={({ pressed }) => [styles.currentLocChip, pressed && styles.pressed]}
          >
            {locatingUser ? (
              <ActivityIndicator size="small" color={COLORS.textInk} />
            ) : (
              <Ionicons name="locate-outline" size={14} color={COLORS.textInk} />
            )}
            <Text style={styles.currentLocText}>Current</Text>
          </Pressable>
        </View>

        <View style={styles.addressCard}>
          <View style={styles.markerBox}>
            <View
              style={[
                styles.markerDot,
                {
                  backgroundColor: isPickup
                    ? COLORS.successGreen
                    : COLORS.brandYellow,
                },
              ]}
            />
          </View>
          <View style={styles.addressTextWrap}>
            {resolvingPin ? (
              <View style={styles.resolvingRow}>
                <ActivityIndicator size="small" color={COLORS.brandGoldText} />
                <Text style={styles.addressTitle}>Resolving location...</Text>
              </View>
            ) : selectedLoc ? (
              <>
                <Text style={styles.addressTitle} numberOfLines={1}>
                  {selectedLoc.locationName}
                </Text>
                <Text style={styles.addressBody} numberOfLines={2}>
                  {selectedLoc.address}
                </Text>
                <Text style={styles.coordsCaption}>
                  {`${selectedLoc.latitude.toFixed(5)}, ${selectedLoc.longitude.toFixed(5)} · Tap map or drag pin to adjust`}
                </Text>
              </>
            ) : (
              <>
                <Text style={styles.addressTitle}>No location selected yet</Text>
                <Text style={styles.addressBody}>
                  Search above, tap the map to place a pin, or use Current Location.
                </Text>
              </>
            )}
          </View>
        </View>

        <PrimaryButton
          label={isPickup ? 'Confirm Pickup Location' : 'Confirm Drop Location'}
          onPress={handleConfirm}
          disabled={!selectedLoc || resolvingPin}
          style={styles.confirmBtn}
        />
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.white,
  },
  mapContainer: {
    flex: 1,
    position: 'relative',
  },
  topOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.sm,
    gap: SPACING.xs,
  },
  searchBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    ...SHADOWS.card,
  },
  searchInputWrap: {
    flex: 1,
    height: 44,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    gap: SPACING.xs,
    ...SHADOWS.card,
  },
  searchInput: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13.5,
    color: COLORS.textPrimary,
    paddingVertical: 0,
  },
  suggestionsCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    maxHeight: 220,
    overflow: 'hidden',
    ...SHADOWS.sheet,
  },
  suggestionsScroll: {
    maxHeight: 220,
  },
  suggestionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  suggestionDivider: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  suggestionIconWrap: {
    width: 30,
    height: 30,
    borderRadius: RADII.pill,
    backgroundColor: '#FFF9C4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  suggestionTextCol: {
    flex: 1,
    gap: 1,
  },
  suggestionPrimary: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13.5,
    color: COLORS.textPrimary,
  },
  suggestionSecondary: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    color: COLORS.textMuted,
  },
  emptySuggestionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    padding: SPACING.md,
  },
  emptySuggestionText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  errorBannerText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 11.5,
    color: '#991B1B',
  },
  sheet: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: RADII.sheet,
    borderTopRightRadius: RADII.sheet,
    marginTop: -14,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.xs,
    paddingBottom: SPACING.md,
    gap: SPACING.md,
    ...SHADOWS.sheet,
  },
  handleWrap: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  handle: {
    width: 44,
    height: 5,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.borderInput,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  sheetEyebrow: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 10.5,
    letterSpacing: 0.7,
    color: COLORS.textSecondary,
  },
  sheetTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 17,
    color: COLORS.textPrimary,
  },
  currentLocChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: SPACING.md,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    backgroundColor: '#FFF9C4',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  currentLocText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12,
    color: COLORS.textInk,
  },
  addressCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.md,
    padding: SPACING.md,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    backgroundColor: COLORS.surfaceSubtle,
  },
  markerBox: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  markerDot: {
    width: 14,
    height: 14,
    borderRadius: RADII.pill,
    borderWidth: 2,
    borderColor: COLORS.textInk,
  },
  addressTextWrap: {
    flex: 1,
    gap: 2,
  },
  resolvingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  addressTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 14.5,
    color: COLORS.textPrimary,
  },
  addressBody: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12.5,
    lineHeight: 17,
    color: COLORS.textSecondary,
  },
  coordsCaption: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 10.5,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  confirmBtn: {
    marginTop: 2,
  },
  pressed: {
    opacity: 0.78,
  },
});
