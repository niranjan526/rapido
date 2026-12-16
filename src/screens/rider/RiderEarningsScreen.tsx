import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AppHeader, PrimaryButton, ScreenContainer } from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useRiderState } from '@/hooks/RiderContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';

/**
 * Stack-routed Today's Earnings screen on `rider/dashboard`.
 */
export function RiderEarningsScreen() {
  const navigation = useNavigation();
  const { horizontalPadding } = useResponsiveLayout();
  const {
    todayEarningsInr,
    completedCount,
    rides,
    backendError,
    reloadDashboard,
  } = useRiderState();

  const recentTrips = rides.filter((ride) => ride.status === 'completed').slice(0, 5);

  return (
    <ScreenContainer scrollable backgroundColor="#F7F7F5" edges={['top', 'bottom']}>
      <AppHeader
        title="Today's Earnings"
        onBackPress={navigation.canGoBack() ? () => navigation.goBack() : undefined}
        backgroundColor={COLORS.white}
        showBottomBorder
      />

      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>Today&apos;s Earnings</Text>
          <Text style={styles.summaryAmount}>
            {todayEarningsInr === null
              ? '—'
              : `₹${todayEarningsInr.toLocaleString('en-IN')}`}
          </Text>
          <Text style={styles.tripsText}>
            {completedCount === null
              ? 'Completed rides: —'
              : `Completed rides: ${completedCount}`}
          </Text>
        </View>

        <Text style={styles.sectionTitle}>Completed Rides Today</Text>

        {recentTrips.length > 0 ? (
          recentTrips.map((trip) => (
            <View key={trip.id} style={styles.tripCard}>
              <View style={styles.tripIcon}>
                <Ionicons name="bicycle" size={18} color={COLORS.textPrimary} />
              </View>
              <View style={styles.tripCopy}>
                <Text style={styles.tripRoute} numberOfLines={1}>
                  {`${trip.pickupAddress} → ${trip.dropAddress}`}
                </Text>
                <Text style={styles.tripMeta}>{trip.dateLabel}</Text>
              </View>
              <Text style={styles.tripAmount}>
                {`₹${trip.fareInr + trip.bonusInr}`}
              </Text>
            </View>
          ))
        ) : (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>
              {backendError
                ? 'Live earnings are not connected yet.'
                : 'No completed rides recorded today.'}
            </Text>
            {backendError ? (
              <PrimaryButton
                label="Refresh"
                variant="secondary"
                onPress={() => void reloadDashboard()}
                style={{ width: '100%' }}
              />
            ) : null}
          </View>
        )}
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: SPACING.md, paddingBottom: SPACING.xxl, gap: SPACING.md },
  summaryCard: {
    backgroundColor: COLORS.textPrimary,
    borderRadius: RADII.lg,
    padding: 20,
    gap: 6,
  },
  summaryLabel: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13,
    color: '#D1D5DB',
  },
  summaryAmount: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 32,
    color: COLORS.brandYellow,
  },
  tripsText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12.5,
    color: COLORS.white,
  },
  sectionTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 15,
    color: COLORS.textPrimary,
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
  },
  tripAmount: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 15,
    color: COLORS.successGreen,
  },
  emptyCard: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.md,
    padding: 18,
    alignItems: 'center',
    gap: 10,
  },
  emptyText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12.5,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
});
