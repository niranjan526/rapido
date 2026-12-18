import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AppHeader, PrimaryButton, ScreenContainer, SectionCard } from '@/components';
import { COLORS, FONT_FAMILIES, SPACING } from '@/constants/theme';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'TermsAndConditions'>;

const TERMS_SECTIONS = [
  {
    title: '1. Rider Eligibility & Account Security',
    body: 'Passengers must provide accurate contact details during verification. Never share your one-time verification code or 4-digit ride PIN before verifying the captain and vehicle plate.',
  },
  {
    title: '2. Ultra Pass & Scheduled Rides',
    body: 'Pass benefits apply to eligible city corridors and maximum distance limits specified in your plan. Scheduled rides may be modified or cancelled up to 12 hours ahead without penalty.',
  },
  {
    title: '3. Fares, Cancellations & Refunds',
    body: 'Displayed fares are estimates prior to trip completion. Approved cancellation fee waivers or refunds reflect in Ultra Wallet once payment settlement APIs are active.',
  },
  {
    title: '4. Safety & Privacy',
    body: 'Trusted contacts and trip summaries are shared only when explicitly triggered by you with required device permissions configured.',
  },
  {
    title: '5. Acceptable Use & Policy Updates',
    body: 'Riders and captains must maintain respectful conduct and comply with local traffic regulations. Continued use of Ultra Rapido following updated terms constitutes acceptance of the revised policy.',
  },
] as const;

export function TermsAndConditionsScreen({ navigation }: Props) {
  const { horizontalPadding } = useResponsiveLayout();

  return (
    <ScreenContainer scrollable backgroundColor={COLORS.canvasLight}>
      <AppHeader
        variant="back"
        title="Terms & Conditions"
        onBackPress={() => navigation.goBack()}
      />

      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        <Text style={styles.updatedText}>Effective December 2026 • Ultra Rapido India</Text>

        {TERMS_SECTIONS.map((sec) => (
          <SectionCard key={sec.title} style={styles.sectionCard}>
            <Text style={styles.secTitle}>{sec.title}</Text>
            <Text style={styles.secBody}>{sec.body}</Text>
          </SectionCard>
        ))}

        <PrimaryButton
          label="Need Clarification? Contact Support"
          variant="secondary"
          onPress={() => navigation.navigate('ContactSupport')}
        />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingTop: SPACING.md,
    paddingBottom: SPACING.xxl,
    gap: SPACING.md,
  },
  updatedText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 12,
    color: COLORS.textMuted,
  },
  sectionCard: {
    gap: 6,
  },
  secTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
  secBody: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13.5,
    lineHeight: 20,
    color: COLORS.textSecondary,
  },
});
