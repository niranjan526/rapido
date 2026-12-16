import { Ionicons } from '@expo/vector-icons';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton, ScreenContainer } from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import { useRiderProfile } from '@/hooks/RiderProfileContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import type { MainTabParamList, RootStackParamList } from '@/types';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'HomeTab'>,
  NativeStackScreenProps<RootStackParamList>
>;

/**
 * Simple Home summary stub in `rider/profile` matching the 3-tab structure.
 */
export function RiderDashboardScreen({ navigation }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const { user } = useAppState();
  const {
    todayEarningsInr,
    completedRidesToday,
    profile,
    backendError,
    reloadProfile,
  } = useRiderProfile();

  const firstName = (user.fullName || 'Rider').split(' ')[0];

  return (
    <ScreenContainer scrollable backgroundColor="#F7F7F5" edges={['top']}>
      <View style={[styles.header, { paddingHorizontal: horizontalPadding }]}>
        <View>
          <Text style={styles.greeting}>Hello</Text>
          <Text style={styles.name}>{firstName}</Text>
        </View>
      </View>

      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        <View style={styles.summaryCard}>
          <Text style={styles.cardHeading}>Today&apos;s Summary</Text>
          <View style={styles.metricRow}>
            <View style={styles.metric}>
              <Text style={styles.metricValue}>
                {todayEarningsInr === null
                  ? '—'
                  : `₹${todayEarningsInr.toLocaleString('en-IN')}`}
              </Text>
              <Text style={styles.metricLabel}>Today&apos;s Earnings</Text>
            </View>
            <View style={styles.metricDivider} />
            <View style={styles.metric}>
              <Text style={styles.metricValue}>
                {completedRidesToday === null ? '—' : completedRidesToday}
              </Text>
              <Text style={styles.metricLabel}>Completed</Text>
            </View>
            <View style={styles.metricDivider} />
            <View style={styles.metric}>
              <Text style={styles.metricValue}>
                {profile.rating === null ? '—' : profile.rating.toFixed(1)}
              </Text>
              <Text style={styles.metricLabel}>Rating</Text>
            </View>
          </View>
        </View>

        {backendError ? (
          <View style={styles.noticeCard}>
            <Ionicons name="cloud-offline-outline" size={20} color={COLORS.brandGoldText} />
            <Text style={styles.noticeText}>
              Live rider data is not connected yet.
            </Text>
            <PrimaryButton
              label="Refresh"
              variant="secondary"
              onPress={() => void reloadProfile()}
              style={{ width: '100%' }}
            />
          </View>
        ) : null}

        <View style={styles.quickRow}>
          <Pressable
            onPress={() => navigation.navigate('MyRidesTab')}
            style={styles.quickCard}
          >
            <Ionicons name="list-outline" size={20} color={COLORS.textPrimary} />
            <Text style={styles.quickTitle}>My Rides</Text>
            <Text style={styles.quickSub}>Upcoming & completed</Text>
          </Pressable>
          <Pressable
            onPress={() =>
              navigation.navigate('RiderEarnings', { initialTab: 'earnings' })
            }
            style={styles.quickCard}
          >
            <Ionicons name="cash-outline" size={20} color={COLORS.textPrimary} />
            <Text style={styles.quickTitle}>My Earnings</Text>
            <Text style={styles.quickSub}>Earnings & Wallet</Text>
          </Pressable>
        </View>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    minHeight: 68,
    paddingVertical: SPACING.md,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
    justifyContent: 'center',
  },
  greeting: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 12, color: COLORS.textMuted },
  name: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 18, color: COLORS.textPrimary },
  content: { paddingTop: SPACING.md, paddingBottom: SPACING.xxl, gap: SPACING.md },
  summaryCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  cardHeading: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 15, color: COLORS.textPrimary },
  metricRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADII.md,
    paddingVertical: 12,
  },
  metric: { flex: 1, alignItems: 'center', gap: 2 },
  metricDivider: { width: 1, backgroundColor: COLORS.borderLight },
  metricValue: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 16, color: COLORS.textPrimary },
  metricLabel: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 11, color: COLORS.textMuted },
  noticeCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.lg,
    alignItems: 'center',
    gap: 10,
  },
  noticeText: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 12.5, color: COLORS.textSecondary, textAlign: 'center' },
  quickRow: { flexDirection: 'row', gap: 12 },
  quickCard: {
    flex: 1,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: 4,
  },
  quickTitle: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 13.5, color: COLORS.textPrimary, marginTop: 4 },
  quickSub: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 11.5, color: COLORS.textMuted },
});
