import { Ionicons } from '@expo/vector-icons';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  FigmaIcon,
  PrimaryButton,
  ScreenContainer,
  StatusBadge,
  showMobileAlert,
  showMobileToast,
} from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import {
  getRiderPassValidity,
  type RiderRideItem,
  useRiderState,
} from '@/hooks/RiderContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { SHADOWS } from '@/styles/shadows';
import type { MainTabParamList, RootStackParamList } from '@/types';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'HomeTab'>,
  NativeStackScreenProps<RootStackParamList>
>;

const RIDER_AVATAR = require('../../../assets/images/captain-lalith.png');

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function getRideTypeLabel(ride: RiderRideItem): string {
  if (!ride.isPassRide) return 'Normal Ride';
  if (ride.bookingType === 'distance_pass') return 'Distance Pass';
  return 'Route Pass';
}

/**
 * Simple, beginner-friendly Rider Home Dashboard:
 * - Header: Greeting with rider name, avatar, notification bell
 * - Large Availability control (Go Online / Go Offline)
 * - Today's Summary (Today's Earnings, Completed Rides, Rating)
 * - Focused Incoming Ride Request card (Accept Ride / Reject Ride)
 * - Quick Access (My Rides & Today's Earnings)
 */
export function RiderDashboardScreen({ navigation }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const { user } = useAppState();
  const {
    isLoading,
    isSyncing,
    backendError,
    lastMissedNotice,
    clearMissedNotice,
    isOnline,
    toggleOnline,
    todayEarningsInr,
    completedCount,
    riderRating,
    incomingRequests,
    rides,
    notifications,
    activeRide,
    reloadDashboard,
    acceptRequest,
    declineRequest,
  } = useRiderState();

  const firstName = (user.fullName || 'Rider').split(' ')[0];
  const nextRequest = incomingRequests[0];
  const unreadCount =
    notifications.filter((n) => n.isUnread).length ||
    incomingRequests.length +
      rides.filter((r) => (r.scheduleChanges?.length ?? 0) > 0).length;

  const handleToggleDuty = async () => {
    const res = await toggleOnline();
    if (!res.ok) {
      showMobileToast({
        title: 'Cannot Change Status',
        message: res.error || 'Live ride service is not connected right now.',
        tone: 'warning',
      });
      return;
    }
    showMobileToast({
      title: res.data ? 'You are Online' : 'You are Offline',
      message: res.data
        ? 'You will now receive new ride requests.'
        : 'New ride requests are paused.',
      tone: res.data ? 'success' : 'info',
    });
  };

  const handleAcceptRide = async (ride: RiderRideItem) => {
    const res = await acceptRequest(ride.id);
    if (res.ok && res.data) {
      navigation.navigate('RiderRideDetail', { rideId: res.data.id });
      return;
    }
    if (res.missed) {
      showMobileToast({
        title: 'Request Missed',
        message: 'Another rider accepted this ride or it expired.',
        tone: 'danger',
      });
      return;
    }
    showMobileAlert(
      'Unable to Accept Ride',
      'Please try again once your live connection is active.'
    );
  };

  const handleRejectRide = (ride: RiderRideItem) => {
    showMobileAlert(
      'Reject Ride?',
      `Do you want to reject this ride from ${ride.pickupAddress}?`,
      [
        { text: 'Keep', style: 'cancel' },
        {
          text: 'Reject Ride',
          style: 'destructive',
          onPress: () => {
            void declineRequest(ride.id).then((res) => {
              if (!res.ok) {
                showMobileToast({
                  title: 'Unable to Reject',
                  message: 'Could not update request status right now.',
                  tone: 'danger',
                });
              }
            });
          },
        },
      ]
    );
  };

  const passValidity =
    nextRequest && nextRequest.isPassRide
      ? getRiderPassValidity(nextRequest)
      : 'active';
  const requestAcceptable =
    !nextRequest?.isPassRide ||
    passValidity === 'active' ||
    passValidity === 'expiring_soon';

  return (
    <ScreenContainer scrollable backgroundColor="#F7F7F5" edges={['top']}>
      {/* Top Header: Avatar + Greeting, Bell */}
      <View style={[styles.header, { paddingHorizontal: horizontalPadding }]}>
        <Pressable
          onPress={() => navigation.navigate('ProfileTab')}
          accessibilityRole="button"
          accessibilityLabel="Open profile"
          style={({ pressed }) => [styles.identityRow, pressed && styles.pressed]}
        >
          <Image source={RIDER_AVATAR} style={styles.avatarImg} resizeMode="cover" />
          <View style={styles.greetingCol}>
            <Text style={styles.greetingSub}>{getTimeGreeting()}</Text>
            <Text style={styles.greetingName} numberOfLines={1}>
              {firstName}
            </Text>
          </View>
        </Pressable>

        <Pressable
          onPress={() => navigation.navigate('RiderNotifications')}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Notifications"
          style={({ pressed }) => [styles.bellBtn, pressed && styles.pressed]}
        >
          <FigmaIcon name="prof-bell" width={18} height={20} color={COLORS.textInk} />
          {unreadCount > 0 ? <View style={styles.bellBadge} /> : null}
        </Pressable>
      </View>

      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        {/* Large, Simple Availability Control */}
        <View
          style={[
            styles.availabilityCard,
            isOnline ? styles.availabilityCardOnline : styles.availabilityCardOffline,
          ]}
        >
          <View style={styles.availabilityTop}>
            <View style={styles.statusRow}>
              <View
                style={[
                  styles.statusDot,
                  isOnline ? styles.statusDotOnline : styles.statusDotOffline,
                ]}
              />
              <Text style={styles.statusTitle}>
                {isOnline ? 'You are Online' : 'You are Offline'}
              </Text>
            </View>
            <StatusBadge
              label={isOnline ? 'Online' : 'Offline'}
              variant={isOnline ? 'completed' : 'cancelled'}
            />
          </View>

          <Text style={styles.statusHelp}>
            {isOnline
              ? 'You can receive nearby ride requests.'
              : 'Go Online to start receiving ride requests.'}
          </Text>

          <Pressable
            onPress={() => void handleToggleDuty()}
            disabled={isSyncing}
            accessibilityRole="button"
            accessibilityLabel={isOnline ? 'Go Offline' : 'Go Online'}
            style={({ pressed }) => [
              styles.dutyActionBtn,
              isOnline ? styles.goOfflineBtn : styles.goOnlineBtn,
              pressed && styles.pressed,
            ]}
          >
            {isSyncing ? (
              <ActivityIndicator
                size="small"
                color={isOnline ? COLORS.textPrimary : COLORS.white}
              />
            ) : (
              <Ionicons
                name="power"
                size={18}
                color={isOnline ? COLORS.textPrimary : COLORS.white}
              />
            )}
            <Text
              style={[
                styles.dutyActionText,
                isOnline ? styles.goOfflineText : styles.goOnlineText,
              ]}
            >
              {isOnline ? 'Go Offline' : 'Go Online'}
            </Text>
          </Pressable>
        </View>

        {/* Missed Order Alert */}
        {lastMissedNotice ? (
          <View style={styles.missedCard}>
            <Ionicons name="alert-circle" size={18} color={COLORS.dangerRed} />
            <Text style={styles.missedText}>
              You missed the last ride request.
            </Text>
            <Pressable onPress={clearMissedNotice} hitSlop={8}>
              <Ionicons name="close" size={18} color={COLORS.textSecondary} />
            </Pressable>
          </View>
        ) : null}

        {/* Active Ride Shortcut if Rider already has a ride in progress */}
        {activeRide ? (
          <View style={styles.activeRideCard}>
            <View style={styles.activeRideTop}>
              <StatusBadge label="Current Ride" variant="upcoming" />
              <Text style={styles.activeRideType}>{getRideTypeLabel(activeRide)}</Text>
            </View>
            <Text style={styles.activeRideRoute} numberOfLines={2}>
              {`${activeRide.pickupAddress} → ${activeRide.dropAddress}`}
            </Text>
            <PrimaryButton
              label="Continue Current Ride"
              onPress={() =>
                navigation.navigate('RiderRideDetail', { rideId: activeRide.id })
              }
            />
          </View>
        ) : null}

        {/* Today's Summary (Earnings, Completed Rides, Rating only) */}
        <View style={styles.summaryCard}>
          <Text style={styles.cardHeading}>Today&apos;s Summary</Text>
          <View style={styles.summaryGrid}>
            <View style={styles.summaryCol}>
              <Text style={styles.summaryValue}>
                {todayEarningsInr === null
                  ? '—'
                  : `₹${todayEarningsInr.toLocaleString('en-IN')}`}
              </Text>
              <Text style={styles.summaryLabel}>Today&apos;s Earnings</Text>
            </View>
            <View style={styles.summaryDivider} />
            <View style={styles.summaryCol}>
              <Text style={styles.summaryValue}>
                {completedCount === null ? '—' : completedCount}
              </Text>
              <Text style={styles.summaryLabel}>Completed</Text>
            </View>
            <View style={styles.summaryDivider} />
            <View style={styles.summaryCol}>
              <View style={styles.ratingInline}>
                <Ionicons name="star" size={15} color="#F59E0B" />
                <Text style={styles.summaryValue}>
                  {riderRating === null ? '—' : riderRating.toFixed(1)}
                </Text>
              </View>
              <Text style={styles.summaryLabel}>Rating</Text>
            </View>
          </View>
        </View>

        {/* Incoming Ride Request Section */}
        {isLoading ? (
          <View style={styles.stateCard}>
            <ActivityIndicator size="small" color={COLORS.brandGoldText} />
            <Text style={styles.stateTitle}>Checking for rides...</Text>
          </View>
        ) : isOnline && nextRequest ? (
          <View style={styles.requestCard}>
            <View style={styles.requestTop}>
              <StatusBadge label="New Ride Request" variant="pending" />
              <Text style={styles.rideTypePill}>{getRideTypeLabel(nextRequest)}</Text>
            </View>

            <View style={styles.requestFareRow}>
              <Text style={styles.requestFare}>
                {`₹${nextRequest.fareInr + nextRequest.bonusInr}`}
              </Text>
              <Text style={styles.requestDistance}>{nextRequest.distanceKm}</Text>
            </View>

            {nextRequest.scheduledAtLabel ? (
              <View style={styles.schedulePill}>
                <Ionicons name="time-outline" size={14} color={COLORS.brandGoldText} />
                <Text style={styles.schedulePillText}>
                  {`Scheduled: ${nextRequest.scheduledAtLabel}`}
                </Text>
              </View>
            ) : null}

            <View style={styles.routeList}>
              <View style={styles.stopRow}>
                <View style={styles.pickupDot} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.stopCaption}>Pickup</Text>
                  <Text style={styles.stopText}>{nextRequest.pickupAddress}</Text>
                </View>
              </View>
              <View style={styles.stopRow}>
                <View style={styles.dropDot} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.stopCaption}>Drop</Text>
                  <Text style={styles.stopText}>{nextRequest.dropAddress}</Text>
                </View>
              </View>
            </View>

            <View style={styles.requestActions}>
              <PrimaryButton
                label="Reject Ride"
                variant="secondary"
                disabled={isSyncing}
                onPress={() => handleRejectRide(nextRequest)}
                style={styles.requestBtn}
              />
              <PrimaryButton
                label="Accept Ride"
                loading={isSyncing}
                disabled={isSyncing || !requestAcceptable}
                onPress={() => void handleAcceptRide(nextRequest)}
                style={styles.requestBtn}
              />
            </View>
          </View>
        ) : (
          <View style={styles.stateCard}>
            <Ionicons
              name={backendError ? 'cloud-offline-outline' : 'car-outline'}
              size={26}
              color={COLORS.textMuted}
            />
            <Text style={styles.stateTitle}>
              {backendError
                ? 'Live ride service is not connected'
                : isOnline
                  ? 'Waiting for ride requests'
                  : 'You are currently offline'}
            </Text>
            <Text style={styles.stateSub}>
              {backendError
                ? 'Pull or tap Refresh once the server is ready.'
                : isOnline
                  ? 'New ride requests will appear right here.'
                  : 'Tap Go Online above to start receiving rides.'}
            </Text>
            {backendError ? (
              <PrimaryButton
                label="Refresh"
                variant="secondary"
                onPress={() => void reloadDashboard()}
                style={styles.refreshBtn}
              />
            ) : null}
          </View>
        )}

        {/* Quick Access: My Rides & Today's Earnings */}
        <View style={styles.quickRow}>
          <Pressable
            onPress={() => navigation.navigate('MyRidesTab')}
            style={({ pressed }) => [styles.quickCard, pressed && styles.pressed]}
          >
            <View style={styles.quickIcon}>
              <Ionicons name="list-outline" size={20} color={COLORS.textPrimary} />
            </View>
            <Text style={styles.quickTitle}>My Rides</Text>
            <Text style={styles.quickSub}>View all rides</Text>
          </Pressable>

          <Pressable
            onPress={() =>
              navigation.navigate('RiderEarnings', { initialTab: 'earnings' })
            }
            style={({ pressed }) => [styles.quickCard, pressed && styles.pressed]}
          >
            <View style={styles.quickIcon}>
              <Ionicons name="wallet-outline" size={20} color={COLORS.textPrimary} />
            </View>
            <Text style={styles.quickTitle}>Today&apos;s Earnings</Text>
            <Text style={styles.quickSub}>Check payouts</Text>
          </Pressable>
        </View>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 70,
    paddingVertical: SPACING.sm,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  avatarImg: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 2,
    borderColor: COLORS.brandYellow,
  },
  greetingCol: {
    flex: 1,
  },
  greetingSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: COLORS.textMuted,
  },
  greetingName: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 17,
    color: COLORS.textPrimary,
  },
  bellBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  bellBadge: {
    position: 'absolute',
    top: 9,
    right: 9,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.dangerRed,
    borderWidth: 1.5,
    borderColor: COLORS.white,
  },
  content: {
    paddingTop: SPACING.md,
    paddingBottom: SPACING.xxl,
    gap: SPACING.md,
  },
  availabilityCard: {
    borderRadius: RADII.lg,
    padding: SPACING.md,
    gap: SPACING.sm,
    borderWidth: 1.5,
    ...SHADOWS.card,
  },
  availabilityCardOnline: {
    backgroundColor: '#F0FDF4',
    borderColor: '#86EFAC',
  },
  availabilityCardOffline: {
    backgroundColor: COLORS.white,
    borderColor: COLORS.borderLight,
  },
  availabilityTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  statusDotOnline: {
    backgroundColor: COLORS.successGreen,
  },
  statusDotOffline: {
    backgroundColor: COLORS.textMuted,
  },
  statusTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 16,
    color: COLORS.textPrimary,
  },
  statusHelp: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  dutyActionBtn: {
    height: 48,
    borderRadius: RADII.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 2,
  },
  goOnlineBtn: {
    backgroundColor: COLORS.successGreen,
  },
  goOfflineBtn: {
    backgroundColor: COLORS.brandYellow,
  },
  dutyActionText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 15,
  },
  goOnlineText: {
    color: COLORS.white,
  },
  goOfflineText: {
    color: COLORS.textPrimary,
  },
  missedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEE2E2',
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  missedText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12.5,
    color: '#991B1B',
  },
  activeRideCard: {
    backgroundColor: COLORS.white,
    borderWidth: 2,
    borderColor: COLORS.brandYellow,
    borderRadius: RADII.lg,
    padding: SPACING.md,
    gap: SPACING.sm,
    ...SHADOWS.card,
  },
  activeRideTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  activeRideType: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12,
    color: COLORS.brandGoldText,
  },
  activeRideRoute: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  summaryCard: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.lg,
    padding: SPACING.md,
    gap: SPACING.sm,
    ...SHADOWS.card,
  },
  cardHeading: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
  summaryGrid: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADII.md,
    paddingVertical: 12,
  },
  summaryCol: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 4,
  },
  summaryDivider: {
    width: 1,
    height: 28,
    backgroundColor: COLORS.borderLight,
  },
  ratingInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  summaryValue: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 16,
    color: COLORS.textPrimary,
  },
  summaryLabel: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  requestCard: {
    backgroundColor: COLORS.white,
    borderWidth: 2,
    borderColor: COLORS.brandYellow,
    borderRadius: RADII.lg,
    padding: SPACING.md,
    gap: SPACING.sm,
    ...SHADOWS.card,
  },
  requestTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rideTypePill: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 12,
    color: COLORS.brandGoldText,
    backgroundColor: '#FFFBEB',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.pill,
  },
  requestFareRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  requestFare: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 26,
    color: COLORS.textPrimary,
  },
  requestDistance: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 14,
    color: COLORS.textSecondary,
  },
  schedulePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFBEB',
    borderRadius: RADII.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  schedulePillText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12,
    color: COLORS.textPrimary,
  },
  routeList: {
    gap: SPACING.sm,
    paddingVertical: 4,
  },
  stopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  pickupDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.successGreen,
    marginTop: 5,
  },
  dropDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.dangerRed,
    marginTop: 5,
  },
  stopCaption: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 11,
    color: COLORS.textMuted,
  },
  stopText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 13.5,
    color: COLORS.textPrimary,
  },
  requestActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  requestBtn: {
    flex: 1,
  },
  stateCard: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    alignItems: 'center',
    gap: 8,
  },
  stateTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 15,
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
  stateSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12.5,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  refreshBtn: {
    width: '100%',
    marginTop: 4,
  },
  quickRow: {
    flexDirection: 'row',
    gap: 12,
  },
  quickCard: {
    flex: 1,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: 4,
  },
  quickIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: COLORS.creamTag,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  quickTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 13.5,
    color: COLORS.textPrimary,
  },
  quickSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    color: COLORS.textMuted,
  },
  pressed: {
    opacity: 0.88,
  },
});
