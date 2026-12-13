import { Ionicons } from '@expo/vector-icons';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { PrimaryButton, ScreenContainer } from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import {
  getRiderPassValidity,
  type RiderPassValidity,
  type RiderRideItem,
  useRiderState,
} from '@/hooks/RiderContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { SHADOWS } from '@/styles/shadows';
import type { MainTabParamList, RootStackParamList } from '@/types';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'PassesTab'>,
  NativeStackScreenProps<RootStackParamList>
>;

const VALIDITY_LABELS: Record<RiderPassValidity, string> = {
  active: 'ACTIVE',
  expiring_soon: 'EXPIRING SOON',
  expired: 'EXPIRED',
  invalid: 'INVALID',
  exhausted: 'EXHAUSTED',
  unverified: 'UNVERIFIED',
};

export function RiderPassesScreen({ navigation }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const {
    incomingRequests,
    rides,
    passesAcceptedToday,
    acceptRequest,
    declineRequest,
  } = useRiderState();

  const passRequests = useMemo(
    () => incomingRequests.filter((ride) => ride.isPassRide),
    [incomingRequests]
  );
  const passRideCount = useMemo(
    () => rides.filter((ride) => ride.isPassRide).length,
    [rides]
  );

  const handleAccept = (ride: RiderRideItem) => {
    const validity = getRiderPassValidity(ride);
    if (validity !== 'active' && validity !== 'expiring_soon') return;
    const accepted = acceptRequest(ride.id);
    if (accepted) {
      navigation.navigate('RiderRideDetail', { rideId: accepted.id });
    }
  };

  return (
    <ScreenContainer scrollable backgroundColor="#F7F7F5" edges={['top']}>
      <View style={[styles.header, { paddingHorizontal: horizontalPadding }]}>
        <View>
          <Text style={styles.title}>Passes</Text>
          <Text style={styles.subtitle}>Customer pass ride requests • local sample</Text>
        </View>
        <View style={styles.summaryPill}>
          <Ionicons name="ticket-outline" size={14} color={COLORS.brandGoldText} />
          <Text style={styles.summaryPillText}>{passesAcceptedToday} accepted</Text>
        </View>
      </View>

      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        <View style={styles.summaryCard}>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryValue}>{passRequests.length}</Text>
            <Text style={styles.summaryLabel}>Pending pass rides</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryItem}>
            <Text style={styles.summaryValue}>{passesAcceptedToday}</Text>
            <Text style={styles.summaryLabel}>Accepted today</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryItem}>
            <Text style={styles.summaryValue}>{passRideCount}</Text>
            <Text style={styles.summaryLabel}>My pass rides</Text>
          </View>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Pass ride requests</Text>
          <View style={styles.livePill}>
            <View style={styles.liveDot} />
            <Text style={styles.liveText}>SAMPLE</Text>
          </View>
        </View>

        {passRequests.length > 0 ? (
          passRequests.map((ride) => {
            const validity = getRiderPassValidity(ride);
            const valid = validity === 'active' || validity === 'expiring_soon';
            return (
              <View key={ride.id} style={styles.passCard}>
                <View style={styles.passCardHeader}>
                  <View style={styles.passIcon}>
                    <Ionicons name="ticket" size={20} color={COLORS.brandGoldText} />
                  </View>
                  <View style={styles.passHeadingCopy}>
                    <Text style={styles.passTitle}>
                      {ride.passTitle || 'Ultra Pass'}
                    </Text>
                    <Text style={styles.passMeta}>{ride.id}</Text>
                  </View>
                  <View
                    style={[
                      styles.validPill,
                      validity === 'expiring_soon'
                        ? styles.expiringSoonPill
                        : !valid && styles.invalidPill,
                    ]}
                  >
                    <Ionicons
                      name={valid ? 'checkmark-circle' : 'close-circle'}
                      size={12}
                      color={
                        validity === 'active'
                          ? COLORS.successGreen
                          : validity === 'expiring_soon'
                            ? COLORS.brandGoldText
                            : COLORS.dangerRed
                      }
                    />
                    <Text
                      style={[
                        styles.validText,
                        validity === 'expiring_soon' && styles.expiringSoonText,
                        !valid && styles.invalidText,
                      ]}
                    >
                      {VALIDITY_LABELS[validity]}
                    </Text>
                  </View>
                </View>

                <View style={styles.routeBlock}>
                  <View style={styles.stopRow}>
                    <View style={styles.pickupDot} />
                    <Text style={styles.stopAddress}>{ride.pickupAddress}</Text>
                  </View>
                  <View style={styles.stopRow}>
                    <View style={styles.dropDot} />
                    <Text style={styles.stopAddress}>{ride.dropAddress}</Text>
                  </View>
                </View>

                <View style={styles.passInfoRow}>
                  <View style={styles.passInfoItem}>
                    <Text style={styles.passInfoLabel}>Pass tier</Text>
                    <Text style={styles.passInfoValue}>
                      {ride.passTier ? `${ride.passTier[0].toUpperCase()}${ride.passTier.slice(1)}` : 'Ultra Pass'}
                    </Text>
                  </View>
                  <View style={styles.passInfoItem}>
                    <Text style={styles.passInfoLabel}>Activated</Text>
                    <Text style={styles.passInfoValue}>
                      {ride.passActivatedAtIso || 'Not provided'}
                    </Text>
                  </View>
                  <View style={styles.passInfoItem}>
                    <Text style={styles.passInfoLabel}>Rides left</Text>
                    <Text style={styles.passInfoValue}>
                      {ride.passRidesRemaining ?? 'Not provided'}
                    </Text>
                  </View>
                  <View style={styles.passInfoItem}>
                    <Text style={styles.passInfoLabel}>Expires</Text>
                    <Text style={styles.passInfoValue}>
                      {ride.passValidUntilIso || 'Not provided'}
                    </Text>
                  </View>
                </View>

                {!valid ? (
                  <View style={styles.validationNotice}>
                    <Ionicons name="alert-circle" size={15} color={COLORS.dangerRed} />
                    <Text style={styles.validationText}>
                      {validity === 'unverified'
                        ? 'Pass validity data is incomplete. Acceptance is disabled until it can be verified.'
                        : validity === 'exhausted'
                          ? 'This pass has no rides remaining and cannot be accepted.'
                          : validity === 'expired'
                            ? 'This pass is expired for the scheduled ride and cannot be accepted.'
                            : 'This pass is invalid for the scheduled ride and cannot be accepted.'}
                    </Text>
                  </View>
                ) : null}

                <View style={styles.actions}>
                  <PrimaryButton
                    label="Reject"
                    variant="secondary"
                    onPress={() => declineRequest(ride.id)}
                    style={styles.rejectButton}
                  />
                  <PrimaryButton
                    label="Accept Pass Ride"
                    onPress={() => handleAccept(ride)}
                    disabled={!valid}
                    style={styles.acceptButton}
                  />
                </View>
              </View>
            );
          })
        ) : (
          <View style={styles.emptyCard}>
            <Ionicons name="ticket-outline" size={32} color={COLORS.textMuted} />
            <Text style={styles.emptyTitle}>No pass ride requests</Text>
            <Text style={styles.emptyText}>
              Valid pass requests will appear here when customers book nearby.
            </Text>
          </View>
        )}
      </View>
    </ScreenContainer>
  );
}

