import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import {
  Image,
  ImageBackground,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  BottomSheetModal,
  OtpInput,
  PrimaryButton,
  ScreenContainer,
  StatusBadge,
  showMobileAlert,
  showMobileToast,
  type BadgeVariant,
} from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import {
  getRiderPassValidity,
  type RiderRideStatus,
  useRiderState,
} from '@/hooks/RiderContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { SHADOWS } from '@/styles/shadows';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'RiderRideDetail'>;

const MAP_PREVIEW = require('../../../assets/images/vehicle-map.png');

const STATUS_META: Record<
  RiderRideStatus,
  { label: string; variant: BadgeVariant; helper: string }
> = {
  requested: {
    label: 'Requested',
    variant: 'pending',
    helper: 'Accept this ride to start pickup navigation.',
  },
  active: {
    label: 'Go to Pickup Zone',
    variant: 'upcoming',
    helper: 'Head to the pickup location, mark Arrived, and verify customer OTP to start.',
  },
  in_progress: {
    label: 'Go to Drop',
    variant: 'upcoming',
    helper: 'Trip is in progress. Complete the ride after reaching the drop-off location.',
  },
  upcoming: {
    label: 'Upcoming',
    variant: 'upcoming',
    helper: 'Scheduled booking — verify daily OTP at pickup time.',
  },
  completed: {
    label: 'Completed',
    variant: 'completed',
    helper: 'Ride completed and recorded on backend ledger.',
  },
  cancelled: {
    label: 'Cancelled',
    variant: 'cancelled',
    helper: 'This ride was cancelled.',
  },
};

/**
 * Captain Ride Details screen structured around Video 4's progressive stages:
 * 1. Go to Pickup Zone (Arrive at pickup)
 * 2. Meet Customer & Verify 4-digit OTP (Start Ride)
 * 3. Go to Drop (In Progress)
 * 4. Payment / Pass Settlement & Completion inside MobileFrame
 */
