import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton, ScreenContainer } from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { SHADOWS } from '@/styles/shadows';
import type { AuthStackParamList } from '@/types';
import { AuthBrandLockup } from '../AuthBrandLockup';
import {
  maskPhoneWithCode,
  maskSensitiveValue,
  useRiderSignup,
} from './RiderSignupContext';

type Props = NativeStackScreenProps<
  AuthStackParamList,
  'RiderVerificationStatus'
>;

const VEHICLE_LABELS: Record<string, string> = {
  bike: 'Bike',
  bike_lite: 'Bike Lite',
  auto: 'Auto',
  car: 'Car',
  maxi_cab: 'Maxi Cab',
  travels_van: 'Travels Van',
};

/**
 * Registration Verification Status screen matching Figma `layout7 Verification in Progress` (`13:978`).
 * Explicitly shows Pending Verification status and masks all sensitive mobile/licence/plate numbers.
 */
export function RiderVerificationStatusScreen({ navigation }: Props) {
  const { authMaxWidth, horizontalPadding, isVeryCompact } =
    useResponsiveLayout();
  const { draft, resetDraft } = useRiderSignup();

  const fullName = `${draft.profile.firstName} ${draft.profile.lastName}`.trim() || 'Rider Applicant';
  const maskedPhone = maskPhoneWithCode(
    draft.profile.countryCode,
    draft.profile.phone
  );
  const maskedPlate = maskSensitiveValue(draft.vehicle.registrationNumber, 4);
  const vehicleSummary = `${VEHICLE_LABELS[draft.vehicle.vehicleType] ?? 'Vehicle'} • ${draft.vehicle.vehicleMake} ${draft.vehicle.vehicleModel} (${draft.vehicle.manufacturingYear})`.trim();

  const handleBackToLogin = () => {
    resetDraft();
    navigation.navigate('Login');
  };

  return (
    <ScreenContainer
      scrollable
      maxWidth={authMaxWidth}
      backgroundColor="#F9F9FC"
    >
      <AuthBrandLockup variant="header" />

      <View style={[styles.body, { paddingHorizontal: horizontalPadding }]}>
        {/* Main Submission & Pending Verification Hero Card */}
        <View style={styles.statusCard}>
          <View style={styles.sealOuter}>
            <View style={styles.sealYellow}>
              <View style={styles.sealInner}>
                <Ionicons name="hourglass-outline" size={28} color="#92400E" />
              </View>
            </View>
          </View>

          <View style={styles.statusPill}>
            <View style={styles.statusDot} />
            <Text style={styles.statusPillText}>
              PENDING VERIFICATION • UNDER REVIEW
            </Text>
          </View>

          <Text
            style={[styles.heading, isVeryCompact && styles.headingCompact]}
          >
            Registration Submitted
          </Text>
          <Text style={styles.subtitle}>
            Your rider profile, documents, and vehicle details have been received and are awaiting verification by our captain onboarding team.
          </Text>

          {draft.applicationId ? (
            <View style={styles.refChip}>
              <Text style={styles.refLabel}>Application ID:</Text>
              <Text style={styles.refVal}>{draft.applicationId}</Text>
            </View>
          ) : null}
        </View>

        {/* Privacy-Masked Application Summary Card */}
        <View style={styles.summaryCard}>
          <View style={styles.summaryHeaderRow}>
            <Text style={styles.summaryTitle}>APPLICATION SUMMARY</Text>
            <View style={styles.privacyTag}>
              <Ionicons name="shield-checkmark" size={12} color={COLORS.successGreen} />
              <Text style={styles.privacyTagText}>Protected</Text>
            </View>
          </View>

          <View style={styles.summaryRow}>
            <Text style={styles.summaryKey}>Applicant</Text>
            <Text style={styles.summaryValue}>{fullName}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryKey}>Mobile Number</Text>
            <Text style={styles.summaryValue}>{maskedPhone}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryKey}>Vehicle</Text>
            <Text style={styles.summaryValue}>{vehicleSummary}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryKey}>Plate / Documents</Text>
            <Text style={styles.summaryValue}>
              {`${maskedPlate} • 5/5 Docs Submitted`}
            </Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryKey}>Vehicle Photos</Text>
            <Text style={styles.summaryValue}>
              {`${Object.values(draft.vehicle.vehicleImages).filter(Boolean).length}/3 Views Uploaded`}
            </Text>
          </View>
        </View>

        {/* Verification Progress Timeline (Honest Pending State) */}
        <View style={styles.timelineCard}>
          <Text style={styles.summaryTitle}>VERIFICATION STATUS</Text>

          <View style={styles.stepRow}>
            <View style={styles.stepIconDone}>
              <Ionicons name="checkmark" size={14} color={COLORS.white} />
            </View>
            <View style={styles.stepTextCol}>
              <Text style={styles.stepTitle}>Documents & Vehicle Submitted</Text>
              <Text style={styles.stepSub}>
                {draft.submittedAt
                  ? `Received ${draft.submittedAt}`
                  : 'Profile, 5 documents & vehicle details captured'}
              </Text>
            </View>
          </View>

          <View style={styles.stepRow}>
            <View style={styles.stepIconReview}>
              <Ionicons name="time-outline" size={14} color="#92400E" />
            </View>
            <View style={styles.stepTextCol}>
              <Text style={styles.stepTitle}>Verification in Progress</Text>
              <Text style={styles.stepSub}>
                Licence, RC, Aadhaar & PAN review (typically 24–48 hours)
              </Text>
            </View>
          </View>

          <View style={styles.stepRow}>
            <View style={styles.stepIconWait}>
              <Ionicons name="shield-outline" size={14} color={COLORS.textPlaceholder} />
            </View>
            <View style={styles.stepTextCol}>
              <Text style={styles.stepTitleMuted}>Captain Account Activation</Text>
              <Text style={styles.stepSub}>
                Unlocked only after verification approval
              </Text>
            </View>
          </View>
        </View>
      </View>

      <View style={[styles.footer, { paddingHorizontal: horizontalPadding }]}>
        <PrimaryButton
          label="Back to Login"
          onPress={handleBackToLogin}
          rightIcon={
            <Ionicons name="arrow-forward" size={17} color={COLORS.textPrimary} />
          }
          style={styles.ctaButton}
          textStyle={styles.ctaButtonText}
        />

        <Pressable
          onPress={() => navigation.navigate('RiderVehicleDetails')}
          hitSlop={8}
          accessibilityRole="button"
          style={styles.reviewLinkWrap}
        >
          <Text style={styles.reviewLinkText}>Edit Vehicle Details</Text>
        </Pressable>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  body: {
    flex: 1,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.xl,
    gap: SPACING.md,
  },
  statusCard: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#ECEBE6',
    borderRadius: 24,
    paddingVertical: SPACING.xl,
    paddingHorizontal: SPACING.lg,
    alignItems: 'center',
    gap: 12,
    ...SHADOWS.card,
  },
  sealOuter: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: COLORS.creamTag,
    borderWidth: 1.5,
    borderColor: '#FDE68A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sealYellow: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sealInner: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEF3C7',
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#D97706',
  },
  statusPillText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 10.5,
    letterSpacing: 0.4,
    color: '#92400E',
  },
  heading: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 24,
    lineHeight: 30,
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
  headingCompact: {
    fontSize: 21,
    lineHeight: 27,
  },
  subtitle: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13.5,
    lineHeight: 20,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  refChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F9F9FA',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  refLabel: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    color: COLORS.textMuted,
  },
  refVal: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 11.5,
    color: COLORS.textPrimary,
  },
  summaryCard: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#ECEBE6',
    borderRadius: 18,
    padding: SPACING.lg,
    gap: 10,
    ...SHADOWS.cardSoft,
  },
  summaryHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  summaryTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 11,
    letterSpacing: 0.6,
    color: COLORS.brandGoldText,
  },
  privacyTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#E8F7EE',
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  privacyTagText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 10,
    color: '#157347',
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    paddingTop: 8,
  },
  summaryKey: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12.5,
    color: COLORS.textMuted,
  },
  summaryValue: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12.5,
    color: COLORS.textPrimary,
    textAlign: 'right',
  },
  timelineCard: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#ECEBE6',
    borderRadius: 18,
    padding: SPACING.lg,
    gap: SPACING.md,
    ...SHADOWS.cardSoft,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.md,
  },
  stepIconDone: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: COLORS.successGreen,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  stepIconReview: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  stepIconWait: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  stepTextCol: {
    flex: 1,
    gap: 1,
  },
  stepTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13.5,
    color: COLORS.textPrimary,
  },
  stepTitleMuted: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13.5,
    color: COLORS.textPlaceholder,
  },
  stepSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.textMuted,
  },
  footer: {
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderTopColor: '#ECEBE6',
    paddingTop: SPACING.md,
    paddingBottom: SPACING.xl,
    gap: SPACING.sm,
    alignItems: 'center',
  },
  ctaButton: {
    width: '100%',
    minHeight: 54,
    borderRadius: 14,
  },
  ctaButtonText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
  reviewLinkWrap: {
    paddingVertical: 4,
  },
  reviewLinkText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13.5,
    color: COLORS.brandGoldText,
    textDecorationLine: 'underline',
  },
});
