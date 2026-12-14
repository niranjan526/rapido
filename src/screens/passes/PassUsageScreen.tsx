import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  DistancePassBanner,
  FigmaIcon,
  PrimaryButton,
  RideOtpCard,
  ScreenContainer,
} from '@/components';
import { VEHICLE_CATALOG } from '@/constants/rideCatalog';
import { COLORS, FONT_FAMILIES, SPACING } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'PassUsage'>;

interface PassActivityRow {
  id: string;
  route: string;
  timeLabel: string;
  status: string;
}

const RECENT_PASS_ACTIVITY: PassActivityRow[] = [
  {
    id: 'act-1',
    route: 'A.P.H.B. Colony → RTC Complex',
    timeLabel: 'Today • 10:35 AM',
    status: 'Completed',
  },
  {
    id: 'act-2',
    route: 'RTC Complex → A.P.H.B. Colony',
    timeLabel: 'Yesterday • 6:20 PM',
    status: 'Completed',
  },
  {
    id: 'act-3',
    route: 'A.P.H.B. Colony → Collectorate',
    timeLabel: 'Yesterday • 9:15 AM',
    status: 'Completed',
  },
];

/**
 * Pass usage summary pixel-aligned with Figma `Pass usage` (`1463:323`).
 */
export function PassUsageScreen({ navigation }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const {
    activePasses,
    activeDistancePass,
    distancePassSyncError,
    routePassDailyRides,
    refreshRoutePassRideOtp,
  } = useAppState();
  const [refreshingDailyId, setRefreshingDailyId] = useState<string | null>(null);
  const pass = activePasses.find((item) => item.passType !== 'distance') ?? activePasses[0];

  const usedRides = pass ? Math.max(0, pass.totalRides - pass.ridesRemaining) : 0;
  const tierLabel = pass
    ? pass.tier.charAt(0).toUpperCase() + pass.tier.slice(1)
    : 'Monthly';
  const vehicleName = pass
    ? VEHICLE_CATALOG.find((v) => v.id === pass.vehicleId)?.name ??
      pass.vehicleId.replace('_', ' ')
    : 'Auto';

  return (
    <ScreenContainer scrollable backgroundColor="#F9F9F9" edges={['top', 'bottom']}>
      {/* Clean Left-Aligned Header matching Figma 1463:323 */}
      <View style={[styles.headerBar, { paddingHorizontal: horizontalPadding }]}>
        <Pressable
          onPress={() => navigation.goBack()}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
        >
          <Ionicons name="arrow-back" size={20} color="#755B00" />
        </Pressable>
        <Text style={styles.headerTitle}>Pass Usage</Text>
      </View>

      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        <DistancePassBanner
          pass={activeDistancePass}
          syncError={distancePassSyncError}
          onBuyPassPress={() =>
            navigation.navigate('MainTabs', { screen: 'PassesTab' })
          }
        />

        {pass ? (
          <>
            {/* Top Summary Card matching Figma 1463:323 */}
            <View style={styles.whiteCard}>
              <View style={styles.topRow}>
                <Text style={styles.passName}>{`${tierLabel} Ultra Pass`}</Text>
                <View style={styles.activeBadge}>
                  <Text style={styles.activeBadgeText}>ACTIVE</Text>
                </View>
              </View>

              <Text style={styles.vehicleLine}>{`Vehicle: ${vehicleName}`}</Text>
              <Text style={styles.routeTitle} numberOfLines={1}>
                {`${pass.sourceLabel} → ${pass.destinationLabel}`}
              </Text>

              <View style={styles.metaList}>
                <View style={styles.metaRow}>
                  <FigmaIcon name="usage-calendar" width={14} height={15} />
                  <Text style={styles.metaText}>
                    {`Validity: ${pass.validUntilIso}`}
                  </Text>
                </View>
                <View style={styles.metaRow}>
                  <FigmaIcon name="usage-clock" width={15} height={15} />
                  <Text style={styles.daysLeftText}>
                    {`${pass.ridesRemaining} rides remaining`}
                  </Text>
                </View>
              </View>
            </View>

            {/* Your Ride Usage White Card matching Figma 1463:323 */}
            <View style={styles.whiteCard}>
              <Text style={styles.cardHeading}>Your Ride Usage</Text>

              <View style={styles.unlimitedCenterBlock}>
                <Text style={styles.unlimitedTitle}>Unlimited Rides</Text>
                <Text style={styles.unlimitedSub}>
                  No ride limit during your pass validity
                </Text>
              </View>

              <View style={styles.unlimitedBanner}>
                <FigmaIcon name="usage-check" width={15} height={15} />
                <Text style={styles.unlimitedBannerText}>
                  Unlimited access active
                </Text>
              </View>
            </View>

            {/* 3-Column Metrics Row matching Figma 1463:323 */}
            <View style={styles.metricsRow}>
              <View style={styles.metricCard}>
                <FigmaIcon name="usage-car" width={18} height={16} />
                <Text style={styles.metricLabel}>Rides Taken</Text>
                <Text style={styles.metricValue}>{usedRides}</Text>
              </View>
              <View style={styles.metricCard}>
                <FigmaIcon name="usage-piggy" width={20} height={19} />
                <Text style={styles.metricLabel}>Amount Saved</Text>
                <Text style={styles.metricValue}>{`₹${pass.savingsInr}`}</Text>
              </View>
              <View style={styles.metricCard}>
                <FigmaIcon name="usage-seal" width={22} height={21} />
                <Text style={styles.metricLabel}>Pass Status</Text>
                <Text style={styles.metricValue}>Active</Text>
              </View>
            </View>

            {/* Scheduled Daily Route Pass Rides & Individual OTPs */}
            {routePassDailyRides.length > 0 ? (
              <View style={styles.whiteCard}>
                <Text style={styles.sectionTitle}>
                  Scheduled Daily Rides & Unique OTPs
                </Text>
                <Text style={styles.dailyOtpSub}>
                  Each scheduled Route Pass trip (including morning and evening journeys or separate calendar dates) receives its own backend OTP.
                </Text>
                <View style={styles.activityList}>
                  {routePassDailyRides.map((dailyRide) => (
                    <View key={dailyRide.id} style={styles.dailyRideWrap}>
                      <RideOtpCard
                        trip={dailyRide}
                        isRefreshing={refreshingDailyId === dailyRide.id}
                        onRefreshOtp={() => {
                          setRefreshingDailyId(dailyRide.id);
                          void refreshRoutePassRideOtp(dailyRide.id).finally(() =>
                            setRefreshingDailyId(null)
                          );
                        }}
                      />
                      <Pressable
                        onPress={() =>
                          navigation.navigate('TripDetail', { tripId: dailyRide.id })
                        }
                        style={({ pressed }) => [
                          styles.dailyDetailLink,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text style={styles.dailyDetailLinkText}>
                          Open Ride Details →
                        </Text>
                      </Pressable>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            {/* Recent Pass Activity matching Figma 1463:323 */}
            <View style={styles.whiteCard}>
              <Text style={styles.sectionTitle}>Recent Pass Activity</Text>

              <View style={styles.activityList}>
                {RECENT_PASS_ACTIVITY.map((item, idx) => (
                  <View
                    key={item.id}
                    style={[
                      styles.activityRow,
                      idx < RECENT_PASS_ACTIVITY.length - 1 &&
                        styles.activityDivider,
                    ]}
                  >
                    <View style={styles.activityIconCircle}>
                      <FigmaIcon name="usage-swap" width={17} height={13} />
                    </View>
                    <View style={styles.activityTextCol}>
                      <Text style={styles.activityRoute} numberOfLines={1}>
                        {item.route}
                      </Text>
                      <Text style={styles.activityTime}>{item.timeLabel}</Text>
                    </View>
                    <View style={styles.completedRow}>
                      <FigmaIcon name="usage-check" width={12} height={12} />
                      <Text style={styles.completedText}>{item.status}</Text>
                    </View>
                  </View>
                ))}
              </View>
            </View>

            {/* Bottom Info Notice Card matching Figma #E5E5E5 card */}
            <View style={styles.infoFooterCard}>
              <FigmaIcon
                name="usage-info"
                width={20}
                height={20}
                style={styles.infoIcon}
              />
              <View style={styles.infoTextCol}>
                <Text style={styles.infoFooterTitle}>
                  Keep riding with your pass
                </Text>
                <Text style={styles.infoFooterSub}>
                  Your unlimited rides can be used until your pass expiry date.
                </Text>
              </View>
            </View>

            <View style={styles.actionsRow}>
              <Pressable
                onPress={() => navigation.navigate('PassBenefitsUsed')}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.secondaryBtn,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.secondaryBtnText}>View Benefits Used</Text>
                <Ionicons name="chevron-forward" size={16} color="#1A1C1C" />
              </Pressable>

              <Pressable
                onPress={() =>
                  navigation.navigate('PassConfig', {
                    tier: pass.tier,
                    vehicleId: pass.vehicleId,
                  })
                }
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.yellowRenewBtn,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.yellowRenewText}>Renew / Upgrade Pass</Text>
              </Pressable>
            </View>
          </>
        ) : (
          <View style={styles.emptyCard}>
            <Ionicons name="ticket-outline" size={38} color="#5F5E5E" />
            <Text style={styles.emptyTitle}>No Active Pass</Text>
            <Text style={styles.emptySub}>
              Choose a Daily, Weekly, or Monthly Ultra Pass to track usage here.
            </Text>
            <PrimaryButton
              label="Browse Passes"
              onPress={() =>
                navigation.navigate('PassConfig', {
                  tier: 'daily',
                  vehicleId: 'bike',
                })
              }
            />
          </View>
        )}
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    backgroundColor: '#F9F9F9',
    gap: 10,
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.78,
  },
  headerTitle: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 17,
    color: '#1A1C1C',
  },
  content: {
    flex: 1,
    paddingTop: 6,
    paddingBottom: SPACING.xxl,
    gap: 14,
  },
  whiteCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#EDEDED',
    padding: 16,
    gap: 10,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  passName: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 17,
    color: '#1A1C1C',
  },
  activeBadge: {
    backgroundColor: COLORS.brandYellow,
    borderRadius: 9999,
    paddingHorizontal: 12,
    paddingVertical: 3,
  },
  activeBadgeText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 10.5,
    letterSpacing: 0.5,
    color: '#755B00',
  },
  vehicleLine: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    color: '#4E4633',
  },
  routeTitle: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    color: '#4E4633',
  },
  metaList: {
    gap: 4,
    marginTop: 2,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metaText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12.5,
    color: '#5F5E5E',
  },
  daysLeftText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12.5,
    color: '#755B00',
  },
  cardHeading: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 17,
    color: '#1A1C1C',
  },
  unlimitedCenterBlock: {
    alignItems: 'center',
    paddingVertical: 6,
    gap: 4,
  },
  unlimitedTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 24,
    lineHeight: 30,
    color: '#755B00',
  },
  unlimitedSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13,
    color: '#5F5E5E',
    textAlign: 'center',
  },
  unlimitedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FFF8E1',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  unlimitedBannerText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13,
    color: '#755B00',
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  metricCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#EDEDED',
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 4,
  },
  metricLabel: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    color: '#5F5E5E',
    textAlign: 'center',
  },
  metricValue: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 18,
    color: '#1A1C1C',
  },
  sectionTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 17,
    color: '#1A1C1C',
  },
  dailyOtpSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    lineHeight: 17,
    color: '#5F5E5E',
    marginBottom: 8,
  },
  dailyRideWrap: {
    gap: 6,
    marginBottom: 8,
  },
  dailyDetailLink: {
    alignSelf: 'flex-end',
    paddingVertical: 2,
  },
  dailyDetailLinkText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12,
    color: '#755B00',
  },
  activityList: {
    gap: 2,
  },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
  },
  activityDivider: {
    borderBottomWidth: 1,
    borderBottomColor: '#F1F1F1',
  },
  activityIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F3F3F3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  activityTextCol: {
    flex: 1,
    gap: 1,
  },
  activityRoute: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13,
    color: '#1A1C1C',
  },
  activityTime: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    color: '#5F5E5E',
  },
  completedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  completedText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 12,
    color: '#755B00',
  },
  infoFooterCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#E8E8E8',
    borderRadius: 14,
    padding: 14,
  },
  infoIcon: {
    marginTop: 2,
  },
  infoTextCol: {
    flex: 1,
    gap: 2,
  },
  infoFooterTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 13.5,
    color: '#1A1C1C',
  },
  infoFooterSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12.5,
    lineHeight: 18,
    color: '#4E4633',
  },
  actionsRow: {
    gap: 10,
  },
  secondaryBtn: {
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D2C5AC',
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  secondaryBtnText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 14,
    color: '#1A1C1C',
  },
  yellowRenewBtn: {
    height: 48,
    borderRadius: 12,
    backgroundColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  yellowRenewText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 15,
    color: '#1A1C1C',
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#EDEDED',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 32,
    paddingHorizontal: 20,
  },
  emptyTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 17,
    color: '#1A1C1C',
  },
  emptySub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13.5,
    color: '#5F5E5E',
    textAlign: 'center',
  },
});
