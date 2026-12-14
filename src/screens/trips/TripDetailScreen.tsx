import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { FigmaIcon, RideOtpCard, ScreenContainer } from '@/components';
import { VEHICLE_IMAGES } from '@/constants/rideCatalog';
import { COLORS, FONT_FAMILIES } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import type { RootStackParamList, TripStatus } from '@/types';
import {
  formatScheduledDateTimeLabel,
  routePassDailyRideToTripRecord,
} from '@/utils/dailyOtp';

type Props = NativeStackScreenProps<RootStackParamList, 'TripDetail'>;

const STATUS_STYLE_MAP: Record<
  TripStatus,
  { label: string; bg: string; text: string }
> = {
  completed: { label: 'Completed', bg: '#DCFCE7', text: '#166534' },
  upcoming: { label: 'Upcoming', bg: '#FEF3C7', text: '#6F5600' },
  cancelled: { label: 'Cancelled', bg: '#FEE2E2', text: '#991B1B' },
  pending: { label: 'Pending', bg: '#F3F4F6', text: '#374151' },
};

/**
 * Ride Details screen matching Figma Prototype node `1516:107`.
 */
export function TripDetailScreen({ navigation, route }: Props) {
  const { tripId } = route.params;
  const {
    trips,
    routePassDailyRides,
    refreshRideOtp,
    refreshRoutePassRideOtp,
  } = useAppState();
  const [refreshingOtp, setRefreshingOtp] = useState(false);

  const matchedDailyRide = routePassDailyRides.find((r) => r.id === tripId);
  const trip =
    trips.find((t) => t.id === tripId) ??
    (matchedDailyRide ? routePassDailyRideToTripRecord(matchedDailyRide) : undefined) ??
    trips[0];
  const badge = STATUS_STYLE_MAP[trip.status];
  const passCoverage = trip.passCoverage;
  const isPassCovered = Boolean(
    passCoverage?.coveredByDistancePass || trip.coveredByDistancePass
  );
  const isRoutePassRide = trip.bookingType === 'route_pass';
  const isPartialCoverage = passCoverage?.coverageStatus === 'partially_covered';
  const scheduleDisplay = formatScheduledDateTimeLabel({
    scheduledDateIso: trip.scheduledDateIso,
    scheduledTimeLabel: trip.scheduledTimeLabel,
    journeySlot: trip.journeySlot,
  });
  const rideDistanceLabel =
    typeof passCoverage?.rideDistanceKm === 'number'
      ? `${passCoverage.rideDistanceKm} KM`
      : typeof trip.distanceKm === 'number'
        ? `${trip.distanceKm} KM`
        : 'Pending live calculation';

  useEffect(() => {
    if (trip.status !== 'upcoming' || trip.otpStatus === 'verified') {
      return;
    }
    let active = true;
    void (async () => {
      await Promise.resolve();
      if (!active) return;
      setRefreshingOtp(true);
      try {
        if (matchedDailyRide) {
          await refreshRoutePassRideOtp(trip.id);
        } else {
          await refreshRideOtp(trip.id);
        }
      } finally {
        if (active) setRefreshingOtp(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [
    matchedDailyRide,
    refreshRideOtp,
    refreshRoutePassRideOtp,
    trip.id,
    trip.otpStatus,
    trip.status,
  ]);

  const handleRefreshOtp = () => {
    setRefreshingOtp(true);
    const fetcher = matchedDailyRide
      ? refreshRoutePassRideOtp(trip.id)
      : refreshRideOtp(trip.id);
    void fetcher.finally(() => setRefreshingOtp(false));
  };

  return (
    <ScreenContainer scrollable backgroundColor="#F9F9F9" edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable
          onPress={() => navigation.goBack()}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}>
          <FigmaIcon name="rdet-back" width={16} height={16} />
        </Pressable>
        <Text style={styles.headerTitle}>Ride Details</Text>
        <View style={styles.headerRightSpacer} />
      </View>

      <View style={styles.main}>
        <View style={styles.statusSection}>
          <View style={[styles.statusPill, { backgroundColor: badge.bg }]}>
            <FigmaIcon name="rdet-check" width={13} height={13} />
            <Text style={[styles.statusText, { color: badge.text }]}>
              {badge.label}
            </Text>
          </View>
          <Text style={styles.dateText}>{scheduleDisplay ?? trip.dateLabel}</Text>
        </View>

        <RideOtpCard
          trip={trip}
          isRefreshing={refreshingOtp}
          onRefreshOtp={handleRefreshOtp}
        />

        <View style={styles.fareCard}>
          <View style={styles.fareTopRow}>
            <Text style={styles.fareLabel}>Total Fare</Text>
            <Text style={styles.fareValue}>{`₹${trip.fareInr}`}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.paymentMetaList}>
            <View style={styles.paymentRow}>
              <FigmaIcon name="rdet-verified" width={12} height={15} />
              <Text style={styles.paymentSuccessText}>
                {isPassCovered
                  ? isPartialCoverage
                    ? 'Partially Covered by Distance Pass'
                    : 'Covered by Distance Pass'
                  : 'Payment successful'}
              </Text>
            </View>
            <View style={styles.paymentRow}>
              <View style={styles.upiCircle}>
                <FigmaIcon name="rdet-upi" width={12} height={12} />
              </View>
              <Text style={styles.paymentMethodText}>
                {isPassCovered
                  ? passCoverage?.passName ?? 'Distance Pass'
                  : trip.paymentLabel ?? 'Paid via PhonePe'}
              </Text>
            </View>
          </View>
        </View>

        {/* Payment / Pass Coverage Details */}
        {isPassCovered && passCoverage ? (
          <View style={styles.passDetailsCard}>
            <View style={styles.passDetailsHeader}>
              <Text style={styles.passDetailsTitle}>Payment / Pass Details</Text>
              <View style={styles.passCoveredBadge}>
                <Ionicons name="checkmark-circle" size={12} color="#166534" />
                <Text style={styles.passCoveredBadgeText}>
                  {isPartialCoverage ? 'PARTIAL PASS COVERAGE' : 'PASS COVERED'}
                </Text>
              </View>
            </View>

            <View style={styles.passDetailRow}>
              <Text style={styles.passDetailKey}>Booking Type</Text>
              <Text style={styles.passDetailVal}>{passCoverage.bookingTypeLabel}</Text>
            </View>
            <View style={styles.passDetailRow}>
              <Text style={styles.passDetailKey}>Coverage Status</Text>
              <Text style={styles.passDetailValHighlight}>
                {isPartialCoverage
                  ? 'Partially Covered by Distance Pass'
                  : 'Covered by Distance Pass'}
              </Text>
            </View>
            <View style={styles.passDetailRow}>
              <Text style={styles.passDetailKey}>Distance Pass</Text>
              <Text style={styles.passDetailVal}>{passCoverage.passName}</Text>
            </View>
            <View style={styles.passDetailRow}>
              <Text style={styles.passDetailKey}>Ride Distance</Text>
              <Text style={styles.passDetailVal}>{rideDistanceLabel}</Text>
            </View>
            <View style={styles.passDetailRow}>
              <Text style={styles.passDetailKey}>Distance Deducted</Text>
              <Text style={styles.passDetailVal}>
                {trip.status === 'cancelled'
                  ? '0 KM (Cancelled — Not Deducted)'
                  : trip.status === 'upcoming'
                    ? '0 KM (Deducted upon ride completion)'
                    : `${passCoverage.deductedDistanceKm} KM`}
              </Text>
            </View>
            {isPartialCoverage &&
            typeof passCoverage.uncoveredDistanceKm === 'number' &&
            passCoverage.uncoveredDistanceKm > 0 ? (
              <View style={styles.passDetailRow}>
                <Text style={styles.passDetailKey}>Uncovered Distance</Text>
                <Text style={styles.passDetailValDanger}>
                  {`${passCoverage.uncoveredDistanceKm} KM`}
                </Text>
              </View>
            ) : null}
            {typeof passCoverage.remainingPassKmAfterRide === 'number' ? (
              <View style={styles.passDetailRow}>
                <Text style={styles.passDetailKey}>Remaining Pass Balance</Text>
                <Text style={styles.passDetailVal}>
                  {`${passCoverage.remainingPassKmAfterRide} KM`}
                </Text>
              </View>
            ) : null}
          </View>
        ) : isRoutePassRide ? (
          <View style={styles.passDetailsCard}>
            <View style={styles.passDetailsHeader}>
              <Text style={styles.passDetailsTitle}>Route Pass Daily Ride</Text>
              <View style={styles.passCoveredBadge}>
                <Ionicons name="checkmark-circle" size={12} color="#166534" />
                <Text style={styles.passCoveredBadgeText}>DAILY OTP SCOPED</Text>
              </View>
            </View>
            <View style={styles.passDetailRow}>
              <Text style={styles.passDetailKey}>Booking Type</Text>
              <Text style={styles.passDetailVal}>Route Pass Ride</Text>
            </View>
            {scheduleDisplay ? (
              <View style={styles.passDetailRow}>
                <Text style={styles.passDetailKey}>Scheduled Date & Time</Text>
                <Text style={styles.passDetailVal}>{scheduleDisplay}</Text>
              </View>
            ) : null}
            <View style={styles.passDetailRow}>
              <Text style={styles.passDetailKey}>OTP Rule</Text>
              <Text style={styles.passDetailValHighlight}>
                Unique OTP per scheduled ride
              </Text>
            </View>
          </View>
        ) : (
          <View style={styles.standardTypeCard}>
            <Text style={styles.passDetailKey}>Booking Type</Text>
            <Text style={styles.passDetailVal}>Standard Ride (No Pass Applied)</Text>
          </View>
        )}

        <View style={styles.routeSection}>
          <Text style={styles.sectionHeading}>Trip Details</Text>
          <View style={styles.routeCard}>
            <View style={styles.timelineCol}>
              <FigmaIcon name="rdet-pickup" width={12} height={15} />
              <View style={styles.timelineLine} />
              <FigmaIcon name="rdet-drop" width={15} height={15} />
            </View>
            <View style={styles.locationsCol}>
              <View style={styles.stopBlock}>
                <Text style={styles.stopKind}>PICKUP</Text>
                <Text style={styles.stopAddress}>{trip.pickupAddress}</Text>
              </View>
              <View style={styles.stopBlock}>
                <Text style={styles.stopKind}>DROP-OFF</Text>
                <Text style={styles.stopAddress}>{trip.dropAddress}</Text>
              </View>
            </View>
          </View>
        </View>

        <View style={styles.infoGrid}>
          <View style={styles.infoTile}>
            <Image
              source={VEHICLE_IMAGES[trip.vehicleId] ?? VEHICLE_IMAGES.auto}
              style={styles.vehicleImg}
              resizeMode="contain"
            />
            <View style={styles.tileTextWrap}>
              <Text style={styles.tileLabel}>Vehicle</Text>
              <Text style={styles.tileValue}>{trip.vehicleName}</Text>
            </View>
          </View>
          <View style={styles.infoTile}>
            <FigmaIcon name="rdet-dist" width={34} height={41} />
            <View style={styles.tileTextWrap}>
              <Text style={styles.tileLabel}>Distance</Text>
              <Text style={styles.tileValue}>{rideDistanceLabel}</Text>
            </View>
          </View>
          <View style={styles.infoTile}>
            <FigmaIcon name="rdet-dur" width={34} height={44} />
            <View style={styles.tileTextWrap}>
              <Text style={styles.tileLabel}>Duration</Text>
              <Text style={styles.tileValue}>24 min</Text>
            </View>
          </View>
          <View style={styles.infoTile}>
            <FigmaIcon name="rdet-pass" width={32} height={39} />
            <View style={styles.tileTextWrap}>
              <Text style={styles.tileLabel}>Passengers</Text>
              <Text style={styles.tileValue}>3 Passengers</Text>
            </View>
          </View>
        </View>

        <View style={styles.rideIdWrap}>
          <Text style={styles.rideIdText}>{`Ride ID #${trip.id}`}</Text>
        </View>

        {trip.status === 'upcoming' ? (
          <Pressable
            onPress={() => navigation.navigate('VerifyRide', { tripId: trip.id })}
            accessibilityRole="button"
            style={({ pressed }) => [styles.verifyBtn, pressed && styles.pressed]}>
            <Text style={styles.verifyBtnText}>Verify Ride PIN & Plate</Text>
          </Pressable>
        ) : null}

        <Pressable
          onPress={() =>
            navigation.navigate('ReportIssue', {
              tripId: trip.id,
              vehicleId: trip.vehicleId,
            })
          }
          accessibilityRole="button"
          style={({ pressed }) => [styles.reportBtn, pressed && styles.pressed]}>
          <FigmaIcon name="rdet-report" width={13} height={14} />
          <Text style={styles.reportBtnText}>Report an Issue</Text>
        </Pressable>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    backgroundColor: '#F9F9F9',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  backBtn: {
    padding: 8,
    borderRadius: 9999,
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 24,
    lineHeight: 32,
    color: '#1A1C1C',
  },
  headerRightSpacer: {
    width: 32,
  },
  main: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 40,
    gap: 12,
  },
  statusSection: {
    alignItems: 'center',
    gap: 8,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 9999,
  },
  statusText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 13,
    lineHeight: 18,
  },
  dateText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    lineHeight: 20,
    color: '#4E4633',
  },
  fareCard: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#E2E2E2',
    borderRadius: 12,
    padding: 17,
    gap: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 1,
    elevation: 1,
  },
  fareTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  fareLabel: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 16,
    lineHeight: 24,
    color: '#4E4633',
  },
  fareValue: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 28,
    lineHeight: 35,
    color: '#1A1C1C',
  },
  divider: {
    height: 1,
    backgroundColor: '#E2E2E2',
  },
  paymentMetaList: {
    gap: 12,
  },
  paymentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  paymentSuccessText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 13,
    lineHeight: 18,
    color: '#15803D',
  },
  upiCircle: {
    width: 24,
    height: 24,
    borderRadius: 9999,
    backgroundColor: '#F3E8FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  paymentMethodText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 13,
    lineHeight: 18,
    color: '#4E4633',
  },
  passDetailsCard: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1.5,
    borderColor: COLORS.brandYellow,
    borderRadius: 12,
    padding: 16,
    gap: 10,
  },
  passDetailsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#FDE68A',
  },
  passDetailsTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 14.5,
    color: '#1A1C1C',
  },
  passCoveredBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#DCFCE7',
    borderRadius: 9999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  passCoveredBadgeText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 10,
    color: '#166534',
  },
  passDetailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  passDetailKey: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12.5,
    color: '#4E4633',
  },
  passDetailVal: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12.5,
    color: '#1A1C1C',
    textAlign: 'right',
    flexShrink: 1,
  },
  passDetailValHighlight: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 12.5,
    color: '#166534',
    textAlign: 'right',
    flexShrink: 1,
  },
  passDetailValDanger: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 12.5,
    color: '#B91C1C',
    textAlign: 'right',
    flexShrink: 1,
  },
  standardTypeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#E2E2E2',
    borderRadius: 12,
    padding: 14,
  },
  routeSection: {
    gap: 12,
  },
  sectionHeading: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 18,
    lineHeight: 24,
    color: '#1A1C1C',
  },
  routeCard: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#E2E2E2',
    borderRadius: 12,
    padding: 17,
    flexDirection: 'row',
    gap: 16,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 1,
    elevation: 1,
  },
  timelineCol: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  timelineLine: {
    width: 2,
    flex: 1,
    minHeight: 24,
    backgroundColor: '#E2E2E2',
    marginVertical: 4,
  },
  locationsCol: {
    flex: 1,
    justifyContent: 'space-between',
    gap: 18,
  },
  stopBlock: {
    gap: 2,
  },
  stopKind: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 11,
    lineHeight: 16,
    letterSpacing: 0.55,
    color: '#4E4633',
    textTransform: 'uppercase',
  },
  stopAddress: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 16,
    lineHeight: 20,
    color: '#1A1C1C',
  },
  infoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  infoTile: {
    width: '48%',
    flexGrow: 1,
    height: 73,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#E2E2E2',
    borderRadius: 12,
    padding: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 1,
    elevation: 1,
  },
  vehicleImg: {
    width: 40,
    height: 37,
    borderRadius: 12,
  },
  tileTextWrap: {
    flex: 1,
  },
  tileLabel: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 11,
    lineHeight: 16,
    letterSpacing: 0.44,
    color: '#4E4633',
  },
  tileValue: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 14,
    lineHeight: 20,
    color: '#1A1C1C',
  },
  rideIdWrap: {
    paddingVertical: 2,
    alignItems: 'center',
  },
  rideIdText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 11,
    lineHeight: 16,
    letterSpacing: 1.1,
    color: '#4E4633',
  },
  verifyBtn: {
    height: 48,
    borderRadius: 12,
    backgroundColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  verifyBtnText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 15,
    color: '#1A1C1C',
  },
  reportBtn: {
    height: 48,
    borderRadius: 12,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#E2E2E2',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 1,
    elevation: 1,
  },
  reportBtnText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 16,
    lineHeight: 24,
    color: '#1A1C1C',
  },
  pressed: {
    opacity: 0.85,
  },
});
