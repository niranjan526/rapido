import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  AppHeader,
  PrimaryButton,
  ScreenContainer,
  SectionCard,
} from '@/components';
import { hasGoogleMapsApiKey } from '@/config/api';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useBookingState } from '@/hooks/BookingContext';
import {
  geocodeAddress,
  getCurrentUserCoordinates,
  getPlaceDetails,
  type PlaceSuggestion,
  reverseGeocodeCoordinates,
  searchPlacesAutocomplete,
} from '@/services/googleMapsService';
import type { GeoLocation, RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'LocationSearch'>;

/**
 * Pickup / Stop / Drop planner powered by Google Places Autocomplete & Map Selection.
 */
export function LocationSearchScreen({ navigation, route }: Props) {
  const {
    pickupAddress,
    dropAddress,
    pickupLocation,
    dropLocation,
    routeMetrics,
    routeLoading,
    stops,
    savedPlaces,
    setPickupAddress,
    setDropAddress,
    setSelectedLocation,
    setStops,
  } = useBookingState();

  const [activeField, setActiveField] = useState<'pickup' | 'drop' | number>(
    route.params?.focusField ?? 'drop'
  );
  const [riderMode, setRiderMode] = useState<'For me' | 'Someone else'>('For me');
  const [error, setError] = useState<string | null>(null);

  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchEmpty, setSearchEmpty] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [resolvingSelection, setResolvingSelection] = useState(false);
  const [locatingCurrent, setLocatingCurrent] = useState(false);

  const skipSearchRef = useRef(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const apiKeyReady = hasGoogleMapsApiKey();

  const triggerAutocomplete = (rawQuery: string) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (skipSearchRef.current) {
      skipSearchRef.current = false;
      return;
    }

    const trimmed = rawQuery.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setSearchEmpty(false);
      setSearchError(null);
      setSearchLoading(false);
      return;
    }

    if (!apiKeyReady) {
      setSuggestions([]);
      setSearchEmpty(false);
      setSearchError(
        'Google Places search requires EXPO_PUBLIC_GOOGLE_MAPS_API_KEY in .env.'
      );
      setSearchLoading(false);
      return;
    }

    setSearchLoading(true);
    setSearchEmpty(false);
    setSearchError(null);

    const bias = pickupLocation
      ? { latitude: pickupLocation.latitude, longitude: pickupLocation.longitude }
      : undefined;

    debounceRef.current = setTimeout(() => {
      void searchPlacesAutocomplete(trimmed, bias)
        .then((results) => {
          setSuggestions(results);
          setSearchEmpty(results.length === 0);
        })
        .catch((err) => {
          setSuggestions([]);
          setSearchEmpty(false);
          setSearchError(
            err instanceof Error
              ? err.message
              : 'Location search failed. Check your connection.'
          );
        })
        .finally(() => {
          setSearchLoading(false);
        });
    }, 300);
  };

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const handleAddStop = () => {
    if (stops.length >= 2) return;
    const nextStops = [...stops, ''];
    setStops(nextStops);
    setActiveField(nextStops.length - 1);
  };

  const handleRemoveStop = (index: number) => {
    setStops(stops.filter((_, i) => i !== index));
    setActiveField('drop');
  };

  const handleUpdateStop = (index: number, value: string) => {
    setStops(stops.map((item, i) => (i === index ? value : item)));
  };

  const handleSelectPlaceSuggestion = async (item: PlaceSuggestion) => {
    Keyboard.dismiss();
    setError(null);
    setSearchError(null);
    setSuggestions([]);
    skipSearchRef.current = true;

    if (typeof activeField === 'number') {
      handleUpdateStop(activeField, item.description);
      setActiveField('drop');
      return;
    }

    const targetType = activeField === 'pickup' ? 'pickup' : 'drop';
    setResolvingSelection(true);
    try {
      const details = await getPlaceDetails(item.placeId, targetType);
      setSelectedLocation(details);
      if (targetType === 'pickup' && !dropAddress.trim()) {
        setActiveField('drop');
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to fetch coordinates for selected place.'
      );
    } finally {
      setResolvingSelection(false);
    }
  };

  const handleSelectSavedPlace = async (place: GeoLocation) => {
    Keyboard.dismiss();
    setError(null);
    skipSearchRef.current = true;
    setSuggestions([]);

    if (typeof activeField === 'number') {
      handleUpdateStop(activeField, place.address);
      setActiveField('drop');
      return;
    }

    const targetType = activeField === 'pickup' ? 'pickup' : 'drop';
    if (
      typeof place.latitude === 'number' &&
      typeof place.longitude === 'number'
    ) {
      setSelectedLocation({
        placeId: place.placeId,
        locationName: place.title,
        address: place.address,
        latitude: place.latitude,
        longitude: place.longitude,
        locationType: targetType,
      });
      if (targetType === 'pickup' && !dropAddress.trim()) {
        setActiveField('drop');
      }
      return;
    }

    if (apiKeyReady) {
      setResolvingSelection(true);
      try {
        const resolved = await geocodeAddress(place.address, targetType);
        if (resolved) {
          setSelectedLocation(resolved);
          if (targetType === 'pickup' && !dropAddress.trim()) {
            setActiveField('drop');
          }
          return;
        }
      } catch {
        // Fall through to address string update below.
      } finally {
        setResolvingSelection(false);
      }
    }

    if (targetType === 'pickup') {
      setPickupAddress(place.address);
      setActiveField('drop');
    } else {
      setDropAddress(place.address);
    }
  };

  const handleUseCurrentLocation = async () => {
    Keyboard.dismiss();
    setError(null);
    setSearchError(null);
    setLocatingCurrent(true);
    const targetType: 'pickup' | 'drop' =
      activeField === 'drop' ? 'drop' : 'pickup';

    try {
      const coords = await getCurrentUserCoordinates();
      if (apiKeyReady) {
        const resolved = await reverseGeocodeCoordinates(
          coords.latitude,
          coords.longitude,
          targetType
        );
        skipSearchRef.current = true;
        setSelectedLocation(resolved);
      } else {
        skipSearchRef.current = true;
        setSelectedLocation({
          locationName: 'Current Location',
          address: `Current GPS (${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)})`,
          latitude: coords.latitude,
          longitude: coords.longitude,
          locationType: targetType,
        });
      }
      if (targetType === 'pickup' && !dropAddress.trim()) {
        setActiveField('drop');
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to detect your location.'
      );
    } finally {
      setLocatingCurrent(false);
    }
  };

  const handleContinue = async () => {
    if (!pickupAddress.trim()) {
      setError('Please enter or select a pickup location.');
      return;
    }
    if (!dropAddress.trim()) {
      setError('Please enter or select a drop location.');
      return;
    }
    if (pickupAddress.trim().toLowerCase() === dropAddress.trim().toLowerCase()) {
      setError('Pickup and drop locations must be different.');
      return;
    }

    setError(null);

    if (apiKeyReady && (!pickupLocation || !dropLocation)) {
      setResolvingSelection(true);
      try {
        if (!pickupLocation) {
          const resolvedPickup = await geocodeAddress(
            pickupAddress.trim(),
            'pickup'
          );
          if (resolvedPickup) setSelectedLocation(resolvedPickup);
        }
        if (!dropLocation) {
          const resolvedDrop = await geocodeAddress(dropAddress.trim(), 'drop');
          if (resolvedDrop) setSelectedLocation(resolvedDrop);
        }
      } catch {
        // Proceed cleanly even if geocoding wasn't possible without interrupting flow.
      } finally {
        setResolvingSelection(false);
      }
    }

    navigation.navigate('VehicleSelection', {
      pickupAddress: pickupAddress.trim(),
      dropAddress: dropAddress.trim(),
      stops: stops.map((s) => s.trim()).filter(Boolean),
      routeDistanceKm: routeMetrics?.distanceKm,
      routeDurationMinutes: routeMetrics?.durationMinutes,
    });
  };

  const openMapForField = (field: 'pickup' | 'drop') => {
    const loc = field === 'pickup' ? pickupLocation : dropLocation;
    navigation.navigate('SelectOnMap', {
      field,
      initialAddress: field === 'pickup' ? pickupAddress : dropAddress,
      initialLatitude: loc?.latitude,
      initialLongitude: loc?.longitude,
      initialPlaceId: loc?.placeId,
      initialTitle: loc?.locationName,
      returnTo: 'LocationSearch',
    });
  };

  return (
    <ScreenContainer scrollable keyboardAvoiding backgroundColor={COLORS.canvasLight}>
      <AppHeader
        variant="back"
        title={activeField === 'pickup' ? 'Pickup' : 'Drop'}
        onBackPress={() => navigation.goBack()}
        rightElement={
          <Pressable
            onPress={() =>
              setRiderMode((prev) =>
                prev === 'For me' ? 'Someone else' : 'For me'
              )
            }
            style={styles.forMePill}
          >
            <Text style={styles.forMeText}>{riderMode}</Text>
            <Ionicons name="chevron-down" size={14} color={COLORS.textPrimary} />
          </Pressable>
        }
      />

      <View style={styles.content}>
        <SectionCard style={styles.inputCard}>
          <View style={styles.routeRow}>
            <View style={styles.markersColumn}>
              <View style={styles.pickupDot} />
              <View style={styles.dashedConnector} />
              {stops.map((_, idx) => (
                <React.Fragment key={idx}>
                  <View style={styles.stopDiamond} />
                  <View style={styles.dashedConnector} />
                </React.Fragment>
              ))}
              <View style={styles.dropDot} />
            </View>

            <View style={styles.fieldsColumn}>
              <View style={styles.fieldLine}>
                <TextInput
                  value={pickupAddress}
                  onChangeText={(text) => {
                    setPickupAddress(text);
                    if (error) setError(null);
                    triggerAutocomplete(text);
                  }}
                  onFocus={() => setActiveField('pickup')}
                  placeholder="Search pickup location"
                  placeholderTextColor={COLORS.textPlaceholder}
                  style={styles.textInput}
                  autoFocus={activeField === 'pickup'}
                />
                {pickupAddress.length > 0 ? (
                  <Pressable
                    onPress={() => {
                      setPickupAddress('');
                      setActiveField('pickup');
                    }}
                    hitSlop={8}
                    accessibilityLabel="Clear pickup location"
                  >
                    <Ionicons name="close-circle" size={17} color={COLORS.textMuted} />
                  </Pressable>
                ) : null}
              </View>

              {stops.map((stopValue, idx) => (
                <View key={idx} style={styles.fieldLine}>
                  <TextInput
                    value={stopValue}
                    onChangeText={(text) => handleUpdateStop(idx, text)}
                    onFocus={() => setActiveField(idx)}
                    placeholder={`Stop ${idx + 1}`}
                    placeholderTextColor={COLORS.textPlaceholder}
                    style={styles.textInput}
                  />
                  <Pressable
                    onPress={() => handleRemoveStop(idx)}
                    hitSlop={8}
                    accessibilityLabel={`Remove stop ${idx + 1}`}
                  >
                    <Ionicons name="close" size={18} color={COLORS.textMuted} />
                  </Pressable>
                </View>
              ))}

              <View style={[styles.fieldLine, styles.dropFieldLine]}>
                <TextInput
                  value={dropAddress}
                  onChangeText={(text) => {
                    setDropAddress(text);
                    if (error) setError(null);
                    triggerAutocomplete(text);
                  }}
                  onFocus={() => setActiveField('drop')}
                  placeholder="Search drop location"
                  placeholderTextColor={COLORS.textPlaceholder}
                  style={styles.textInput}
                  autoFocus={activeField === 'drop'}
                />
                {dropAddress.length > 0 ? (
                  <Pressable
                    onPress={() => {
                      setDropAddress('');
                      setActiveField('drop');
                    }}
                    hitSlop={8}
                    accessibilityLabel="Clear drop location"
                  >
                    <Ionicons name="close-circle" size={17} color={COLORS.textMuted} />
                  </Pressable>
                ) : null}
              </View>
            </View>
          </View>
        </SectionCard>

        {error ? <Text style={styles.errorText}>{error}</Text> : null}

        {/* Quick Action Pills */}
        <View style={styles.pillsRow}>
          <Pressable
            onPress={() =>
              openMapForField(activeField === 'pickup' ? 'pickup' : 'drop')
            }
            style={({ pressed }) => [styles.actionPill, pressed && styles.pressed]}
          >
            <Ionicons name="map-outline" size={16} color={COLORS.textPrimary} />
            <Text style={styles.actionPillText}>Select on map</Text>
          </Pressable>

          <Pressable
            onPress={() => void handleUseCurrentLocation()}
            disabled={locatingCurrent}
            style={({ pressed }) => [styles.actionPill, pressed && styles.pressed]}
          >
            {locatingCurrent ? (
              <ActivityIndicator size="small" color={COLORS.textPrimary} />
            ) : (
              <Ionicons name="locate-outline" size={16} color={COLORS.textPrimary} />
            )}
            <Text style={styles.actionPillText}>Current</Text>
          </Pressable>

          {stops.length < 2 ? (
            <Pressable
              onPress={handleAddStop}
              style={({ pressed }) => [styles.actionPill, pressed && styles.pressed]}
            >
              <Ionicons name="add" size={16} color={COLORS.textPrimary} />
              <Text style={styles.actionPillText}>Add stop</Text>
            </Pressable>
          ) : null}
        </View>

        {/* Live Route Estimate Strip when both coordinates are available */}
        {routeLoading ? (
          <View style={styles.routeMetricPill}>
            <ActivityIndicator size="small" color={COLORS.brandGoldText} />
            <Text style={styles.routeMetricText}>
              Calculating distance and duration...
            </Text>
          </View>
        ) : routeMetrics ? (
          <View style={styles.routeMetricPill}>
            <Ionicons name="navigate-outline" size={15} color={COLORS.brandGoldText} />
            <Text style={styles.routeMetricText}>
              {`Estimated route: ${routeMetrics.distanceText} · ${routeMetrics.durationText}`}
            </Text>
          </View>
        ) : null}

        {/* Live Google Places Autocomplete Results */}
        {searchLoading || searchError || searchEmpty || suggestions.length > 0 ? (
          <View style={styles.liveSection}>
            <View style={styles.suggestionsHeader}>
              <Text style={styles.suggestionsTitle}>Google Maps Suggestions</Text>
              {searchLoading ? (
                <ActivityIndicator size="small" color={COLORS.brandGoldText} />
              ) : null}
            </View>

            <SectionCard padded={false}>
              {searchError ? (
                <View style={styles.infoRow}>
                  <Ionicons name="alert-circle-outline" size={18} color="#991B1B" />
                  <Text style={styles.searchErrorText}>{searchError}</Text>
                </View>
              ) : searchEmpty ? (
                <View style={styles.infoRow}>
                  <Ionicons name="search-outline" size={18} color={COLORS.textMuted} />
                  <Text style={styles.searchEmptyText}>
                    No matching places found. Try tapping Select on map instead.
                  </Text>
                </View>
              ) : (
                suggestions.map((item, idx) => (
                  <Pressable
                    key={item.placeId}
                    onPress={() => void handleSelectPlaceSuggestion(item)}
                    style={({ pressed }) => [
                      styles.suggestionRow,
                      idx < suggestions.length - 1 && styles.suggestionBorder,
                      pressed && styles.pressed,
                    ]}
                  >
                    <View style={styles.googleIcon}>
                      <Ionicons
                        name="location-outline"
                        size={18}
                        color={COLORS.textInk}
                      />
                    </View>
                    <View style={styles.suggestionTextWrap}>
                      <Text style={styles.suggestionTitle} numberOfLines={1}>
                        {item.primaryText}
                      </Text>
                      {item.secondaryText ? (
                        <Text style={styles.suggestionSub} numberOfLines={1}>
                          {item.secondaryText}
                        </Text>
                      ) : null}
                    </View>
                  </Pressable>
                ))
              )}
            </SectionCard>
          </View>
        ) : null}

        {/* User Saved Places */}
        <View style={styles.suggestionsHeader}>
          <Text style={styles.suggestionsTitle}>Saved Places</Text>
          <Pressable
            onPress={() => navigation.navigate('SavedPlaces', { onSelectMode: true })}
            hitSlop={8}
          >
            <Text style={styles.manageLink}>+ Add New</Text>
          </Pressable>
        </View>

        <SectionCard padded={false}>
          {savedPlaces.length === 0 ? (
            <View style={styles.infoRow}>
              <Text style={styles.searchEmptyText}>
                No saved places yet. Tap + Add New to save frequent stops.
              </Text>
            </View>
          ) : (
            savedPlaces.map((item, idx) => (
              <Pressable
                key={item.id}
                onPress={() => void handleSelectSavedPlace(item)}
                style={({ pressed }) => [
                  styles.suggestionRow,
                  idx < savedPlaces.length - 1 && styles.suggestionBorder,
                  pressed && styles.pressed,
                ]}
              >
                <View style={styles.suggestionIcon}>
                  <Ionicons
                    name="bookmark-outline"
                    size={18}
                    color={COLORS.textSecondary}
                  />
                </View>
                <View style={styles.suggestionTextWrap}>
                  <Text style={styles.suggestionTitle}>{item.title}</Text>
                  <Text style={styles.suggestionSub} numberOfLines={1}>
                    {item.address}
                  </Text>
                </View>
              </Pressable>
            ))
          )}
        </SectionCard>
      </View>

      <View style={styles.footer}>
        <PrimaryButton
          label={resolvingSelection ? 'Resolving Location...' : 'Continue'}
          onPress={() => void handleContinue()}
          disabled={resolvingSelection}
        />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  forMePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.md,
    paddingVertical: 5,
  },
  forMeText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 12,
    color: COLORS.textPrimary,
  },
  content: {
    flex: 1,
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.sm,
    gap: SPACING.md,
  },
  inputCard: {
    padding: SPACING.lg,
  },
  routeRow: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  markersColumn: {
    width: 20,
    alignItems: 'center',
    paddingVertical: 14,
  },
  pickupDot: {
    width: 12,
    height: 12,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.successGreen,
  },
  stopDiamond: {
    width: 10,
    height: 10,
    backgroundColor: COLORS.textInk,
    transform: [{ rotate: '45deg' }],
  },
  dropDot: {
    width: 12,
    height: 12,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.brandYellow,
  },
  dashedConnector: {
    width: 2,
    flex: 1,
    minHeight: 24,
    backgroundColor: COLORS.borderDashed,
    marginVertical: 4,
  },
  fieldsColumn: {
    flex: 1,
    gap: SPACING.sm,
  },
  fieldLine: {
    minHeight: 44,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.xs,
  },
  dropFieldLine: {
    borderBottomWidth: 0,
  },
  textInput: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14.5,
    color: COLORS.textPrimary,
    paddingVertical: SPACING.xs,
  },
  errorText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: COLORS.dangerRed,
    marginTop: -4,
  },
  pillsRow: {
    flexDirection: 'row',
    gap: SPACING.xs,
  },
  actionPill: {
    flex: 1,
    height: 42,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: SPACING.xs,
  },
  actionPillText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 12.5,
    color: COLORS.textPrimary,
  },
  routeMetricPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  routeMetricText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12,
    color: COLORS.textPrimary,
  },
  liveSection: {
    gap: SPACING.xs,
  },
  suggestionsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  suggestionsTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13.5,
    color: COLORS.textSecondary,
  },
  manageLink: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13,
    color: COLORS.brandGoldText,
  },
  suggestionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    padding: SPACING.md,
  },
  suggestionBorder: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  googleIcon: {
    width: 34,
    height: 34,
    borderRadius: RADII.pill,
    backgroundColor: '#FFF9C4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  suggestionIcon: {
    width: 34,
    height: 34,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surfaceChip,
    alignItems: 'center',
    justifyContent: 'center',
  },
  suggestionTextWrap: {
    flex: 1,
    gap: 1,
  },
  suggestionTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  suggestionSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: COLORS.textMuted,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    padding: SPACING.md,
  },
  searchErrorText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: '#991B1B',
  },
  searchEmptyText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  footer: {
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.lg,
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
  },
  pressed: {
    opacity: 0.78,
  },
});
