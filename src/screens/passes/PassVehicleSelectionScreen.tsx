import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import {
  Image,
  type ImageSourcePropType,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { FigmaIcon, ScreenContainer } from '@/components';
import { PASS_PLANS_CATALOG } from '@/constants/appCatalog';
import { VEHICLE_IMAGES } from '@/constants/rideCatalog';
import { COLORS, FONT_FAMILIES } from '@/constants/theme';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import type { PassTier, RootStackParamList, VehicleId } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'PassVehicleSelection'>;

const PASS_VEHICLES: { id: VehicleId; name: string }[] = [
  { id: 'bike', name: 'Bike' },
  { id: 'bike_lite', name: 'Bike Lite' },
  { id: 'auto', name: 'Auto' },
  { id: 'car', name: 'Car' },
  { id: 'maxi_cab', name: 'Maxi Cab' },
  { id: 'travels_van', name: 'Travels Van' },
];

const BENEFIT_PILLS: {
  title: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { title: 'No surge\npricing', icon: 'pricetag-outline' },
  { title: 'Priority\nmatching', icon: 'shield-checkmark-outline' },
  { title: 'Great value\nsavings', icon: 'sparkles-outline' },
  { title: 'Instant\nbooking', icon: 'flash-outline' },
];

function getVehicleImage(id: VehicleId): ImageSourcePropType {
  return VEHICLE_IMAGES[id] ?? VEHICLE_IMAGES.maxi_cab;
}

/**
 * Pass duration & vehicle selector pixel-aligned with Figma Prototype `Choose a pass` (`2262-1035`).
 */
export function PassVehicleSelectionScreen({ navigation, route }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const {
    tier: initialTier,
    passType = 'route',
    ridePref = 'self',
    kmLimit = 50,
    rideCount = 1,
  } = route.params;

  const [selectedTier, setSelectedTier] = useState<PassTier>(initialTier);
  const [selectedVehicleId, setSelectedVehicleId] = useState<VehicleId>('bike');
  const [bannerVisible, setBannerVisible] = useState(true);

  const selectedPlan =
    PASS_PLANS_CATALOG.find(
      (p) => p.tier === selectedTier && p.vehicleId === selectedVehicleId
    ) ??
    PASS_PLANS_CATALOG.find((p) => p.tier === selectedTier) ??
    PASS_PLANS_CATALOG[0];

  const tierLabel =
    selectedTier.charAt(0).toUpperCase() + selectedTier.slice(1);
  const ridesCount = selectedPlan.maxRides ?? (selectedTier === 'daily' ? 20 : 14);
  const validityLabel =
    selectedTier === 'daily'
      ? 'Valid for 24 hours'
      : selectedTier === 'weekly'
        ? 'Valid for 7 days'
        : 'Valid for 30 days';

  const handleContinue = () => {
    if (ridePref === 'shared') {
      navigation.navigate('PassPayment', {
        planId: selectedPlan.id,
        amountInr: selectedPlan.priceInr,
        passType,
        kmLimit,
        tier: selectedTier,
        vehicleId: selectedVehicleId,
      });
      return;
    }

    navigation.navigate('PassDetails', {
      tier: selectedTier,
      vehicleId: selectedVehicleId,
      planId: selectedPlan.id,
      passType,
      ridePref,
      kmLimit,
    });
  };

  return (
    <ScreenContainer backgroundColor="#FFFFFF" edges={['top', 'bottom']}>
      {/* Cream Top Bar */}
      <View style={[styles.topBar, { paddingHorizontal: horizontalPadding }]}>
        <Pressable
          onPress={() => navigation.goBack()}
          hitSlop={8}
          accessibilityRole="button"
          style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
        >
          <Ionicons name="arrow-back" size={20} color="#755B00" />
        </Pressable>
        <Text style={styles.brandHeader}>Ultra Rapido</Text>
        <Pressable
          onPress={() => navigation.navigate('Notifications')}
          hitSlop={8}
          style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
        >
          <FigmaIcon name="prof-bell" width={18} height={22} color="#755B00" />
        </Pressable>
      </View>

      <ScrollView
        style={styles.scrollBody}
        contentContainerStyle={[
          styles.content,
          { paddingHorizontal: horizontalPadding },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {bannerVisible ? (
          <View style={styles.infoBanner}>
            <Ionicons name="information-circle-outline" size={18} color="#2563EB" />
            <Text style={styles.infoBannerText}>
              {passType === 'distance'
                ? `Passes are valid upto ${kmLimit}km`
                : 'Passes are valid only for this route'}
            </Text>
            <Pressable onPress={() => setBannerVisible(false)} hitSlop={8}>
              <Ionicons name="close" size={16} color="#4B5563" />
            </Pressable>
          </View>
        ) : null}

        <View style={styles.headingBlock}>
          <Text style={styles.title}>Choose a pass</Text>
          <Text style={styles.subtitle}>
            Select a pass duration and vehicle type
          </Text>
        </View>

        {/* Daily | Weekly | Monthly Toggle matching Figma */}
        <View style={styles.toggleTrack}>
          {(['daily', 'weekly', 'monthly'] as const).map((tierKey) => {
            const active = selectedTier === tierKey;
            return (
              <Pressable
                key={tierKey}
                onPress={() => setSelectedTier(tierKey)}
                style={[styles.toggleTab, active && styles.toggleTabActive]}
              >
                <Text
                  style={[
                    styles.toggleText,
                    active && styles.toggleTextActive,
                  ]}
                >
                  {tierKey.charAt(0).toUpperCase() + tierKey.slice(1)}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Yellow Featured Pass Card */}
        <View style={styles.featuredPassCard}>
          <View style={styles.saveRibbon}>
            <Text style={styles.saveRibbonText}>Save up to ₹70</Text>
          </View>

          <View style={styles.passTopRow}>
            <View>
              <Text style={styles.passCardTitle}>{`${tierLabel} Pass`}</Text>
              <View style={styles.passSubRow}>
                <Text style={styles.passCardSub}>
                  {`${ridesCount} rides for a ${
                    selectedTier === 'daily'
                      ? 'day'
                      : selectedTier === 'weekly'
                        ? 'week'
                        : 'month'
                  }`}
                </Text>
                {rideCount === 2 ? (
                  <View style={styles.roundTripTag}>
                    <Text style={styles.roundTripTagText}>Round Trip</Text>
                  </View>
                ) : null}
              </View>
            </View>
            <Text style={styles.passPrice}>{`₹${selectedPlan.priceInr}`}</Text>
          </View>

          <View style={styles.passDivider} />

          <View style={styles.passMetaList}>
            <View style={styles.passMetaRow}>
              <Ionicons name="time-outline" size={14} color="#755B00" />
              <Text style={styles.passMetaText}>{validityLabel}</Text>
            </View>
            <View style={styles.passMetaRow}>
              <Ionicons name="car-outline" size={14} color="#755B00" />
              <Text style={styles.passMetaText}>All ride types</Text>
            </View>
          </View>
        </View>

        {/* Choose your vehicle Horizontal Strip */}
        <View style={styles.vehicleSection}>
          <Text style={styles.sectionHeading}>Choose your vehicle</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.vehicleScrollRow}
          >
            {PASS_VEHICLES.map((vehicle) => {
              const selected = selectedVehicleId === vehicle.id;
              return (
                <Pressable
                  key={vehicle.id}
                  onPress={() => setSelectedVehicleId(vehicle.id)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  style={({ pressed }) => [
                    styles.vehicleTile,
                    selected ? styles.vehicleTileActive : styles.vehicleTileIdle,
                    pressed && styles.pressed,
                  ]}
                >
                  <View
                    style={[
                      styles.tileRadio,
                      selected ? styles.tileRadioActive : styles.tileRadioIdle,
                    ]}
                  >
                    {selected ? (
                      <Ionicons name="checkmark" size={11} color="#1A1C1C" />
                    ) : null}
                  </View>

                  <Image
                    source={getVehicleImage(vehicle.id)}
                    style={styles.vehicleTileImg}
                    resizeMode="contain"
                  />
                  <Text style={styles.vehicleTileName} numberOfLines={1}>
                    {vehicle.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* Peach Eligibility Note */}
        <View style={styles.peachNotice}>
          <Ionicons name="information-circle-outline" size={16} color="#9A3412" />
          <Text style={styles.peachNoticeText}>
            {passType === 'distance'
              ? `This pass will be valid only for the selected vehicle types upto ${kmLimit}km.`
              : 'This pass will be valid only for the selected vehicle type on this route.'}
          </Text>
        </View>

        {/* Pass Benefits */}
        <View style={styles.benefitsSection}>
          <Text style={styles.sectionHeading}>Pass benefits</Text>
          <View style={styles.benefitsCard}>
            {BENEFIT_PILLS.map((benefit) => (
              <View key={benefit.title} style={styles.benefitItem}>
                <View style={styles.benefitCircle}>
                  <Ionicons name={benefit.icon} size={18} color="#16A34A" />
                </View>
                <Text style={styles.benefitTitle}>{benefit.title}</Text>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>

      {/* Sticky Footer matching Figma */}
      <View style={[styles.footer, { paddingHorizontal: horizontalPadding }]}>
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Total Amount</Text>
          <Text style={styles.totalAmount}>{`₹${selectedPlan.priceInr}`}</Text>
        </View>

        <Pressable
          onPress={handleContinue}
          accessibilityRole="button"
          style={({ pressed }) => [styles.yellowBtn, pressed && styles.pressed]}
        >
          <Text style={styles.yellowBtnText}>Continue to Payment</Text>
          <Ionicons name="arrow-forward" size={18} color="#1A1C1C" />
        </Pressable>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFBF5',
    paddingVertical: 12,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandHeader: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 17,
    color: '#755B00',
  },
  pressed: { opacity: 0.82 },
  scrollBody: { flex: 1 },
  content: {
    paddingTop: 12,
    paddingBottom: 24,
    gap: 14,
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  infoBannerText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 12.5,
    color: '#1E3A8A',
  },
  headingBlock: {
    gap: 2,
  },
  title: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 21,
    color: '#1A1C1C',
  },
  subtitle: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12.5,
    color: '#5F5E5E',
  },
  toggleTrack: {
    flexDirection: 'row',
    backgroundColor: '#F3F4F6',
    borderRadius: 12,
    padding: 4,
    gap: 4,
  },
  toggleTab: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 9,
    alignItems: 'center',
  },
  toggleTabActive: {
    backgroundColor: COLORS.brandYellow,
  },
  toggleText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 13,
    color: '#5F5E5E',
  },
  toggleTextActive: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    color: '#1A1C1C',
  },
  featuredPassCard: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1.5,
    borderColor: COLORS.brandYellow,
    borderRadius: 16,
    padding: 16,
    paddingTop: 22,
    gap: 10,
    overflow: 'hidden',
  },
  saveRibbon: {
    position: 'absolute',
    top: 0,
    right: 0,
    backgroundColor: '#2E8B57',
    borderBottomLeftRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  saveRibbonText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 10.5,
    color: '#FFFFFF',
  },
  passTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  passCardTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 18,
    color: '#1A1C1C',
  },
  passSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  passCardSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12.5,
    color: '#4E4633',
  },
  roundTripTag: {
    backgroundColor: COLORS.brandYellow,
    borderRadius: 9999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  roundTripTagText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 10,
    color: '#1A1C1C',
  },
  passPrice: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 24,
    color: '#755B00',
    marginTop: 6,
  },
  passDivider: {
    height: 1,
    backgroundColor: '#F3EAD0',
  },
  passMetaList: {
    gap: 5,
  },
  passMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  passMetaText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: '#4E4633',
  },
  vehicleSection: {
    gap: 10,
  },
  sectionHeading: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 16,
    color: '#1A1C1C',
  },
  vehicleScrollRow: {
    gap: 10,
    paddingRight: 8,
  },
  vehicleTile: {
    width: 104,
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
  },
  vehicleTileActive: {
    borderWidth: 1.5,
    borderColor: COLORS.brandYellow,
    backgroundColor: '#FFFDF5',
  },
  vehicleTileIdle: {
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  tileRadio: {
    position: 'absolute',
    top: 7,
    right: 7,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileRadioActive: {
    backgroundColor: COLORS.brandYellow,
  },
  tileRadioIdle: {
    borderWidth: 1.2,
    borderColor: '#D1D5DB',
  },
  vehicleTileImg: {
    width: 56,
    height: 44,
    marginTop: 6,
  },
  vehicleTileName: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12,
    color: '#1A1C1C',
    textAlign: 'center',
  },
  peachNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#FFF7ED',
    borderWidth: 1,
    borderColor: '#FED7AA',
    borderRadius: 12,
    padding: 12,
  },
  peachNoticeText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 12,
    lineHeight: 17,
    color: '#9A3412',
  },
  benefitsSection: {
    gap: 8,
  },
  benefitsCard: {
    flexDirection: 'row',
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#EEEEEE',
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 8,
    justifyContent: 'space-between',
  },
  benefitItem: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  benefitCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  benefitTitle: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 10.5,
    lineHeight: 14,
    color: '#4B5563',
    textAlign: 'center',
  },
  footer: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#EEEEEE',
    paddingTop: 10,
    paddingBottom: 16,
    gap: 10,
  },
  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  totalLabel: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 13.5,
    color: '#4B5563',
  },
  totalAmount: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 20,
    color: '#1A1C1C',
  },
  yellowBtn: {
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.brandYellow,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  yellowBtnText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 15.5,
    color: '#1A1C1C',
  },
});
