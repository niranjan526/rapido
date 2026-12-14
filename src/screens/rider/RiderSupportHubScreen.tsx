import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { AppHeader, PrimaryButton, ScreenContainer, StatusBadge } from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useRiderProfile } from '@/hooks/RiderProfileContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { SHADOWS } from '@/styles/shadows';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'RiderSupportHub'>;

const SUPPORT_TOPICS = [
  {
    id: 'payout',
    title: 'Payments, Wallet & Withdrawals',
    answer:
      'Withdrawals of ₹100 or more to your linked bank or UPI ID appear under Wallet Transaction History. Pending settlements clear within 24 hours.',
  },
  {
    id: 'pass',
    title: 'Ultra Pass Rides & Reassignment',
    answer:
      'Pass bookings show activation date, expiry date, and remaining rides. Always verify pass validity before accepting.',
  },
  {
    id: 'kyc',
    title: 'Documents & Vehicle Verification',
    answer:
      'Keep your Driving Licence, Vehicle RC, Insurance, Aadhaar, and PAN updated under Documents & KYC.',
  },
  {
    id: 'safety',
    title: 'On-Trip Safety & Emergency Desk',
    answer:
      'Use Safety Center for trusted contacts, SOS alerts, and 24/7 Captain priority support.',
  },
];

export function RiderSupportHubScreen({ navigation }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const { tickets } = useRiderProfile();
  const [query, setQuery] = useState('');
  const [openTopic, setOpenTopic] = useState<string | null>('payout');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return SUPPORT_TOPICS;
    return SUPPORT_TOPICS.filter(
      (t) => t.title.toLowerCase().includes(q) || t.answer.toLowerCase().includes(q)
    );
  }, [query]);

  return (
    <ScreenContainer scrollable backgroundColor="#F7F7F5" edges={['top', 'bottom']}>
      <AppHeader
        title="Help & Support"
        onBackPress={() => navigation.goBack()}
        backgroundColor={COLORS.white}
        showBottomBorder
      />

      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={18} color={COLORS.textMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search Captain FAQs & topics"
            placeholderTextColor={COLORS.textPlaceholder}
            style={styles.searchInput}
          />
        </View>

        <View style={styles.hotlineCard}>
          <View style={styles.hotlineIcon}>
            <Ionicons name="headset" size={22} color={COLORS.textPrimary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.hotlineTitle}>Captain Priority Support</Text>
            <Text style={styles.hotlineSub}>24/7 assistance for active trips & payouts</Text>
          </View>
          <Pressable
            onPress={() => navigation.navigate('ChatbotSupport')}
            style={styles.chatBtn}
          >
            <Text style={styles.chatBtnText}>Chat</Text>
          </Pressable>
        </View>

        <PrimaryButton
          label="Raise Payment or Settlement Issue"
          onPress={() => navigation.navigate('RiderRaiseIssue')}
        />

        {tickets.length > 0 ? (
          <View style={styles.ticketSection}>
            <Text style={styles.sectionTitle}>Recent Support Tickets</Text>
            {tickets.map((ticket) => (
              <View key={ticket.id} style={styles.ticketCard}>
                <View style={styles.ticketTop}>
                  <Text style={styles.ticketId}>{ticket.id}</Text>
                  <StatusBadge label="Submitted" variant="pending" />
                </View>
                <Text style={styles.ticketType}>{ticket.issueType}</Text>
                <Text style={styles.ticketMeta}>
                  {`${ticket.txnId} • ₹${ticket.amountInr} • ${ticket.createdAtLabel}`}
                </Text>
              </View>
            ))}
          </View>
        ) : null}

        <Text style={styles.sectionTitle}>Frequently Asked Questions</Text>
        {filtered.map((topic) => {
          const open = openTopic === topic.id;
          return (
            <Pressable
              key={topic.id}
              onPress={() => setOpenTopic(open ? null : topic.id)}
              style={styles.faqCard}
            >
              <View style={styles.faqHead}>
                <Text style={styles.faqTitle}>{topic.title}</Text>
                <Ionicons
                  name={open ? 'chevron-up' : 'chevron-down'}
                  size={18}
                  color={COLORS.textMuted}
                />
              </View>
              {open ? <Text style={styles.faqBody}>{topic.answer}</Text> : null}
            </Pressable>
          );
        })}
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: SPACING.lg, paddingBottom: SPACING.xxl, gap: SPACING.md },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.white,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    paddingHorizontal: 12,
    height: 46,
  },
  searchInput: { flex: 1, fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 13, color: COLORS.textPrimary },
  hotlineCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.creamTag,
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: RADII.lg,
    padding: SPACING.lg,
  },
  hotlineIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hotlineTitle: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 14, color: COLORS.textPrimary },
  hotlineSub: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 11.5, color: COLORS.textSecondary },
  chatBtn: {
    backgroundColor: COLORS.textPrimary,
    borderRadius: RADII.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  chatBtnText: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 12, color: COLORS.white },
  ticketSection: { gap: SPACING.sm },
  sectionTitle: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 15, color: COLORS.textPrimary, marginTop: 4 },
  ticketCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.md,
    gap: 4,
  },
  ticketTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  ticketId: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 12.5, color: COLORS.brandGoldText },
  ticketType: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 13, color: COLORS.textPrimary },
  ticketMeta: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 11, color: COLORS.textMuted },
  faqCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.lg,
    gap: 8,
    ...SHADOWS.cardSoft,
  },
  faqHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  faqTitle: { flex: 1, fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 13.5, color: COLORS.textPrimary },
  faqBody: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 12.5, lineHeight: 18, color: COLORS.textSecondary },
});
