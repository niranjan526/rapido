import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { COLORS, FONT_FAMILIES, RADII } from '@/constants/theme';
import { useRiderState } from '@/hooks/RiderContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';

const PERIODS = ['Today', 'Week', 'Month'] as const;

export function RiderEarningsScreen() {
  const { horizontalPadding } = useResponsiveLayout();
  const { todayEarningsInr, completedCount, totalDistanceKm, rides } = useRiderState();
  const [period, setPeriod] = useState<(typeof PERIODS)[number]>('Today');
  const recentTrips = rides
    .filter((ride) => ride.status === 'completed')
    .slice(0, 3);
  const averagePerTrip =
    completedCount > 0 ? Math.round(todayEarningsInr / completedCount) : 0;
  const isToday = period === 'Today';

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        <Text style={styles.title}>Earnings</Text>

        <View style={styles.periodRow}>
          {PERIODS.map((item) => (
            <Pressable
              key={item}
              onPress={() => setPeriod(item)}
              style={[styles.periodButton, period === item && styles.periodButtonActive]}
            >
              <Text style={[styles.periodText, period === item && styles.periodTextActive]}>{item}</Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>
            {`${period} earnings${isToday ? ' • local sample' : ' • backend history unavailable'}`}
          </Text>
          <Text style={styles.summaryAmount}>
            {isToday ? `₹${todayEarningsInr.toLocaleString('en-IN')}` : '—'}
          </Text>
          <View style={styles.summaryStats}>
            <View style={styles.summaryStat}>
              <Text style={styles.summaryStatValue}>{isToday ? completedCount : '—'}</Text>
              <Text style={styles.summaryStatLabel}>Trips</Text>
            </View>
            <View style={styles.summaryStat}>
              <Text style={styles.summaryStatValue}>
                {isToday ? `₹${averagePerTrip}` : '—'}
              </Text>
              <Text style={styles.summaryStatLabel}>Avg / trip</Text>
            </View>
            <View style={styles.summaryStat}>
              <Text style={styles.summaryStatValue}>
                {isToday ? `${totalDistanceKm} km` : '—'}
              </Text>
              <Text style={styles.summaryStatLabel}>Distance</Text>
            </View>
          </View>
        </View>

        <View style={styles.incentiveCard}>
          <View style={styles.incentiveIcon}>
            <Ionicons name="information-circle-outline" size={22} color={COLORS.brandGoldText} />
          </View>
          <View style={styles.incentiveCopy}>
            <Text style={styles.incentiveTitle}>Incentives and rider wallet</Text>
            <Text style={styles.incentiveText}>
              Incentive rules, wallet balance, and withdrawals need rider backend support.
            </Text>
          </View>
          <Text style={styles.incentiveProgress}>—</Text>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Recent completed rides</Text>
          <Text style={styles.viewAll}>Local sample</Text>
        </View>

        {recentTrips.length ? recentTrips.map((trip) => (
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
              <Text style={styles.tripStatus}>Sample estimate</Text>
            </View>
          </View>
        )) : (
          <View style={styles.emptyCard}>
            <Text style={styles.tripMeta}>Completed ride history is not available.</Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F7F7F5' },
  content: { paddingTop: 18, paddingBottom: 28, gap: 14 },
  title: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 24, color: COLORS.textPrimary },
  periodRow: { flexDirection: 'row', backgroundColor: COLORS.white, borderRadius: RADII.pill, borderWidth: 1, borderColor: COLORS.borderLight, padding: 4 },
  periodButton: { flex: 1, height: 38, borderRadius: RADII.pill, alignItems: 'center', justifyContent: 'center' },
  periodButtonActive: { backgroundColor: COLORS.brandYellow },
  periodText: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 12, color: COLORS.textMuted },
  periodTextActive: { color: COLORS.textPrimary },
  summaryCard: { backgroundColor: COLORS.textPrimary, borderRadius: 18, padding: 18 },
  summaryLabel: { fontFamily: FONT_FAMILIES.poppinsMedium, fontSize: 13, color: '#D1D5DB' },
  summaryAmount: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 34, color: COLORS.brandYellow, marginTop: 2 },
  summaryStats: { flexDirection: 'row', marginTop: 14, borderTopWidth: 1, borderTopColor: '#454545', paddingTop: 14 },
  summaryStat: { flex: 1, alignItems: 'center' },
  summaryStatValue: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 15, color: COLORS.white },
  summaryStatLabel: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 10, color: '#C7C7C7' },
  incentiveCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.creamTag, borderWidth: 1, borderColor: '#FDE68A', borderRadius: 16, padding: 14 },
  incentiveIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: COLORS.brandYellow, alignItems: 'center', justifyContent: 'center' },
  incentiveCopy: { flex: 1, marginHorizontal: 10 },
  incentiveTitle: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 13, color: COLORS.textPrimary },
  incentiveText: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 11, color: COLORS.textMuted },
  incentiveProgress: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 12, color: COLORS.brandGoldText },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  sectionTitle: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 17, color: COLORS.textPrimary },
  viewAll: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 12, color: COLORS.brandGoldText },
  tripCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.borderLight, borderRadius: 14, padding: 12 },
  emptyCard: { alignItems: 'center', backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.borderLight, borderRadius: 14, padding: 16 },
  tripIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: COLORS.creamTag, alignItems: 'center', justifyContent: 'center' },
  tripCopy: { flex: 1, marginHorizontal: 10 },
  tripRoute: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 12, color: COLORS.textPrimary },
  tripMeta: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 10, color: COLORS.textMuted, marginTop: 2 },
  tripAmountCol: { alignItems: 'flex-end' },
  tripAmount: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 13, color: COLORS.textPrimary },
  tripStatus: { fontFamily: FONT_FAMILIES.poppinsMedium, fontSize: 9, color: COLORS.successGreen },
});
