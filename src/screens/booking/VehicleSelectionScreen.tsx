import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import {
  Image,
  ImageBackground,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { GoogleMapView, PrimaryButton } from '@/components';
import { hasGoogleMapsApiKey } from '@/config/api';
import { VEHICLE_CATALOG } from '@/constants/rideCatalog';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import { useBookingState } from '@/hooks/BookingContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { SHADOWS } from '@/styles/shadows';
import type { RootStackParamList, VehicleId } from '@/types';
import { evaluateRidePassCoverage } from '@/utils/distancePass';

type Props = NativeStackScreenProps<RootStackParamList, 'VehicleSelection'>;

const VEHICLE_MAP = require('../../../assets/images/vehicle-map.png');

/**
 * Vehicle selection screen matching Figma `vehicle selection` (`1162:2417`).
 */
export function VehicleSelectionScreen({ navigation, route }: Props) {
  const { isShortScreen, isTightHeight } = useResponsiveLayout();
  const {
    pickupAddress,
    dropAddress,
    preselectedVehicleId,
    routeDistanceKm: paramDistanceKm,
    routeDurationMinutes: paramDurationMinutes,
  } = route.params;
  const {
    promoApplied,
    setPromoApplied,
    pickupLocation,
    dropLocation,
    routeMetrics,
  } = useBookingState();
  const routeDistanceKm = routeMetrics?.distanceKm ?? paramDistanceKm;
  const routeDurationMinutes = routeMetrics?.durationMinutes ?? paramDurationMinutes;
  const { activeDistancePass, getEligibleDistancePassForVehicle } = useAppState();
  const [selectedId, setSelectedId] = useState<VehicleId>(
    preselectedVehicleId ?? 'auto'
  );

  const selectedVehicle =
    VEHICLE_CATALOG.find((v) => v.id === selectedId) ?? VEHICLE_CATALOG[2];

  const computeFare = (baseFare: number) =>
    promoApplied ? Math.max(0, baseFare - 20) : baseFare;

  const finalFare = computeFare(selectedVehicle.fareInr);
  const eligibleDistancePass = getEligibleDistancePassForVehicle(selectedId);
  const passCoverage = evaluateRidePassCoverage(eligibleDistancePass, {
    vehicleId: selectedId,
    baseFareInr: finalFare,
    rideDistanceKm: routeDistanceKm,
  });
  const isPassExhausted = activeDistancePass?.status === 'EXHAUSTED';
  const effectivePayableFare =
    passCoverage?.coveredByDistancePass &&
    typeof passCoverage.uncoveredFareInr === 'number'
      ? passCoverage.uncoveredFareInr
      : finalFare;

  const mapHeight = isTightHeight ? 150 : isShortScreen ? 175 : 220;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.root}>
        {/* Top Map Section */}
        {pickupLocation && dropLocation && hasGoogleMapsApiKey() ? (
          <View style={[styles.mapSection, { height: mapHeight }]}>
            <GoogleMapView
              center={{
                latitude: (pickupLocation.latitude + dropLocation.latitude) / 2,
                longitude: (pickupLocation.longitude + dropLocation.longitude) / 2,
              }}
              zoom={13}
              pickupMarker={{
                latitude: pickupLocation.latitude,
                longitude: pickupLocation.longitude,
              }}
              dropMarker={{
                latitude: dropLocation.latitude,
                longitude: dropLocation.longitude,
              }}
              routeCoordinates={routeMetrics?.polyline}
              interactive={false}
              showControls={false}
            />
            <View style={[styles.headerOverlay, styles.mapHeaderOverlay]}>
              <Pressable
                onPress={() => navigation.goBack()}
                hitSlop={8}
                accessibilityLabel="Go back"
                style={styles.backBtn}
              >
                <Ionicons name="arrow-back" size={22} color={COLORS.textInk} />
              </Pressable>
              <View style={styles.headerTextWrap}>
                <Text style={styles.headerTitle}>Book a Ride</Text>
                <Text style={styles.headerRoute} numberOfLines={1}>
                  {`${pickupAddress} → ${dropAddress}`}
                </Text>
              </View>
            </View>
          </View>
        ) : (
          <ImageBackground
            source={VEHICLE_MAP}
            style={[styles.mapSection, { height: mapHeight }]}
            imageStyle={styles.fullSizeImage}
            resizeMode="cover"
          >
            <View style={styles.headerOverlay}>
              <Pressable
                onPress={() => navigation.goBack()}
                hitSlop={8}
                accessibilityLabel="Go back"
                style={styles.backBtn}
              >
                <Ionicons name="arrow-back" size={22} color={COLORS.textInk} />
              </Pressable>
              <View style={styles.headerTextWrap}>
                <Text style={styles.headerTitle}>Book a Ride</Text>
                <Text style={styles.headerRoute} numberOfLines={1}>
                  {`${pickupAddress} → ${dropAddress}`}
                </Text>
              </View>
            </View>
          </ImageBackground>
        )}

        {/* Bottom Sheet Ride Options */}
        <View style={styles.sheet}>
          <View style={styles.handleWrap}>
            <View style={styles.handle} />
          </View>

          <ScrollView
            style={styles.listScroll}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          >
            {eligibleDistancePass && passCoverage ? (
              <View style={styles.distancePassCallout}>
                <View style={styles.distancePassIcon}>
                  <Ionicons name="speedometer" size={16} color={COLORS.textInk} />
                </View>
                <View style={styles.distancePassTextCol}>
                  <Text style={styles.distancePassTitle}>
                    Covered by Distance Pass
                  </Text>
                  <Text style={styles.distancePassSub}>
                    {`${eligibleDistancePass.passName} • ${eligibleDistancePass.remainingKm} KM remaining (Auto-applied)`}
                  </Text>
                </View>
              </View>
            ) : isPassExhausted ? (
              <View style={styles.exhaustedCallout}>
                <Ionicons name="alert-circle-outline" size={16} color="#991B1B" />
                <Text style={styles.exhaustedCalloutText}>
                  Your Distance Pass has been fully used. Standard fares apply.
                </Text>
              </View>
            ) : null}

            <Pressable
              onPress={() => setPromoApplied(!promoApplied)}
              style={styles.promoBanner}
            >
              <Text style={styles.promoText}>
                {promoApplied
                  ? 'FREERIDE applied — ₹20 off active ✓'
                  : 'Use code FREERIDE for ₹20 off'}
              </Text>
            </Pressable>

            <View style={styles.cardsStack}>
              {VEHICLE_CATALOG.map((item) => {
                const isSelected = item.id === selectedId;
                const displayFare = computeFare(item.fareInr);
                const strikeFare = promoApplied
                  ? item.fareInr
                  : item.originalFareInr;

                return (
                  <Pressable
                    key={item.id}
                    onPress={() => setSelectedId(item.id)}
                    style={[
                      styles.vehicleCard,
                      isSelected && styles.vehicleCardSelected,
                    ]}
                  >
                    <View style={styles.vehicleLeft}>
                      <View style={styles.thumbBox}>
                        <Image
                          source={item.image}
                          style={styles.thumbImage}
                          resizeMode="contain"
                        />
                      </View>
                      <View style={styles.vehicleMeta}>
                        <View style={styles.vehicleTitleRow}>
                          <Text style={styles.vehicleName}>{item.name}</Text>
                          <View style={styles.capacityRow}>
                            <Ionicons
                              name="person-outline"
                              size={12}
                              color={COLORS.textPlaceholder}
                            />
                            <Text style={styles.capacityText}>
                              {item.capacity}
                            </Text>
                          </View>
                        </View>
                        <Text style={styles.etaText}>
                          {`${item.etaMinutes} mins away • ${item.dropTimeLabel}`}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.fareColumn}>
                      {eligibleDistancePass && isSelected ? (
                        <Text style={styles.coveredFareTag}>PASS COVERED</Text>
                      ) : null}
                      <Text style={styles.fareText}>
                        {eligibleDistancePass && isSelected
                          ? `₹${effectivePayableFare}`
                          : `₹${displayFare}`}
                      </Text>
                      {strikeFare ? (
                        <Text style={styles.strikeFareText}>
                          {`₹${strikeFare}`}
                        </Text>
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>

          <View style={styles.footer}>
            <View style={styles.footerTopRow}>
              <Text style={styles.footerModeText}>
                {routeDistanceKm
                  ? `${selectedVehicle.name} · ${routeDistanceKm} km${routeDurationMinutes ? ` (${routeDurationMinutes}m)` : ''}`
                  : selectedVehicle.name}
              </Text>
              <Pressable
                onPress={() =>
                  navigation.navigate('RideBookingDetail', {
                    vehicleId: selectedVehicle.id,
                    pickupAddress,
                    dropAddress,
                    routeDistanceKm,
                    routeDurationMinutes,
                  })
                }
                hitSlop={8}
              >
                <Text style={styles.footerGoRide}>View Fare Details</Text>
              </Pressable>
            </View>

            <PrimaryButton
              label={
                passCoverage?.coveredByDistancePass
                  ? 'Book Ride • Covered by Distance Pass'
                  : 'Book Ride'
              }
              onPress={() =>
                navigation.navigate('RidePaymentSelection', {
                  vehicleId: selectedVehicle.id,
                  fareInr: effectivePayableFare,
                  pickupAddress,
                  dropAddress,
                  routeDistanceKm,
                  routeDurationMinutes,
                  passCoverage: passCoverage ?? undefined,
                })
              }
              style={styles.bookBtn}
              textStyle={styles.bookBtnText}
            />
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.white,
  },
  root: {
    flex: 1,
    backgroundColor: COLORS.white,
  },
  mapSection: {
    height: 220,
    backgroundColor: '#E5E7EB',
    position: 'relative',
  },
  mapHeaderOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  fullSizeImage: {
    width: '100%',
    height: '100%',
  },
  headerOverlay: {
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    gap: SPACING.md,
    ...SHADOWS.cardSoft,
  },
  backBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTextWrap: {
    flex: 1,
  },
  headerTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 20,
    lineHeight: 26,
    color: COLORS.textInk,
  },
  headerRoute: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: COLORS.textPlaceholder,
  },
  sheet: {
    flex: 1,
    marginTop: -24,
    backgroundColor: COLORS.white,
    borderTopLeftRadius: RADII.sheet,
    borderTopRightRadius: RADII.sheet,
    ...SHADOWS.sheet,
  },
  handleWrap: {
    alignItems: 'center',
    paddingTop: SPACING.md,
    paddingBottom: SPACING.sm,
  },
  handle: {
    width: 48,
    height: 6,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.borderInput,
  },
  listScroll: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.lg,
    gap: SPACING.lg,
  },
  distancePassCallout: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: '#FFFBEB',
    borderWidth: 1.5,
    borderColor: COLORS.brandYellow,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  distancePassIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  distancePassTextCol: {
    flex: 1,
    gap: 1,
  },
  distancePassTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 13,
    color: '#166534',
  },
  distancePassSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    color: COLORS.textSecondary,
  },
  exhaustedCallout: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  exhaustedCalloutText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 12,
    color: '#991B1B',
  },
  coveredFareTag: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 9.5,
    color: '#166534',
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
    marginBottom: 2,
  },
  promoBanner: {
    backgroundColor: COLORS.promoBgGreen,
    borderRadius: RADII.md,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.lg,
    alignItems: 'center',
  },
  promoText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 14,
    color: COLORS.promoTextGreen,
    textAlign: 'center',
  },
  cardsStack: {
    gap: SPACING.md,
  },
  vehicleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(243, 244, 246, 0.65)',
    borderWidth: 1.5,
    borderColor: COLORS.surfaceMuted,
    borderRadius: RADII.md,
    padding: 13,
  },
  vehicleCardSelected: {
    backgroundColor: COLORS.creamBanner,
    borderColor: COLORS.brandYellow,
  },
  vehicleLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.lg,
  },
  thumbBox: {
    width: 56,
    height: 56,
    borderRadius: RADII.sm,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
  },
  thumbImage: {
    width: 38,
    height: 38,
  },
  vehicleMeta: {
    flex: 1,
    gap: 2,
  },
  vehicleTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  vehicleName: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 16,
    lineHeight: 22,
    color: COLORS.textInk,
  },
  capacityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  capacityText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: COLORS.textPlaceholder,
  },
  etaText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: COLORS.textPlaceholder,
  },
  fareColumn: {
    alignItems: 'flex-end',
    marginLeft: SPACING.sm,
  },
  fareText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 18,
    lineHeight: 24,
    color: COLORS.textInk,
  },
  strikeFareText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: '#9CA3AF',
    textDecorationLine: 'line-through',
  },
  footer: {
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.lg,
    gap: SPACING.md,
  },
  footerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  footerModeText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 14,
    color: COLORS.textSecondary,
  },
  footerGoRide: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 18,
    color: COLORS.textInk,
  },
  bookBtn: {
    minHeight: 52,
  },
  bookBtnText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 17,
    color: COLORS.textInk,
  },
});
