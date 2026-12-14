import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AppHeader, PrimaryButton, ScreenContainer, StatusBadge } from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { SHADOWS } from '@/styles/shadows';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'RiderEarningsGuide'>;

const FAQS = [
  {
    q: 'When are weekly incentive bonuses credited?',
    a: 'Weekly milestone bonuses settle into your rider wallet automatically every Monday before 11:00 AM.',
  },
  {
    q: 'How are Ultra Pass rides settled?',
    a: 'Pass commutes credit your trip fare plus pass incentive directly to your wallet upon OTP-verified trip completion.',
  },
  {
    q: 'What if a customer cancels after I arrive at pickup?',
    a: 'You receive ₹25 cancellation protection in your wallet once 3 minutes of verified pickup wait time elapse.',
  },
  {
    q: 'How do bank and UPI withdrawals work?',
    a: 'Use Withdraw to Bank / UPI in the Wallet tab of My Earnings. Minimum withdrawal is ₹100.',
  },
];

export function RiderEarningsGuideScreen({ navigation }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <ScreenContainer scrollable backgroundColor="#F7F7F5" edges={['top', 'bottom']}>
      <AppHeader
        title="Earnings Guide"
        onBackPress={() => navigation.goBack()}
        backgroundColor={COLORS.white}
        showBottomBorder
      />

      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        <StatusBadge label="CAPTAIN ACADEMY" variant="pending" />
        <Text style={styles.heading}>How Your Earnings Work</Text>
        <Text style={styles.sub}>
          Understand base fare, pass ride incentives, waiting charges, and payout timing.
        </Text>

        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statKey}>PARTNER SPLIT</Text>
            <Text style={styles.statVal}>90%</Text>
            <Text style={styles.statNote}>100% with ₹0 Access Pass</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statKey}>MIN WITHDRAWAL</Text>
            <Text style={styles.statVal}>₹100</Text>
            <Text style={styles.statNote}>UPI or HDFC ••4821</Text>
          </View>
        </View>

        <View style={styles.faqList}>
          {FAQS.map((item, idx) => {
            const expanded = openIndex === idx;
            return (
              <Pressable
                key={item.q}
                onPress={() => setOpenIndex(expanded ? null : idx)}
                style={styles.faqCard}
              >
                <View style={styles.faqHead}>
                  <Text style={styles.faqQ}>{item.q}</Text>
                  <Ionicons
                    name={expanded ? 'chevron-up' : 'chevron-down'}
                    size={18}
                    color={COLORS.textMuted}
                  />
                </View>
                {expanded ? <Text style={styles.faqA}>{item.a}</Text> : null}
              </Pressable>
            );
          })}
        </View>

        <PrimaryButton
          label="Need Help With a Payout?"
          variant="secondary"
          onPress={() => navigation.navigate('RiderRaiseIssue')}
        />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: SPACING.lg, paddingBottom: SPACING.xxl, gap: SPACING.md },
  heading: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 21, color: COLORS.textPrimary },
  sub: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 13, color: COLORS.textMuted, lineHeight: 19 },
  statsRow: { flexDirection: 'row', gap: SPACING.md },
  statCard: {
    flex: 1,
    backgroundColor: COLORS.white,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.lg,
    gap: 2,
    ...SHADOWS.cardSoft,
  },
  statKey: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 10, color: COLORS.textMuted },
  statVal: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 22, color: COLORS.textPrimary },
  statNote: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 11, color: COLORS.successGreen },
  faqList: { gap: SPACING.sm },
  faqCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.lg,
    gap: 8,
  },
  faqHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  faqQ: { flex: 1, fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 13.5, color: COLORS.textPrimary },
  faqA: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 12.5, lineHeight: 18, color: COLORS.textSecondary },
});
