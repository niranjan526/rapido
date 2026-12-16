import { Ionicons } from '@expo/vector-icons';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ImageBackground,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  FigmaIcon,
  PrimaryButton,
  ScreenContainer,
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

const MAP_BG = require('../../../assets/images/dashboard-map.png');
const RIDER_AVATAR = require('../../../assets/images/captain-lalith.png');

function formatCurrencyOrDash(value: number | null): string {
  return value === null ? '—' : `₹${value.toLocaleString('en-IN')}`;
}

function formatCountOrDash(value: number | null): string {
  return value === null ? '—' : String(value);
}

function getRemainingSeconds(expiresAtIso?: string, nowMs = Date.now()): number | null {
  if (!expiresAtIso) return null;
  const parsed = Date.parse(expiresAtIso);
  if (Number.isNaN(parsed)) return null;
  return Math.max(0, Math.ceil((parsed - nowMs) / 1000));
}

/**
 * Rider Captain Home Dashboard inspired by Rapido Captain workflows:
 * - Centered OFF DUTY / ON DUTY toggle pill
 * - Expandable Today's Summary & Pass Acceptance statistics
 * - Queue-based incoming ride requests with fare + bonus breakdown, expiry countdown & Accept/Reject
 * - Strict backend-connected states (loading, empty, sync-pending) without fabricated sample telemetry
 */