export function RiderRideDetailScreen({ navigation, route }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const {
    rides,
    incomingRequests,
    isSyncing,
    markArrivedAtPickup,
    verifyAndStartRide,
    completeRide,
    cancelRide,
    acceptRequest,
  } = useRiderState();

  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
  const [settlementOpen, setSettlementOpen] = useState(false);
  const [collectionMethod, setCollectionMethod] = useState<'qr' | 'cash'>('qr');
  const [customerOtp, setCustomerOtp] = useState('');
  const [otpError, setOtpError] = useState<string | null>(null);
  const [otpSuccess, setOtpSuccess] = useState<string | null>(null);
  const [verifyingOtp, setVerifyingOtp] = useState(false);

  const ride =
    rides.find((item) => item.id === route.params.rideId) ??
    incomingRequests.find((item) => item.id === route.params.rideId);

  if (!ride) {
    return (
      <ScreenContainer backgroundColor="#F9F9F9" edges={['top', 'bottom']}>
        <View style={[styles.header, { paddingHorizontal: horizontalPadding }]}>
          <Pressable
            onPress={() => navigation.goBack()}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Back"
            style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
          >
            <Ionicons name="arrow-back" size={18} color={COLORS.textPrimary} />
          </Pressable>
          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle}>Ride Details</Text>
            <Text style={styles.headerSub}>{route.params.rideId}</Text>
          </View>
          <View style={styles.headerSpacer} />
        </View>
        <View style={[styles.missingWrap, { paddingHorizontal: horizontalPadding }]}>
          <Ionicons name="alert-circle-outline" size={36} color={COLORS.textMuted} />
          <Text style={styles.missingTitle}>Ride record not found</Text>
          <Text style={styles.missingSub}>
            This ride is not currently in your backend-synced queue or history.
          </Text>
          <PrimaryButton label="Go Back" onPress={() => navigation.goBack()} />
        </View>
      </ScreenContainer>
    );
  }

  const meta = STATUS_META[ride.status];
  const stageHeader =
    ride.status === 'active'
      ? ride.arrivedAtPickup
        ? 'Meet the Customer'
        : 'Go to Pickup Zone'
      : meta.label;
  const netEarnings = ride.fareInr + ride.bonusInr;
  const passValidity = getRiderPassValidity(ride);
  const passValid =
    !ride.isPassRide ||
    passValidity === 'active' ||
    passValidity === 'expiring_soon';

  const handleAccept = async () => {
    const res = await acceptRequest(ride.id);
    if (!res.ok) {
      showMobileAlert(
        'Cannot Accept Ride',
        res.error ?? 'Unable to accept ride request with backend dispatch.'
      );
      return;
    }
    showMobileToast({
      title: 'Ride Accepted',
      message: 'Head to the customer pickup location.',
      tone: 'success',
    });
  };

  const handleMarkArrived = async () => {
    const res = await markArrivedAtPickup(ride.id);
    if (!res.ok) {
      showMobileToast({
        title: 'Status Sync Failed',
        message: res.error ?? 'Could not confirm pickup arrival with server.',
        tone: 'danger',
      });
      return;
    }
    showMobileToast({
      title: 'Arrived at Pickup Zone',
      message: 'Meet the customer and enter their 4-digit ride OTP.',
      tone: 'success',
    });
  };

  const handleConfirmSettlement = async () => {
    const method: 'qr' | 'cash' | 'pass' = ride.isPassRide
      ? 'pass'
      : collectionMethod;
    const res = await completeRide(ride.id, method);
    setSettlementOpen(false);
    if (!res.ok) {
      showMobileAlert(
        'Completion Failed',
        res.error ?? 'Unable to complete ride on server.'
      );
      return;
    }
    showMobileToast({
      title: 'Ride Completed',
      message: ride.isPassRide
        ? 'Pass ride completed and synced.'
        : `Payment confirmed (₹${netEarnings}).`,
      tone: 'success',
    });
  };

  return (
    <ScreenContainer scrollable backgroundColor="#F9F9F9" edges={['top', 'bottom']}>
      {/* Header matching Video 4 */}
      <View style={[styles.header, { paddingHorizontal: horizontalPadding }]}>
        <Pressable
          onPress={() => navigation.goBack()}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
        >
          <Ionicons name="arrow-back" size={18} color={COLORS.textPrimary} />
        </Pressable>
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>{stageHeader}</Text>
          <Text style={styles.headerSub}>{`Order ID: ${ride.id}`}</Text>
        </View>
        <Pressable
          onPress={() =>
            showMobileAlert(
              'Customer Contact',
              `Masked safety bridge: ${ride.maskedPhone}`
            )
          }
          style={styles.callCircleBtn}
          accessibilityLabel="Customer contact info"
        >
          <Ionicons name="call" size={16} color={COLORS.brandYellow} />
        </Pressable>
      </View>

      <View style={[styles.body, { paddingHorizontal: horizontalPadding }]}>
        {/* Status Banner */}
        <View style={styles.statusBannerCard}>
          <View style={styles.statusTopRow}>
            <StatusBadge label={stageHeader} variant={meta.variant} />
            <Text style={styles.dateText}>{ride.dateLabel}</Text>
          </View>
          <Text style={styles.helperText}>{meta.helper}</Text>
        </View>

        {/* Pass Verification Banner (Route Pass or Distance Pass) */}
        {ride.isPassRide ? (
          <View style={styles.passValidationCard}>
            <View style={styles.passValidationHeader}>
              <View style={styles.passValidationIcon}>
                <Ionicons name="ticket" size={18} color={COLORS.brandGoldText} />
              </View>
              <View style={styles.passValidationCopy}>
                <Text style={styles.passValidationTitle}>
                  {ride.passTitle || ride.passTypeLabel || 'Pass Booking'}
                </Text>
                <Text style={styles.passValidationSub}>
                  {ride.bookingType === 'distance_pass'
                    ? 'Distance Pass Ride • Kilometer coverage synced on completion'
                    : `${ride.passTier ? `${ride.passTier[0].toUpperCase()}${ride.passTier.slice(1)} ` : ''}Route Pass • Daily scheduled commute`}
                </Text>
              </View>
              <View
                style={[
                  styles.passStatusPill,
                  passValidity === 'expiring_soon'
                    ? styles.passStatusExpiringSoon
                    : !passValid && styles.passStatusInvalid,
                ]}
              >
                <Ionicons
                  name={passValid ? 'checkmark-circle' : 'close-circle'}
                  size={12}
                  color={
                    passValidity === 'active'
                      ? COLORS.successGreen
                      : passValidity === 'expiring_soon'
                        ? COLORS.brandGoldText
                        : COLORS.dangerRed
                  }
                />
                <Text
                  style={[
                    styles.passStatusText,
                    passValidity === 'expiring_soon' && styles.passStatusTextExpiringSoon,
                    !passValid && styles.passStatusTextInvalid,
                  ]}
                >
                  {passValidity.toUpperCase()}
                </Text>
              </View>
            </View>
            <View style={styles.passValidationStats}>
              <View style={styles.passValidationStat}>
                <Text style={styles.passValidationLabel}>
                  {ride.bookingType === 'distance_pass' ? 'Remaining KM' : 'Rides left'}
                </Text>
                <Text style={styles.passValidationValue}>
                  {ride.bookingType === 'distance_pass'
                    ? ride.passRemainingKm !== undefined
                      ? `${ride.passRemainingKm} km`
                      : '—'
                    : ride.passRidesRemaining ?? '—'}
                </Text>
              </View>
              <View style={styles.passValidationDivider} />
              <View style={styles.passValidationStat}>
                <Text style={styles.passValidationLabel}>Valid until</Text>
                <Text style={styles.passValidationValue}>
                  {ride.passValidUntilIso || '—'}
                </Text>
              </View>
              <View style={styles.passValidationDivider} />
              <View style={styles.passValidationStat}>
                <Text style={styles.passValidationLabel}>Slot</Text>
                <Text style={styles.passValidationValue}>
                  {ride.journeySlot
                    ? ride.journeySlot.toUpperCase()
                    : ride.scheduledAtLabel ?? 'Standard'}
                </Text>
              </View>
            </View>
          </View>
        ) : null}

        {/* Schedule Change Comparison */}
        {ride.status === 'upcoming' ||
        ride.scheduledAtLabel ||
        ride.scheduleChanges?.length ? (
          <View style={styles.card}>
            <View style={styles.scheduleHeaderRow}>
              <Text style={styles.cardLabel}>SCHEDULE DETAILS</Text>
              {ride.scheduleChanges?.length ? (
                <View style={styles.updatedScheduleBadge}>
                  <Text style={styles.updatedScheduleText}>UPDATED</Text>
                </View>
              ) : null}
            </View>
            <Text style={styles.currentScheduleText}>
              {`Updated: ${ride.scheduledAtLabel || ride.dateLabel}`}
            </Text>
            {ride.scheduleChanges?.length ? (
              <Text style={styles.historyMetaText}>
                {`Previous: ${ride.scheduleChanges[ride.scheduleChanges.length - 1].previousScheduleLabel}`}
              </Text>
            ) : null}
          </View>
        ) : null}

        {/* Reassignment / Assignment Status */}
        {ride.isPassRide ? (
          <View style={styles.card}>
            <Text style={styles.cardLabel}>DRIVER ASSIGNMENT</Text>
            <Text style={styles.currentScheduleText}>
              {ride.assignedRiderName || 'Assigned via live dispatch'}
            </Text>
            <Text style={styles.historyMetaText}>
              {ride.assignmentStatus
                ? ride.assignmentStatus.replace(/_/g, ' ').toUpperCase()
                : 'ASSIGNED'}
            </Text>
            {ride.assignmentHistory?.map((change, index) => (
              <View key={`${change.timestampLabel}-${index}`} style={styles.historyRow}>
                <Text style={styles.historyMainText}>
                  {`${change.status.replace(/_/g, ' ').toUpperCase()}${change.riderName ? ` • ${change.riderName}` : ''}`}
                </Text>
                <Text style={styles.historyMetaText}>{change.timestampLabel}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {/* Route Map Snapshot */}
        <View style={styles.mapCard}>
          <ImageBackground
            source={MAP_PREVIEW}
            style={styles.mapPreview}
            resizeMode="cover"
          >
            <View style={styles.mapTag}>
              <Ionicons name="navigate" size={13} color={COLORS.textPrimary} />
              <Text style={styles.mapTagText}>
                {`${ride.distanceKm} • ${ride.etaMinutes}`}
              </Text>
            </View>
          </ImageBackground>

          <View style={styles.routeBody}>
            <View style={styles.timelineCol}>
              <View style={styles.pickupDot} />
              <View style={styles.timelineLine} />
              <View style={styles.dropDot} />
            </View>
            <View style={styles.routeTexts}>
              <View style={styles.stopBlock}>
                <Text style={styles.stopKind}>PICKUP</Text>
                <Text style={styles.stopAddress}>{ride.pickupAddress}</Text>
              </View>
              <View style={styles.stopBlock}>
                <Text style={styles.stopKind}>DROP-OFF</Text>
                <Text style={styles.stopAddress}>{ride.dropAddress}</Text>
              </View>
            </View>
          </View>

          {ride.notes ? (
            <View style={styles.noteBox}>
              <Ionicons
                name="information-circle-outline"
                size={16}
                color={COLORS.brandGoldText}
              />
              <Text style={styles.noteText}>{ride.notes}</Text>
            </View>
          ) : null}
        </View>

        {/* Stage 1 Action: Arrived at Pickup (Video 4) */}
        {ride.status === 'active' &&
        !ride.arrivedAtPickup &&
        ride.assignmentStatus !== 'reassigned' ? (
          <View style={styles.stageCard}>
            <Text style={styles.stageCardTitle}>Step 1 · Reach Customer Pickup</Text>
            <Text style={styles.stageCardSub}>
              Once you reach the pickup point, confirm arrival before requesting the start OTP.
            </Text>
            <Pressable
              onPress={() => void handleMarkArrived()}
              disabled={isSyncing}
              style={styles.arrivedBtn}
            >
              <Ionicons name="arrow-forward" size={18} color={COLORS.white} />
              <Text style={styles.arrivedBtnText}>Arrived at Pickup Zone</Text>
            </Pressable>
          </View>
        ) : null}

        {/* Stage 2 Action: Ride Start OTP Verification (Video 4) */}
        {(ride.status === 'active' || ride.status === 'upcoming') &&
        ride.assignmentStatus !== 'reassigned' ? (
          <View style={styles.otpVerifyCard}>
            <View style={styles.otpRibbon}>
              <View style={styles.otpRibbonLeft}>
                <Ionicons name="key" size={15} color={COLORS.brandDarkOnYellow} />
                <Text style={styles.otpRibbonTitle}>START RIDE • ENTER 4-DIGIT OTP</Text>
              </View>
              <View style={styles.otpRibbonPill}>
                <Text style={styles.otpRibbonPillText}>SERVER VERIFIED</Text>
              </View>
            </View>

            <View style={styles.otpVerifyBody}>
              <Text style={styles.otpVerifyLead}>
                {ride.bookingType === 'route_pass'
                  ? `Please ask the customer for today's unique Route Pass OTP (${ride.scheduledAtLabel ?? 'Scheduled'}) to start this ride.`
                  : 'Please ask the customer for the 4-digit OTP shown in their app to start this ride.'}
              </Text>

              <OtpInput
                value={customerOtp}
                onChangeText={(value) => {
                  setCustomerOtp(value);
                  setOtpError(null);
                  setOtpSuccess(null);
                }}
                length={4}
                error={otpError}
              />

              {otpSuccess ? (
                <View style={styles.otpVerifiedBanner}>
                  <Ionicons name="checkmark-circle" size={16} color={COLORS.successGreen} />
                  <Text style={styles.otpVerifiedText}>{otpSuccess}</Text>
                </View>
              ) : null}

              <Pressable
                disabled={customerOtp.length !== 4 || verifyingOtp}
                onPress={async () => {
                  if (customerOtp.length !== 4 || verifyingOtp) return;
                  setVerifyingOtp(true);
                  setOtpError(null);
                  setOtpSuccess(null);
                  try {
                    const result = await verifyAndStartRide(ride.id, customerOtp);
                    if (!result.verified) {
                      setOtpError(result.message);
                      showMobileToast({
                        tone: 'danger',
                        title:
                          result.status === 'expired'
                            ? 'OTP Expired'
                            : result.status === 'locked'
                              ? 'OTP Locked'
                              : result.status === 'unauthorized'
                                ? 'Unauthorized Rider'
                                : 'OTP Verification Failed',
                        message: result.message,
                      });
                      return;
                    }
                    setCustomerOtp('');
                    setOtpSuccess(result.message);
                    showMobileToast({
                      tone: 'success',
                      title: 'Ride Started',
                      message: 'OTP verified. Proceed to drop location.',
                    });
                  } finally {
                    setVerifyingOtp(false);
                  }
                }}
                style={({ pressed }) => [
                  styles.startRideGreenBtn,
                  (customerOtp.length !== 4 || verifyingOtp) && { opacity: 0.45 },
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons name="play" size={16} color={COLORS.white} />
                <Text style={styles.startRideGreenText}>
                  {verifyingOtp ? 'Updating Status...' : 'Verify OTP & Start Ride'}
                </Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {ride.status === 'in_progress' && ride.assignmentStatus !== 'reassigned' ? (
          <View style={styles.otpVerifiedCard}>
            <Ionicons name="shield-checkmark" size={18} color={COLORS.successGreen} />
            <Text style={styles.otpVerifiedText}>
              {ride.otpStatusMessage ?? 'Customer OTP verified. Proceed to drop-off.'}
            </Text>
          </View>
        ) : null}

        {/* Customer Info Card */}
        <View style={styles.card}>
          <Text style={styles.cardLabel}>CUSTOMER DETAILS</Text>
          <View style={styles.customerRow}>
            <Image
              source={require('../../../assets/images/user-photo.png')}
              style={styles.customerImg}
              resizeMode="cover"
            />
            <View style={styles.customerCopy}>
              <Text style={styles.customerName}>{ride.customerName}</Text>
              <Text style={styles.customerSub}>
                {`${ride.customerRating !== null ? `${ride.customerRating.toFixed(1)} ★ rating` : 'Rating unavailable'} • ${ride.maskedPhone}`}
              </Text>
            </View>
            <View
              style={[
                styles.paymentChip,
                ride.isPassRide && styles.paymentChipPass,
              ]}
            >
              <Text
                style={[
                  styles.paymentChipText,
                  ride.isPassRide && styles.paymentChipPassText,
                ]}
              >
                {ride.paymentMode}
              </Text>
            </View>
          </View>
        </View>

        {/* Fare Breakdown */}
        <View style={styles.earningsCard}>
          <Text style={styles.cardLabel}>FARE & EARNINGS SUMMARY</Text>
          <View style={styles.fareRow}>
            <Text style={styles.fareKey}>{`Trip Fare (${ride.vehicleLabel})`}</Text>
            <Text style={styles.fareVal}>{`₹${ride.fareInr}`}</Text>
          </View>
          <View style={styles.fareRow}>
            <Text style={styles.fareKey}>
              {ride.isPassRide ? 'Pass Bonus' : 'Extra / Peak Bonus'}
            </Text>
            <Text style={styles.fareBonus}>{`+₹${ride.bonusInr}`}</Text>
          </View>
          <View style={styles.fareDivider} />
          <View style={styles.fareRow}>
            <Text style={styles.totalKey}>Estimated Rider Earnings</Text>
            <Text style={styles.totalVal}>{`₹${netEarnings}`}</Text>
          </View>
        </View>

        {/* Actions */}
        <View style={styles.actionsStack}>
          {ride.status === 'requested' ? (
            <PrimaryButton
              label="Accept Ride Request"
              onPress={() => void handleAccept()}
              loading={isSyncing}
              disabled={ride.isPassRide && !passValid}
              style={styles.primaryActionBtn}
            />
          ) : null}

          {ride.status === 'in_progress' &&
          ride.assignmentStatus !== 'reassigned' ? (
            <Pressable
              onPress={() => setSettlementOpen(true)}
              style={({ pressed }) => [styles.completeRedBtn, pressed && styles.pressed]}
            >
              <Ionicons name="checkmark-circle" size={18} color={COLORS.white} />
              <Text style={styles.completeRedText}>
                {ride.isPassRide
                  ? 'Complete Pass Ride'
                  : `Complete Ride & Collect ₹${netEarnings}`}
              </Text>
            </Pressable>
          ) : null}

          {(ride.status === 'active' ||
            ride.status === 'upcoming' ||
            ride.status === 'in_progress') &&
          ride.assignmentStatus !== 'reassigned' ? (
            <PrimaryButton
              label="Cancel Ride"
              variant="secondary"
              onPress={() => setCancelConfirmOpen(true)}
              style={styles.secondaryActionBtn}
            />
          ) : null}

          {ride.isPassRide &&
          ride.assignmentStatus !== 'reassigned' &&
          (ride.status === 'active' || ride.status === 'upcoming') ? (
            <PrimaryButton
              label="Report Unavailable"
              variant="secondary"
              onPress={() =>
                navigation.navigate('RiderRequestSubstitute', { rideId: ride.id })
              }
              style={styles.secondaryActionBtn}
            />
          ) : null}
        </View>
      </View>

      {/* Payment / Settlement Modal inside MobileFrame (Video 4) */}
      <BottomSheetModal
        visible={settlementOpen}
        onClose={() => setSettlementOpen(false)}
        title={ride.isPassRide ? 'Complete Pass Ride' : 'Collect Order Fare'}
      >
        {ride.isPassRide ? (
          <View style={styles.settlementBody}>
            <Text style={styles.modalText}>
              {ride.bookingType === 'distance_pass'
                ? 'Covered by Customer Distance Pass. Kilometers will be deducted accurately by the server.'
                : 'Covered by Customer Route Pass. No cash collection required.'}
            </Text>
            <View style={styles.modalActions}>
              <PrimaryButton
                label="Go Back"
                variant="secondary"
                onPress={() => setSettlementOpen(false)}
                style={styles.modalBtn}
              />
              <PrimaryButton
                label="Confirm Completion"
                onPress={() => void handleConfirmSettlement()}
                loading={isSyncing}
                style={styles.modalBtn}
              />
            </View>
          </View>
        ) : (
          <View style={styles.settlementBody}>
            <Text style={styles.settlementAmount}>{`₹${netEarnings}`}</Text>
            <Text style={styles.settlementHint}>
              Select how the customer settled this fare:
            </Text>
            <View style={styles.payMethodRow}>
              <Pressable
                onPress={() => setCollectionMethod('qr')}
                style={[
                  styles.payMethodChip,
                  collectionMethod === 'qr' && styles.payMethodChipActive,
                ]}
              >
                <Ionicons name="qr-code-outline" size={16} color={COLORS.textPrimary} />
                <Text style={styles.payMethodText}>UPI / QR</Text>
              </Pressable>
              <Pressable
                onPress={() => setCollectionMethod('cash')}
                style={[
                  styles.payMethodChip,
                  collectionMethod === 'cash' && styles.payMethodChipActive,
                ]}
              >
                <Ionicons name="cash-outline" size={16} color={COLORS.textPrimary} />
                <Text style={styles.payMethodText}>Collect Cash</Text>
              </Pressable>
            </View>
            <View style={styles.modalActions}>
              <PrimaryButton
                label="Go Back"
                variant="secondary"
                onPress={() => setSettlementOpen(false)}
                style={styles.modalBtn}
              />
              <PrimaryButton
                label={collectionMethod === 'cash' ? 'Collected' : 'Confirm Paid'}
                onPress={() => void handleConfirmSettlement()}
                loading={isSyncing}
                style={styles.modalBtn}
              />
            </View>
          </View>
        )}
      </BottomSheetModal>

      <BottomSheetModal
        visible={cancelConfirmOpen}
        onClose={() => setCancelConfirmOpen(false)}
        title="Cancel Ride?"
      >
        <Text style={styles.modalText}>
          Cancelling an accepted ride affects your completion metrics and updates dispatch immediately. Continue?
        </Text>
        <View style={styles.modalActions}>
          <PrimaryButton
            label="Keep Ride"
            variant="secondary"
            onPress={() => setCancelConfirmOpen(false)}
            style={styles.modalBtn}
          />
          <PrimaryButton
            label="Confirm Cancel"
            variant="danger"
            onPress={() => {
              setCancelConfirmOpen(false);
              void cancelRide(ride.id, 'Rider cancelled').then((res) => {
                if (!res.ok) {
                  showMobileToast({
                    title: 'Cancel Failed',
                    message: res.error ?? 'Backend cancellation required.',
                    tone: 'danger',
                  });
                }
              });
            }}
            style={styles.modalBtn}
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
    minHeight: 68,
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
  headerCenter: {
    alignItems: 'center',
    flex: 1,
  },
  headerTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 16,
    color: COLORS.textPrimary,
  },
  headerSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11,
    color: COLORS.textMuted,
  },
  headerSpacer: {
    width: 38,
  },
  callCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.textPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  missingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.md,
  },
  missingTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 16,
    color: COLORS.textPrimary,
  },
  missingSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12.5,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  body: {
    paddingTop: SPACING.md,
    paddingBottom: SPACING.xxl,
    gap: SPACING.md,
  },
  statusBannerCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.md,
    gap: 6,
  },
  statusTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  dateText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11,
    color: COLORS.textMuted,
  },
  helperText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  passValidationCard: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1.5,
    borderColor: COLORS.brandYellow,
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  passValidationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  passValidationIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  passValidationCopy: {
    flex: 1,
  },
  passValidationTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 13.5,
    color: COLORS.textPrimary,
  },
  passValidationSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  passStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#DCFCE7',
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  passStatusExpiringSoon: {
    backgroundColor: '#FEF3C7',
  },
  passStatusInvalid: {
    backgroundColor: '#FEE2E2',
  },
  passStatusText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 10,
    color: COLORS.successGreen,
  },
  passStatusTextExpiringSoon: {
    color: COLORS.brandGoldText,
  },
  passStatusTextInvalid: {
    color: COLORS.dangerRed,
  },
  passValidationStats: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderRadius: RADII.sm,
    paddingVertical: 8,
  },
  passValidationStat: {
    flex: 1,
    alignItems: 'center',
  },
  passValidationDivider: {
    width: 1,
    height: 22,
    backgroundColor: COLORS.borderLight,
  },
  passValidationLabel: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 10,
    color: COLORS.textMuted,
  },
  passValidationValue: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 12,
    color: COLORS.textPrimary,
  },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.md,
    gap: 6,
  },
  scheduleHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardLabel: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 10.5,
    letterSpacing: 0.6,
    color: COLORS.textMuted,
  },
  updatedScheduleBadge: {
    backgroundColor: '#DCFCE7',
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  updatedScheduleText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 9.5,
    color: COLORS.successGreen,
  },
  currentScheduleText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  historyRow: {
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
    paddingTop: 6,
    gap: 2,
  },
  historyMainText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 11.5,
    color: COLORS.textPrimary,
  },
  historyMetaText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11,
    color: COLORS.textMuted,
  },
  mapCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    overflow: 'hidden',
    ...SHADOWS.card,
  },
  mapPreview: {
    height: 116,
    padding: SPACING.sm,
    justifyContent: 'flex-start',
    alignItems: 'flex-start',
  },
  mapTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.94)',
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  mapTagText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 11,
    color: COLORS.textPrimary,
  },
  routeBody: {
    flexDirection: 'row',
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  timelineCol: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  pickupDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.successGreen,
  },
  timelineLine: {
    flex: 1,
    width: 2,
    backgroundColor: COLORS.borderLight,
    marginVertical: 4,
  },
  dropDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.dangerRed,
  },
  routeTexts: {
    flex: 1,
    gap: SPACING.sm,
  },
  stopBlock: {
    gap: 1,
  },
  stopKind: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 10,
    color: COLORS.textMuted,
  },
  stopAddress: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  noteBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFBEB',
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#FDE68A',
  },
  noteText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    color: COLORS.textSecondary,
  },
  stageCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    padding: SPACING.md,
    gap: 8,
  },
  stageCardTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 13.5,
    color: COLORS.textPrimary,
  },
  stageCardSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    color: COLORS.textSecondary,
  },
  arrivedBtn: {
    height: 46,
    borderRadius: RADII.pill,
    backgroundColor: '#2563EB',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  arrivedBtnText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 14,
    color: COLORS.white,
  },
  otpVerifyCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.md,
    borderWidth: 2,
    borderColor: COLORS.brandYellow,
    overflow: 'hidden',
    ...SHADOWS.card,
  },
  otpRibbon: {
    backgroundColor: '#1F2227',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    gap: 8,
  },
  otpRibbonLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  otpRibbonTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 11.5,
    color: COLORS.white,
  },
  otpRibbonPill: {
    backgroundColor: COLORS.brandYellow,
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  otpRibbonPillText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 9.5,
    color: COLORS.textPrimary,
  },
  otpVerifyBody: {
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  otpVerifyLead: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: COLORS.textSecondary,
    lineHeight: 17,
  },
  otpVerifiedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#DCFCE7',
    borderRadius: RADII.sm,
    padding: 8,
  },
  otpVerifiedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#86EFAC',
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  otpVerifiedText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12,
    color: '#166534',
  },
  startRideGreenBtn: {
    height: 46,
    borderRadius: RADII.pill,
    backgroundColor: '#16A34A',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  startRideGreenText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 14,
    color: COLORS.white,
  },
  customerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  customerImg: {
    width: 42,
    height: 42,
    borderRadius: 21,
  },
  customerCopy: {
    flex: 1,
  },
  customerName: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  customerSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    color: COLORS.textMuted,
  },
  paymentChip: {
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  paymentChipPass: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  paymentChipText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 11,
    color: COLORS.textPrimary,
  },
  paymentChipPassText: {
    color: COLORS.brandGoldText,
  },
  earningsCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.md,
    gap: 8,
  },
  fareRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  fareKey: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12.5,
    color: COLORS.textSecondary,
  },
  fareVal: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  fareBonus: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 13,
    color: COLORS.successGreen,
  },
  fareDivider: {
    height: 1,
    backgroundColor: COLORS.borderSubtle,
  },
  totalKey: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 13.5,
    color: COLORS.textPrimary,
  },
  totalVal: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 16,
    color: COLORS.textPrimary,
  },
  actionsStack: {
    gap: SPACING.sm,
  },
  primaryActionBtn: {
    width: '100%',
  },
  secondaryActionBtn: {
    width: '100%',
  },
  completeRedBtn: {
    height: 48,
    borderRadius: RADII.pill,
    backgroundColor: '#DC2626',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  completeRedText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 14,
    color: COLORS.white,
  },
  settlementBody: {
    gap: SPACING.md,
  },
  settlementAmount: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 28,
    color: COLORS.successGreen,
    textAlign: 'center',
  },
  settlementHint: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12.5,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  payMethodRow: {
    flexDirection: 'row',
    gap: 10,
  },
  payMethodChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    borderRadius: RADII.sm,
    borderWidth: 1.5,
    borderColor: COLORS.borderLight,
    backgroundColor: COLORS.white,
  },
  payMethodChipActive: {
    borderColor: COLORS.brandYellow,
    backgroundColor: '#FFFBEB',
  },
  payMethodText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12.5,
    color: COLORS.textPrimary,
  },
  modalText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13,
    color: COLORS.textSecondary,
    lineHeight: 19,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  modalBtn: {
    flex: 1,
  },
  pressed: {
    opacity: 0.88,
  },
});