export const RiderPassScreen = RiderPassesScreen;

const styles = StyleSheet.create({
  header: {
    minHeight: 72,
    paddingVertical: SPACING.md,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderWarm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 22,
    color: COLORS.textPrimary,
  },
  subtitle: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11,
    color: COLORS.textMuted,
  },
  summaryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.creamTag,
    borderWidth: 1,
    borderColor: '#FDE68A',
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  summaryPillText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 11,
    color: COLORS.brandGoldText,
  },
  content: {
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.xxl,
    gap: SPACING.md,
  },
  summaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.textPrimary,
    borderRadius: RADII.lg,
    paddingVertical: SPACING.lg,
  },
  summaryItem: {
    flex: 1,
    alignItems: 'center',
  },
  summaryValue: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 20,
    color: COLORS.brandYellow,
  },
  summaryLabel: {
    marginTop: 2,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 9.5,
    color: '#D1D5DB',
    textAlign: 'center',
  },
  summaryDivider: {
    width: 1,
    height: 34,
    backgroundColor: '#454545',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 17,
    color: COLORS.textPrimary,
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: RADII.pill,
    backgroundColor: '#EAF8EF',
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.successGreen,
  },
  liveText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 9,
    color: '#166534',
  },
  passCard: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.md,
    padding: SPACING.lg,
    gap: SPACING.md,
    ...SHADOWS.card,
  },
  passCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  passIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.creamTag,
    alignItems: 'center',
    justifyContent: 'center',
  },
  passHeadingCopy: {
    flex: 1,
    marginHorizontal: SPACING.sm,
  },
  passTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  passMeta: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 10.5,
    color: COLORS.textMuted,
  },
  validPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EAF8EF',
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  invalidPill: {
    backgroundColor: COLORS.surfaceCancelled,
  },
  expiringSoonPill: {
    backgroundColor: '#FFF1C2',
  },
  validText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 9,
    color: '#166534',
  },
  invalidText: {
    color: COLORS.dangerRed,
  },
  expiringSoonText: {
    color: COLORS.brandGoldText,
  },
  routeBlock: {
    gap: 9,
  },
  stopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pickupDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: COLORS.successGreen,
  },
  dropDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: COLORS.brandYellow,
  },
  stopAddress: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 12.5,
    color: COLORS.textPrimary,
  },
  passInfoRow: {
    flexDirection: 'row',
    backgroundColor: '#F9F9FA',
    borderRadius: RADII.sm,
    paddingVertical: 10,
  },
  passInfoItem: {
    flex: 1,
    alignItems: 'center',
  },
  passInfoLabel: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 9,
    color: COLORS.textMuted,
  },
  passInfoValue: {
    marginTop: 2,
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 10.5,
    color: COLORS.textPrimary,
  },
  validationNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.surfaceCancelled,
    borderRadius: RADII.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  validationText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 10.5,
  },
  actions: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  rejectButton: {
    flex: 0.7,
    minHeight: 48,
  },
  acceptButton: {
    flex: 1.3,
    minHeight: 48,
  },
  emptyCard: {
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.md,
    paddingVertical: SPACING.xxl,
    paddingHorizontal: SPACING.lg,
  },
  emptyTitle: {
    marginTop: 8,
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
  emptyText: {
    marginTop: 4,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
});