export function RiderDashboardScreen({ navigation }: Props) {
  const { horizontalPadding, isVeryCompact } = useResponsiveLayout();
  const { user } = useAppState();
  const {
    isLoading,
    isSyncing,
    backendError,
    lastMissedNotice,
    clearMissedNotice,
    isOnline,
    toggleOnline,
    currentZone,
    todayEarningsInr,
    completedCount,
    acceptedCount,
    totalDistanceKm,
    riderRating,
    passesAcceptedToday,
    passesAcceptedMonth,
    passesAcceptedTotal,
    lowWalletBalanceInr,
    incomingRequests,
    rides,
    notifications,
    activeRide,
    reloadDashboard,
    acceptRequest,
    declineRequest,
  } = useRiderState();

  const [summaryExpanded, setSummaryExpanded] = useState(true);
  const [selectedQueueIndex, setSelectedQueueIndex] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const hasExpiringRequests = incomingRequests.some((r) => Boolean(r.requestExpiresAtIso));
  useEffect(() => {
    if (!hasExpiringRequests) return;
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [hasExpiringRequests]);

  const activeRequest: RiderRideItem | undefined =
    incomingRequests[selectedQueueIndex] ?? incomingRequests[0];

  const handleToggleDuty = async () => {
    const res = await toggleOnline();
    if (!res.ok) {
      showMobileToast({
        title: 'Duty Status Unavailable',
        message: res.error ?? 'Backend dispatch is required to go ON DUTY.',
        tone: 'warning',
      });
      return;
    }
    showMobileToast({
      title: res.data ? 'You are now ON DUTY' : 'You are now OFF DUTY',
      message: res.data
        ? 'Listening for incoming customer & pass ride requests.'
        : 'New incoming ride requests are paused.',
      tone: res.data ? 'success' : 'info',
    });
  };

  const handleAcceptRequest = async (requestId: string) => {
    const res = await acceptRequest(requestId);
    if (res.ok && res.data) {
      navigation.navigate('RiderRideDetail', { rideId: res.data.id });
      return;
    }
    if (res.missed) {
      showMobileToast({
        title: 'You missed the order',
        message: res.error ?? 'This order expired or was accepted by another captain.',
        tone: 'danger',
      });
      return;
    }
    showMobileAlert(
      'Unable to Accept Ride',
      res.error ?? 'Could not confirm this ride assignment with the server.'
    );
  };

  const handleDeclineRequest = (request: RiderRideItem) => {
    showMobileAlert(
      'Reject Ride Request?',
      `Decline ${request.isPassRide ? 'pass booking' : 'ride'} ${request.id} (${request.pickupAddress})?`,
      [
        { text: 'Keep Reviewing', style: 'cancel' },
        {
          text: 'Reject Order',
          style: 'destructive',
          onPress: () => {
            void declineRequest(request.id).then((res) => {
              if (!res.ok) {
                showMobileToast({
                  title: 'Reject Failed',
                  message: res.error ?? 'Could not notify dispatch.',
                  tone: 'danger',
                });
              }
            });
          },
        },
      ]
    );
  };

  const unreadCount =
    notifications.filter((n) => n.isUnread).length ||
    incomingRequests.length +
      rides.filter((r) => (r.scheduleChanges?.length ?? 0) > 0).length;

  return (
    <ScreenContainer scrollable backgroundColor="#F7F7F5" edges={['top']}>
      {/* Captain Top Bar: Avatar + Greeting, Centered Duty Pill, Notifications */}
      <View style={[styles.header, { paddingHorizontal: horizontalPadding }]}>
        <Pressable
          onPress={() => navigation.navigate('ProfileTab')}
          accessibilityRole="button"
          accessibilityLabel="Open rider profile"
          style={({ pressed }) => [styles.identityBtn, pressed && styles.pressed]}
        >
          <View style={styles.avatarRing}>
            <Image source={RIDER_AVATAR} style={styles.avatarImg} resizeMode="cover" />
            <View
              style={[
                styles.avatarStatusDot,
                isOnline ? styles.avatarDotOnline : styles.avatarDotOffline,
              ]}
            />
          </View>
          <View style={styles.identityCopy}>
            <Text style={styles.greeting}>Captain</Text>
            <Text style={styles.name} numberOfLines={1}>
              {user.fullName || 'Rider Account'}
            </Text>
          </View>
        </Pressable>

        {/* Video 3 & 4 Duty Toggle Switch */}
        <Pressable
          onPress={() => void handleToggleDuty()}
          disabled={isSyncing}
          accessibilityRole="switch"
          accessibilityState={{ checked: isOnline }}
          accessibilityLabel={isOnline ? 'Switch Off Duty' : 'Switch On Duty'}
          style={({ pressed }) => [
            styles.dutyPill,
            isOnline ? styles.dutyPillOn : styles.dutyPillOff,
            pressed && styles.pressed,
          ]}
        >
          <View style={[styles.dutyDot, isOnline ? styles.dutyDotOn : styles.dutyDotOff]} />
          <Text style={[styles.dutyText, isOnline && styles.dutyTextOn]}>
            {isOnline ? 'ON DUTY' : 'OFF DUTY'}
          </Text>
          {isSyncing ? (
            <ActivityIndicator
              size="small"
              color={isOnline ? COLORS.white : COLORS.textInk}
            />
          ) : null}
        </Pressable>

        <Pressable
          onPress={() => navigation.navigate('RiderNotifications')}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Notifications"
          style={({ pressed }) => [styles.bellBtn, pressed && styles.pressed]}
        >
          <FigmaIcon name="prof-bell" width={17} height={20} color={COLORS.textInk} />
          {unreadCount > 0 ? <View style={styles.bellBadge} /> : null}
        </Pressable>
      </View>

      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        {/* Video 4: Low Wallet Balance Blocking Alert (shown only when reported by backend) */}
        {lowWalletBalanceInr !== null ? (
          <Pressable
            onPress={() => navigation.navigate('EarningsTab')}
            style={styles.lowBalanceCard}
          >
            <View style={styles.lowBalanceLeft}>
              <Text style={styles.lowBalanceTitle}>
                Low Balance - Orders may be paused
              </Text>
              <Text style={styles.lowBalanceSub}>
                {`Wallet balance: ₹${lowWalletBalanceInr.toLocaleString('en-IN')}`}
              </Text>
            </View>
            <View style={styles.lowBalanceBtn}>
              <Text style={styles.lowBalanceBtnText}>View Wallet →</Text>
            </View>
          </Pressable>
        ) : null}

        {/* Video 2: Missed / Expired Order Alert Banner */}
        {lastMissedNotice ? (
          <View style={styles.missedBanner}>
            <Ionicons name="alert-circle" size={20} color={COLORS.dangerRed} />
            <View style={{ flex: 1 }}>
              <Text style={styles.missedTitle}>You missed the order</Text>
              <Text style={styles.missedSub}>{lastMissedNotice}</Text>
            </View>
            <Pressable onPress={clearMissedNotice} hitSlop={8}>
              <Ionicons name="close" size={18} color={COLORS.textSecondary} />
            </Pressable>
          </View>
        ) : null}

        {/* Expandable Today Summary Strip (Video 3 + Section 4B) */}
        <View style={styles.todaySummaryCard}>
          <Pressable
            onPress={() => setSummaryExpanded((prev) => !prev)}
            accessibilityRole="button"
            style={styles.todayTopBar}
          >
            <View>
              <Text style={styles.todayTitle}>Today&apos;s Summary</Text>
              <Text style={styles.todayAmount}>{formatCurrencyOrDash(todayEarningsInr)}</Text>
            </View>
            <View style={styles.todayRight}>
              <View style={styles.ratingChip}>
                <Ionicons name="star" size={12} color={COLORS.brandYellow} />
                <Text style={styles.ratingChipText}>
                  {riderRating !== null ? riderRating.toFixed(1) : '—'}
                </Text>
              </View>
              <Ionicons
                name={summaryExpanded ? 'chevron-up' : 'chevron-down'}
                size={18}
                color={COLORS.white}
              />
            </View>
          </Pressable>

          {summaryExpanded ? (
            <View style={[styles.metricRow, isVeryCompact && styles.metricRowCompact]}>
              <View style={styles.metric}>
                <Text style={styles.metricValue}>{formatCountOrDash(completedCount)}</Text>
                <Text style={styles.metricLabel}>Completed</Text>
              </View>
              <View style={styles.metricDivider} />
              <View style={styles.metric}>
                <Text style={styles.metricValue}>{formatCountOrDash(acceptedCount)}</Text>
                <Text style={styles.metricLabel}>Accepted</Text>
              </View>
              <View style={styles.metricDivider} />
              <View style={styles.metric}>
                <Text style={styles.metricValue}>
                  {totalDistanceKm !== null ? `${totalDistanceKm} km` : '—'}
                </Text>
                <Text style={styles.metricLabel}>Distance</Text>
              </View>
              <View style={styles.metricDivider} />
              <View style={styles.metric}>
                <Text style={styles.metricValue}>
                  {formatCountOrDash(passesAcceptedToday)}
                </Text>
                <Text style={styles.metricLabel}>Pass Rides</Text>
              </View>
            </View>
          ) : null}
        </View>

        {/* Pass Acceptance Statistics (Section 4F: real backend counts only) */}
        <Pressable
          onPress={() => navigation.navigate('PassesTab')}
          accessibilityRole="button"
          style={({ pressed }) => [styles.passStatsCard, pressed && styles.pressed]}
        >
          <View style={styles.passStatsHeader}>
            <View style={styles.passHeaderLeft}>
              <View style={styles.passIconCircle}>
                <Ionicons name="ticket" size={16} color={COLORS.brandGoldText} />
              </View>
              <Text style={styles.passStatsTitle}>Pass Acceptance Statistics</Text>
            </View>
            <View style={styles.passViewLink}>
              <Text style={styles.passViewLinkText}>Passes</Text>
              <Ionicons name="chevron-forward" size={14} color={COLORS.textPrimary} />
            </View>
          </View>
          <View style={styles.passStatsRow}>
            <View style={styles.passStat}>
              <Text style={styles.passStatValue}>
                {formatCountOrDash(passesAcceptedToday)}
              </Text>
              <Text style={styles.passStatLabel}>Today</Text>
            </View>
            <View style={styles.passStatDivider} />
            <View style={styles.passStat}>
              <Text style={styles.passStatValue}>
                {formatCountOrDash(passesAcceptedMonth)}
              </Text>
              <Text style={styles.passStatLabel}>This Month</Text>
            </View>
            <View style={styles.passStatDivider} />
            <View style={styles.passStat}>
              <Text style={styles.passStatValue}>
                {formatCountOrDash(passesAcceptedTotal)}
              </Text>
              <Text style={styles.passStatLabel}>Total Accepted</Text>
            </View>
          </View>
        </Pressable>

        {/* Backend Connection / Loading Status */}
        {isLoading ? (
          <View style={styles.statusNoticeCard}>
            <ActivityIndicator size="small" color={COLORS.brandGoldText} />
            <Text style={styles.statusNoticeText}>
              Loading live dispatch status & assigned rides...
            </Text>
          </View>
        ) : backendError ? (
          <View style={styles.backendNoticeCard}>
            <Ionicons name="cloud-offline-outline" size={20} color={COLORS.brandGoldText} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.backendNoticeTitle}>Backend Sync Unavailable</Text>
              <Text style={styles.backendNoticeBody}>{backendError}</Text>
            </View>
            <Pressable
              onPress={() => void reloadDashboard()}
              style={styles.retryChip}
            >
              <Text style={styles.retryChipText}>Retry</Text>
            </Pressable>
          </View>
        ) : null}

        {/* Current Active Ride Shortcut Banner */}
        {activeRide ? (
          <Pressable
            onPress={() =>
              navigation.navigate('RiderRideDetail', { rideId: activeRide.id })
            }
            accessibilityRole="button"
            style={({ pressed }) => [styles.activeRideBanner, pressed && styles.pressed]}
          >
            <View style={{ flex: 1, gap: 3 }}>
              <View style={styles.activeBadgeRow}>
                <View style={styles.activePulseDot} />
                <Text style={styles.activeBadgeLabel}>
                  {activeRide.status === 'in_progress'
                    ? 'GO TO DROP • IN PROGRESS'
                    : activeRide.arrivedAtPickup
                      ? 'MEET CUSTOMER • VERIFY OTP'
                      : 'GO TO PICKUP ZONE'}
                </Text>
              </View>
              <Text style={styles.activeRideRoute} numberOfLines={1}>
                {`${activeRide.pickupAddress} → ${activeRide.dropAddress}`}
              </Text>
              <Text style={styles.activeRideMeta}>
                {`${activeRide.customerName} • ${
                  activeRide.isPassRide
                    ? activeRide.passTypeLabel ?? 'Pass Ride'
                    : `₹${activeRide.fareInr}`
                }`}
              </Text>
            </View>
            <View style={styles.openRideBtn}>
              <Text style={styles.openRideBtnText}>Open</Text>
              <Ionicons name="arrow-forward" size={14} color={COLORS.textPrimary} />
            </View>
          </Pressable>
        ) : null}

        {/* Zone & Availability Map Preview */}
        <View style={styles.mapCard}>
          <ImageBackground
            source={MAP_BG}
            style={styles.mapBg}
            imageStyle={styles.mapBgImg}
            resizeMode="cover"
          >
            <View style={styles.mapTopRow}>
              <View
                style={[
                  styles.availabilityBadge,
                  isOnline ? styles.availabilityOnline : styles.availabilityOffline,
                ]}
              >
                <View
                  style={[styles.dutyDot, isOnline ? styles.dutyDotOn : styles.dutyDotOff]}
                />
                <Text style={styles.availabilityText}>
                  {isOnline
                    ? `${incomingRequests.length} active order${incomingRequests.length === 1 ? '' : 's'}`
                    : 'Requests paused'}
                </Text>
              </View>
              <Pressable
                onPress={() => void reloadDashboard()}
                style={styles.refreshChip}
              >
                <Ionicons name="refresh" size={13} color={COLORS.textPrimary} />
                <Text style={styles.refreshChipText}>Sync</Text>
              </Pressable>
            </View>

            <View style={styles.locationBar}>
              <View style={styles.greenDot} />
              <Text style={styles.locationText} numberOfLines={1}>
                {currentZone || 'Operating zone awaiting backend sync'}
              </Text>
            </View>
          </ImageBackground>
        </View>

        {/* Duty-aware Incoming Requests Section (Videos 1, 2, 3, 4) */}
        {!isOnline ? (
          <View style={styles.offDutyCard}>
            <View style={styles.offDutyIconCircle}>
              <Ionicons name="power" size={26} color={COLORS.textMuted} />
            </View>
            <Text style={styles.offDutyTitle}>You are currently OFF DUTY</Text>
            <Text style={styles.offDutySubtitle}>
              Go ON DUTY to start receiving customer bookings, Route Pass commutes, and Distance Pass rides.
            </Text>
            <PrimaryButton
              label="Go ON DUTY"
              onPress={() => void handleToggleDuty()}
              loading={isSyncing}
              style={{ width: '100%' }}
            />
          </View>
        ) : incomingRequests.length === 0 ? (
          <View style={styles.emptyQueueCard}>
            <Ionicons name="radio-outline" size={26} color={COLORS.brandGoldText} />
            <Text style={styles.emptyQueueTitle}>No incoming ride requests</Text>
            <Text style={styles.emptyQueueSub}>
              {backendError
                ? 'Connect the rider dispatch backend to stream live customer requests.'
                : 'Stay online — nearby ride requests will appear here automatically.'}
            </Text>
          </View>
        ) : (
          <View style={styles.queueSection}>
            <View style={styles.queueHeaderRow}>
              <Text style={styles.sectionTitle}>
                {`${incomingRequests.length} Incoming ${incomingRequests.length === 1 ? 'Order' : 'Orders'}`}
              </Text>
              <Pressable
                onPress={() => navigation.navigate('MyRidesTab')}
                style={styles.viewAllLink}
              >
                <Text style={styles.viewAllText}>My Rides</Text>
                <Ionicons name="chevron-forward" size={14} color={COLORS.textPrimary} />
              </Pressable>
            </View>

            {/* Video 2 / 4 Multi-Order Queue Chips */}
            {incomingRequests.length > 1 ? (
              <View style={styles.queueRail}>
                {incomingRequests.map((req, idx) => {
                  const selected = req.id === activeRequest?.id;
                  const ttl = getRemainingSeconds(req.requestExpiresAtIso, nowMs);
                  return (
                    <Pressable
                      key={req.id}
                      onPress={() => setSelectedQueueIndex(idx)}
                      style={[styles.queueChip, selected && styles.queueChipActive]}
                    >
                      <Text
                        style={[
                          styles.queueChipFare,
                          selected && styles.queueChipFareActive,
                        ]}
                      >
                        {`₹${req.fareInr}${req.bonusInr > 0 ? `+₹${req.bonusInr}` : ''}`}
                      </Text>
                      {ttl !== null ? (
                        <Text style={styles.queueChipTtl}>{`${ttl}s`}</Text>
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            {/* Video 1, 2 & 4 Incoming Ride Request Card */}
            {activeRequest ? (
              <OrderRequestCard
                request={activeRequest}
                remainingSec={getRemainingSeconds(activeRequest.requestExpiresAtIso, nowMs)}
                busy={isSyncing}
                onAccept={() => void handleAcceptRequest(activeRequest.id)}
                onDecline={() => handleDeclineRequest(activeRequest)}
                onOpenDetails={() =>
                  navigation.navigate('RiderRideDetail', { rideId: activeRequest.id })
                }
              />
            ) : null}
          </View>
        )}
      </View>
    </ScreenContainer>
  );
}

function OrderRequestCard({
  request,
  remainingSec,
  busy,
  onAccept,
  onDecline,
  onOpenDetails,
}: {
  request: RiderRideItem;
  remainingSec: number | null;
  busy: boolean;
  onAccept: () => void;
  onDecline: () => void;
  onOpenDetails: () => void;
}) {
  const passValidity = request.isPassRide
    ? getRiderPassValidity(request)
    : undefined;
  const passAllowed =
    !request.isPassRide ||
    passValidity === 'active' ||
    passValidity === 'expiring_soon';

  return (
    <View style={styles.requestCard}>
      {/* Dark Charcoal Header Banner (Video 1 & 4) */}
      <View style={styles.requestBanner}>
        <View style={styles.requestBannerTop}>
          <View style={styles.vehicleChip}>
            <Ionicons name="bicycle" size={13} color={COLORS.textPrimary} />
            <Text style={styles.vehicleChipText}>{request.vehicleLabel}</Text>
          </View>

          {request.isPassRide ? (
            <View style={styles.passBadge}>
              <Ionicons name="ticket" size={11} color={COLORS.textPrimary} />
              <Text style={styles.passBadgeText}>
                {request.passTypeLabel?.toUpperCase() ?? 'PASS RIDE'}
              </Text>
            </View>
          ) : (
            <View style={styles.modeChip}>
              <Text style={styles.modeChipText}>{request.paymentMode}</Text>
            </View>
          )}
        </View>

        <View style={styles.fareBannerRow}>
          <View style={styles.fareHeadlineWrap}>
            <Text style={styles.fareBase}>{`₹${request.fareInr}`}</Text>
            {request.bonusInr > 0 ? (
              <Text style={styles.fareBonus}>{` + ₹${request.bonusInr}`}</Text>
            ) : null}
          </View>
          {request.scheduledAtLabel ? (
            <View style={styles.schedulePill}>
              <Ionicons name="time-outline" size={12} color={COLORS.brandYellow} />
              <Text style={styles.schedulePillText}>{request.scheduledAtLabel}</Text>
            </View>
          ) : null}
        </View>
      </View>

      {/* Route & Customer Info Body */}
      <View style={styles.requestBody}>
        <View style={styles.customerStrip}>
          <Text style={styles.customerName} numberOfLines={1}>
            {request.customerName}
          </Text>
          {request.customerRating !== null ? (
            <View style={styles.customerRatingPill}>
              <Ionicons name="star" size={11} color="#F59E0B" />
              <Text style={styles.customerRatingText}>
                {request.customerRating.toFixed(1)}
              </Text>
            </View>
          ) : null}
          <Pressable onPress={onOpenDetails} hitSlop={6}>
            <Text style={styles.inspectLink}>Details</Text>
          </Pressable>
        </View>

        <View style={styles.stopBlock}>
          <View style={styles.greenStopDot} />
          <View style={styles.stopCopy}>
            <Text style={styles.stopDistance}>
              {request.pickupDistanceKm ? `Pickup • ${request.pickupDistanceKm}` : 'Pickup'}
            </Text>
            <Text style={styles.stopAddress} numberOfLines={2}>
              {request.pickupAddress}
            </Text>
          </View>
        </View>

        <View style={styles.stopBlock}>
          <View style={styles.redStopDot} />
          <View style={styles.stopCopy}>
            <Text style={styles.stopDistance}>
              {`Drop • ${request.distanceKm}${request.etaMinutes ? ` (${request.etaMinutes})` : ''}`}
            </Text>
            <Text style={styles.stopAddress} numberOfLines={2}>
              {request.dropAddress}
            </Text>
          </View>
        </View>

        {/* Video 1 & 4 Green Extra Tip Banner */}
        {request.tipInr && request.tipInr > 0 ? (
          <View style={styles.tipBanner}>
            <Ionicons name="cash-outline" size={15} color={COLORS.white} />
            <Text style={styles.tipBannerText}>
              {`Customer added ₹${request.tipInr} extra`}
            </Text>
          </View>
        ) : null}

        {!passAllowed ? (
          <View style={styles.passBlockedNotice}>
            <Ionicons name="alert-circle" size={14} color={COLORS.dangerRed} />
            <Text style={styles.passBlockedText}>
              {`Pass is ${passValidity?.toUpperCase()} — cannot accept`}
            </Text>
          </View>
        ) : null}

        {/* Action Row: Circular Decline + Wide Yellow Accept with Expiry Ring */}
        <View style={styles.actionRow}>
          <Pressable
            onPress={onDecline}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel="Reject ride request"
            style={({ pressed }) => [styles.declineBtn, pressed && styles.pressed]}
          >
            <Ionicons name="remove" size={22} color={COLORS.textPrimary} />
          </Pressable>

          <Pressable
            onPress={onAccept}
            disabled={busy || !passAllowed || remainingSec === 0}
            accessibilityRole="button"
            accessibilityLabel="Accept ride request"
            style={({ pressed }) => [
              styles.acceptBtn,
              (!passAllowed || remainingSec === 0) && styles.acceptBtnDisabled,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.acceptBtnText}>
              {remainingSec === 0 ? 'Expired' : 'Accept'}
            </Text>
            {remainingSec !== null && remainingSec > 0 ? (
              <View style={styles.countdownBadge}>
                <Text style={styles.countdownText}>{remainingSec}</Text>
              </View>
            ) : null}
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    minHeight: 68,
    paddingVertical: SPACING.sm,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  identityBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    minWidth: 0,
  },
  avatarRing: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 2,
    borderColor: COLORS.brandYellow,
    padding: 1.5,
    position: 'relative',
  },
  avatarImg: {
    width: '100%',
    height: '100%',
    borderRadius: 17,
  },
  avatarStatusDot: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 11,
    height: 11,
    borderRadius: 5.5,
    borderWidth: 2,
    borderColor: COLORS.white,
  },
  avatarDotOnline: {
    backgroundColor: COLORS.successGreen,
  },
  avatarDotOffline: {
    backgroundColor: '#9CA3AF',
  },
  identityCopy: {
    flex: 1,
    minWidth: 0,
  },
  greeting: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 10,
    color: COLORS.textMuted,
  },
  name: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 13.5,
    color: COLORS.textInk,
  },
  dutyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
  },
  dutyPillOn: {
    backgroundColor: '#16A34A',
    borderColor: '#15803D',
  },
  dutyPillOff: {
    backgroundColor: '#F3F4F6',
    borderColor: COLORS.borderLight,
  },
  dutyDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  dutyDotOn: {
    backgroundColor: '#DCFCE7',
  },
  dutyDotOff: {
    backgroundColor: '#9CA3AF',
  },
  dutyText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 11,
    color: COLORS.textPrimary,
    letterSpacing: 0.4,
  },
  dutyTextOn: {
    color: COLORS.white,
  },
  bellBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  bellBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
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
  lowBalanceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: '#1F1215',
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: '#7F1D1D',
    padding: SPACING.md,
  },
  lowBalanceLeft: {
    flex: 1,
    gap: 2,
  },
  lowBalanceTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 12.5,
    color: COLORS.white,
  },
  lowBalanceSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11,
    color: '#FCA5A5',
  },
  lowBalanceBtn: {
    backgroundColor: COLORS.brandYellow,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  lowBalanceBtnText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 11,
    color: COLORS.textPrimary,
  },
  missedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  missedTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 13,
    color: '#991B1B',
  },
  missedSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11,
    color: '#7F1D1D',
  },
  todaySummaryCard: {
    backgroundColor: COLORS.textPrimary,
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: SPACING.sm,
    ...SHADOWS.card,
  },
  todayTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  todayTitle: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    color: '#D1D5DB',
  },
  todayAmount: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 25,
    color: COLORS.brandYellow,
    lineHeight: 31,
  },
  todayRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  ratingChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#2B2B2B',
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  ratingChipText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12,
    color: COLORS.white,
  },
  metricRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#242424',
    borderRadius: RADII.sm,
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  metricRowCompact: {
    paddingHorizontal: 4,
  },
  metric: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  metricDivider: {
    width: 1,
    height: 24,
    backgroundColor: '#3D3D3D',
  },
  metricValue: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 13,
    color: COLORS.white,
  },
  metricLabel: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 10,
    color: '#9CA3AF',
  },
  passStatsCard: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  passStatsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  passHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  passIconCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#FFFBEB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  passStatsTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  passViewLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: COLORS.brandYellow,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  passViewLinkText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 11,
    color: COLORS.textPrimary,
  },
  passStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADII.sm,
    paddingVertical: 10,
  },
  passStat: {
    flex: 1,
    alignItems: 'center',
  },
  passStatDivider: {
    width: 1,
    height: 24,
    backgroundColor: COLORS.borderLight,
  },
  passStatValue: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
  passStatLabel: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 10,
    color: COLORS.textMuted,
  },
  statusNoticeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  statusNoticeText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  backendNoticeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: COLORS.brandYellow,
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  backendNoticeTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 12.5,
    color: COLORS.textPrimary,
  },
  backendNoticeBody: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11,
    color: COLORS.textSecondary,
    lineHeight: 16,
  },
  retryChip: {
    backgroundColor: COLORS.brandYellow,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  retryChipText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 11,
    color: COLORS.textPrimary,
  },
  activeRideBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.textPrimary,
    borderRadius: RADII.md,
    padding: SPACING.md,
    borderWidth: 1.5,
    borderColor: COLORS.brandYellow,
  },
  activeBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  activePulseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.successGreen,
  },
  activeBadgeLabel: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 10.5,
    color: COLORS.brandYellow,
    letterSpacing: 0.4,
  },
  activeRideRoute: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13,
    color: COLORS.white,
  },
  activeRideMeta: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11,
    color: '#D1D5DB',
  },
  openRideBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.brandYellow,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  openRideBtnText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 12,
    color: COLORS.textPrimary,
  },
  mapCard: {
    borderRadius: RADII.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  mapBg: {
    height: 118,
    justifyContent: 'space-between',
    padding: SPACING.sm,
  },
  mapBgImg: {
    opacity: 0.9,
  },
  mapTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  availabilityBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: 'rgba(255,255,255,0.95)',
  },
  availabilityOnline: {
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  availabilityOffline: {
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  availabilityText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 11,
    color: COLORS.textPrimary,
  },
  refreshChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.white,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  refreshChipText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 11,
    color: COLORS.textPrimary,
  },
  locationBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderRadius: RADII.sm,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  greenDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.successGreen,
  },
  locationText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 11.5,
    color: COLORS.textPrimary,
  },
  offDutyCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.lg,
    alignItems: 'center',
    gap: SPACING.sm,
  },
  offDutyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  offDutyTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 16,
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
  offDutySubtitle: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
  },
  emptyQueueCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.xl,
    alignItems: 'center',
    gap: 6,
  },
  emptyQueueTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 14.5,
    color: COLORS.textPrimary,
  },
  emptyQueueSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 17,
  },
  queueSection: {
    gap: SPACING.sm,
  },
  queueHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
  viewAllLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  viewAllText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12,
    color: COLORS.textPrimary,
  },
  queueRail: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  queueChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.white,
    borderWidth: 1.5,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  queueChipActive: {
    borderColor: '#16A34A',
    backgroundColor: '#F0FDF4',
  },
  queueChipFare: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 12,
    color: COLORS.textPrimary,
  },
  queueChipFareActive: {
    color: '#166534',
  },
  queueChipTtl: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 10.5,
    color: '#16A34A',
  },
  requestCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    overflow: 'hidden',
    ...SHADOWS.card,
  },
  requestBanner: {
    backgroundColor: '#1F2227',
    padding: SPACING.md,
    gap: 8,
  },
  requestBannerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  vehicleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.white,
    borderRadius: RADII.pill,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  vehicleChipText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 11,
    color: COLORS.textPrimary,
  },
  passBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.brandYellow,
    borderRadius: RADII.pill,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  passBadgeText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 10,
    color: COLORS.textPrimary,
  },
  modeChip: {
    backgroundColor: '#374151',
    borderRadius: RADII.pill,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  modeChipText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 10.5,
    color: COLORS.white,
  },
  fareBannerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  fareHeadlineWrap: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  fareBase: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 22,
    color: COLORS.brandYellow,
  },
  fareBonus: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 18,
    color: '#4ADE80',
  },
  schedulePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#2B3038',
    borderRadius: RADII.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  schedulePillText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 10.5,
    color: COLORS.white,
  },
  requestBody: {
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  customerStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  customerName: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  customerRatingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#FEF3C7',
    borderRadius: RADII.pill,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  customerRatingText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 10.5,
    color: '#92400E',
  },
  inspectLink: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12,
    color: COLORS.brandGoldText,
  },
  stopBlock: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  greenStopDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2.5,
    borderColor: '#16A34A',
    marginTop: 4,
  },
  redStopDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2.5,
    borderColor: '#DC2626',
    marginTop: 4,
  },
  stopCopy: {
    flex: 1,
    gap: 1,
  },
  stopDistance: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 12,
    color: COLORS.textPrimary,
  },
  stopAddress: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    color: COLORS.textSecondary,
    lineHeight: 16,
  },
  tipBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#16A34A',
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  tipBannerText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 11.5,
    color: COLORS.white,
  },
  passBlockedNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEF2F2',
    borderRadius: RADII.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  passBlockedText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 11,
    color: COLORS.dangerRed,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 4,
  },
  declineBtn: {
    width: 48,
    height: 46,
    borderRadius: 23,
    borderWidth: 1.5,
    borderColor: COLORS.borderLight,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  acceptBtn: {
    flex: 1,
    height: 46,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.brandYellow,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  acceptBtnDisabled: {
    opacity: 0.45,
  },
  acceptBtnText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
  countdownBadge: {
    minWidth: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: '#16A34A',
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  countdownText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 11,
    color: COLORS.textPrimary,
  },
  pressed: {
    opacity: 0.88,
  },
});
