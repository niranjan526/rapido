import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import {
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
  SelectableChip,
  TextField,
} from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useBookingState } from '@/hooks/BookingContext';
import type { GeoLocation, RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'SavedPlaces'>;

const PLACE_TYPES = ['Home', 'Work', 'Other'] as const;

/**
 * Saved Places management and Add New Place form matching Figma `saved places` (`1504:5`).
 */
export function SavedPlacesScreen({ navigation, route }: Props) {
  const { savedPlaces, addSavedPlace, setDropAddress } = useBookingState();
  const [placeName, setPlaceName] = useState('');
  const [locationQuery, setLocationQuery] = useState('');
  const [fullAddress, setFullAddress] = useState('');
  const [placeType, setPlaceType] =
    useState<NonNullable<GeoLocation['label']>>('Home');
  const [error, setError] = useState<string | null>(null);

  const handleSave = () => {
    if (!placeName.trim()) {
      setError('Place name is required (e.g. Home, Office, College).');
      return;
    }
    const resolvedAddress = fullAddress.trim() || locationQuery.trim();
    if (!resolvedAddress) {
      setError('Please enter a location or complete address.');
      return;
    }

    addSavedPlace({
      title: placeName.trim(),
      address: resolvedAddress,
      label: placeType,
    });

    setPlaceName('');
    setLocationQuery('');
    setFullAddress('');
    setError(null);

    if (route.params?.onSelectMode) {
      setDropAddress(resolvedAddress);
      navigation.goBack();
    }
  };

  return (
    <ScreenContainer scrollable keyboardAvoiding backgroundColor={COLORS.canvasLight}>
      <AppHeader
        variant="back"
        title="Add New Place"
        onBackPress={() => navigation.goBack()}
      />

      <View style={styles.content}>
        <Text style={styles.subtext}>
          Save frequent destinations for faster one-tap ride bookings.
        </Text>

        {savedPlaces.length > 0 ? (
          <View style={styles.savedBlock}>
            <Text style={styles.sectionLabel}>YOUR SAVED PLACES</Text>
            <SectionCard padded={false}>
              {savedPlaces.map((place, idx) => (
                <Pressable
                  key={place.id}
                  onPress={() => {
                    if (route.params?.onSelectMode) {
                      setDropAddress(place.address);
                      navigation.goBack();
                    }
                  }}
                  style={[
                    styles.savedRow,
                    idx < savedPlaces.length - 1 && styles.rowBorder,
                  ]}
                >
                  <View style={styles.savedIcon}>
                    <Ionicons
                      name={
                        place.label === 'Home'
                          ? 'home-outline'
                          : place.label === 'Work'
                          ? 'briefcase-outline'
                          : 'bookmark-outline'
                      }
                      size={18}
                      color={COLORS.brandGoldText}
                    />
                  </View>
                  <View style={styles.savedInfo}>
                    <Text style={styles.savedTitle}>{place.title}</Text>
                    <Text style={styles.savedAddress} numberOfLines={1}>
                      {place.address}
                    </Text>
                  </View>
                </Pressable>
              ))}
            </SectionCard>
          </View>
        ) : null}

        <SectionCard style={styles.formCard}>
          <TextField
            label="Place Name"
            value={placeName}
            onChangeText={(text) => {
              setPlaceName(text);
              if (error) setError(null);
            }}
            placeholder="e.g. Home, Office, College"
          />

          <View style={styles.fieldGap}>
            <TextField
              label="Location"
              value={locationQuery}
              onChangeText={(text) => {
                setLocationQuery(text);
                if (error) setError(null);
              }}
              placeholder="Enter or search location"
              leftIconName="location-outline"
            />
            <Pressable
              onPress={() =>
                navigation.navigate('SelectOnMap', { field: 'drop' })
              }
              style={styles.mapShortcut}
            >
              <Ionicons
                name="map-outline"
                size={16}
                color={COLORS.brandGoldText}
              />
              <Text style={styles.mapShortcutText}>Choose on map</Text>
            </Pressable>
          </View>

          <View style={styles.fieldGap}>
            <Text style={styles.label}>Address</Text>
            <TextInput
              value={fullAddress}
              onChangeText={(text) => {
                setFullAddress(text);
                if (error) setError(null);
              }}
              placeholder="Enter complete address"
              placeholderTextColor={COLORS.textPlaceholder}
              multiline
              numberOfLines={3}
              textAlignVertical="top"
              style={styles.textarea}
            />
          </View>

          <View style={styles.fieldGap}>
            <Text style={styles.label}>Place Type</Text>
            <View style={styles.chipsRow}>
              {PLACE_TYPES.map((type) => (
                <SelectableChip
                  key={type}
                  label={type}
                  selected={placeType === type}
                  onPress={() => setPlaceType(type)}
                />
              ))}
            </View>
          </View>

          {error ? <Text style={styles.errorText}>{error}</Text> : null}
        </SectionCard>

        <View style={styles.actions}>
          <PrimaryButton label="Save Place" onPress={handleSave} />
          <PrimaryButton
            label="Cancel"
            variant="secondary"
            onPress={() => navigation.goBack()}
          />
        </View>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.xxxl,
    gap: SPACING.xl,
  },
  subtext: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  savedBlock: {
    gap: SPACING.sm,
  },
  sectionLabel: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 12,
    letterSpacing: 0.6,
    color: COLORS.textSecondary,
  },
  savedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    padding: SPACING.lg,
  },
  rowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  savedIcon: {
    width: 36,
    height: 36,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.creamIconBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  savedInfo: {
    flex: 1,
    gap: 2,
  },
  savedTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
  savedAddress: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13,
    color: COLORS.textMuted,
  },
  formCard: {
    gap: SPACING.lg,
  },
  fieldGap: {
    gap: 6,
  },
  label: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  mapShortcut: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: 4,
  },
  mapShortcutText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 13,
    color: COLORS.brandGoldText,
  },
  textarea: {
    minHeight: 88,
    backgroundColor: COLORS.canvasLight,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
  chipsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    paddingTop: 2,
  },
  errorText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: COLORS.dangerRed,
  },
  actions: {
    gap: SPACING.md,
  },
});
