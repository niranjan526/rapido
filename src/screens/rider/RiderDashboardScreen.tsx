import { Ionicons } from '@expo/vector-icons';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton, ScreenContainer } from '@/components';
import { COLORS, FONT_FAMILIES, RADII } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import { useRiderProfile } from '@/hooks/RiderProfileContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import type { MainTabParamList } from '@/types';

type Props = BottomTabScreenProps<MainTabParamList, 'HomeTab'>;

/**
 * Lightweight Home summary stub inside `rider/profile` linking to My Earnings & Profile.
 * Full Rider Dashboard and My Rides live strictly in `rider/dashboard`.
 */
export function RiderDashboardScreen({ navigation }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const { user } = useAppState();
  const {
    todayEarningsInr,
    completedRidesToday,
    walletBalanceInr,
    backendError,
    reloadProfile,
  } = useRiderProfile();

  return (
    <ScreenContainer scrollable backgroundColor="#F7F7F5" edges={['top']}>
      <View style={[styles.header, { paddingHorizontal: horizontalPadding }]}>
        <View>
          <Text style={styles.greeting}>Captain Account</Text>
          <Text style={styles.name}>{user.fullName || 'Rider Account'}</Text>
        </View>
        <View style={styles.branchChip}>
          <Text style={styles.branchChipText}>Earnings & Profile</Text>
        </View>
      </View>

      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        <View style={styles.earningsCard}>
          <View style={styles.earningsTop}>
            <View>
              <Text style={styles.earningsLabel}>Today&apos;s earnings</Text>
              <Text style={styles.earningsAmount}>
                {todayEarningsInr === null
                  ? '—'
                  : `₹${todayEarningsInr.toLocaleString('en-IN')}`}
              </Text>
            </View>
            <Pressable onPress={() => navigation.navigate('EarningsTab')}>
              <View style={styles.earnedBadge}>
                <Text style={styles.earnedBadgeText}>Open Earnings →</Text>
              </View>
            </Pressable>
          </View>
          <View style={styles.metricRow}>
            <View style={styles.metric}>
              <Text style={styles.metricValue}>
                {completedRidesToday === null ? '—' : completedRidesToday}
              </Text>
              <Text style={styles.metricLabel}>Completed Today</Text>
            </View>
            <View style={styles.metricDivider} />
            <View style={styles.metric}>
              <Text style={styles.metricValue}>
                {walletBalanceInr === null
                  ? '—'
                  : `₹${walletBalanceInr.toLocaleString('en-IN')}`}
              </Text>
              <Text style={styles.metricLabel}>Wallet</Text>
            </View>
          </View>
        </View>

        <View style={styles.noticeCard}>
          <Ionicons name="information-circle-outline" size={20} color={COLORS.brandGoldText} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={styles.noticeTitle}>
              {backendError ? 'Backend Sync Pending' : 'Profile & Earnings Ready'}
            </Text>
            <Text style={styles.noticeSub}>
              {backendError ||
                'Manage your daily/monthly earnings, wallet ledger, vehicle details, KYC verification, and settings from the tabs below.'}
            </Text>
          </View>
        </View>

        <PrimaryButton
          label="Open My Earnings & Wallet"
          onPress={() => navigation.navigate('EarningsTab')}
        />
        <PrimaryButton
          label="Open Rider Profile & KYC"
          variant="secondary"
          onPress={() => navigation.navigate('ProfileTab')}
        />
        <PrimaryButton
          label="Retry Backend Sync"
          variant="secondary"
          onPress={() => void reloadProfile()}
        />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 72,
    paddingVertical: 14,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  greeting: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: COLORS.textMuted,
  },
  name: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 18,
    color: COLORS.textPrimary,
  },
  branchChip: {
    backgroundColor: COLORS.creamTag,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  branchChipText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 11,
    color: COLORS.brandGoldText,
  },
  content: {
    paddingTop: 16,
    paddingBottom: 28,
    gap: 12,
  },
  earningsCard: {
    backgroundColor: COLORS.textPrimary,
    borderRadius: RADII.lg,
    padding: 18,
    gap: 14,
  },
  earningsTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  earningsLabel: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: '#D1D5DB',
  },
  earningsAmount: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 28,
    color: COLORS.brandYellow,
  },
  earnedBadge: {
    backgroundColor: COLORS.brandYellow,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  earnedBadgeText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 11.5,
    color: COLORS.textPrimary,
  },
  metricRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.14)',
    paddingTop: 12,
  },
  metric: {
    flex: 1,
  },
  metricDivider: {
    width: 1,
    backgroundColor: 'rgba(255,255,255,0.16)',
    marginHorizontal: 12,
  },
  metricValue: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 16,
    color: COLORS.white,
  },
  metricLabel: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11,
    color: '#9CA3AF',
  },
  noticeCard: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: COLORS.brandYellow,
    borderRadius: RADII.md,
    padding: 14,
  },
  noticeTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  noticeSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    color: COLORS.textSecondary,
    lineHeight: 17,
  },
});
