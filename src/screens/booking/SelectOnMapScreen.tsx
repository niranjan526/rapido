import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import {
  ImageBackground,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton, SelectableChip } from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useBookingState } from '@/hooks/BookingContext';
import { SHADOWS } from '@/styles/shadows';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'SelectOnMap'>;

const MAP_PINS = [
  {
    id: 'pin-1',
    label: 'Desella St',
    title: '13-16-22/1',
    fullAddress:
      '13-16-22/1, Desella St, Radhakrishna Nagar, Aphb Colony, Srikakulam, Andhra Pradesh 532001',
  },
  {
    id: 'pin-2',
    label: 'RTC Complex',
    title: 'RTC Complex',
    fullAddress:
      'RTC Complex Area, Shanti Nagar Colony, Balaga, Srikakulam, Andhra Pradesh',
  },
  {
    id: 'pin-3',
    label: '7 Road Jct',
    title: '7 Road Junction',
    fullAddress: '7 Road Junction, GT Road, Srikakulam, Andhra Pradesh 532001',
  },
] as const;

const MAP_BG = require('../../../assets/images/dashboard-map.png');

/**
 * Interactive pin-on-map selector matching Figma `Select on map` (`920:263`).
 */
export function SelectOnMapScreen({ navigation, route }: Props) {
  const { field } = route.params;
  const { setPickupAddress, setDropAddress } = useBookingState();
  const [selectedPinIndex, setSelectedPinIndex] = useState(0);

  const selectedPin = MAP_PINS[selectedPinIndex];
  const isPickup = field === 'pickup';

  const handleConfirm = () => {
    if (isPickup) {
      setPickupAddress(selectedPin.fullAddress);
    } else {
      setDropAddress(selectedPin.fullAddress);
    }
    navigation.goBack();
  };

  return (
    <View style={styles.root}>
      <ImageBackground
        source={MAP_BG}
        style={styles.mapCanvas}
        imageStyle={styles.fullSizeImage}
        resizeMode="cover"
      >
        <SafeAreaView style={styles.topOverlay} edges={['top']}>
          <Pressable
            onPress={() => navigation.goBack()}
            accessibilityLabel="Go back"
            style={styles.backBtn}
          >
            <Ionicons name="arrow-back" size={20} color={COLORS.textInk} />
          </Pressable>
        </SafeAreaView>

        <View style={styles.centerPin}>
          <View
            style={[
              styles.pinBadge,
              {
                backgroundColor: isPickup
                  ? COLORS.successGreen
                  : COLORS.brandYellow,
              },
            ]}
          >
            <Ionicons
              name="location"
              size={24}
              color={isPickup ? COLORS.white : COLORS.textInk}
            />
          </View>
          <View style={styles.pinShadowDot} />
        </View>

        <View style={styles.pinPresetBar}>
          {MAP_PINS.map((pin, idx) => (
            <SelectableChip
              key={pin.id}
              label={pin.label}
              selected={selectedPinIndex === idx}
              onPress={() => setSelectedPinIndex(idx)}
            />
          ))}
        </View>
      </ImageBackground>

      <SafeAreaView style={styles.sheet} edges={['bottom']}>
        <View style={styles.handleWrap}>
          <View style={styles.handle} />
        </View>

        <View style={styles.sheetHeader}>
          <Text style={styles.sheetTitle}>
            {isPickup ? 'Select Pickup Location' : 'Select Drop Location'}
          </Text>
          <Pressable
            onPress={() =>
              setSelectedPinIndex((prev) => (prev + 1) % MAP_PINS.length)
            }
            style={styles.changeChip}
          >
            <Text style={styles.changeText}>Change</Text>
          </Pressable>
        </View>

        <View style={styles.addressCard}>
          <View style={styles.markerBox}>
            <View
              style={[
                styles.markerSquare,
                {
                  borderColor: isPickup
                    ? COLORS.successGreen
                    : COLORS.brandYellow,
                },
              ]}
            />
          </View>
          <View style={styles.addressTextWrap}>
            <Text style={styles.addressTitle}>{selectedPin.title}</Text>
            <Text style={styles.addressBody}>{selectedPin.fullAddress}</Text>
          </View>
        </View>

        <PrimaryButton
          label={isPickup ? 'Select Pickup' : 'Select Drop'}
          onPress={handleConfirm}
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
  mapCanvas: {
    flex: 1,
    width: '100%',
    height: '100%',
    justifyContent: 'space-between',
    paddingBottom: SPACING.xxl,
  },
  fullSizeImage: {
    width: '100%',
    height: '100%',
  },
  topOverlay: {
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.sm,
  },
  backBtn: {
    width: 48,
    height: 48,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOWS.card,
  },
  centerPin: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinBadge: {
    width: 44,
    height: 44,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOWS.card,
  },
  pinShadowDot: {
    width: 10,
    height: 4,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(0,0,0,0.28)',
    marginTop: 4,
  },
  pinPresetBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.lg,
  },
  sheet: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: RADII.sheet,
    borderTopRightRadius: RADII.sheet,
    marginTop: -20,
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.lg,
    gap: SPACING.lg,
    ...SHADOWS.sheet,
  },
  handleWrap: {
    alignItems: 'center',
    paddingVertical: SPACING.xs,
  },
  handle: {
    width: 48,
    height: 6,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.borderInput,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sheetTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 19,
    color: COLORS.textPrimary,
  },
  changeChip: {
    paddingHorizontal: SPACING.md,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.creamTag,
  },
  changeText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13,
    color: COLORS.brandGoldText,
  },
  addressCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.md,
    backgroundColor: COLORS.canvasLight,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.md,
    padding: SPACING.lg,
  },
  markerBox: {
    width: 40,
    height: 40,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markerSquare: {
    width: 14,
    height: 14,
    borderRadius: RADII.pill,
    borderWidth: 3.5,
  },
  addressTextWrap: {
    flex: 1,
    gap: 2,
  },
  addressTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 16,
    color: COLORS.textPrimary,
  },
  addressBody: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textMuted,
  },
  confirmBtn: {
    minHeight: 54,
  },
});
