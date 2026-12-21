import { Ionicons } from '@expo/vector-icons';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import {
  PrimaryButton,
  ScreenContainer,
  StatusBadge,
  type BadgeVariant,
} from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import {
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

type RideFilter = 'upcoming' | 'active' | 'completed' | 'cancelled';

const FILTERS: { key: RideFilter; label: string }[] = [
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
  in_progress: { label: 'Started', variant: 'upcoming' },
  upcoming: { label: 'Upcoming', variant: 'upcoming' },
  completed: { label: 'Completed', variant: 'completed' },
  cancelled: { label: 'Cancelled', variant: 'cancelled' },
};

function matchesFilter(ride: RiderRideItem, filter: RideFilter): boolean {
  if (filter === 'active') {
    return (
      (ride.status === 'active' ||
        ride.status === 'in_progress' ||
        ride.status === 'requested') &&
      ride.assignmentStatus !== 'reassigned'
    );
  }
  if (filter === 'upcoming') {
    return ride.status === 'upcoming' && ride.assignmentStatus !== 'reassigned';
  }
  return ride.status === filter;
}

function getRideTypeLabel(ride: RiderRideItem): string {
  if (!ride.isPassRide) return 'Normal Ride';
  if (ride.bookingType === 'distance_pass') return 'Distance Pass';
  return 'Route Pass';
}

/**
 * Simple, clear Rider My Rides screen with 4 filters:
 * Upcoming, Active, Completed, Cancelled.
 */
export function RiderMyRidesScreen({ navigation }: Props) {
  const { horizontalPadding, isVeryCompact } = useResponsiveLayout();
  const { rides, isLoading, backendError, reloadDashboard } = useRiderState();
  const [filter, setFilter] = useState<RideFilter>('active');

  const filteredRides = useMemo(
    () => rides.filter((ride) => matchesFilter(ride, filter)),
    [rides, filter]
  );

  return (
    <ScreenContainer scrollable backgroundColor="#F7F7F5" edges={['top']}>
      <View style={[styles.header, { paddingHorizontal: horizontalPadding }]}>
        <Text style={styles.headerTitle}>My Rides</Text>
      </View>

      {/* Four Simple Filters: Upcoming | Active | Completed | Cancelled */}
      <View style={[styles.filterBar, { paddingHorizontal: horizontalPadding }]}>
        {FILTERS.map((item) => {
          const selected = filter === item.key;
          return (
            <Pressable
              key={item.key}
              onPress={() => setFilter(item.key)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              style={({ pressed }) => [
                styles.filterBtn,
                selected ? styles.filterBtnActive : styles.filterBtnIdle,
                pressed && styles.pressed,
              ]}
            >
              <Text
                style={[
                  styles.filterText,
                  isVeryCompact && styles.filterTextCompact,
                  selected ? styles.filterTextActive : styles.filterTextIdle,
                ]}
                numberOfLines={1}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        {isLoading ? (
          <View style={styles.emptyCard}>
            <ActivityIndicator size="small" color={COLORS.brandGoldText} />
            <Text style={styles.emptySub}>Loading your rides...</Text>
          </View>
        ) : filteredRides.length > 0 ? (
          filteredRides.map((ride) => {
            const meta = STATUS_META[ride.status];
            return (
              <View key={ride.id} style={styles.rideCard}>
                <View style={styles.cardTop}>
                  <StatusBadge label={meta.label} variant={meta.variant} />
                  <View style={styles.badgeRight}>
                    {ride.scheduleChanges?.length ? (
                      <View style={styles.updatedBadge}>
                        <Text style={styles.updatedBadgeText}>UPDATED</Text>
                      </View>
                    ) : null}
                    <View style={styles.typePill}>
                      <Text style={styles.typePillText}>
                        {getRideTypeLabel(ride)}
                      </Text>
                    </View>
                  </View>
                </View>

                <Text style={styles.dateText}>
                  {ride.scheduledAtLabel || ride.dateLabel}
                </Text>

                <View style={styles.routeWrap}>
                  <View style={styles.stopRow}>
                    <View style={styles.pickupDot} />
                    <Text style={styles.addressText} numberOfLines={2}>
                      {ride.pickupAddress}
                    </Text>
                  </View>
                  <View style={styles.stopRow}>
                    <View style={styles.dropDot} />
                    <Text style={styles.addressText} numberOfLines={2}>
                      {ride.dropAddress}
                    </Text>
                  </View>
                </View>

                <PrimaryButton
                  label="View Details"
                  onPress={() =>
                    navigation.navigate('RiderRideDetail', { rideId: ride.id })
                  }
                />
              </View>
            );
          })
        ) : (
          <View style={styles.emptyCard}>
            <Ionicons name="bicycle-outline" size={32} color={COLORS.textMuted} />
            <Text style={styles.emptyTitle}>{`No ${filter} rides`}</Text>
            <Text style={styles.emptySub}>
              {backendError
                ? 'Live rides are not connected yet.'
                : `Your ${filter} rides will appear here.`}
            </Text>
            {backendError ? (
              <PrimaryButton
                label="Refresh"
                variant="secondary"
                onPress={() => void reloadDashboard()}
                style={{ width: '100%' }}
              />
            ) : (
              <PrimaryButton
                label="Go to Home"
                onPress={() => navigation.navigate('HomeTab')}
                style={{ width: '100%' }}
              />
            )}
          </View>
        )}
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    minHeight: 64,
    paddingVertical: SPACING.md,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
    justifyContent: 'center',
  },
  headerTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 22,
    color: COLORS.textPrimary,
  },
  filterBar: {
    flexDirection: 'row',
    gap: 6,
    paddingVertical: SPACING.md,
  },
  filterBtn: {
    flex: 1,
    height: 38,
    borderRadius: RADII.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  filterBtnActive: {
    backgroundColor: COLORS.brandYellow,
    borderColor: COLORS.brandYellow,
  },
  filterBtnIdle: {
    backgroundColor: COLORS.white,
    borderColor: COLORS.borderLight,
  },
  filterText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 11.5,
  },
  filterTextCompact: {
    fontSize: 10.5,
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
  rideCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.md,
    gap: SPACING.sm,
    ...SHADOWS.card,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  badgeRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  updatedBadge: {
    backgroundColor: '#DCFCE7',
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  updatedBadgeText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 10,
    color: COLORS.successGreen,
  },
  typePill: {
    backgroundColor: '#FFFBEB',
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  typePillText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 11,
    color: COLORS.brandGoldText,
  },
  dateText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12.5,
    color: COLORS.textSecondary,
  },
  routeWrap: {
    gap: 8,
    paddingVertical: 2,
  },
  stopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  pickupDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.successGreen,
    marginTop: 5,
  },
  dropDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.dangerRed,
    marginTop: 5,
  },
  addressText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 13.5,
    color: COLORS.textPrimary,
  },
  emptyCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.xl,
    alignItems: 'center',
    gap: SPACING.sm,
  },
  emptyTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 15.5,
    color: COLORS.textPrimary,
  },
  emptySub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12.5,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.88,
  },
});
