import { Ionicons } from '@expo/vector-icons';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  PrimaryButton,
  ScreenContainer,
  SectionCard,
  StatusBadge,
  type BadgeVariant,
} from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import {
  getRiderPassValidity,
  type RiderRideItem,
  type RiderRideStatus,
  useRiderState,
} from '@/hooks/RiderContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { SHADOWS } from '@/styles/shadows';
import type { MainTabParamList, RootStackParamList } from '@/types';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'MyRidesTab'>,
  NativeStackScreenProps<RootStackParamList>
>;

type RideCategoryFilter = 'all' | 'upcoming' | 'active' | 'completed' | 'cancelled';

const CATEGORY_FILTERS: { key: RideCategoryFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'active', label: 'Active' },
  { key: 'completed', label: 'Completed' },
  { key: 'cancelled', label: 'Cancelled' },
];

const STATUS_META: Record<
  RiderRideStatus,
  { label: string; variant: BadgeVariant }
> = {
  requested: { label: 'Requested', variant: 'pending' },
  active: { label: 'Active', variant: 'upcoming' },
  in_progress: { label: 'In Progress', variant: 'upcoming' },
  upcoming: { label: 'Upcoming', variant: 'upcoming' },
  completed: { label: 'Completed', variant: 'completed' },
  cancelled: { label: 'Cancelled', variant: 'cancelled' },
};

function matchesFilter(ride: RiderRideItem, filter: RideCategoryFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'active') {
    return (
      (ride.status === 'active' || ride.status === 'in_progress') &&
      ride.assignmentStatus !== 'reassigned'
    );
  }
  if (filter === 'upcoming') {
    return ride.status === 'upcoming' && ride.assignmentStatus !== 'reassigned';
  }
  return ride.status === filter;
}

/**
 * Rider My Rides screen organized into Upcoming, Active, Completed, and Cancelled categories.
 * Hydrated strictly from backend-assigned rider bookings without fabricated placeholder rides.
 */
