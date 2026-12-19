import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ScreenContainer } from '@/components';
import { VEHICLE_CATALOG } from '@/constants/rideCatalog';
import { COLORS, FONT_FAMILIES } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import { useBookingState } from '@/hooks/BookingContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import type { RootStackParamList } from '@/types';
import { evaluateRidePassCoverage } from '@/utils/distancePass';

type Props = NativeStackScreenProps<RootStackParamList, 'RideBookingDetail'>;

function splitAddressTitle(address: string): { title: string; detail: string } {
  const parts = address.split(',');
  const title = parts[0]?.trim() || address;
  const detail = parts.slice(1).join(',').trim() || address;
  return { title, detail };
}

/**
 * Ride Booking Detail screen pixel-aligned with Figma `bike` (`1465:448`).
 */
export function RideBookingDetailScreen({ navigation, route }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const {
    vehicleId,
    pickupAddress,
    dropAddress,
    routeDistanceKm: paramDistanceKm,
    routeDurationMinutes: paramDurationMinutes,
  } = route.params;
  const { promoApplied, pickupLocation, dropLocation, routeMetrics } =
    useBookingState();
  const routeDistanceKm = routeMetrics?.distanceKm ?? paramDistanceKm;
  const routeDurationMinutes =
    routeMetrics?.durationMinutes ?? paramDurationMinutes;
  const { activePasses, activeDistancePass, getEligibleDistancePassForVehicle } =
    useAppState();

  const vehicle =
    VEHICLE_CATALOG.find((item) => item.id === vehicleId) ?? VEHICLE_CATALOG[0];
  const activeRoutePass = activePasses.find((item) => item.passType !== 'distance');
  const eligibleDistancePass = getEligibleDistancePassForVehicle(vehicle.id);

  const discountInr = promoApplied ? 20 : 0;
  const baseFareInr = Math.max(0, vehicle.fareInr - discountInr);
  const passCoverage = evaluateRidePassCoverage(eligibleDistancePass, {
    vehicleId: vehicle.id,
    baseFareInr,
    rideDistanceKm: routeDistanceKm,
  });
  const finalFareInr =
    passCoverage?.coveredByDistancePass &&
    typeof passCoverage.uncoveredFareInr === 'number'
      ? passCoverage.uncoveredFareInr
      : baseFareInr;
  const originalDisplayFare = vehicle.fareInr + 20;

  const pickupParts = pickupLocation
    ? { title: pickupLocation.locationName, detail: pickupLocation.address }
    : splitAddressTitle(pickupAddress);
  const dropParts = dropLocation
    ? { title: dropLocation.locationName, detail: dropLocation.address }
    : splitAddressTitle(dropAddress);

  const navigateToPayment = () =>
    navigation.navigate('RidePaymentSelection', {
      vehicleId: vehicle.id,
      fareInr: finalFareInr,
      pickupAddress,
      dropAddress,
      routeDistanceKm,
      routeDurationMinutes,
      passCoverage: passCoverage ?? undefined,
    });

  return (
    <ScreenContainer backgroundColor="#FFFFFF" edges={['top', 'bottom']}>
      <ScrollView
        style={styles.scrollBody}
        contentContainerStyle={[
          styles.content,
          { paddingHorizontal: horizontalPadding },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Top Vehicle Header + Close Button matching Figma 1465:448 */}
        <View style={styles.headerRow}>
          <View style={styles.vehicleTitleGroup}>
            <View style={styles.vehicleThumbWrap}>
              <Image
                source={vehicle.image}
                style={styles.vehicleImg}
                resizeMode="contain"
              />
            </View>
            <Text style={styles.vehicleName}>{vehicle.name}</Text>
          </View>

          <Pressable
            onPress={() => navigation.goBack()}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Close ride details"
            style={({ pressed }) => [styles.closeBtn, pressed && styles.pressed]}
          >
            <Ionicons name="close" size={18} color="#1A1C1C" />
          </Pressable>
        </View>

        {/* Location Details matching Figma 1465:448 */}
        <View style={styles.locationSection}>
          <Text style={styles.sectionHeading}>
            {routeDistanceKm
              ? `Location Details · ${routeDistanceKm} km${routeDurationMinutes ? ` (${routeDurationMinutes} min)` : ''}`
              : 'Location Details'}
          </Text>

          <View style={styles.timelineWrap}>
            <View style={styles.stopRow}>
              <View style={styles.timelineTrackCol}>
                <View style={[styles.dotOuter, styles.dotOuterGreen]}>
                  <View style={[styles.dotInner, styles.dotGreen]} />
                </View>
                <View style={styles.dashedConnector} />
              </View>
              <View style={styles.stopTextCol}>
                <Text style={styles.stopTitle} numberOfLines={1}>
                  {pickupParts.title}
                </Text>
                <Text style={styles.stopDetail} numberOfLines={2}>
                  {pickupParts.detail}
                </Text>
              </View>
            </View>

            <View style={styles.stopRow}>
              <View style={styles.timelineTrackCol}>
                <View style={[styles.dotOuter, styles.dotOuterRed]}>
                  <View style={[styles.dotInner, styles.dotRed]} />
                </View>
              </View>
              <View style={styles.stopTextCol}>
                <Text style={styles.stopTitle} numberOfLines={1}>
                  {dropParts.title}
                </Text>
                <Text style={styles.stopDetail} numberOfLines={2}>
                  {dropParts.detail}
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* Total Fare Card matching Figma 1465:448 #F3F3F3 */}
        <View style={styles.fareCard}>
          <View style={styles.fareHeaderRow}>
            <Text style={styles.fareTitle}>Total Fare</Text>
            <View style={styles.fareRightGroup}>
              {promoApplied ? (
                <Text style={styles.strikeFare}>{`₹${originalDisplayFare}`}</Text>
              ) : null}
              <Text style={styles.finalFare}>{`₹${finalFareInr}`}</Text>
            </View>
          </View>

          {promoApplied ? (
            <View style={styles.promoBlock}>
              <View style={styles.promoRow}>
                <Ionicons name="pricetag-outline" size={14} color="#0D9488" />
                <Text style={styles.promoText}>
                  {`${vehicle.name.toUpperCase()}50 applied!`}
                </Text>
              </View>
              <Text style={styles.promoSubText}>
                {`₹${finalFareInr} fare after your ${vehicle.name}50 benefit`}
              </Text>
            </View>
          ) : null}

          <View style={styles.fareDivider} />

          <View style={styles.paymentRow}>
            <View style={styles.payingLeft}>
              <Ionicons
                name={passCoverage?.coveredByDistancePass ? 'speedometer-outline' : 'cash-outline'}
                size={18}
                color="#16A34A"
              />
              <Text style={styles.payingViaText}>
                {passCoverage?.coveredByDistancePass
                  ? `Covered by Distance Pass (${passCoverage.passName})`
                  : 'Paying via cash'}
              </Text>
            </View>
            <Pressable onPress={navigateToPayment} hitSlop={8}>
              <Text style={styles.changeText}>Change</Text>
            </Pressable>
          </View>
        </View>

        {/* Distance Pass or Active Route Pass Card */}
        {eligibleDistancePass && passCoverage ? (
          <View style={styles.passCard}>
            <View style={styles.passHeaderRow}>
              <Text style={styles.passTitle}>{eligibleDistancePass.passName}</Text>
              <Ionicons
                name="speedometer"
                size={18}
                color={COLORS.brandYellow}
              />
            </View>

            <View style={styles.passStatusRow}>
              <View style={styles.goldDot} />
              <Text style={styles.passStatusText}>
                {passCoverage.coverageStatus === 'partially_covered'
                  ? 'Active · Partially Covered by Distance Pass'
                  : 'Active · Covered by Distance Pass'}
              </Text>
            </View>

            <Text style={styles.passBodyText}>
              {`${vehicle.name} ride auto-covered (${eligibleDistancePass.remainingKm} KM remaining of ${eligibleDistancePass.totalKm} KM). Kilometers are deducted only when the ride completes.`}
            </Text>

            <Pressable
              onPress={() => navigation.navigate('PassUsage')}
              hitSlop={6}
              style={({ pressed }) => [styles.passLinkBtn, pressed && styles.pressed]}
            >
              <Text style={styles.passLinkText}>View Pass Details</Text>
              <Ionicons
                name="arrow-forward"
                size={14}
                color={COLORS.brandYellow}
              />
            </Pressable>
          </View>
        ) : activeDistancePass?.status === 'EXHAUSTED' ? (
          <View style={styles.passCard}>
            <Text style={styles.passTitle}>Distance Pass Exhausted</Text>
            <Text style={styles.passBodyText}>
              Your Distance Pass has been fully used. Normal payment applies to this ride.
            </Text>
          </View>
        ) : (
          <View style={styles.passCard}>
            <View style={styles.passHeaderRow}>
              <Text style={styles.passTitle}>Ultra Weekly Pass</Text>
              <Ionicons
                name="star-outline"
                size={18}
                color={COLORS.brandYellow}
              />
            </View>

            <View style={styles.passStatusRow}>
              <View style={styles.goldDot} />
              <Text style={styles.passStatusText}>
                {activeRoutePass
                  ? 'Active · Route Pass Preview'
                  : 'No Distance Pass active'}
              </Text>
            </View>

            <Text style={styles.passBodyText}>
              {activeRoutePass
                ? `${vehicle.name} ride eligible\nYour route pass has ${activeRoutePass.ridesRemaining} rides remaining.`
                : `${vehicle.name} ride\nPurchase a Distance Pass in Passes tab for automatic KM coverage.`}
            </Text>

            <Pressable
              onPress={() => navigation.navigate('PassUsage')}
              hitSlop={6}
              style={({ pressed }) => [styles.passLinkBtn, pressed && styles.pressed]}
            >
              <Text style={styles.passLinkText}>View Pass Details</Text>
              <Ionicons
                name="arrow-forward"
                size={14}
                color={COLORS.brandYellow}
              />
            </Pressable>
          </View>
        )}
      </ScrollView>

      {/* Bottom Sticky Actions matching Figma 1465:448 */}
      <View style={[styles.footer, { paddingHorizontal: horizontalPadding }]}>
        <Pressable
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          style={({ pressed }) => [styles.cancelBtn, pressed && styles.pressed]}
        >
          <Text style={styles.cancelBtnText}>Cancel Ride</Text>
        </Pressable>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  scrollBody: {
    flex: 1,
  },
  content: {
    paddingTop: 18,
    paddingBottom: 24,
    gap: 20,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  vehicleTitleGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  vehicleThumbWrap: {
    width: 48,
    height: 44,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
  },
  vehicleImg: {
    width: '100%',
    height: '100%',
  },
  vehicleName: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.4,
    color: '#1A1C1C',
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#EFEFEF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.78,
  },
  locationSection: {
    gap: 14,
  },
  sectionHeading: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 18,
    color: '#1A1C1C',
  },
  timelineWrap: {
    gap: 2,
  },
  stopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  timelineTrackCol: {
    width: 18,
    alignItems: 'center',
  },
  dotOuter: {
    width: 14,
    height: 14,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  dotOuterGreen: {
    backgroundColor: '#DCFCE7',
  },
  dotOuterRed: {
    backgroundColor: '#FEE2E2',
  },
  dotInner: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  dotGreen: {
    backgroundColor: '#22C55E',
  },
  dotRed: {
    backgroundColor: '#EF4444',
  },
  dashedConnector: {
    width: 1,
    height: 36,
    borderLeftWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    marginVertical: 3,
  },
  stopTextCol: {
    flex: 1,
    paddingBottom: 10,
    gap: 2,
  },
  stopTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 15,
    color: '#1A1C1C',
  },
  stopDetail: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12.5,
    lineHeight: 17.5,
    color: '#5F5E5E',
  },
  fareCard: {
    backgroundColor: '#F3F3F3',
    borderRadius: 16,
    padding: 16,
    gap: 10,
  },
  fareHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  fareTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 15,
    color: '#1A1C1C',
  },
  fareRightGroup: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  strikeFare: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    color: '#9CA3AF',
    textDecorationLine: 'line-through',
  },
  finalFare: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 18,
    color: '#1A1C1C',
  },
  promoBlock: {
    gap: 4,
  },
  promoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  promoText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13,
    color: '#0D9488',
  },
  promoSubText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    color: '#5F5E5E',
  },
  fareDivider: {
    height: 1,
    backgroundColor: '#E2E2E2',
  },
  paymentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  payingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  payingViaText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 14,
    color: '#1A1C1C',
  },
  changeText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 14,
    color: '#2563EB',
  },
  passCard: {
    backgroundColor: '#F4F4F4',
    borderLeftWidth: 3,
    borderLeftColor: COLORS.brandYellow,
    borderRadius: 14,
    padding: 16,
    gap: 6,
  },
  passHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  passTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 15.5,
    color: '#1A1C1C',
  },
  passStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  goldDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.brandYellow,
  },
  passStatusText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12.5,
    color: '#1A1C1C',
  },
  passBodyText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12.5,
    lineHeight: 18,
    color: '#5F5E5E',
    marginTop: 2,
  },
  passLinkBtn: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
  },
  passLinkText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12.5,
    color: COLORS.brandYellow,
  },
  footer: {
    backgroundColor: '#FFFFFF',
    paddingTop: 10,
    paddingBottom: 18,
  },
  cancelBtn: {
    height: 48,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#BA1A1A',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 15,
    color: '#BA1A1A',
  },
});
