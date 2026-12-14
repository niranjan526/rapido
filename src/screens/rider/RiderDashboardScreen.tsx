import { Ionicons } from '@expo/vector-icons';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import {
  Image,
  ImageBackground,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { FigmaIcon, PrimaryButton, ScreenContainer } from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import { getRiderPassValidity, useRiderState } from '@/hooks/RiderContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { SHADOWS } from '@/styles/shadows';
import type { MainTabParamList, RootStackParamList } from '@/types';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'HomeTab'>,
  NativeStackScreenProps<RootStackParamList>
>;

const MAP_BG = require('../../../assets/images/dashboard-map.png');
const RIDER_AVATAR = require('../../../assets/images/captain-lalith.png');

/**
 * Rider Captain Home Dashboard aligned with Ultra Rapido design system.
 * Uses local sample ride/earnings state; live dispatch telemetry awaits backend integration.
 */
export function RiderDashboardScreen({ navigation }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const { user } = useAppState();
  const {
    isOnline,
    toggleOnline,
    currentZone,
    cycleZone,
    todayEarningsInr,
    completedCount,
    totalDistanceKm,
    riderRating,
    passesAcceptedToday,
    incomingRequests,
    rides,
    activeRide,
    acceptRequest,
    declineRequest,
    refreshRequests,
  } = useRiderState();

  const avgTripInr =
    completedCount > 0 ? Math.round(todayEarningsInr / completedCount) : 0;

  const handleAcceptRequest = (requestId: string) => {
    const accepted = acceptRequest(requestId);
    if (accepted) {
      navigation.navigate('RiderRideDetail', { rideId: accepted.id });
    }
  };

  return (
    <ScreenContainer scrollable backgroundColor="#F7F7F5" edges={['top']}>
      {/* Top Header: Profile Avatar, Name & Greeting, Bell, Online/Offline Toggle */}
      <View style={[styles.header, { paddingHorizontal: horizontalPadding }]}>
        <Pressable
          onPress={() => navigation.navigate('ProfileTab')}
          accessibilityRole="button"
          accessibilityLabel="Open rider profile"
          style={({ pressed }) => [styles.identityBtn, pressed && styles.pressed]}
        >
          <View style={styles.avatarRing}>
            <Image
              source={RIDER_AVATAR}
              style={styles.avatarImg}
              resizeMode="cover"
            />
            <View
              style={[
                styles.avatarStatusDot,
                isOnline ? styles.avatarDotOnline : styles.avatarDotOffline,
              ]}
            />
          </View>
          <View style={styles.identityCopy}>
            <Text style={styles.greeting}>Good morning</Text>
            <Text style={styles.name} numberOfLines={1}>
              {user.fullName || 'Rider Captain'}
            </Text>
          </View>
        </Pressable>

        <View style={styles.headerRight}>
          <Pressable
            onPress={() => navigation.navigate('RiderNotifications')}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Notifications"
            style={({ pressed }) => [styles.bellBtn, pressed && styles.pressed]}
          >
            <FigmaIcon
              name="prof-bell"
              width={17}
              height={20}
              color={COLORS.textInk}
            />
            {incomingRequests.length > 0 ||
            rides.some((r) => (r.scheduleChanges?.length ?? 0) > 0) ? (
              <View style={styles.bellBadge} />
            ) : null}
          </Pressable>

          <Pressable
            onPress={toggleOnline}
            accessibilityRole="switch"
            accessibilityState={{ checked: isOnline }}
            accessibilityLabel={isOnline ? 'Go Offline' : 'Go Online'}
            style={({ pressed }) => [
              styles.statusPill,
              isOnline ? styles.statusOnline : styles.statusOffline,
              pressed && styles.pressed,
            ]}
          >
            <View
              style={[styles.statusDot, isOnline && styles.statusDotOnline]}
            />
            <Text
              style={[styles.statusText, isOnline && styles.statusTextOnline]}
            >
              {isOnline ? 'ONLINE' : 'OFFLINE'}
            </Text>
          </Pressable>

        </View>
      </View>

      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        {/* Earnings, Rides, Rating & Pass Acceptance Card */}
        <View style={styles.earningsCard}>
          <View style={styles.earningsTop}>
            <View>
              <Text style={styles.earningsLabel}>Today&apos;s earnings · sample</Text>
              <Text style={styles.earningsAmount}>
                {`₹${todayEarningsInr.toLocaleString('en-IN')}`}
              </Text>
            </View>
            <View style={styles.ratingPill}>
              <Ionicons name="star" size={13} color={COLORS.brandYellow} />
              <Text style={styles.ratingPillText}>{`${riderRating.toFixed(1)} Rating`}</Text>
            </View>
          </View>

          <View style={styles.metricRow}>
            <View style={styles.metric}>
              <Text style={styles.metricValue}>{completedCount}</Text>
              <Text style={styles.metricLabel}>Completed</Text>
            </View>
            <View style={styles.metricDivider} />
            <View style={styles.metric}>
              <Text style={styles.metricValue}>{`${totalDistanceKm} km`}</Text>
              <Text style={styles.metricLabel}>Distance</Text>
            </View>
            <View style={styles.metricDivider} />
            <View style={styles.metric}>
              <Text style={styles.metricValue}>{passesAcceptedToday}</Text>
              <Text style={styles.metricLabel}>Pass Rides</Text>
            </View>
            <View style={styles.metricDivider} />
            <View style={styles.metric}>
              <Text style={styles.metricValue}>{`₹${avgTripInr}`}</Text>
              <Text style={styles.metricLabel}>Avg / trip</Text>
            </View>
          </View>
        </View>

        <Pressable
          onPress={() => navigation.navigate('PassesTab')}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.passSummaryCard,
            pressed && styles.pressed,
          ]}
        >
          <View style={styles.passSummaryIcon}>
            <Ionicons name="ticket" size={19} color={COLORS.brandGoldText} />
          </View>
          <View style={styles.passSummaryCopy}>
            <Text style={styles.passSummaryTitle}>Passes accepted today</Text>
            <Text style={styles.passSummaryText}>
              {`${incomingRequests.filter((ride) => ride.isPassRide).length} pending • sample count, no limit configured`}
            </Text>
          </View>
          <Text style={styles.passAcceptedCount}>{passesAcceptedToday}</Text>
          <View style={styles.passSummaryAction}>
            <Text style={styles.passSummaryActionText}>View</Text>
            <Ionicons name="chevron-forward" size={14} color={COLORS.textPrimary} />
          </View>
        </Pressable>

        <View style={styles.passStatsCard}>
          <Text style={styles.passStatsTitle}>Pass acceptance statistics</Text>
          <View style={styles.passStatsRow}>
            <View style={styles.passStat}>
              <Text style={styles.passStatValue}>{passesAcceptedToday}</Text>
              <Text style={styles.passStatLabel}>Today · sample</Text>
            </View>
            <View style={styles.passStatDivider} />
            <View style={styles.passStat}>
              <Text style={styles.passStatUnavailable}>—</Text>
              <Text style={styles.passStatLabel}>This month</Text>
            </View>
            <View style={styles.passStatDivider} />
            <View style={styles.passStat}>
              <Text style={styles.passStatUnavailable}>—</Text>
              <Text style={styles.passStatLabel}>All time</Text>
            </View>
          </View>
          <Text style={styles.passStatsNote}>
            Monthly and lifetime counts need rider backend history.
          </Text>
        </View>

        {/* Map & Current Location Card */}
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
                  style={[
                    styles.statusDot,
                    isOnline && styles.statusDotOnline,
                  ]}
                />
                <Text style={styles.availabilityText}>
                  {isOnline
                    ? `${incomingRequests.length} sample request${incomingRequests.length === 1 ? '' : 's'}`
                    : 'Requests paused'}
                </Text>
              </View>

              <Pressable
                onPress={toggleOnline}
                style={({ pressed }) => [
                  styles.quickStatusAction,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.quickStatusActionText}>
                  {isOnline ? 'Go Offline' : 'Go Online'}
                </Text>
              </Pressable>
            </View>

            <View style={styles.mapPinRow}>
              <View style={styles.captainPin}>
                <Ionicons name="navigate" size={16} color={COLORS.textPrimary} />
              </View>
              {isOnline && incomingRequests.length > 0 ? (
                <View style={styles.nearbyPinChip}>
                  <Ionicons name="radio" size={13} color={COLORS.successGreen} />
                  <Text style={styles.nearbyPinText}>
                    {incomingRequests[0].pickupDistanceKm || 'Nearby'}
                  </Text>
                </View>
              ) : null}
            </View>

            <Pressable
              onPress={cycleZone}
              accessibilityRole="button"
              accessibilityLabel="Switch active sample zone"
              style={({ pressed }) => [
                styles.locationBar,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.greenDot} />
              <Text style={styles.locationText} numberOfLines={1}>
                {currentZone}
              </Text>
              <Text style={styles.switchZoneText}>Switch sample zone</Text>
            </Pressable>
          </ImageBackground>
        </View>

        {/* Current Active Ride Shortcut if Accepted */}
        {activeRide ? (
          <Pressable
            onPress={() =>
              navigation.navigate('RiderRideDetail', { rideId: activeRide.id })
            }
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.activeRideBanner,
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.activeRideLeft}>
              <View style={styles.activeBadgeRow}>
                <View style={styles.activePulseDot} />
                <Text style={styles.activeBadgeLabel}>
                  {activeRide.status === 'in_progress'
                    ? 'RIDE IN PROGRESS'
                    : 'ACTIVE RIDE • OTP REQUIRED'}
                </Text>
              </View>
              <Text style={styles.activeRideRoute} numberOfLines={1}>
                {`${activeRide.pickupAddress} → ${activeRide.dropAddress}`}
              </Text>
              <Text style={styles.activeRideMeta}>
                {`${activeRide.customerName} • ₹${activeRide.fareInr + activeRide.bonusInr}`}
              </Text>
            </View>
            <View style={styles.activeOpenBtn}>
              <Ionicons
                name={activeRide.status === 'in_progress' ? 'arrow-forward' : 'key'}
                size={14}
                color={COLORS.textPrimary}
              />
              <Text style={styles.activeOpenBtnText}>
                {activeRide.status === 'in_progress' ? 'Open' : 'Enter OTP'}
              </Text>
            </View>
          </Pressable>
        ) : null}

        {rides.some(
          (ride) =>
            ride.isPassRide &&
            ride.status === 'upcoming' &&
            ride.assignmentStatus !== 'reassigned'
        ) ? (
          <>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Upcoming pass rides</Text>
              <Pressable onPress={() => navigation.navigate('MyRidesTab')}>
                <Text style={styles.viewAll}>My Rides</Text>
              </Pressable>
            </View>
            {rides
              .filter(
                (ride) =>
                  ride.isPassRide &&
                  ride.status === 'upcoming' &&
                  ride.assignmentStatus !== 'reassigned'
              )
              .slice(0, 2)
              .map((ride) => (
                <Pressable
                  key={ride.id}
                  onPress={() => navigation.navigate('RiderRideDetail', { rideId: ride.id })}
                  style={({ pressed }) => [styles.passUpdateCard, pressed && styles.pressed]}
                >
                  <View style={styles.passUpdateHeader}>
                    <Text style={styles.passUpdateTitle}>{ride.passTitle || 'Ultra Pass ride'}</Text>
                    <Text style={styles.passUpdateStatus}>{getRiderPassValidity(ride).toUpperCase()}</Text>
                  </View>
                  <Text style={styles.passUpdateCustomer}>{`${ride.customerName} • ${ride.id}`}</Text>
                  <Text style={styles.passUpdateSchedule}>
                    {`Scheduled: ${ride.scheduledAtLabel || ride.dateLabel}`}
                  </Text>
                </Pressable>
              ))}
          </>
        ) : null}

        {rides.some((ride) => (ride.scheduleChanges?.length ?? 0) > 0) ? (
          <>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Schedule updates</Text>
              <Text style={styles.updatedSectionTag}>UPDATED RIDES</Text>
            </View>
            {rides
              .filter((ride) => (ride.scheduleChanges?.length ?? 0) > 0)
              .map((ride) => {
                const latestChange = ride.scheduleChanges?.[ride.scheduleChanges.length - 1];
                return (
                  <Pressable
                    key={ride.id}
                    onPress={() => navigation.navigate('RiderRideDetail', { rideId: ride.id })}
                    style={({ pressed }) => [styles.passUpdateCard, styles.scheduleUpdateCard, pressed && styles.pressed]}
                  >
                    <View style={styles.passUpdateHeader}>
                      <Text style={styles.passUpdateTitle}>
                        {ride.isPassRide ? 'PASS RIDE – SCHEDULE UPDATED' : 'RIDE – SCHEDULE UPDATED'}
                      </Text>
                      <Text style={styles.updatedBadge}>UPDATED</Text>
                    </View>
                    <Text style={styles.passUpdateCustomer}>{`${ride.customerName} • ${ride.id}`}</Text>
                    <Text style={styles.passUpdateSchedule}>
                      {`Updated: ${latestChange?.updatedScheduleLabel} (Previous: ${latestChange?.previousScheduleLabel})`}
                    </Text>
                    <Text style={styles.passUpdateCustomer}>
                      {`${ride.pickupAddress} → ${ride.dropAddress} • ${ride.status.toUpperCase()}`}
                    </Text>
                    {ride.isPassRide ? (
                      <Text style={styles.passUpdateCustomer}>
                        {`Pass expires: ${ride.passValidUntilIso || 'Not provided'}`}
                      </Text>
                    ) : null}
                  </Pressable>
                );
              })}
          </>
        ) : null}

        {rides.some(
          (ride) =>
            ride.isPassRide &&
            ride.assignmentStatus &&
            ride.assignmentStatus !== 'assigned'
        ) ? (
          <>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Reassignment status</Text>
              <Text style={styles.updatedSectionTag}>DISPATCH</Text>
            </View>
            {rides
              .filter(
                (ride) =>
                  ride.isPassRide &&
                  ride.assignmentStatus &&
                  ride.assignmentStatus !== 'assigned'
              )
              .map((ride) => (
                <Pressable
                  key={ride.id}
                  onPress={() => navigation.navigate('RiderRideDetail', { rideId: ride.id })}
                  style={({ pressed }) => [styles.passUpdateCard, pressed && styles.pressed]}
                >
                  <Text style={styles.passUpdateTitle}>
                    {ride.assignmentStatus?.replace(/_/g, ' ').toUpperCase()}
                  </Text>
                  <Text style={styles.passUpdateCustomer}>
                    {`${ride.customerName} • ${ride.id} • ${ride.assignedRiderName || 'Driver not provided'}`}
                  </Text>
                </Pressable>
              ))}
          </>
        ) : null}

        {/* Available Ride Requests */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Available ride requests · sample</Text>
          <Pressable onPress={() => navigation.navigate('MyRidesTab')}>
            <Text style={styles.viewAll}>My Rides</Text>
          </Pressable>
        </View>

        {isOnline ? (
          incomingRequests.length > 0 ? (
            incomingRequests.map((request) => (
              <View key={request.id} style={styles.requestCard}>
                <View style={styles.requestTop}>
                  <View style={styles.vehicleIcon}>
                    <Ionicons
                      name="bicycle"
                      size={22}
                      color={COLORS.textPrimary}
                    />
                  </View>
                  <View style={styles.requestInfo}>
                    <Text style={styles.requestDistance}>
                      {`${request.pickupDistanceKm || request.distanceKm} • ${request.etaMinutes}`}
                    </Text>
                    <Text style={styles.requestAmount}>
                      {`₹${request.fareInr + request.bonusInr}`}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.cashBadge,
                      request.isPassRide && styles.passBadge,
                    ]}
                  >
                    <Text style={styles.cashBadgeText}>
                      {request.paymentMode}
                    </Text>
                  </View>
                </View>

                <View style={styles.customerMetaBar}>
                  <Ionicons
                    name="person-circle-outline"
                    size={16}
                    color={COLORS.textMuted}
                  />
                  <Text style={styles.customerMetaText}>
                    {`${request.customerName} (${request.customerRating} ★)`}
                  </Text>
                  <Text style={styles.distanceMetaText}>{request.distanceKm}</Text>
                </View>

                <View style={styles.routeRow}>
                  <View style={styles.routeMarkerColumn}>
                    <View style={styles.pickupDot} />
                    <View style={styles.routeLine} />
                    <View style={styles.dropDot} />
                  </View>
                  <View style={styles.routeTextColumn}>
                    <Text style={styles.routeLabel}>PICKUP</Text>
                    <Text style={styles.routeAddress}>
                      {request.pickupAddress}
                    </Text>
                    <Text style={[styles.routeLabel, { marginTop: 10 }]}>
                      DROP
                    </Text>
                    <Text style={styles.routeAddress}>
                      {request.dropAddress}
                    </Text>
                  </View>
                </View>

                <View style={styles.requestActions}>
                  <Pressable
                    onPress={() => declineRequest(request.id)}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      styles.declineButton,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={styles.declineText}>Decline</Text>
                  </Pressable>
                  <PrimaryButton
                    label="Accept Ride"
                    onPress={() => handleAcceptRequest(request.id)}
                    style={styles.acceptButton}
                  />
                </View>
              </View>
            ))
          ) : (
            <View style={styles.offlineCard}>
              <Ionicons
                name="checkmark-done-circle-outline"
                size={28}
                color={COLORS.successGreen}
              />
              <Text style={styles.offlineTitle}>All caught up</Text>
              <Text style={styles.offlineText}>
                No pending requests in your current queue.
              </Text>
              <PrimaryButton
                label="Check New Requests"
                onPress={refreshRequests}
                style={styles.goOnlineButton}
              />
            </View>
          )
        ) : (
          <View style={styles.offlineCard}>
            <Ionicons name="moon-outline" size={28} color={COLORS.textMuted} />
            <Text style={styles.offlineTitle}>You are offline</Text>
            <Text style={styles.offlineText}>
              Go online to receive nearby ride requests.
            </Text>
            <PrimaryButton
              label="Go Online"
              onPress={toggleOnline}
              style={styles.goOnlineButton}
            />
          </View>
        )}

        {/* Quick Actions */}
        <Text style={styles.sectionTitle}>Quick actions</Text>
        <View style={styles.quickGrid}>
          <Pressable
            style={({ pressed }) => [
              styles.quickAction,
              pressed && styles.pressed,
            ]}
            onPress={() => navigation.navigate('MyRidesTab')}
          >
            <View style={styles.quickIcon}>
              <Ionicons name="car-outline" size={20} color={COLORS.textPrimary} />
            </View>
            <Text style={styles.quickLabel}>My Rides</Text>
          </Pressable>

          <Pressable
            style={({ pressed }) => [
              styles.quickAction,
              pressed && styles.pressed,
            ]}
            onPress={() => navigation.navigate('EarningsTab')}
          >
            <View style={styles.quickIcon}>
              <Ionicons
                name="wallet-outline"
                size={20}
                color={COLORS.textPrimary}
              />
            </View>
            <Text style={styles.quickLabel}>Earnings</Text>
          </Pressable>

          <Pressable
            style={({ pressed }) => [
              styles.quickAction,
              pressed && styles.pressed,
            ]}
            onPress={() => navigation.navigate('SafetyCenter')}
          >
            <View style={styles.quickIcon}>
              <Ionicons
                name="shield-checkmark-outline"
                size={20}
                color={COLORS.textPrimary}
              />
            </View>
            <Text style={styles.quickLabel}>Safety</Text>
          </Pressable>

          <Pressable
            style={({ pressed }) => [
              styles.quickAction,
              pressed && styles.pressed,
            ]}
            onPress={() => navigation.navigate('ProfileTab')}
          >
            <View style={styles.quickIcon}>
              <Ionicons
                name="person-outline"
                size={20}
                color={COLORS.textPrimary}
              />
            </View>
            <Text style={styles.quickLabel}>Profile</Text>
          </Pressable>
        </View>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 14,
    paddingBottom: 12,
    gap: SPACING.sm,
  },
  identityBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  avatarRing: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: COLORS.brandYellow,
    backgroundColor: COLORS.creamTag,
    position: 'relative',
  },
  avatarImg: {
    width: '100%',
    height: '100%',
    borderRadius: 20,
  },
  avatarStatusDot: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: COLORS.white,
  },
  avatarDotOnline: {
    backgroundColor: COLORS.successGreen,
  },
  avatarDotOffline: {
    backgroundColor: COLORS.textPlaceholder,
  },
  identityCopy: {
    flex: 1,
  },
  greeting: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: COLORS.textMuted,
  },
  name: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 17,
    color: COLORS.textPrimary,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  bellBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  bellBadge: {
    position: 'absolute',
    top: 7,
    right: 8,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.dangerRed,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 11,
    height: 38,
  },
  statusOnline: {
    backgroundColor: '#EAF8EF',
    borderColor: '#B9E7C8',
  },
  statusOffline: {
    backgroundColor: COLORS.surfaceMuted,
    borderColor: COLORS.borderLight,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.textPlaceholder,
  },
  statusDotOnline: {
    backgroundColor: COLORS.successGreen,
  },
  statusText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 11,
    color: COLORS.textMuted,
  },
  statusTextOnline: {
    color: '#166534',
  },
  content: {
    gap: 14,
    paddingBottom: 28,
  },
  earningsCard: {
    backgroundColor: COLORS.textPrimary,
    borderRadius: 18,
    padding: 18,
    ...SHADOWS.darkCard,
  },
  earningsTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  earningsLabel: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 13,
    color: '#D1D5DB',
  },
  earningsAmount: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 32,
    color: COLORS.brandYellow,
    marginTop: 2,
  },
  ratingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  ratingPillText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 11,
    color: COLORS.white,
  },
  metricRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#454545',
    paddingTop: 14,
  },
  metric: {
    flex: 1,
    alignItems: 'center',
  },
  metricValue: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 15,
    color: COLORS.white,
  },
  metricLabel: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 10,
    color: '#C7C7C7',
  },
  metricDivider: {
    width: 1,
    height: 30,
    backgroundColor: '#454545',
  },
  passSummaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.creamTag,
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 16,
    padding: 14,
  },
  passStatsCard: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: 16,
    padding: 14,
    gap: 10,
  },
  passStatsTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12.5,
    color: COLORS.textPrimary,
  },
  passStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  passStat: {
    flex: 1,
    alignItems: 'center',
  },
  passStatValue: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 18,
    color: COLORS.textPrimary,
  },
  passStatUnavailable: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 18,
    color: COLORS.textMuted,
  },
  passStatLabel: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 9.5,
    color: COLORS.textMuted,
  },
  passStatDivider: {
    width: 1,
    height: 28,
    backgroundColor: COLORS.borderSubtle,
  },
  passStatsNote: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 9.5,
    color: COLORS.textMuted,
  },
  passSummaryIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  passSummaryCopy: {
    flex: 1,
    marginHorizontal: 10,
  },
  passSummaryTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  passSummaryText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 10.5,
    color: COLORS.textMuted,
  },
  passAcceptedCount: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 20,
    color: COLORS.textPrimary,
    marginRight: 10,
  },
  passSummaryAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  passSummaryActionText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 11,
    color: COLORS.textPrimary,
  },
  mapCard: {
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    backgroundColor: COLORS.white,
    ...SHADOWS.card,
  },
  mapBg: {
    height: 152,
    padding: 12,
    justifyContent: 'space-between',
  },
  mapBgImg: {
    opacity: 0.92,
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
    ...SHADOWS.card,
  },
  availabilityOnline: {
    backgroundColor: COLORS.white,
  },
  availabilityOffline: {
    backgroundColor: '#F3F4F6',
  },
  availabilityText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 11,
    color: COLORS.textPrimary,
  },
  quickStatusAction: {
    backgroundColor: COLORS.textPrimary,
    borderRadius: RADII.pill,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  quickStatusActionText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 11,
    color: COLORS.brandYellow,
  },
  mapPinRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  captainPin: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.brandYellow,
    borderWidth: 2,
    borderColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOWS.card,
  },
  nearbyPinChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.white,
    borderRadius: RADII.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
    ...SHADOWS.card,
  },
  nearbyPinText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 10.5,
    color: COLORS.textPrimary,
  },
  locationBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.white,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 8,
    ...SHADOWS.card,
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
    fontSize: 12,
    color: COLORS.textPrimary,
  },
  switchZoneText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 11,
    color: COLORS.brandGoldText,
  },
  activeRideBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.creamBanner,
    borderWidth: 1.5,
    borderColor: COLORS.brandYellow,
    borderRadius: 16,
    padding: 14,
    ...SHADOWS.card,
  },
  activeRideLeft: {
    flex: 1,
    gap: 2,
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
    color: COLORS.brandGoldText,
    letterSpacing: 0.4,
  },
  activeRideRoute: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  activeRideMeta: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    color: COLORS.textMuted,
  },
  activeOpenBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.brandYellow,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  activeOpenBtnText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 12,
    color: COLORS.textPrimary,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
  },
  sectionTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 17,
    color: COLORS.textPrimary,
  },
  passUpdateCard: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: 5,
    ...SHADOWS.card,
  },
  scheduleUpdateCard: {
    borderColor: COLORS.brandYellow,
    backgroundColor: COLORS.creamBanner,
  },
  passUpdateHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  passUpdateTitle: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 12,
    color: COLORS.textPrimary,
  },
  passUpdateStatus: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 9,
    color: COLORS.brandGoldText,
  },
  passUpdateCustomer: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 10.5,
    color: COLORS.textMuted,
  },
  passUpdateSchedule: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 11,
    color: COLORS.textPrimary,
  },
  updatedBadge: {
    backgroundColor: COLORS.brandYellow,
    borderRadius: RADII.pill,
    paddingHorizontal: 7,
    paddingVertical: 3,
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 8,
    color: COLORS.textPrimary,
  },
  updatedSectionTag: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 9,
    color: COLORS.brandGoldText,
  },
  viewAll: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12,
    color: COLORS.brandGoldText,
  },
  requestCard: {
    backgroundColor: COLORS.white,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: 16,
    ...SHADOWS.card,
  },
  requestTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  vehicleIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  requestInfo: {
    flex: 1,
    marginLeft: 10,
  },
  requestDistance: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: COLORS.textMuted,
  },
  requestAmount: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 20,
    color: COLORS.textPrimary,
  },
  cashBadge: {
    backgroundColor: COLORS.creamTag,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  passBadge: {
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  cashBadgeText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 11,
    color: COLORS.brandGoldText,
  },
  customerMetaBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F9F9FA',
    borderRadius: RADII.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginTop: 10,
  },
  customerMetaText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 12,
    color: COLORS.textPrimary,
  },
  distanceMetaText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 11.5,
    color: COLORS.textMuted,
  },
  routeRow: {
    flexDirection: 'row',
    marginTop: 12,
  },
  routeMarkerColumn: {
    width: 20,
    alignItems: 'center',
  },
  pickupDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: COLORS.successGreen,
  },
  routeLine: {
    width: 2,
    flex: 1,
    minHeight: 30,
    backgroundColor: COLORS.borderLight,
    marginVertical: 3,
  },
  dropDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: COLORS.brandYellow,
  },
  routeTextColumn: {
    flex: 1,
    paddingLeft: 8,
  },
  routeLabel: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 9,
    letterSpacing: 0.5,
    color: COLORS.textPlaceholder,
  },
  routeAddress: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13,
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  requestActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  declineButton: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  declineText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13,
    color: COLORS.textMuted,
  },
  acceptButton: {
    flex: 1.5,
    minHeight: 48,
    borderRadius: 12,
  },
  offlineCard: {
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: 22,
  },
  offlineTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 16,
    color: COLORS.textPrimary,
    marginTop: 8,
  },
  offlineText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: COLORS.textMuted,
    marginBottom: 12,
    textAlign: 'center',
  },
  goOnlineButton: {
    width: '100%',
    minHeight: 48,
    borderRadius: 12,
  },
  quickGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  quickAction: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    paddingVertical: 12,
  },
  quickIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.creamTag,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickLabel: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 10.5,
    color: COLORS.textPrimary,
    marginTop: 6,
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.84,
  },
});
