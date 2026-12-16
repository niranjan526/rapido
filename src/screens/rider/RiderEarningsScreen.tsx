import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { COLORS, FONT_FAMILIES, RADII } from '@/constants/theme';
import { useRiderState } from '@/hooks/RiderContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';

const PERIODS = ['Today', 'Week', 'Month'] as const;

/**
 * Lightweight dashboard earnings summary tab for `rider/dashboard`.
 * Full earnings breakdown, commission ledger, and wallet live in `rider/profile`.
 */
export function RiderEarningsScreen() {
  const { horizontalPadding } = useResponsiveLayout();
  const {
    todayEarningsInr,
    completedCount,
    totalDistanceKm,
    rides,
    backendError,
    reloadDashboard,
  } = useRiderState();
  const [period, setPeriod] = useState<(typeof PERIODS)[number]>('Today');

  const recentTrips = rides.filter((ride) => ride.status === 'completed').slice(0, 3);
  const averagePerTrip =
    todayEarningsInr !== null && completedCount && completedCount > 0
      ? Math.round(todayEarningsInr / completedCount)
      : null;
  const isToday = period === 'Today';

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingHorizontal: horizontalPadding }]}
      >
        <Text style={styles.title}>Earnings Summary</Text>

        <View style={styles.periodRow}>
          {PERIODS.map((item) => (
            <Pressable
              key={item}
              onPress={() => setPeriod(item)}
              style={[styles.periodButton, period === item && styles.periodButtonActive]}
            >
              <Text
                style={[styles.periodText, period === item && styles.periodTextActive]}
              >
                {item}
              </Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>
            {`${period} earnings • ${backendError ? 'backend sync unavailable' : isToday ? 'live summary' : 'available on Earnings & Wallet'}`}
          </Text>
          <Text style={styles.summaryAmount}>
            {isToday && todayEarningsInr !== null
              ? `₹${todayEarningsInr.toLocaleString('en-IN')}`
              : '—'}
          </Text>
          <View style={styles.summaryStats}>
            <View style={styles.summaryStat}>
              <Text style={styles.summaryStatValue}>
                {isToday && completedCount !== null ? completedCount : '—'}
              </Text>
              <Text style={styles.summaryStatLabel}>Trips</Text>
            </View>
            <View style={styles.summaryStat}>
              <Text style={styles.summaryStatValue}>
                {isToday && averagePerTrip !== null ? `₹${averagePerTrip}` : '—'}
              </Text>
              <Text style={styles.summaryStatLabel}>Avg / trip</Text>
            </View>
            <View style={styles.summaryStat}>
              <Text style={styles.summaryStatValue}>
                {isToday && totalDistanceKm !== null ? `${totalDistanceKm} km` : '—'}
              </Text>
              <Text style={styles.summaryStatLabel}>Distance</Text>
            </View>
          </View>
        </View>

        <Pressable
          onPress={() => void reloadDashboard()}
          style={styles.incentiveCard}
        >
          <View style={styles.incentiveIcon}>
            <Ionicons
              name="information-circle-outline"
              size={22}
              color={COLORS.brandGoldText}
            />
          </View>
          <View style={styles.incentiveCopy}>
            <Text style={styles.incentiveTitle}>Wallet & Full Ledger</Text>
            <Text style={styles.incentiveText}>
              {backendError
                ? backendError
                : 'Detailed earnings history and wallet payouts live in the Rider Earnings module.'}
            </Text>
          </View>
          <Ionicons name="refresh" size={16} color={COLORS.textMuted} />
        </Pressable>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Recent completed rides</Text>
          <Text style={styles.viewAll}>{recentTrips.length} synced</Text>
        </View>

        {recentTrips.length ? (
          recentTrips.map((trip) => (
            <View key={trip.id} style={styles.tripCard}>
              <View style={styles.tripIcon}>
                <Ionicons name="bicycle" size={18} color={COLORS.textPrimary} />
              </View>
              <View style={styles.tripCopy}>
                <Text style={styles.tripRoute} numberOfLines={1}>
                  {`${trip.pickupAddress} → ${trip.dropAddress}`}
                </Text>
                <Text style={styles.tripMeta}>
                  {`${trip.dateLabel} • ${trip.id}${trip.isPassRide ? ' • Pass ride' : ''}`}
                </Text>
              </View>
              <View style={styles.tripAmountCol}>
                <Text style={styles.tripAmount}>
                  {`₹${trip.fareInr + trip.bonusInr}`}
                </Text>
                <Text style={styles.tripStatus}>Synced</Text>
              </View>
            </View>
          ))
        ) : (
          <View style={styles.emptyCard}>
            <Text style={styles.tripMeta}>No completed ride records synced yet.</Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F7F7F5' },
  content: { paddingTop: 18, paddingBottom: 28, gap: 14 },
  title: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 22, color: COLORS.textPrimary },
  periodRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.white,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: 4,
  },
  periodButton: {
    flex: 1,
    height: 38,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  periodButtonActive: { backgroundColor: COLORS.brandYellow },
  periodText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  periodTextActive: { color: COLORS.textPrimary },
  summaryCard: {
    backgroundColor: COLORS.textPrimary,
    borderRadius: RADII.lg,
    padding: 20,
    gap: 12,
  },
  summaryLabel: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: '#D1D5DB',
  },
  summaryAmount: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 32,
    color: COLORS.brandYellow,
  },
  summaryStats: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.14)',
    paddingTop: 12,
  },
  summaryStat: { flex: 1 },
  summaryStatValue: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 16,
    color: COLORS.white,
  },
  summaryStatLabel: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11,
    color: '#9CA3AF',
  },
  incentiveCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFDF2',
    borderWidth: 1,
    borderColor: '#F6E08B',
    borderRadius: RADII.md,
    padding: 14,
    gap: 12,
  },
  incentiveIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: COLORS.creamTag,
    alignItems: 'center',
    justifyContent: 'center',
  },
  incentiveCopy: { flex: 1 },
  incentiveTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 13.5,
    color: COLORS.textPrimary,
  },
  incentiveText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  sectionTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 16,
    color: COLORS.textPrimary,
  },
  viewAll: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12,
    color: COLORS.brandGoldText,
  },
  tripCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.md,
    padding: 14,
    gap: 10,
  },
  tripIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.creamTag,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tripCopy: { flex: 1 },
  tripRoute: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13.5,
    color: COLORS.textPrimary,
  },
  tripMeta: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  tripAmountCol: { alignItems: 'flex-end' },
  tripAmount: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 14.5,
    color: COLORS.successGreen,
  },
  tripStatus: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 10.5,
    color: COLORS.textMuted,
  },
  emptyCard: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.md,
    padding: 18,
    alignItems: 'center',
  },
});
