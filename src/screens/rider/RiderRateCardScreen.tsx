import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AppHeader, ScreenContainer, StatusBadge } from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { SHADOWS } from '@/styles/shadows';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'RiderRateCard'>;

const RATE_TABLE = {
  'Bike Taxi': { base: 30, perKm: 12, timeRate: 1.5, waitRate: 1.0, minFare: 35 },
  Auto: { base: 40, perKm: 16, timeRate: 2.0, waitRate: 1.5, minFare: 50 },
  Cab: { base: 65, perKm: 22, timeRate: 2.5, waitRate: 2.0, minFare: 85 },
} as const;

const DISTANCE_PRESETS = [2, 5, 10, 15, 20] as const;

export function RiderRateCardScreen({ navigation }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const [vehicle, setVehicle] = useState<keyof typeof RATE_TABLE>('Bike Taxi');
  const [distKm, setDistKm] = useState(5);

  const rates = RATE_TABLE[vehicle];
  const extraKm = Math.max(0, distKm - 1.5);
  const grossFare = Math.max(rates.minFare, Math.round(rates.base + extraKm * rates.perKm));
  const platformCut = Math.round(grossFare * 0.1);
  const netTakeHome = grossFare - platformCut;

  return (
    <ScreenContainer scrollable backgroundColor="#F7F7F5" edges={['top', 'bottom']}>
      <AppHeader
        title="Rate Card & Calculator"
        onBackPress={() => navigation.goBack()}
        backgroundColor={COLORS.white}
        showBottomBorder
      />

      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        <View style={styles.zoneRow}>
          <StatusBadge label="Hyderabad • All Zones" variant="active" />
          <Text style={styles.noteText}>90 / 10 Partner Split</Text>
        </View>

        <View style={styles.tabRow}>
          {(Object.keys(RATE_TABLE) as (keyof typeof RATE_TABLE)[]).map((item) => {
            const active = vehicle === item;
            return (
              <Pressable
                key={item}
                onPress={() => setVehicle(item)}
                style={[styles.tabBtn, active && styles.tabBtnActive]}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>{item}</Text>
              </Pressable>
            );
          })}
        </View>

        {/* Fare Calculator */}
        <View style={styles.card}>
          <View style={styles.cardHead}>
            <View style={styles.iconRow}>
              <Ionicons name="calculator-outline" size={18} color={COLORS.brandGoldText} />
              <Text style={styles.cardTitle}>Estimated Take-Home</Text>
            </View>
            <Text style={styles.distValue}>{`${distKm.toFixed(1)} km`}</Text>
          </View>

          <View style={styles.stepperRow}>
            <Pressable
              onPress={() => setDistKm((d) => Math.max(1, Number((d - 1).toFixed(1))))}
              style={styles.stepBtn}
              accessibilityLabel="Decrease distance"
            >
              <Ionicons name="remove" size={18} color={COLORS.textPrimary} />
            </Pressable>
            <View style={styles.presetRow}>
              {DISTANCE_PRESETS.map((km) => (
                <Pressable
                  key={km}
                  onPress={() => setDistKm(km)}
                  style={[styles.presetChip, distKm === km && styles.presetChipActive]}
                >
                  <Text style={[styles.presetText, distKm === km && styles.presetTextActive]}>
                    {`${km} km`}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Pressable
              onPress={() => setDistKm((d) => Math.min(35, Number((d + 1).toFixed(1))))}
              style={styles.stepBtn}
              accessibilityLabel="Increase distance"
            >
              <Ionicons name="add" size={18} color={COLORS.textPrimary} />
            </Pressable>
          </View>

          <View style={styles.resultBox}>
            <View style={styles.resultCol}>
              <Text style={styles.resultLabel}>Gross Fare</Text>
              <Text style={styles.resultVal}>{`₹${grossFare}`}</Text>
            </View>
            <View style={styles.resultDivider} />
            <View style={styles.resultCol}>
              <Text style={styles.resultLabel}>Platform (10%)</Text>
              <Text style={styles.resultVal}>{`-₹${platformCut}`}</Text>
            </View>
            <View style={styles.resultDivider} />
            <View style={styles.resultCol}>
              <Text style={styles.resultLabel}>Net Take-Home</Text>
              <Text style={[styles.resultVal, { color: COLORS.brandYellow }]}>{`₹${netTakeHome}`}</Text>
            </View>
          </View>
        </View>

        {/* Rate Breakdown Table */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{`${vehicle} Standard Tariff`}</Text>
          <View style={styles.rateRow}>
            <Text style={styles.rateKey}>Base Fare (first 1.5 km)</Text>
            <Text style={styles.rateVal}>{`₹${rates.base}`}</Text>
          </View>
          <View style={styles.rateRow}>
            <Text style={styles.rateKey}>Per km beyond 1.5 km</Text>
            <Text style={styles.rateVal}>{`₹${rates.perKm} / km`}</Text>
          </View>
          <View style={styles.rateRow}>
            <Text style={styles.rateKey}>Ride Time Charge</Text>
            <Text style={styles.rateVal}>{`₹${rates.timeRate.toFixed(1)} / min`}</Text>
          </View>
          <View style={styles.rateRow}>
            <Text style={styles.rateKey}>Pickup Waiting (after 3 min free)</Text>
            <Text style={styles.rateVal}>{`₹${rates.waitRate.toFixed(1)} / min`}</Text>
          </View>
          <View style={styles.rateRow}>
            <Text style={styles.rateKey}>Minimum Guaranteed Fare</Text>
            <Text style={styles.rateVal}>{`₹${rates.minFare}`}</Text>
          </View>
        </View>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: SPACING.lg, paddingBottom: SPACING.xxl, gap: SPACING.md },
  zoneRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  noteText: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 11.5, color: COLORS.brandGoldText },
  tabRow: { flexDirection: 'row', backgroundColor: COLORS.white, borderRadius: RADII.pill, borderWidth: 1, borderColor: COLORS.borderLight, padding: 4 },
  tabBtn: { flex: 1, height: 38, borderRadius: RADII.pill, alignItems: 'center', justifyContent: 'center' },
  tabBtnActive: { backgroundColor: COLORS.brandYellow },
  tabText: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 12, color: COLORS.textMuted },
  tabTextActive: { color: COLORS.textPrimary },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.lg,
    gap: SPACING.md,
    ...SHADOWS.cardSoft,
  },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  iconRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cardTitle: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 15, color: COLORS.textPrimary },
  distValue: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 17, color: COLORS.brandGoldText },
  stepperRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stepBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.creamTag,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetRow: { flex: 1, flexDirection: 'row', justifyContent: 'space-between', gap: 4 },
  presetChip: {
    flex: 1,
    height: 34,
    borderRadius: RADII.sm,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetChipActive: { backgroundColor: COLORS.brandYellow },
  presetText: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 10.5, color: COLORS.textMuted },
  presetTextActive: { color: COLORS.textPrimary },
  resultBox: {
    flexDirection: 'row',
    backgroundColor: COLORS.textPrimary,
    borderRadius: RADII.md,
    padding: SPACING.md,
    alignItems: 'center',
  },
  resultCol: { flex: 1, alignItems: 'center' },
  resultLabel: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 10, color: '#D1D5DB' },
  resultVal: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 16, color: COLORS.white, marginTop: 2 },
  resultDivider: { width: 1, height: 28, backgroundColor: '#454545' },
  rateRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  rateKey: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 12.5, color: COLORS.textSecondary },
  rateVal: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 13, color: COLORS.textPrimary },
});
