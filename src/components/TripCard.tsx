import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { SHADOWS } from '@/styles/shadows';
import type { TripRecord, TripStatus } from '@/types';
import { FigmaIcon, StatusBadge, type BadgeVariant } from '@/components';

interface TripCardProps {
  trip: TripRecord;
  onPress?: () => void;
}

const STATUS_LABEL_MAP: Record<TripStatus, { label: string; variant: BadgeVariant }> = {
  completed: { label: 'Completed', variant: 'completed' },
  upcoming: { label: 'Upcoming', variant: 'upcoming' },
  cancelled: { label: 'Cancelled', variant: 'cancelled' },
  pending: { label: 'Pending', variant: 'pending' },
};

/**
 * Trip summary card matching the Figma Trips screen (`1050:419`) across Completed, Upcoming, and Cancelled states.
 */
export function TripCard({ trip, onPress }: TripCardProps) {
  const isCancelled = trip.status === 'cancelled';
  const isUpcoming = trip.status === 'upcoming';
  const statusInfo = STATUS_LABEL_MAP[trip.status];
  const passCoverage = trip.passCoverage;
  const isRoutePass = trip.bookingType === 'route_pass';
  const isPassCovered = Boolean(
    passCoverage?.coveredByDistancePass || trip.coveredByDistancePass
  );
  const isPartialCoverage = passCoverage?.coverageStatus === 'partially_covered';
  const showOtpBanner =
    isUpcoming && Boolean(trip.driverName) && trip.otpStatus !== 'verified';

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => [
        styles.card,
        isUpcoming && styles.upcomingCard,
        isCancelled && styles.cancelledCard,
        pressed && onPress && styles.pressed,
      ]}
    >
      <View style={styles.headerRow}>
        <Text style={styles.dateText} numberOfLines={1}>
          {trip.dateLabel}
        </Text>
        <View style={styles.headerBadges}>
          {isRoutePass ? (
            <View style={styles.routePassChip}>
              <Text style={styles.routePassChipText}>ROUTE PASS</Text>
            </View>
          ) : null}
          <StatusBadge label={statusInfo.label} variant={statusInfo.variant} />
        </View>
      </View>

      <View style={[styles.routeWrap, isCancelled && styles.mutedContent]}>
        <View style={styles.routeLine} />
        <View style={styles.stopRow}>
          <View
            style={[
              styles.dot,
              isCancelled ? styles.dotCancelled : styles.dotPickup,
            ]}
          />
          <Text
            style={[styles.addressText, isCancelled && styles.strikeText]}
            numberOfLines={1}
          >
            {trip.pickupAddress}
          </Text>
        </View>
        <View style={styles.stopRow}>
          <View
            style={[
              styles.dot,
              isCancelled ? styles.dotCancelled : styles.dotDrop,
            ]}
          />
          <Text
            style={[styles.addressText, isCancelled && styles.strikeText]}
            numberOfLines={1}
          >
            {trip.dropAddress}
          </Text>
        </View>
      </View>

      {isUpcoming && trip.driverName && trip.otpStatus !== 'verified' ? (
        <View style={styles.otpHighlightBanner}>
          <View style={styles.otpBadgeIcon}>
            <Ionicons name="key" size={13} color={COLORS.brandDarkOnYellow} />
          </View>
          <Text style={styles.otpHighlightText} numberOfLines={1}>
            {trip.pinCode
              ? `Ride Start OTP: ${trip.pinCode}`
              : 'Ride Start OTP • Tap to view'}
          </Text>
          <Ionicons name="chevron-forward" size={15} color={COLORS.brandGoldText} />
        </View>
      ) : null}

      {isPassCovered && passCoverage ? (
        <View style={styles.passCoverageBox}>
          <View style={styles.passBadgeRow}>
            <View style={styles.passCoveredBadge}>
              <Ionicons name="checkmark-circle" size={12} color="#166534" />
              <Text style={styles.passCoveredBadgeText}>PASS COVERED</Text>
            </View>
            <Text style={styles.passCoverageLabel} numberOfLines={1}>
              {isPartialCoverage
                ? 'Partially Covered by Distance Pass'
                : 'Covered by Distance Pass'}
            </Text>
          </View>
          <Text style={styles.passCoverageMeta}>
            {`${passCoverage.passName}${
              typeof passCoverage.coveredDistanceKm === 'number'
                ? ` • ${passCoverage.coveredDistanceKm} KM covered`
                : ''
            }${
              isPartialCoverage &&
              typeof passCoverage.uncoveredDistanceKm === 'number' &&
              passCoverage.uncoveredDistanceKm > 0
                ? ` • ${passCoverage.uncoveredDistanceKm} KM uncovered`
                : ''
            }`}
          </Text>
        </View>
      ) : null}

      {showOtpBanner ? (
        <View style={styles.otpHighlightBanner}>
          <View style={styles.otpBadgeIcon}>
            <Ionicons name="key" size={13} color={COLORS.brandDarkOnYellow} />
          </View>
          <Text style={styles.otpHighlightText} numberOfLines={1}>
            {trip.pinCode
              ? `${isRoutePass ? 'Daily Route Pass OTP' : 'Ride Start OTP'}: ${trip.pinCode}`
              : `${isRoutePass ? 'Daily Route Pass OTP' : 'Ride Start OTP'} • Tap to view`}
          </Text>
          <Ionicons name="chevron-forward" size={15} color={COLORS.brandGoldText} />
        </View>
      ) : null}

      <View style={[styles.footerRow, isCancelled && styles.mutedContent]}>
        <View style={styles.vehicleRow}>
          <FigmaIcon name="wallet-tx-car" width={14} height={12} color={COLORS.textSecondary} />
          <Text style={styles.vehicleText}>{trip.vehicleName}</Text>
        </View>
        <Text style={[styles.fareText, isCancelled && styles.strikeFareText]}>
          {isUpcoming ? `Est. ₹${trip.fareInr.toFixed(2)}` : `₹${trip.fareInr.toFixed(2)}`}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderNeutral,
    borderRadius: RADII.sm,
    padding: SPACING.lg,
    gap: SPACING.lg,
    ...SHADOWS.card,
  },
  upcomingCard: {
    borderColor: COLORS.brandYellow,
    borderLeftWidth: 4,
    paddingLeft: 19,
  },
  cancelledCard: {
    backgroundColor: COLORS.surfaceCancelled,
    borderColor: COLORS.cancelledBg,
    opacity: 0.85,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    paddingBottom: 9,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  headerBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  routePassChip: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: COLORS.brandYellow,
    borderRadius: RADII.pill,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  routePassChipText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 9.5,
    color: '#755B00',
  },
  dateText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12,
    lineHeight: 16,
    color: COLORS.textSecondary,
  },
  routeWrap: {
    position: 'relative',
    paddingLeft: 24,
    gap: 8,
  },
  routeLine: {
    position: 'absolute',
    left: 3,
    top: 9,
    bottom: 9,
    width: 2,
    backgroundColor: COLORS.routeLine,
    borderRadius: RADII.md,
  },
  stopRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dot: {
    position: 'absolute',
    left: -24,
    width: 8,
    height: 8,
    borderRadius: RADII.pill,
  },
  dotPickup: {
    backgroundColor: COLORS.brandYellow,
  },
  dotDrop: {
    backgroundColor: COLORS.textInk,
  },
  dotCancelled: {
    backgroundColor: COLORS.routeLine,
  },
  addressText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    lineHeight: 20,
    color: '#1B1C1C',
  },
  strikeText: {
    color: COLORS.textSecondary,
    textDecorationLine: 'line-through',
  },
  mutedContent: {
    opacity: 0.7,
  },
  otpHighlightBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFF7D6',
    borderWidth: 1.5,
    borderColor: COLORS.brandYellow,
    borderRadius: RADII.sm,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 7,
  },
  otpBadgeIcon: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  otpHighlightText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 12,
    color: COLORS.textPrimary,
  },
  passCoverageBox: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1.5,
    borderColor: COLORS.brandYellow,
    borderRadius: RADII.sm,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 8,
    gap: 4,
  },
  passBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  passCoveredBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#DCFCE7',
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  passCoveredBadgeText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 10,
    letterSpacing: 0.4,
    color: '#166534',
  },
  passCoverageLabel: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 11.5,
    color: COLORS.textInk,
  },
  passCoverageMeta: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    color: COLORS.textSecondary,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: SPACING.xs,
  },
  vehicleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  vehicleText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 14,
    lineHeight: 18,
    color: COLORS.textSecondary,
  },
  fareText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 18,
    lineHeight: 24,
    color: COLORS.textInk,
  },
  strikeFareText: {
    color: COLORS.textSecondary,
    textDecorationLine: 'line-through',
  },
  pressed: {
    opacity: 0.9,
  },
});