export function RiderMyRidesScreen({ navigation }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const {
    rides,
    passesAcceptedToday,
    isOnline,
    isLoading,
    backendError,
    reloadDashboard,
  } = useRiderState();
  const [filter, setFilter] = useState<RideCategoryFilter>('all');

  const counts = useMemo(
    () => ({
      all: rides.length,
      upcoming: rides.filter(
        (r) => r.status === 'upcoming' && r.assignmentStatus !== 'reassigned'
      ).length,
      active: rides.filter(
        (r) =>
          (r.status === 'active' || r.status === 'in_progress') &&
          r.assignmentStatus !== 'reassigned'
      ).length,
      completed: rides.filter((r) => r.status === 'completed').length,
      cancelled: rides.filter((r) => r.status === 'cancelled').length,
    }),
    [rides]
  );

  const filteredRides = useMemo(
    () => rides.filter((item) => matchesFilter(item, filter)),
    [rides, filter]
  );

  return (
    <ScreenContainer scrollable backgroundColor="#FBF9F9" edges={['top']}>
      <View style={[styles.headerBar, { paddingHorizontal: horizontalPadding }]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>My Rides</Text>
          <Text style={styles.headerSub}>
            {backendError
              ? 'Backend sync unavailable'
              : 'Upcoming, active & completed bookings'}
          </Text>
        </View>
        <View style={styles.passPill}>
          <Ionicons name="ticket-outline" size={14} color={COLORS.brandGoldText} />
          <Text style={styles.passPillText}>
            {passesAcceptedToday === null
              ? 'Pass Rides: —'
              : `${passesAcceptedToday} Pass Rides`}
          </Text>
        </View>
      </View>

      {/* Category Filter Tabs */}
      <View style={styles.filterBarWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[
            styles.filterRow,
            { paddingHorizontal: horizontalPadding },
          ]}
        >
          {CATEGORY_FILTERS.map((item) => {
            const active = filter === item.key;
            const count = counts[item.key];
            return (
              <Pressable
                key={item.key}
                onPress={() => setFilter(item.key)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={({ pressed }) => [
                  styles.filterPill,
                  active ? styles.filterPillActive : styles.filterPillIdle,
                  pressed && styles.pressed,
                ]}
              >
                <Text
                  style={[
                    styles.filterText,
                    active ? styles.filterTextActive : styles.filterTextIdle,
                  ]}
                >
                  {`${item.label} (${count})`}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        {isLoading ? (
          <View style={styles.loadingCard}>
            <ActivityIndicator size="small" color={COLORS.brandGoldText} />
            <Text style={styles.loadingText}>Loading assigned rides from backend...</Text>
          </View>
        ) : null}

        {backendError ? (
          <View style={styles.backendNoticeCard}>
            <Ionicons name="cloud-offline-outline" size={18} color={COLORS.brandGoldText} />
            <Text style={styles.backendNoticeText}>{backendError}</Text>
            <Pressable onPress={() => void reloadDashboard()} style={styles.retryPill}>
              <Text style={styles.retryPillText}>Retry</Text>
            </Pressable>
          </View>
        ) : null}

        {filteredRides.length > 0 ? (
          filteredRides.map((ride) => {
            const statusMeta = STATUS_META[ride.status];
            const isCancelled = ride.status === 'cancelled';
            const isCurrent =
              ride.status === 'active' || ride.status === 'in_progress';
            const totalEarn = ride.fareInr + ride.bonusInr;

            return (
              <Pressable
                key={ride.id}
                onPress={() =>
                  navigation.navigate('RiderRideDetail', { rideId: ride.id })
                }
                accessibilityRole="button"
                accessibilityLabel={`Ride ${ride.id} with ${ride.customerName}`}
                style={({ pressed }) => [
                  styles.rideCard,
                  isCurrent && styles.activeRideCard,
                  isCancelled && styles.cancelledRideCard,
                  pressed && styles.pressed,
                ]}
              >
                <View style={styles.cardHeaderRow}>
                  <View style={styles.dateWrap}>
                    <Text style={styles.rideIdText}>{ride.id}</Text>
                    <Text style={styles.dateText}>{ride.dateLabel}</Text>
                  </View>
                  <StatusBadge label={statusMeta.label} variant={statusMeta.variant} />
                </View>

                <View style={styles.customerRow}>
                  <View style={styles.customerAvatar}>
                    <Ionicons name="person" size={15} color={COLORS.brandGoldText} />
                  </View>
                  <View style={styles.customerInfo}>
                    <Text style={styles.customerName}>{ride.customerName}</Text>
                    <Text style={styles.customerMeta}>
                      {`${ride.customerRating !== null ? `${ride.customerRating.toFixed(1)} ★` : 'Rating —'} • ${ride.maskedPhone}`}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.paymentBadge,
                      ride.isPassRide && styles.paymentBadgePass,
                    ]}
                  >
                    <Text
                      style={[
                        styles.paymentBadgeText,
                        ride.isPassRide && styles.paymentBadgePassText,
                      ]}
                    >
                      {ride.isPassRide
                        ? ride.passTypeLabel || ride.passTitle || ride.paymentMode
                        : ride.paymentMode}
                    </Text>
                  </View>
                </View>

                {ride.isPassRide ? (
                  <View style={styles.passBookingInfo}>
                    <View style={styles.passBookingHeader}>
                      <View style={styles.passBookingBadge}>
                        <Ionicons name="ticket" size={11} color={COLORS.brandGoldText} />
                        <Text style={styles.passBookingBadgeText}>
                          {ride.bookingType === 'distance_pass'
                            ? 'DISTANCE PASS BOOKING'
                            : 'ROUTE PASS BOOKING'}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.passBookingMeta}>
                      {ride.bookingType === 'distance_pass'
                        ? `${getRiderPassValidity(ride).toUpperCase()} • ${ride.passRemainingKm ?? '—'} km remaining`
                        : `${getRiderPassValidity(ride).toUpperCase()} • Valid until ${ride.passValidUntilIso ?? '—'} • ${ride.passRidesRemaining ?? '—'} rides left`}
                    </Text>
                    {ride.assignmentStatus ? (
                      <Text style={styles.passBookingMeta}>
                        {`Assignment: ${ride.assignmentStatus.replace(/_/g, ' ').toUpperCase()}${ride.assignedRiderName ? ` • ${ride.assignedRiderName}` : ''}`}
                      </Text>
                    ) : null}
                  </View>
                ) : null}

                {ride.status === 'upcoming' ||
                ride.scheduledAtLabel ||
                ride.scheduleChanges?.length ? (
                  <View style={styles.scheduleInfo}>
                    <View style={styles.passBookingHeader}>
                      <Text style={styles.scheduleInfoTitle}>SCHEDULE</Text>
                      {ride.scheduleChanges?.length ? (
                        <View style={styles.updatedBadge}>
                          <Text style={styles.updatedBadgeText}>UPDATED</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={styles.passScheduleText}>
                      {ride.scheduledAtLabel || ride.dateLabel}
                    </Text>
                    {ride.scheduleChanges?.length ? (
                      <Text style={styles.passBookingMeta}>
                        {`Previous: ${ride.scheduleChanges[ride.scheduleChanges.length - 1].previousScheduleLabel}`}
                      </Text>
                    ) : null}
                  </View>
                ) : null}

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
                      {ride.pickupAddress}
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
                      {ride.dropAddress}
                    </Text>
                  </View>
                </View>

                {(ride.status === 'active' || ride.status === 'upcoming') &&
                ride.assignmentStatus !== 'reassigned' ? (
                  <View style={styles.otpRequiredBanner}>
                    <View style={styles.otpRequiredIcon}>
                      <Ionicons name="key" size={13} color={COLORS.brandDarkOnYellow} />
                    </View>
                    <Text style={styles.otpRequiredText}>
                      {ride.bookingType === 'route_pass'
                        ? `Daily Route Pass OTP required (${ride.scheduledAtLabel ?? 'Today'})`
                        : 'Customer OTP required to start ride'}
                    </Text>
                    <Ionicons name="chevron-forward" size={15} color={COLORS.brandGoldText} />
                  </View>
                ) : null}

                <View style={styles.cardFooterRow}>
                  <View style={styles.tripSpecRow}>
                    <Ionicons name="navigate-outline" size={14} color={COLORS.textMuted} />
                    <Text style={styles.tripSpecText}>
                      {`${ride.distanceKm} • ${ride.etaMinutes}`}
                    </Text>
                  </View>

                  <View style={styles.earnActionWrap}>
                    <Text
                      style={[
                        styles.fareText,
                        isCancelled && styles.strikeFareText,
                      ]}
                    >
                      {`₹${totalEarn}`}
                    </Text>
                    <View style={styles.detailsChip}>
                      <Text style={styles.detailsChipText}>
                        {isCurrent ? 'Manage' : 'Details'}
                      </Text>
                      <Ionicons name="chevron-forward" size={13} color={COLORS.textPrimary} />
                    </View>
                  </View>
                </View>
              </Pressable>
            );
          })
        ) : (
          <SectionCard style={styles.emptyCard}>
            <Ionicons name="bicycle-outline" size={34} color={COLORS.textMuted} />
            <Text style={styles.emptyTitle}>No rides in this category</Text>
            <Text style={styles.emptySub}>
              {backendError
                ? 'Assigned rides and history will load automatically once the rider dispatch backend is connected.'
                : isOnline
                  ? 'Accept a live request on Rider Dashboard to view it here.'
                  : 'Go ON DUTY on Rider Dashboard to start receiving nearby rides.'}
            </Text>
            <PrimaryButton
              label="Go to Rider Dashboard"
              onPress={() => navigation.navigate('HomeTab')}
              style={styles.emptyBtn}
            />
          </SectionCard>
        )}
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  headerBar: {
    backgroundColor: '#FBF9F9',
    minHeight: 68,
    paddingVertical: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderWarm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  headerTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 22,
    lineHeight: 28,
    color: COLORS.textPrimary,
  },
  headerSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11,
    color: COLORS.textMuted,
  },
  passPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.creamTag,
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  passPillText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 11,
    color: COLORS.brandGoldText,
  },
  filterBarWrap: {
    paddingVertical: SPACING.md,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
  },
  filterPill: {
    borderRadius: RADII.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
  },
  filterPillActive: {
    backgroundColor: COLORS.brandYellow,
    borderColor: COLORS.brandYellow,
  },
  filterPillIdle: {
    backgroundColor: COLORS.white,
    borderColor: COLORS.borderLight,
  },
  filterText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12,
  },
  filterTextActive: {
    color: COLORS.textPrimary,
  },
  filterTextIdle: {
    color: COLORS.textSecondary,
  },
  content: {
    gap: SPACING.md,
    paddingBottom: SPACING.xxl,
  },
  loadingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  loadingText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  backendNoticeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: COLORS.brandYellow,
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  backendNoticeText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  retryPill: {
    backgroundColor: COLORS.brandYellow,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  retryPillText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 11,
    color: COLORS.textPrimary,
  },
  rideCard: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: SPACING.sm,
    ...SHADOWS.card,
  },
  activeRideCard: {
    borderWidth: 1.5,
    borderColor: COLORS.brandYellow,
  },
  cancelledRideCard: {
    backgroundColor: '#FCFCFC',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  dateWrap: {
    flex: 1,
  },
  rideIdText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 11.5,
    color: COLORS.textPrimary,
  },
  dateText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11,
    color: COLORS.textMuted,
  },
  customerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  customerAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.creamTag,
    alignItems: 'center',
    justifyContent: 'center',
  },
  customerInfo: {
    flex: 1,
  },
  customerName: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  customerMeta: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11,
    color: COLORS.textMuted,
  },
  paymentBadge: {
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADII.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  paymentBadgePass: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  paymentBadgeText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 10.5,
    color: COLORS.textSecondary,
  },
  paymentBadgePassText: {
    color: COLORS.brandGoldText,
  },
  passBookingInfo: {
    backgroundColor: '#FFFBEB',
    borderRadius: RADII.sm,
    padding: SPACING.sm,
    gap: 3,
  },
  passBookingHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  passBookingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  passBookingBadgeText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 10.5,
    color: COLORS.brandGoldText,
  },
  passBookingMeta: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  scheduleInfo: {
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADII.sm,
    padding: SPACING.sm,
    gap: 2,
  },
  scheduleInfoTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 10.5,
    color: COLORS.textMuted,
  },
  updatedBadge: {
    backgroundColor: '#DCFCE7',
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  updatedBadgeText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 9.5,
    color: COLORS.successGreen,
  },
  passScheduleText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12,
    color: COLORS.textPrimary,
  },
  routeWrap: {
    paddingLeft: 4,
    gap: 8,
    position: 'relative',
  },
  routeLine: {
    position: 'absolute',
    left: 8,
    top: 10,
    bottom: 10,
    width: 1.5,
    backgroundColor: COLORS.borderLight,
  },
  stopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  dotPickup: {
    backgroundColor: COLORS.successGreen,
  },
  dotDrop: {
    backgroundColor: COLORS.dangerRed,
  },
  dotCancelled: {
    backgroundColor: COLORS.textPlaceholder,
  },
  addressText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 12.5,
    color: COLORS.textPrimary,
  },
  strikeText: {
    textDecorationLine: 'line-through',
    color: COLORS.textMuted,
  },
  mutedContent: {
    opacity: 0.65,
  },
  otpRequiredBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: RADII.sm,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  otpRequiredIcon: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  otpRequiredText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 11.5,
    color: COLORS.textPrimary,
  },
  cardFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
    paddingTop: SPACING.xs,
  },
  tripSpecRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  tripSpecText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    color: COLORS.textMuted,
  },
  earnActionWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  fareText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
  strikeFareText: {
    textDecorationLine: 'line-through',
    color: COLORS.textMuted,
  },
  detailsChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: COLORS.brandYellow,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  detailsChipText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 11,
    color: COLORS.textPrimary,
  },
  emptyCard: {
    alignItems: 'center',
    gap: SPACING.sm,
    paddingVertical: SPACING.xxl,
    paddingHorizontal: SPACING.lg,
  },
  emptyTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
  emptySub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
  },
  emptyBtn: {
    width: '100%',
    marginTop: SPACING.xs,
  },
  pressed: {
    opacity: 0.88,
  },
});
