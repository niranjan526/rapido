import { Ionicons } from '@expo/vector-icons';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton, ScreenContainer } from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useRiderProfile } from '@/hooks/RiderProfileContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import type { MainTabParamList } from '@/types';

type Props = BottomTabScreenProps<MainTabParamList, 'MyRidesTab'>;

type RideFilter = 'upcoming' | 'active' | 'completed' | 'cancelled';

const FILTERS: { key: RideFilter; label: string }[] = [
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'active', label: 'Active' },
  { key: 'completed', label: 'Completed' },
  { key: 'cancelled', label: 'Cancelled' },
];

/**
 * Lightweight My Rides tab placeholder on `rider/profile` keeping the 3-tab layout
 * consistent (`Home`, `My Rides`, `Profile`). Full My Rides & Ride Details live in `rider/dashboard`.
 */
export function RiderMyRidesScreen({ navigation }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const { orders, backendError, reloadProfile } = useRiderProfile();
  const [filter, setFilter] = useState<RideFilter>('active');

  const completedOrders = filter === 'completed' ? orders : [];

  return (
    <ScreenContainer scrollable backgroundColor="#F7F7F5" edges={['top']}>
      <View style={[styles.header, { paddingHorizontal: horizontalPadding }]}>
        <Text style={styles.title}>My Rides</Text>
      </View>

      <View style={[styles.filterBar, { paddingHorizontal: horizontalPadding }]}>
        {FILTERS.map((item) => {
          const active = filter === item.key;
          return (
            <Pressable
              key={item.key}
              onPress={() => setFilter(item.key)}
              style={[
                styles.filterBtn,
                active ? styles.filterBtnActive : styles.filterBtnIdle,
              ]}
            >
              <Text
                style={[
                  styles.filterText,
                  active ? styles.filterTextActive : styles.filterTextIdle,
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        {completedOrders.length > 0 ? (
          completedOrders.map((order) => (
            <View key={order.id} style={styles.rideCard}>
              <Text style={styles.dateText}>{order.dateTime}</Text>
              <Text style={styles.routeText}>{`${order.pickup} → ${order.drop}`}</Text>
              <Text style={styles.metaText}>{`${order.paymentMode} • ₹${order.netEarningInr}`}</Text>
            </View>
          ))
        ) : (
          <View style={styles.emptyCard}>
            <Ionicons name="bicycle-outline" size={32} color={COLORS.textMuted} />
            <Text style={styles.emptyTitle}>{`No ${filter} rides`}</Text>
            <Text style={styles.emptySub}>
              {backendError
                ? 'Live rides are not connected yet.'
                : `Your ${filter} rides will appear here.`}
            </Text>
            <PrimaryButton
              label={backendError ? 'Refresh' : 'Back to Home'}
              variant="secondary"
              onPress={() => {
                if (backendError) {
                  void reloadProfile();
                } else {
                  navigation.navigate('HomeTab');
                }
              }}
              style={{ width: '100%' }}
            />
          </View>
        )}
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    minHeight: 64,
    paddingVertical: SPACING.md,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
    justifyContent: 'center',
  },
  title: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 22,
    color: COLORS.textPrimary,
  },
  filterBar: {
    flexDirection: 'row',
    gap: 6,
    paddingVertical: SPACING.md,
  },
  filterBtn: {
    flex: 1,
    height: 38,
    borderRadius: RADII.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  filterBtnActive: {
    backgroundColor: COLORS.brandYellow,
    borderColor: COLORS.brandYellow,
  },
  filterBtnIdle: {
    backgroundColor: COLORS.white,
    borderColor: COLORS.borderLight,
  },
  filterText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 11.5,
  },
  filterTextActive: { color: COLORS.textPrimary },
  filterTextIdle: { color: COLORS.textSecondary },
  content: { gap: SPACING.md, paddingBottom: SPACING.xxl },
  rideCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.md,
    gap: 4,
  },
  dateText: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 11.5, color: COLORS.textMuted },
  routeText: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 13.5, color: COLORS.textPrimary },
  metaText: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 13, color: COLORS.successGreen },
  emptyCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.xl,
    alignItems: 'center',
    gap: SPACING.sm,
  },
  emptyTitle: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 15.5, color: COLORS.textPrimary },
  emptySub: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 12.5, color: COLORS.textSecondary, textAlign: 'center' },
});
