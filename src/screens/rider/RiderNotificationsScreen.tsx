import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ScreenContainer } from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useRiderState } from '@/hooks/RiderContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'RiderNotifications'>;

interface RiderNotificationItem {
  id: string;
  rideId: string;
  title: string;
  detail: string;
  timestamp: string;
  kind: 'request' | 'schedule' | 'assignment' | 'cancelled';
}

const ICONS: Record<RiderNotificationItem['kind'], keyof typeof Ionicons.glyphMap> = {
  request: 'car-outline',
  schedule: 'calendar-outline',
  assignment: 'swap-horizontal-outline',
  cancelled: 'close-circle-outline',
};

export function RiderNotificationsScreen({ navigation }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const { incomingRequests, rides } = useRiderState();

  const items = useMemo<RiderNotificationItem[]>(() => {
    const requestItems = incomingRequests.map((ride) => ({
      id: `request-${ride.id}`,
      rideId: ride.id,
      title: ride.isPassRide ? 'Pass ride request' : 'Ride request',
      detail: `${ride.customerName} • ${ride.pickupAddress} → ${ride.dropAddress}`,
      timestamp: ride.dateLabel,
      kind: 'request' as const,
    }));

    const scheduleItems = rides.flatMap((ride) =>
      (ride.scheduleChanges ?? []).map((change, index) => ({
        id: `schedule-${ride.id}-${index}`,
        rideId: ride.id,
        title: ride.isPassRide ? 'Pass ride schedule updated' : 'Ride schedule updated',
        detail: `${ride.customerName} • ${change.previousScheduleLabel} → ${change.updatedScheduleLabel}`,
        timestamp: change.changedAtLabel,
        kind: 'schedule' as const,
      }))
    );

    const assignmentItems = rides.flatMap((ride) =>
      (ride.assignmentHistory ?? []).map((change, index) => ({
        id: `assignment-${ride.id}-${index}`,
        rideId: ride.id,
        title: change.status.replace(/_/g, ' ').toUpperCase(),
        detail: `${ride.customerName} • ${ride.id}${change.riderName ? ` • ${change.riderName}` : ''}`,
        timestamp: change.timestampLabel,
        kind: 'assignment' as const,
      }))
    );

    const cancellationItems = rides
      .filter((ride) => ride.status === 'cancelled')
      .map((ride) => ({
        id: `cancelled-${ride.id}`,
        rideId: ride.id,
        title: 'Ride cancelled',
        detail: `${ride.customerName} • ${ride.pickupAddress} → ${ride.dropAddress}`,
        timestamp: ride.dateLabel,
        kind: 'cancelled' as const,
      }));

    return [...requestItems, ...scheduleItems, ...assignmentItems, ...cancellationItems];
  }, [incomingRequests, rides]);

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
        <View style={styles.headerCopy}>
          <Text style={styles.title}>Rider Notifications</Text>
          <Text style={styles.subtitle}>Local queue events • push sync pending</Text>
        </View>
      </View>

      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        {items.length > 0 ? (
          items.map((item) => (
            <Pressable
              key={item.id}
              onPress={() =>
                navigation.navigate('RiderRideDetail', { rideId: item.rideId })
              }
              accessibilityRole="button"
              style={({ pressed }) => [styles.notificationCard, pressed && styles.pressed]}
            >
              <View style={styles.iconCircle}>
                <Ionicons name={ICONS[item.kind]} size={19} color={COLORS.brandGoldText} />
              </View>
              <View style={styles.notificationCopy}>
                <Text style={styles.notificationTitle}>{item.title}</Text>
                <Text style={styles.notificationDetail}>{item.detail}</Text>
                <Text style={styles.timestamp}>{item.timestamp}</Text>
              </View>
              <Ionicons name="chevron-forward" size={15} color={COLORS.textMuted} />
            </Pressable>
          ))
        ) : (
          <View style={styles.emptyCard}>
            <Ionicons name="notifications-off-outline" size={30} color={COLORS.textMuted} />
            <Text style={styles.emptyTitle}>No rider updates</Text>
            <Text style={styles.emptyDetail}>
              Ride dispatch, schedule notifications, and push delivery are not connected.
              New local sample requests will appear here.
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
    gap: SPACING.md,
    minHeight: 72,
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
  headerCopy: {
    flex: 1,
  },
  title: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 18,
    color: COLORS.textPrimary,
  },
  subtitle: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 10,
    color: COLORS.textMuted,
  },
  content: {
    paddingTop: SPACING.lg,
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
    fontSize: 12,
    color: COLORS.textPrimary,
  },
  notificationDetail: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 10,
    color: COLORS.textSecondary,
  },
  timestamp: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 9,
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
    fontSize: 11,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.84,
  },
});
