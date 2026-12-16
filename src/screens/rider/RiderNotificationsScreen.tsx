import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ScreenContainer } from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { type RiderNotificationItem, useRiderState } from '@/hooks/RiderContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'RiderNotifications'>;

const ICONS: Record<RiderNotificationItem['kind'], keyof typeof Ionicons.glyphMap> = {
  request: 'car-outline',
  acceptance: 'checkmark-circle-outline',
  cancelled: 'close-circle-outline',
  schedule: 'calendar-outline',
  assignment: 'swap-horizontal-outline',
  earnings: 'cash-outline',
  wallet: 'wallet-outline',
  kyc: 'shield-checkmark-outline',
};

export function RiderNotificationsScreen({ navigation }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const {
    notifications,
    incomingRequests,
    rides,
    backendError,
    reloadDashboard,
  } = useRiderState();

  const items = useMemo<RiderNotificationItem[]>(() => {
    if (notifications.length > 0) {
      return notifications;
    }

    const requestItems: RiderNotificationItem[] = incomingRequests.map((ride) => ({
      id: `request-${ride.id}`,
      rideId: ride.id,
      title: 'New Ride Request',
      detail: `${ride.pickupAddress} → ${ride.dropAddress}`,
      timestampLabel: ride.dateLabel,
      kind: 'request',
    }));

    const scheduleItems: RiderNotificationItem[] = rides.flatMap((ride) =>
      (ride.scheduleChanges ?? []).map((change, index) => ({
        id: `schedule-${ride.id}-${index}`,
        rideId: ride.id,
        title: 'Ride Schedule Updated',
        detail: `${change.previousScheduleLabel} → ${change.updatedScheduleLabel}`,
        timestampLabel: change.changedAtLabel,
        kind: 'schedule',
      }))
    );

    const assignmentItems: RiderNotificationItem[] = rides
      .filter((ride) => ride.assignmentStatus === 'reassigned')
      .map((ride) => ({
        id: `reassigned-${ride.id}`,
        rideId: ride.id,
        title: 'Ride Reassigned',
        detail: `${ride.pickupAddress} → ${ride.dropAddress}`,
        timestampLabel: ride.dateLabel,
        kind: 'assignment',
      }));

    const cancellationItems: RiderNotificationItem[] = rides
      .filter((ride) => ride.status === 'cancelled')
      .map((ride) => ({
        id: `cancelled-${ride.id}`,
        rideId: ride.id,
        title: 'Ride Cancelled',
        detail: `${ride.pickupAddress} → ${ride.dropAddress}`,
        timestampLabel: ride.dateLabel,
        kind: 'cancelled',
      }));

    return [...requestItems, ...scheduleItems, ...assignmentItems, ...cancellationItems];
  }, [notifications, incomingRequests, rides]);

  return (
    <ScreenContainer scrollable backgroundColor="#F7F7F5" edges={['top', 'bottom']}>
      <View style={[styles.header, { paddingHorizontal: horizontalPadding }]}>
        <Pressable
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
        >
          <Ionicons name="arrow-back" size={19} color={COLORS.textPrimary} />
        </Pressable>
        <Text style={styles.title}>Notifications</Text>
        <Pressable onPress={() => void reloadDashboard()} style={styles.refreshBtn}>
          <Ionicons name="refresh" size={16} color={COLORS.textPrimary} />
        </Pressable>
      </View>

      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        {items.length > 0 ? (
          items.map((item) => (
            <Pressable
              key={item.id}
              onPress={() => {
                if (item.rideId) {
                  navigation.navigate('RiderRideDetail', { rideId: item.rideId });
                }
              }}
              accessibilityRole="button"
              style={({ pressed }) => [styles.notificationCard, pressed && styles.pressed]}
            >
              <View style={styles.iconCircle}>
                <Ionicons name={ICONS[item.kind]} size={19} color={COLORS.brandGoldText} />
              </View>
              <View style={styles.notificationCopy}>
                <Text style={styles.notificationTitle}>{item.title}</Text>
                <Text style={styles.notificationDetail}>{item.detail}</Text>
                <Text style={styles.timestamp}>{item.timestampLabel}</Text>
              </View>
              {item.rideId ? (
                <Ionicons name="chevron-forward" size={15} color={COLORS.textMuted} />
              ) : null}
            </Pressable>
          ))
        ) : (
          <View style={styles.emptyCard}>
            <Ionicons name="notifications-off-outline" size={30} color={COLORS.textMuted} />
            <Text style={styles.emptyTitle}>No notifications</Text>
            <Text style={styles.emptyDetail}>
              {backendError
                ? 'Live alerts are not connected yet.'
                : 'New ride requests, schedule changes, and updates will appear here.'}
            </Text>
          </View>
        )}
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 68,
    paddingVertical: SPACING.md,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 18,
    color: COLORS.textPrimary,
  },
  refreshBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    paddingTop: SPACING.md,
    paddingBottom: SPACING.xxl,
    gap: SPACING.sm,
  },
  notificationCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.md,
    backgroundColor: COLORS.white,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.creamTag,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notificationCopy: {
    flex: 1,
    gap: 2,
  },
  notificationTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  notificationDetail: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  timestamp: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 10.5,
    color: COLORS.textMuted,
  },
  emptyCard: {
    alignItems: 'center',
    gap: SPACING.sm,
    paddingVertical: SPACING.xxl,
    paddingHorizontal: SPACING.lg,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.md,
  },
  emptyTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
  emptyDetail: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 17,
  },
  pressed: {
    opacity: 0.88,
  },
});
