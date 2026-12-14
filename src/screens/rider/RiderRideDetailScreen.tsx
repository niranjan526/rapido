import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Image, ImageBackground, Pressable, StyleSheet, Text, View } from 'react-native';

import {
  BottomSheetModal,
  OtpInput,
  PrimaryButton,
  ScreenContainer,
  StatusBadge,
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
    label: 'Active • Accepted',
    variant: 'upcoming',
    helper: 'Head to pickup and verify customer OTP to start the ride.',
  },
  in_progress: {
    label: 'In Progress',
    variant: 'upcoming',
    helper: 'Trip is live. Tap Complete Ride upon reaching drop-off.',
  },
  upcoming: {
    label: 'Upcoming',
    variant: 'upcoming',
    helper: 'Scheduled ride — prepare to head towards pickup on time.',
  },
  completed: {
    label: 'Completed',
    variant: 'completed',
    helper: 'Trip completed and earnings added to your today summary.',
  },
  cancelled: {
    label: 'Cancelled',
    variant: 'cancelled',
    helper: 'This ride was cancelled.',
  },
};

/**
 * Rider Ride Details screen showing route, customer info, earnings breakdown, and status-driven actions.
 */
export function RiderRideDetailScreen({ navigation, route }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const {
    rides,
    incomingRequests,
    verifyAndStartRide,
    completeRide,
    cancelRide,
    acceptRequest,
  } = useRiderState();
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
  const [customerOtp, setCustomerOtp] = useState('');
  const [otpError, setOtpError] = useState<string | null>(null);
  const [otpSuccess, setOtpSuccess] = useState<string | null>(null);
  const [verifyingOtp, setVerifyingOtp] = useState(false);

  const ride =
    rides.find((item) => item.id === route.params.rideId) ??
    incomingRequests.find((item) => item.id === route.params.rideId) ??
    rides[0];

  const meta = STATUS_META[ride.status];
  const netEarnings = ride.fareInr + ride.bonusInr;
  const passValidity = getRiderPassValidity(ride);
  const passValid =
    !ride.isPassRide ||
    passValidity === 'active' ||
    passValidity === 'expiring_soon';

  return (
    <ScreenContainer scrollable backgroundColor="#F9F9F9" edges={['top', 'bottom']}>
      {/* Header */}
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
          <Text style={styles.headerSub}>{ride.id}</Text>
        </View>
        <View style={styles.headerSpacer} />
      </View>

      <View style={[styles.body, { paddingHorizontal: horizontalPadding }]}>
        {/* Status Summary Banner */}
        <View style={styles.statusBannerCard}>
          <View style={styles.statusTopRow}>
            <StatusBadge label={meta.label} variant={meta.variant} />
            <Text style={styles.dateText}>{ride.dateLabel}</Text>
          </View>
          <Text style={styles.helperText}>{meta.helper}</Text>
        </View>

        {ride.isPassRide ? (
          <View style={styles.passValidationCard}>
            <View style={styles.passValidationHeader}>
              <View style={styles.passValidationIcon}>
                <Ionicons name="ticket" size={18} color={COLORS.brandGoldText} />
              </View>
              <View style={styles.passValidationCopy}>
                <Text style={styles.passValidationTitle}>
                  {ride.passTitle || 'Ultra Pass ride'}
                </Text>
                <Text style={styles.passValidationSub}>
                  {`${ride.passTier ? ride.passTier[0].toUpperCase() + ride.passTier.slice(1) : 'Ultra'} Pass • Customer booking`}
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
                <Text style={styles.passValidationLabel}>Activated</Text>
                <Text style={styles.passValidationValue}>
                  {ride.passActivatedAtIso || 'Not provided'}
                </Text>
              </View>
              <View style={styles.passValidationDivider} />
              <View style={styles.passValidationStat}>
                <Text style={styles.passValidationLabel}>Rides remaining</Text>
                <Text style={styles.passValidationValue}>
                  {ride.passRidesRemaining ?? 'Not provided'}
                </Text>
              </View>
              <View style={styles.passValidationDivider} />
              <View style={styles.passValidationStat}>
                <Text style={styles.passValidationLabel}>Valid until</Text>
                <Text style={styles.passValidationValue}>
                  {ride.passValidUntilIso || 'Not provided'}
                </Text>
              </View>
            </View>
            <Text style={styles.passSourceNote}>
              Local sample validation only; pass status is not confirmed by a backend.
            </Text>
          </View>
        ) : null}

        {ride.status === 'upcoming' ||
        ride.scheduledAtLabel ||
        ride.scheduleChanges?.length ? (
          <>
            <View style={styles.card}>
              <Text style={styles.cardLabel}>CURRENT SCHEDULE</Text>
              {ride.scheduleChanges?.length ? (
                <View style={styles.updatedScheduleBadge}>
                  <Text style={styles.updatedScheduleText}>UPDATED</Text>
                </View>
              ) : null}
              <Text style={styles.currentScheduleText}>
                {ride.scheduledAtLabel || ride.dateLabel}
              </Text>
              {ride.scheduleChanges?.length ? (
                <Text style={styles.historyMetaText}>
                  {`Previous schedule: ${ride.scheduleChanges[ride.scheduleChanges.length - 1].previousScheduleLabel}`}
                </Text>
              ) : null}
            </View>
            {ride.scheduleChanges?.length ? (
              <View style={styles.card}>
                <Text style={styles.cardLabel}>SCHEDULE CHANGE HISTORY</Text>
                {ride.scheduleChanges.map((change, index) => (
                  <View key={`${change.changedAtLabel}-${index}`} style={styles.historyRow}>
                    <Text style={styles.historyMainText}>
                      {`${change.previousScheduleLabel} → ${change.updatedScheduleLabel}`}
                    </Text>
                    <Text style={styles.historyMetaText}>{change.changedAtLabel}</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </>
        ) : null}

        {ride.isPassRide ? (
          <>
            <View style={styles.card}>
              <Text style={styles.cardLabel}>DRIVER ASSIGNMENT</Text>
              <Text style={styles.currentScheduleText}>
                {ride.assignedRiderName || 'Current rider details not provided'}
              </Text>
              <Text style={styles.historyMetaText}>
                {ride.assignmentStatus
                  ? ride.assignmentStatus.replace(/_/g, ' ').toUpperCase()
                  : 'Assignment status not provided by dispatch'}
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
          </>
        ) : null}

        {/* Map Route Snapshot */}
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

        {/* Highlighted Ride Start OTP Verification (for assigned active/upcoming rides) */}
        {(ride.status === 'active' || ride.status === 'upcoming') &&
        ride.assignmentStatus !== 'reassigned' ? (
          <View style={styles.otpVerifyCard}>
            <View style={styles.otpRibbon}>
              <View style={styles.otpRibbonLeft}>
                <Ionicons name="key" size={15} color={COLORS.brandDarkOnYellow} />
                <Text style={styles.otpRibbonTitle}>RIDE START OTP VERIFICATION</Text>
              </View>
              <View style={styles.otpRibbonPill}>
                <Text style={styles.otpRibbonPillText}>REQUIRED TO START</Text>
              </View>
            </View>

            <View style={styles.otpVerifyBody}>
              <Text style={styles.otpVerifyLead}>
                {ride.isPassRide
                  ? `Ask the customer for today's 4-digit daily Route Pass OTP (${ride.scheduledAtLabel ?? 'Scheduled'}) shown in their app to start this ride.`
                  : 'Ask the customer for the 4-digit OTP shown in their app to start this ride.'}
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
                  <Ionicons
                    name="checkmark-circle"
                    size={16}
                    color={COLORS.successGreen}
                  />
                  <Text style={styles.otpVerifiedText}>{otpSuccess}</Text>
                </View>
              ) : null}

              <PrimaryButton
                label={verifyingOtp ? 'Verifying OTP...' : 'Verify OTP & Start Ride'}
                loading={verifyingOtp}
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
                                : 'OTP Not Verified',
                        message: result.message,
                      });
                      return;
                    }
                    setCustomerOtp('');
                    setOtpSuccess(result.message);
                    showMobileToast({
                      tone: 'success',
                      title: 'OTP Verified',
                      message: 'Ride started after server verification.',
                    });
                  } finally {
                    setVerifyingOtp(false);
                  }
                }}
                rightIcon={
                  <Ionicons name="play" size={16} color={COLORS.textPrimary} />
                }
                style={styles.primaryActionBtn}
              />
            </View>
          </View>
        ) : null}

        {ride.status === 'in_progress' && ride.assignmentStatus !== 'reassigned' ? (
          <View style={styles.otpVerifiedCard}>
            <Ionicons name="shield-checkmark" size={18} color={COLORS.successGreen} />
            <Text style={styles.otpVerifiedText}>
              {ride.otpStatusMessage ?? 'Customer OTP verified. Ride is in progress.'}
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
                {`${ride.customerRating} ★ rating • ${ride.maskedPhone}`}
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

        {/* Earnings Breakdown Card */}
        <View style={styles.earningsCard}>
          <Text style={styles.cardLabel}>EARNINGS BREAKDOWN</Text>
          <View style={styles.fareRow}>
            <Text style={styles.fareKey}>Trip Fare ({ride.vehicleLabel})</Text>
            <Text style={styles.fareVal}>{`₹${ride.fareInr}`}</Text>
          </View>
          <View style={styles.fareRow}>
            <Text style={styles.fareKey}>
              {ride.isPassRide ? 'Ultra Pass Incentive Bonus' : 'Peak / Zone Bonus'}
            </Text>
            <Text style={styles.fareBonus}>{`+₹${ride.bonusInr}`}</Text>
          </View>
          <View style={styles.fareDivider} />
          <View style={styles.fareRow}>
            <Text style={styles.totalKey}>Estimated Rider Earnings</Text>
            <Text style={styles.totalVal}>{`₹${netEarnings}`}</Text>
          </View>
        </View>

        {/* Status-driven Action Buttons */}
        <View style={styles.actionsStack}>
          {ride.status === 'requested' ? (
            <PrimaryButton
              label="Accept Ride Request"
              onPress={() => acceptRequest(ride.id)}
              disabled={ride.isPassRide && !passValid}
              style={styles.primaryActionBtn}
            />
          ) : null}

          {(ride.status === 'active' || ride.status === 'upcoming') &&
          ride.assignmentStatus !== 'reassigned' ? (
            <PrimaryButton
              label="Cancel Ride"
              variant="secondary"
              onPress={() => setCancelConfirmOpen(true)}
              style={styles.secondaryActionBtn}
            />
          ) : null}

          {ride.status === 'in_progress' &&
          ride.assignmentStatus !== 'reassigned' ? (
            <>
              <PrimaryButton
                label={`Complete Ride • Earn ₹${netEarnings}`}
                onPress={() => completeRide(ride.id)}
                rightIcon={
                  <Ionicons
                    name="checkmark-circle"
                    size={18}
                    color={COLORS.textPrimary}
                  />
                }
                style={styles.primaryActionBtn}
              />
              <PrimaryButton
                label="Cancel Ride"
                variant="secondary"
                onPress={() => setCancelConfirmOpen(true)}
                style={styles.secondaryActionBtn}
              />
            </>
          ) : null}

          {ride.status === 'completed' ||
          ride.status === 'cancelled' ||
          ride.assignmentStatus === 'reassigned' ? (
            <PrimaryButton
              label="Back to My Rides"
              onPress={() => navigation.goBack()}
              style={styles.primaryActionBtn}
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

      <BottomSheetModal
        visible={cancelConfirmOpen}
        onClose={() => setCancelConfirmOpen(false)}
        title="Cancel Ride?"
      >
        <Text style={styles.modalText}>
          Cancelling an accepted or upcoming ride affects your rider completion rate. Continue?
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
              cancelRide(ride.id);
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
    paddingVertical: SPACING.md,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#F4F4F5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: {
    alignItems: 'center',
  },
  headerTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 17,
    color: COLORS.textPrimary,
  },
  headerSub: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 11,
    color: COLORS.brandGoldText,
  },
  headerSpacer: {
    width: 38,
  },
  body: {
    paddingVertical: SPACING.lg,
    gap: SPACING.md,
    paddingBottom: SPACING.xxl,
  },
  statusBannerCard: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.md,
    padding: SPACING.lg,
    gap: 8,
    ...SHADOWS.card,
  },
  statusTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  dateText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    color: COLORS.textMuted,
  },
  helperText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.textSecondary,
  },
  passValidationCard: {
    backgroundColor: COLORS.creamTag,
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: RADII.md,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  passValidationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  passValidationIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  passValidationCopy: {
    flex: 1,
    marginHorizontal: SPACING.sm,
  },
  passValidationTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 13.5,
    color: COLORS.textPrimary,
  },
  passValidationSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 10.5,
    color: COLORS.textMuted,
  },
  passStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EAF8EF',
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  passStatusInvalid: {
    backgroundColor: COLORS.surfaceCancelled,
  },
  passStatusExpiringSoon: {
    backgroundColor: '#FFF1C2',
  },
  passStatusText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 9,
    color: '#166534',
  },
  passStatusTextInvalid: {
    color: COLORS.dangerRed,
  },
  passStatusTextExpiringSoon: {
    color: COLORS.brandGoldText,
  },
  passValidationStats: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.75)',
    borderRadius: RADII.sm,
    paddingVertical: 9,
  },
  passValidationStat: {
    flex: 1,
    alignItems: 'center',
  },
  passValidationDivider: {
    width: 1,
    backgroundColor: '#FDE68A',
  },
  passValidationLabel: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 9.5,
    color: COLORS.textMuted,
  },
  passValidationValue: {
    marginTop: 2,
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 11.5,
    color: COLORS.textPrimary,
  },
  passSourceNote: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 9.5,
    color: COLORS.textMuted,
  },
  updatedScheduleBadge: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.brandYellow,
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  updatedScheduleText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 9,
    color: COLORS.textPrimary,
  },
  currentScheduleText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  historyRow: {
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
    paddingTop: SPACING.sm,
    gap: 2,
  },
  historyMainText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 11.5,
    color: COLORS.textPrimary,
  },
  historyMetaText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 10,
    color: COLORS.textMuted,
  },
  mapCard: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.md,
    overflow: 'hidden',
    ...SHADOWS.card,
  },
  mapPreview: {
    height: 120,
    width: '100%',
    justifyContent: 'flex-end',
    padding: SPACING.sm,
  },
  mapTag: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.white,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
    ...SHADOWS.card,
  },
  mapTagText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 11.5,
    color: COLORS.textPrimary,
  },
  routeBody: {
    flexDirection: 'row',
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  timelineCol: {
    width: 14,
    alignItems: 'center',
    paddingTop: 4,
  },
  pickupDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.successGreen,
  },
  timelineLine: {
    width: 2,
    flex: 1,
    minHeight: 28,
    backgroundColor: COLORS.borderLight,
    marginVertical: 4,
  },
  dropDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.brandYellow,
  },
  routeTexts: {
    flex: 1,
    gap: SPACING.md,
  },
  stopBlock: {
    gap: 2,
  },
  stopKind: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 9.5,
    letterSpacing: 0.5,
    color: COLORS.textPlaceholder,
  },
  stopAddress: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13.5,
    color: COLORS.textPrimary,
  },
  noteBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.creamTag,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: '#FDE68A',
  },
  noteText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: COLORS.brandGoldText,
  },
  card: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.md,
    padding: SPACING.lg,
    gap: SPACING.sm,
    ...SHADOWS.card,
  },
  cardLabel: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 11,
    letterSpacing: 0.5,
    color: COLORS.brandGoldText,
  },
  customerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  customerImg: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: COLORS.brandYellow,
  },
  customerCopy: {
    flex: 1,
  },
  customerName: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 14.5,
    color: COLORS.textPrimary,
  },
  customerSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: COLORS.textMuted,
  },
  paymentChip: {
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  paymentChipPass: {
    backgroundColor: COLORS.creamTag,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  paymentChipText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  paymentChipPassText: {
    color: COLORS.brandGoldText,
  },
  earningsCard: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.md,
    padding: SPACING.lg,
    gap: 8,
    ...SHADOWS.card,
  },
  fareRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  fareKey: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13,
    color: COLORS.textMuted,
  },
  fareVal: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13.5,
    color: COLORS.textPrimary,
  },
  fareBonus: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13.5,
    color: COLORS.successGreen,
  },
  fareDivider: {
    height: 1,
    backgroundColor: COLORS.borderSubtle,
    marginVertical: 4,
  },
  totalKey: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  totalVal: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 18,
    color: COLORS.textPrimary,
  },
  otpVerifyCard: {
    backgroundColor: '#FFF9DB',
    borderWidth: 2.5,
    borderColor: COLORS.brandYellow,
    borderRadius: RADII.lg,
    overflow: 'hidden',
    ...SHADOWS.buttonYellow,
  },
  otpRibbon: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.brandYellow,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 9,
  },
  otpRibbonLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  otpRibbonTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 12,
    letterSpacing: 0.7,
    color: COLORS.brandDarkOnYellow,
  },
  otpRibbonPill: {
    backgroundColor: COLORS.textPrimary,
    borderRadius: RADII.pill,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  otpRibbonPillText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 9.5,
    letterSpacing: 0.4,
    color: COLORS.brandYellow,
  },
  otpVerifyBody: {
    padding: SPACING.lg,
    gap: 12,
  },
  otpVerifyLead: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13,
    color: COLORS.textPrimary,
    lineHeight: 19,
  },
  otpVerifiedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADII.sm,
    backgroundColor: '#EAF8EF',
  },
  otpVerifiedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#EAF8EF',
    borderWidth: 1,
    borderColor: '#B8E5C8',
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  otpVerifiedText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 12.5,
    color: COLORS.textPrimary,
    lineHeight: 18,
  },
  actionsStack: {
    gap: SPACING.sm,
    marginTop: 4,
  },
  primaryActionBtn: {
    minHeight: 52,
    borderRadius: 14,
  },
  secondaryActionBtn: {
    minHeight: 48,
    borderRadius: 14,
  },
  modalText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13,
    color: COLORS.textMuted,
    marginBottom: 16,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
  },
  modalBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
  },
  pressed: {
    opacity: 0.84,
  },
});
