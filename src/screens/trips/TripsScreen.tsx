import { Ionicons } from '@expo/vector-icons';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton, ScreenContainer, SectionCard, TripCard } from '@/components';
import { COLORS, FONT_FAMILIES, SPACING } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import type { MainTabParamList, RootStackParamList, TripStatus } from '@/types';
import { routePassDailyRideToTripRecord } from '@/utils/dailyOtp';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'TripsTab'>,
  NativeStackScreenProps<RootStackParamList>
>;

type FilterKey = 'all' | TripStatus;

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'completed', label: 'Completed' },
  { key: 'cancelled', label: 'Cancelled' },
];

/**
 * Customer ride history screen pixel-aligned with Figma `Trips` (`1050-419`).
 */
export function TripsScreen({ navigation }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const { trips, routePassDailyRides } = useAppState();
  const [filter, setFilter] = useState<FilterKey>('all');

  const routePassTripIds = new Set(trips.map((item) => item.id));
  const combinedTrips = [
    ...routePassDailyRides
      .filter((r) => !routePassTripIds.has(r.id))
      .map(routePassDailyRideToTripRecord),
    ...trips,
  ];

  const filteredTrips =
    filter === 'all'
      ? combinedTrips
      : combinedTrips.filter((item) => item.status === filter);

  return (
      <ScreenContainer scrollable backgroundColor="#FBF9F9" edges={['top']}>
      {/* Centered Trips Title matching Figma 1050-419 */}
      <View style={styles.headerBar}>
        <Text style={styles.headerTitle}>Trips</Text>
      </View>

      <View style={styles.filterBarWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[
            styles.filterRow,
            { paddingHorizontal: horizontalPadding },
          ]}
        >
          {FILTERS.map((item) => {
            const active = filter === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => setFilter(item.key)}
                style={[
                  styles.filterPill,
                  active ? styles.filterPillActive : styles.filterPillIdle,
                ]}
              >
                <Text
                  style={[
                    styles.filterText,
                    active ? styles.filterTextActive : styles.filterTextIdle,
                  ]}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        {filteredTrips.length > 0 ? (
          filteredTrips.map((trip) => (
            <TripCard
              key={trip.id}
              trip={trip}
              onPress={() => navigation.navigate('TripDetail', { tripId: trip.id })}
            />
          ))
        ) : (
          <SectionCard style={styles.emptyCard}>
            <Ionicons name="car-outline" size={34} color={COLORS.textMuted} />
            <Text style={styles.emptyTitle}>No trips in this category</Text>
            <Text style={styles.emptySub}>
              Switch filters or book a new ride from the Home dashboard.
            </Text>
            <PrimaryButton
              label="Book a Ride"
              onPress={() =>
                navigation.navigate('MainTabs', { screen: 'HomeTab' })
              }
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
    height: 64,
    borderBottomWidth: 1,
    borderBottomColor: '#D2C5AC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 24,
    lineHeight: 31,
    color: '#1B1C1C',
  },
  filterBarWrap: {
    backgroundColor: '#FBF9F9',
    paddingTop: 18,
    paddingBottom: 6,
  },
  filterRow: {
    gap: 8,
  },
  filterPill: {
    height: 32,
    paddingHorizontal: 17,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterPillActive: {
    backgroundColor: '#1A1A1A',
    borderWidth: 1,
    borderColor: '#1A1A1A',
  },
  filterPillIdle: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D2C5AC',
  },
  filterText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 14,
    letterSpacing: 0.14,
  },
  filterTextActive: {
    color: '#FFFFFF',
  },
  filterTextIdle: {
    color: '#4E4633',
  },
  content: {
    paddingTop: 14,
    paddingBottom: SPACING.xxl,
    gap: 12,
  },
  emptyCard: {
    alignItems: 'center',
    gap: SPACING.md,
    paddingVertical: SPACING.xxl,
  },
  emptyTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 17,
    color: COLORS.textPrimary,
  },
  emptySub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13.5,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
});
