import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  BottomSheetModal,
  OtpInput,
  PrimaryButton,
  ScreenContainer,
  StatusBadge,
  showMobileAlert,
  showMobileToast,
} from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { getRiderPassValidity, useRiderState } from '@/hooks/RiderContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { SHADOWS } from '@/styles/shadows';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'RiderRideDetail'>;

const STEPS = ['Accept', 'Pickup', 'Enter OTP', 'Complete'] as const;

function getCurrentStepIndex(
  status: string,
  arrivedAtPickup?: boolean
): number {
  if (status === 'requested') return 0;
  if (status === 'active' && !arrivedAtPickup) return 1;
  if (status === 'active' || status === 'upcoming') return 2;
  if (status === 'in_progress') return 3;
  return 4;
}

/**
 * Step-by-step Ride Details screen:
 * Shows only the stage and action buttons relevant to the ride's current status.
 */
export function RiderRideDetailScreen({ navigation, route }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const {
    rides,
    incomingRequests,
    isSyncing,
    acceptRequest,
    declineRequest,
    markArrivedAtPickup,
    verifyAndStartRide,
    completeRide,
    cancelRide,
  } = useRiderState();

  const [customerOtp, setCustomerOtp] = useState('');
  const [otpError, setOtpError] = useState<string | null>(null);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);

  const ride =
    rides.find((item) => item.id === route.params.rideId) ??
    incomingRequests.find((item) => item.id === route.params.rideId);

  if (!ride) {
    return (
      <ScreenContainer backgroundColor="#F7F7F5" edges={['top', 'bottom']}>
        <View style={[styles.header, { paddingHorizontal: horizontalPadding }]}>
          <Pressable onPress={() => navigation.goBack()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={18} color={COLORS.textPrimary} />
          </Pressable>
          <Text style={styles.headerTitle}>Ride Details</Text>
          <View style={styles.spacer} />
        </View>
        <View style={[styles.emptyWrap, { paddingHorizontal: horizontalPadding }]}>
          <Ionicons name="car-outline" size={36} color={COLORS.textMuted} />
          <Text style={styles.emptyTitle}>Ride not found</Text>
          <Text style={styles.emptySub}>
            This ride is not in your current ride list.
          </Text>
          <PrimaryButton label="Back to My Rides" onPress={() => navigation.goBack()} />
        </View>
      </ScreenContainer>
    );
  }

  const currentStep = getCurrentStepIndex(ride.status, ride.arrivedAtPickup);
  const netEarnings = ride.fareInr + ride.bonusInr;
  const passValidity = getRiderPassValidity(ride);
  const passValid =
    !ride.isPassRide ||
    passValidity === 'active' ||
    passValidity === 'expiring_soon';
  const latestSchedule =
    ride.scheduleChanges?.[ride.scheduleChanges.length - 1];

  const handleStartWithOtp = async () => {
    if (customerOtp.length !== 4 || verifyingOtp) return;
    setVerifyingOtp(true);
    setOtpError(null);
    try {
      const result = await verifyAndStartRide(ride.id, customerOtp);
      if (!result.verified) {
        setOtpError(result.message);
        showMobileToast({
          title: 'Invalid OTP',
          message: result.message,
          tone: 'danger',
        });
        return;
      }
      setCustomerOtp('');
      showMobileToast({
        title: 'Ride Started',
        message: 'OTP verified. Head to the drop location.',
        tone: 'success',
      });
    } finally {
      setVerifyingOtp(false);
    }
  };

  return (
    <ScreenContainer scrollable backgroundColor="#F7F7F5" edges={['top', 'bottom']}>
      {/* Simple Top Header */}
      <View style={[styles.header, { paddingHorizontal: horizontalPadding }]}>
        <Pressable
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={styles.backBtn}
        >
          <Ionicons name="arrow-back" size={18} color={COLORS.textPrimary} />
        </Pressable>
        <Text style={styles.headerTitle}>Ride Details</Text>
        <View style={styles.spacer} />
      </View>

      <View style={[styles.body, { paddingHorizontal: horizontalPadding }]}>
        {/* Simple Step Progress Indicator */}
        {ride.status !== 'cancelled' ? (
          <View style={styles.stepperCard}>
            {STEPS.map((label, index) => {
              const done = index < currentStep;
              const active = index === currentStep;
              return (
                <View key={label} style={styles.stepItem}>
                  <View
                    style={[
                      styles.stepCircle,
                      done && styles.stepCircleDone,
                      active && styles.stepCircleActive,
                    ]}
                  >
                    <Ionicons
                      name={done ? 'checkmark' : 'ellipse'}
                      size={done ? 12 : 8}
                      color={
                        done || active ? COLORS.textPrimary : COLORS.textPlaceholder
                      }
                    />
                  </View>
                  <Text
                    style={[
                      styles.stepLabel,
                      (done || active) && styles.stepLabelActive,
                    ]}
                  >
                    {label}
                  </Text>
                </View>
              );
            })}
          </View>
        ) : (
          <View style={styles.cancelledBanner}>
            <StatusBadge label="Cancelled" variant="cancelled" />
            <Text style={styles.cancelledText}>This ride has been cancelled.</Text>
          </View>
        )}

        {/* Route & Ride Summary Card */}
        <View style={styles.card}>
          <View style={styles.cardTopRow}>
            <Text style={styles.cardLabel}>
              {ride.isPassRide
                ? ride.bookingType === 'distance_pass'
                  ? 'DISTANCE PASS RIDE'
                  : 'ROUTE PASS RIDE'
                : 'NORMAL RIDE'}
            </Text>
            <Text style={styles.fareText}>{`₹${netEarnings}`}</Text>
          </View>

          <Text style={styles.customerName}>{ride.customerName}</Text>
          <Text style={styles.metaText}>
            {`${ride.distanceKm} • ${ride.scheduledAtLabel || ride.dateLabel}`}
          </Text>

          <View style={styles.routeBlock}>
            <View style={styles.stopRow}>
              <View style={styles.pickupDot} />
              <View style={{ flex: 1 }}>
                <Text style={styles.stopKind}>Pickup</Text>
                <Text style={styles.stopAddress}>{ride.pickupAddress}</Text>
              </View>
            </View>
            <View style={styles.stopRow}>
              <View style={styles.dropDot} />
              <View style={{ flex: 1 }}>
                <Text style={styles.stopKind}>Drop</Text>
                <Text style={styles.stopAddress}>{ride.dropAddress}</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Reschedule Notice when Updated by Customer */}
        {latestSchedule ? (
          <View style={styles.scheduleCard}>
            <View style={styles.cardTopRow}>
              <Text style={styles.scheduleTitle}>Schedule Updated</Text>
              <StatusBadge label="UPDATED" variant="completed" />
            </View>
            <Text style={styles.scheduleNew}>{`New Time: ${latestSchedule.updatedScheduleLabel}`}</Text>
            <Text style={styles.schedulePrev}>{`Previous: ${latestSchedule.previousScheduleLabel}`}</Text>
          </View>
        ) : null}

        {/* Stage-Specific Primary Action */}
        {ride.status === 'requested' ? (
          <View style={styles.stageCard}>
            <Text style={styles.stageTitle}>Step 1: Accept or Reject Request</Text>
            <View style={styles.rowActions}>
              <PrimaryButton
                label="Reject Ride"
                variant="secondary"
                disabled={isSyncing}
                onPress={() => {
                  void declineRequest(ride.id).then((res) => {
                    if (res.ok) navigation.goBack();
                  });
                }}
                style={styles.halfBtn}
              />
              <PrimaryButton
                label="Accept Ride"
                loading={isSyncing}
                disabled={isSyncing || !passValid}
                onPress={() => {
                  void acceptRequest(ride.id).then((res) => {
                    if (!res.ok) {
                      showMobileAlert(
                        'Cannot Accept Ride',
                        res.error ?? 'Could not accept this request.'
                      );
                    }
                  });
                }}
                style={styles.halfBtn}
              />
            </View>
          </View>
        ) : null}

        {ride.status === 'active' &&
        !ride.arrivedAtPickup &&
        ride.assignmentStatus !== 'reassigned' ? (
          <View style={styles.stageCard}>
            <Text style={styles.stageTitle}>Step 2: Reach Customer Pickup</Text>
            <Text style={styles.stageSub}>
              Go to the pickup location above, then tap the button below when you arrive.
            </Text>
            <PrimaryButton
              label="I Have Reached Pickup"
              loading={isSyncing}
              onPress={() => {
                void markArrivedAtPickup(ride.id).then((res) => {
                  if (!res.ok) {
                    showMobileToast({
                      title: 'Update Failed',
                      message:
                        res.error || 'Unable to update arrival status right now.',
                      tone: 'warning',
                    });
                  }
                });
              }}
            />
          </View>
        ) : null}

        {((ride.status === 'active' && ride.arrivedAtPickup) ||
          ride.status === 'upcoming') &&
        ride.assignmentStatus !== 'reassigned' ? (
          <View style={styles.otpCard}>
            <Text style={styles.stageTitle}>Step 3: Enter Customer OTP</Text>
            <Text style={styles.stageSub}>
              {ride.bookingType === 'route_pass'
                ? 'Ask the customer for today’s 4-digit OTP for this scheduled ride.'
                : 'Ask the customer for their 4-digit ride OTP to start the ride.'}
            </Text>
            <OtpInput
              value={customerOtp}
              onChangeText={(val) => {
                setCustomerOtp(val);
                setOtpError(null);
              }}
              length={4}
              error={otpError}
            />
            <PrimaryButton
              label={verifyingOtp ? 'Starting Ride...' : 'Start Ride'}
              loading={verifyingOtp}
              disabled={customerOtp.length !== 4 || verifyingOtp}
              onPress={() => void handleStartWithOtp()}
            />
          </View>
        ) : null}

        {ride.status === 'in_progress' &&
        ride.assignmentStatus !== 'reassigned' ? (
          <View style={styles.stageCard}>
            <Text style={styles.stageTitle}>Step 4: Complete Ride</Text>
            <Text style={styles.stageSub}>
              {ride.isPassRide
                ? 'Drop the customer at the destination and finish the pass ride.'
                : `Drop the customer at the destination and collect ₹${netEarnings} (${ride.paymentMode}).`}
            </Text>
            <PrimaryButton
              label="Complete Ride"
              loading={isSyncing}
              onPress={() => {
                void completeRide(
                  ride.id,
                  ride.isPassRide ? 'pass' : 'cash'
                ).then((res) => {
                  if (!res.ok) {
                    showMobileAlert(
                      'Cannot Complete Ride',
                      res.error || 'Live connection required to complete ride.'
                    );
                  }
                });
              }}
            />
          </View>
        ) : null}

        {ride.status === 'completed' ? (
          <View style={styles.summaryDoneCard}>
            <Ionicons name="checkmark-circle" size={32} color={COLORS.successGreen} />
            <Text style={styles.stageTitle}>Ride Completed</Text>
            <Text style={styles.doneEarnings}>{`Earnings: ₹${netEarnings}`}</Text>
            <PrimaryButton
              label="Back to My Rides"
              onPress={() => navigation.goBack()}
              style={{ width: '100%' }}
            />
          </View>
        ) : null}

        {/* Secondary Relevant Actions Only */}
        {ride.isPassRide &&
        ride.assignmentStatus !== 'reassigned' &&
        (ride.status === 'active' || ride.status === 'upcoming') ? (
          <PrimaryButton
            label="Report Unavailable"
            variant="secondary"
            onPress={() =>
              navigation.navigate('RiderRequestSubstitute', { rideId: ride.id })
            }
          />
        ) : null}

        {(ride.status === 'active' ||
          ride.status === 'upcoming' ||
          ride.status === 'in_progress') &&
        ride.assignmentStatus !== 'reassigned' ? (
          <PrimaryButton
            label="Cancel Ride"
            variant="secondary"
            onPress={() => setCancelOpen(true)}
          />
        ) : null}
      </View>

      <BottomSheetModal
        visible={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Cancel Ride?"
      >
        <Text style={styles.modalText}>
          Are you sure you want to cancel this ride?
        </Text>
        <View style={styles.rowActions}>
          <PrimaryButton
            label="Keep Ride"
            variant="secondary"
            onPress={() => setCancelOpen(false)}
            style={styles.halfBtn}
          />
          <PrimaryButton
            label="Cancel Ride"
            variant="danger"
            onPress={() => {
              setCancelOpen(false);
              void cancelRide(ride.id, 'Rider cancelled').then((res) => {
                if (!res.ok) {
                  showMobileToast({
                    title: 'Cancel Failed',
                    message: res.error || 'Could not cancel right now.',
                    tone: 'danger',
                  });
                }
              });
            }}
            style={styles.halfBtn}
          />
        </View>
      </BottomSheetModal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 64,
    paddingVertical: SPACING.sm,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 17,
    color: COLORS.textPrimary,
  },
  spacer: { width: 38 },
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.md,
  },
  emptyTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 16,
    color: COLORS.textPrimary,
  },
  emptySub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  body: {
    paddingTop: SPACING.md,
    paddingBottom: SPACING.xxl,
    gap: SPACING.md,
  },
  stepperCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: COLORS.white,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    paddingVertical: 12,
    paddingHorizontal: 10,
  },
  stepItem: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  stepCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepCircleDone: {
    backgroundColor: '#DCFCE7',
  },
  stepCircleActive: {
    backgroundColor: COLORS.brandYellow,
  },
  stepLabel: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 10.5,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  stepLabelActive: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    color: COLORS.textPrimary,
  },
  cancelledBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FEF2F2',
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  cancelledText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13,
    color: '#991B1B',
  },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.md,
    gap: 6,
    ...SHADOWS.card,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardLabel: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 11,
    color: COLORS.brandGoldText,
  },
  fareText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 18,
    color: COLORS.textPrimary,
  },
  customerName: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
  metaText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: COLORS.textMuted,
  },
  routeBlock: {
    gap: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
    paddingTop: SPACING.sm,
    marginTop: 4,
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
  stopKind: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 11,
    color: COLORS.textMuted,
  },
  stopAddress: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 13.5,
    color: COLORS.textPrimary,
  },
  scheduleCard: {
    backgroundColor: '#FFFBEB',
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: '#FDE68A',
    padding: SPACING.md,
    gap: 4,
  },
  scheduleTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  scheduleNew: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12.5,
    color: COLORS.textPrimary,
  },
  schedulePrev: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: COLORS.textMuted,
  },
  stageCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.md,
    gap: SPACING.sm,
    ...SHADOWS.card,
  },
  otpCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.lg,
    borderWidth: 2,
    borderColor: COLORS.brandYellow,
    padding: SPACING.md,
    gap: SPACING.sm,
    ...SHADOWS.card,
  },
  stageTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
  stageSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12.5,
    color: COLORS.textSecondary,
    lineHeight: 18,
  },
  rowActions: {
    flexDirection: 'row',
    gap: 10,
  },
  halfBtn: {
    flex: 1,
  },
  summaryDoneCard: {
    backgroundColor: '#F0FDF4',
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: '#86EFAC',
    padding: SPACING.lg,
    alignItems: 'center',
    gap: SPACING.sm,
  },
  doneEarnings: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 18,
    color: COLORS.successGreen,
  },
  modalText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13.5,
    color: COLORS.textSecondary,
    marginBottom: 14,
  },
});
