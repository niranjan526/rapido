import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { COLORS, FONT_FAMILIES, RADII } from '@/constants/theme';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';

const PERIODS = ['Today', 'Week', 'Month'] as const;

const TRIPS = [
  { id: 'URT-4821', time: '10:42 AM', route: 'Hitech City → Gachibowli', amount: '₹248', status: 'Completed' },
  { id: 'URT-4819', time: '9:58 AM', route: 'Kondapur → Madhapur', amount: '₹186', status: 'Completed' },
  { id: 'URT-4812', time: '8:36 AM', route: 'Jubliee Hills → Banjara Hills', amount: '₹315', status: 'Completed' },
];

export function RiderEarningsScreen() {
  const { horizontalPadding } = useResponsiveLayout();
  const [period, setPeriod] = useState<(typeof PERIODS)[number]>('Today');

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
          <Text style={styles.summaryLabel}>{period} earnings</Text>
          <Text style={styles.summaryAmount}>{period === 'Today' ? '₹1,248' : period === 'Week' ? '₹8,645' : '₹32,780'}</Text>
          <View style={styles.summaryStats}>
            <View style={styles.summaryStat}>
              <Text style={styles.summaryStatValue}>{period === 'Today' ? '12' : period === 'Week' ? '86' : '342'}</Text>
              <Text style={styles.summaryStatLabel}>Trips</Text>
            </View>
            <View style={styles.summaryStat}>
              <Text style={styles.summaryStatValue}>{period === 'Today' ? '₹104' : period === 'Week' ? '₹100' : '₹96'}</Text>
              <Text style={styles.summaryStatLabel}>Avg / trip</Text>
            </View>
            <View style={styles.summaryStat}>
              <Text style={styles.summaryStatValue}>{period === 'Today' ? '42 km' : period === 'Week' ? '298 km' : '1,184 km'}</Text>
              <Text style={styles.summaryStatLabel}>Distance</Text>
            </View>
          </View>
        </View>

        <View style={styles.incentiveCard}>
          <View style={styles.incentiveIcon}>
            <Ionicons name="gift-outline" size={22} color={COLORS.brandGoldText} />
          </View>
          <View style={styles.incentiveCopy}>
            <Text style={styles.incentiveTitle}>Daily incentive</Text>
            <Text style={styles.incentiveText}>Complete 3 more trips to earn ₹300</Text>
          </View>
          <Text style={styles.incentiveProgress}>12/15</Text>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Recent trips</Text>
          <Text style={styles.viewAll}>View all</Text>
        </View>

        {TRIPS.map((trip) => (
          <View key={trip.id} style={styles.tripCard}>
            <View style={styles.tripIcon}>
              <Ionicons name="bicycle" size={18} color={COLORS.textPrimary} />
            </View>
            <View style={styles.tripCopy}>
              <Text style={styles.tripRoute}>{trip.route}</Text>
              <Text style={styles.tripMeta}>{trip.time} • {trip.id}</Text>
            </View>
            <View style={styles.tripAmountCol}>
              <Text style={styles.tripAmount}>{trip.amount}</Text>
              <Text style={styles.tripStatus}>{trip.status}</Text>
            </View>
          </View>
        ))}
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
  tripIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: COLORS.creamTag, alignItems: 'center', justifyContent: 'center' },
  tripCopy: { flex: 1, marginHorizontal: 10 },
  tripRoute: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 12, color: COLORS.textPrimary },
  tripMeta: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 10, color: COLORS.textMuted, marginTop: 2 },
  tripAmountCol: { alignItems: 'flex-end' },
  tripAmount: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 13, color: COLORS.textPrimary },
  tripStatus: { fontFamily: FONT_FAMILIES.poppinsMedium, fontSize: 9, color: COLORS.successGreen },
});
