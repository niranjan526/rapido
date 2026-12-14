import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Pressable, Share, StyleSheet, Text, View } from 'react-native';

import { AppHeader, PrimaryButton, ScreenContainer, StatusBadge } from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useRiderProfile } from '@/hooks/RiderProfileContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { SHADOWS } from '@/styles/shadows';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'RiderIncentives'>;

const PERKS = [
  {
    id: 'health',
    badge: 'COVERED 100%',
    title: 'Captain Health Shield',
    desc: 'Cashless hospital coverage for you and family.',
    icon: 'medkit-outline' as const,
  },
  {
    id: 'accident',
    badge: 'ACTIVE ON RIDES',
    title: 'Accidental Insurance',
    desc: 'Automatic protection on every active Ultra Rapido trip.',
    icon: 'shield-checkmark-outline' as const,
  },
  {
    id: 'fuel',
    badge: 'DAILY SAVINGS',
    title: 'Fuel & EV Charging Perks',
    desc: 'Cashback at partner fuel pumps and charging stations.',
    icon: 'flame-outline' as const,
  },
];

export function RiderIncentivesScreen({ navigation }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const { accessFeeActive, activateAccessFee, incentivesEarnedInr, profile } =
    useRiderProfile();
  const [tab, setTab] = useState<'Daily' | 'Weekly' | 'Perks'>('Daily');

  const handleRefer = async () => {
    await Share.share({
      message: `Join Ultra Rapido as a Rider Captain using my code ${profile.captainId} and earn ₹900 bonus on your first 25 rides!`,
    });
  };

  return (
    <ScreenContainer scrollable backgroundColor="#F7F7F5" edges={['top', 'bottom']}>
      <AppHeader
        title="Incentives & Perks"
        onBackPress={() => navigation.goBack()}
        backgroundColor={COLORS.white}
        showBottomBorder
      />

      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        <View style={styles.heroCard}>
          <View>
            <Text style={styles.heroLabel}>INCENTIVES EARNED (THIS MONTH)</Text>
            <Text style={styles.heroValue}>{`₹${incentivesEarnedInr.toLocaleString('en-IN')}`}</Text>
          </View>
          <StatusBadge label="Tier 1 Captain" variant="upcoming" />
        </View>

        <View style={styles.tabRow}>
          {(['Daily', 'Weekly', 'Perks'] as const).map((item) => {
            const active = tab === item;
            return (
              <Pressable
                key={item}
                onPress={() => setTab(item)}
                style={[styles.tabBtn, active && styles.tabBtnActive]}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>{item}</Text>
              </Pressable>
            );
          })}
        </View>

        {tab === 'Daily' ? (
          <>
            <View style={styles.card}>
              <View style={styles.cardTop}>
                <View style={styles.iconBadge}>
                  <Ionicons name="flash" size={20} color={COLORS.brandGoldText} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle}>₹0 Commission Access Pass</Text>
                  <Text style={styles.cardSub}>
                    Keep 100% of your eligible ride fares today for a ₹29 daily pass.
                  </Text>
                </View>
                <StatusBadge
                  label={accessFeeActive ? 'ACTIVE' : '₹29 / DAY'}
                  variant={accessFeeActive ? 'promo' : 'pending'}
                />
              </View>
              <PrimaryButton
                label={accessFeeActive ? 'Access Pass Activated' : 'Activate ₹0 Commission'}
                onPress={activateAccessFee}
                disabled={accessFeeActive}
              />
            </View>

            <View style={styles.card}>
              <View style={styles.cardTop}>
                <View style={styles.iconBadge}>
                  <Ionicons name="trophy-outline" size={20} color={COLORS.brandGoldText} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle}>Daily Ride Milestone</Text>
                  <Text style={styles.cardSub}>Complete 15 trips today to unlock ₹300 bonus.</Text>
                </View>
                <Text style={styles.progressText}>12 / 15</Text>
              </View>
              <View style={styles.track}>
                <View style={[styles.fill, { width: '80%' }]} />
              </View>
            </View>
          </>
        ) : null}

        {tab === 'Weekly' ? (
          <View style={styles.card}>
            <View style={styles.cardTop}>
              <View style={styles.iconBadge}>
                <Ionicons name="medal-outline" size={20} color={COLORS.brandGoldText} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>Weekly Ultra Pass Streak</Text>
                <Text style={styles.cardSub}>
                  Complete 100 trips or 25 Ultra Pass commutes this week for ₹1,000 bonus.
                </Text>
              </View>
              <Text style={styles.progressText}>86 / 100</Text>
            </View>
            <View style={styles.track}>
              <View style={[styles.fill, { width: '86%' }]} />
            </View>
          </View>
        ) : null}

        {tab === 'Perks' ? (
          <View style={{ gap: SPACING.sm }}>
            {PERKS.map((perk) => (
              <View key={perk.id} style={styles.card}>
                <View style={styles.cardTop}>
                  <View style={styles.iconBadge}>
                    <Ionicons name={perk.icon} size={20} color={COLORS.brandGoldText} />
                  </View>
                  <View style={{ flex: 1, gap: 3 }}>
                    <StatusBadge label={perk.badge} variant="promo" />
                    <Text style={styles.cardTitle}>{perk.title}</Text>
                    <Text style={styles.cardSub}>{perk.desc}</Text>
                  </View>
                </View>
              </View>
            ))}
          </View>
        ) : null}

        <View style={styles.referCard}>
          <View style={{ flex: 1 }}>
            <Text style={styles.referTitle}>Refer a Captain & Earn ₹900</Text>
            <Text style={styles.referSub}>
              {`Share referral code ${profile.captainId} with fellow riders.`}
            </Text>
          </View>
          <PrimaryButton
            label="Invite"
            variant="dark"
            onPress={() => void handleRefer()}
            style={styles.referBtn}
          />
        </View>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: SPACING.lg, paddingBottom: SPACING.xxl, gap: SPACING.md },
  heroCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COLORS.textPrimary,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
  },
  heroLabel: { fontFamily: FONT_FAMILIES.poppinsMedium, fontSize: 10, color: '#D1D5DB' },
  heroValue: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 28, color: COLORS.brandYellow, marginTop: 2 },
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
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBadge: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.creamTag,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 14, color: COLORS.textPrimary },
  cardSub: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 11.5, color: COLORS.textMuted, marginTop: 2 },
  progressText: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 13, color: COLORS.brandGoldText },
  track: { height: 8, borderRadius: 4, backgroundColor: COLORS.surfaceMuted, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: COLORS.brandYellow, borderRadius: 4 },
  referCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.creamTag,
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: RADII.md,
    padding: SPACING.lg,
  },
  referTitle: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 14, color: COLORS.textPrimary },
  referSub: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 11.5, color: COLORS.textSecondary, marginTop: 2 },
  referBtn: { minHeight: 40, paddingHorizontal: 16 },
});
