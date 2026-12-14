import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { SHADOWS } from '@/styles/shadows';
import type { ActivePass, RoutePassDailyRide } from '@/types';
import {
  deriveRoutePassStatus,
  formatRoutePassDisplayName,
} from '@/utils/routePass';
import { FigmaIcon } from './FigmaIcon';
import { RideOtpCard } from './RideOtpCard';
import { StatusBadge } from './StatusBadge';

interface RoutePassBannerProps {
  activeRoutePass?: ActivePass;
  latestRoutePassStatus?: 'ACTIVE' | 'EXPIRED' | 'EXHAUSTED' | 'INACTIVE';
  scheduledTime?: string;
  scheduledActive?: boolean;
  todayRoutePassRides?: RoutePassDailyRide[];
  refreshingDailyOtpId?: string | null;
  onRefreshDailyOtp?: (rideId: string) => void;
  onChooseRoutePass: () => void;
  onChangeTime?: () => void;
  onCancelScheduled?: () => void;
}

/**
 * Conditional Route Pass display for Customer Dashboard:
 * - When customer has a valid ACTIVE Route Pass: renders PASS EXCLUSIVE card with dynamic pass name,
 *   scheduled time, pass benefits, daily OTPs, and Change Time / Cancel actions.
 * - When no active Route Pass exists (or only EXPIRED/EXHAUSTED/INACTIVE or Distance Pass exists):
 *   renders "Choose Route Pass" CTA card inside the mobile frame.
 */
export function RoutePassBanner({
  activeRoutePass,
  latestRoutePassStatus,
  scheduledTime,
  scheduledActive = false,
  todayRoutePassRides = [],
  refreshingDailyOtpId = null,
  onRefreshDailyOtp,
  onChooseRoutePass,
  onChangeTime,
  onCancelScheduled,
}: RoutePassBannerProps) {
  const [expanded, setExpanded] = useState(true);

  const isValidActive =
    Boolean(activeRoutePass) &&
    deriveRoutePassStatus(activeRoutePass!) === 'ACTIVE';

  if (!isValidActive || !activeRoutePass) {
    return (
      <View style={styles.ctaCard}>
        <View style={styles.ctaHeaderRow}>
          <View style={styles.ctaIconBadge}>
            <Ionicons name="ticket-outline" size={18} color={COLORS.textInk} />
          </View>
          <View style={styles.ctaTextCol}>
            <Text style={styles.ctaTitle}>Choose Route Pass</Text>
            <Text style={styles.ctaSubtitle}>
              Get a Route Pass to enjoy exclusive scheduled ride benefits.
            </Text>
          </View>
        </View>

        {latestRoutePassStatus && latestRoutePassStatus !== 'ACTIVE' ? (
          <View style={styles.inactiveNoticeRow}>
            <Ionicons name="information-circle-outline" size={14} color="#755B00" />
            <Text style={styles.inactiveNoticeText}>
              {`Previous Route Pass status: ${latestRoutePassStatus}.`}
            </Text>
          </View>
        ) : null}

        <Pressable
          onPress={onChooseRoutePass}
          accessibilityRole="button"
          style={({ pressed }) => [styles.chooseBtn, pressed && styles.pressed]}
        >
          <Text style={styles.chooseBtnText}>Choose Route Pass</Text>
          <Ionicons name="arrow-forward" size={16} color={COLORS.textInk} />
        </Pressable>
      </View>
    );
  }

  const passDisplayName = formatRoutePassDisplayName(activeRoutePass);
  const effectiveTime =
    activeRoutePass.scheduledTimeLabel ?? scheduledTime ?? undefined;
  const headingText =
    scheduledActive && effectiveTime
      ? `Scheduled with ${passDisplayName} (${effectiveTime})`
      : `${passDisplayName} (${activeRoutePass.sourceLabel} → ${activeRoutePass.destinationLabel})`;

  const benefitsCopy =
    activeRoutePass.benefitsSummary ??
    `${
      activeRoutePass.hasUnlimitedRides
        ? 'Unlimited rides active'
        : `${activeRoutePass.ridesRemaining} rides remaining`
    } • Valid till ${activeRoutePass.validUntilIso}. Each daily ride receives a unique OTP.`;

  return (
    <View style={styles.passCard}>
      <View style={styles.passTopBadges}>
        <StatusBadge label="PASS EXCLUSIVE" variant="passExclusive" />
        <Text style={styles.passBenefitLabel}>Active Pass Benefit</Text>
      </View>

      <View style={styles.passContentRow}>
        <View style={styles.passClockBadge}>
          <FigmaIcon name="dash-clock" width={20} height={20} color="#17233C" />
        </View>
        <View style={styles.passTextWrap}>
          <View style={styles.passTitleRow}>
            <Text style={styles.passTitle}>{headingText}</Text>
            <Pressable
              onPress={() => setExpanded((prev) => !prev)}
              hitSlop={8}
            >
              <Ionicons
                name={expanded ? 'chevron-up' : 'chevron-down'}
                size={18}
                color={COLORS.textMuted}
              />
            </Pressable>
          </View>
          {expanded ? (
            <Text style={styles.passDescription}>{benefitsCopy}</Text>
          ) : null}
        </View>
      </View>

      {scheduledActive && todayRoutePassRides.length > 0 ? (
        <View style={styles.dailyOtpStack}>
          {todayRoutePassRides.map((dailyRide) => (
            <RideOtpCard
              key={dailyRide.id}
              trip={dailyRide}
              isRefreshing={refreshingDailyOtpId === dailyRide.id}
              onRefreshOtp={
                onRefreshDailyOtp
                  ? () => onRefreshDailyOtp(dailyRide.id)
                  : undefined
              }
            />
          ))}
        </View>
      ) : null}

      {scheduledActive && (onChangeTime || onCancelScheduled) ? (
        <View style={styles.passActionsBar}>
          {onChangeTime ? (
            <Pressable onPress={onChangeTime} style={styles.passActionBtn}>
              <FigmaIcon
                name="dash-clock"
                width={14}
                height={14}
                color="#17233C"
              />
              <Text style={styles.passActionBold}>Change Time</Text>
            </Pressable>
          ) : null}
          {onChangeTime && onCancelScheduled ? (
            <View style={styles.passVerticalDivider} />
          ) : null}
          {onCancelScheduled ? (
            <Pressable onPress={onCancelScheduled} style={styles.passActionBtn}>
              <FigmaIcon name="dash-cancel" width={14} height={14} />
              <Text style={styles.passActionMuted}>Cancel Ride</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  passCard: {
    marginTop: SPACING.lg,
    backgroundColor: COLORS.creamBanner,
    borderWidth: 1,
    borderColor: COLORS.borderYellowSoft,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    gap: SPACING.md,
    ...SHADOWS.cardSoft,
  },
  passTopBadges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.xs,
  },
  passBenefitLabel: {
    fontFamily: FONT_FAMILIES.interMedium,
    fontSize: 11,
    color: COLORS.textPlaceholder,
  },
  passContentRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.md,
  },
  passClockBadge: {
    width: 36,
    height: 36,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  passTextWrap: {
    flex: 1,
    gap: 4,
  },
  passTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  passTitle: {
    flex: 1,
    fontFamily: FONT_FAMILIES.interBold,
    fontSize: 13.5,
    lineHeight: 19,
    color: '#17233C',
  },
  passDescription: {
    fontFamily: FONT_FAMILIES.interRegular,
    fontSize: 11.5,
    lineHeight: 17,
    color: '#4B5563',
  },
  dailyOtpStack: {
    gap: SPACING.sm,
  },
  passActionsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: 'rgba(254, 240, 138, 0.85)',
    paddingTop: SPACING.md,
  },
  passActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 4,
  },
  passVerticalDivider: {
    width: 1,
    height: 18,
    backgroundColor: 'rgba(254, 240, 138, 0.9)',
  },
  passActionBold: {
    fontFamily: FONT_FAMILIES.interBold,
    fontSize: 12,
    color: '#17233C',
  },
  passActionMuted: {
    fontFamily: FONT_FAMILIES.interSemiBold,
    fontSize: 12,
    color: '#374151',
  },
  ctaCard: {
    marginTop: SPACING.lg,
    backgroundColor: COLORS.white,
    borderWidth: 1.5,
    borderColor: COLORS.borderYellowSoft,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    gap: SPACING.md,
    ...SHADOWS.cardSoft,
  },
  ctaHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.md,
  },
  ctaIconBadge: {
    width: 36,
    height: 36,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaTextCol: {
    flex: 1,
    gap: 3,
  },
  ctaTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 14.5,
    color: '#17233C',
  },
  ctaSubtitle: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.textSecondary,
  },
  inactiveNoticeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFBEB',
    borderRadius: RADII.sm,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 6,
  },
  inactiveNoticeText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 11.5,
    color: '#755B00',
  },
  chooseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.brandYellow,
    borderRadius: RADII.md,
    paddingVertical: 11,
    paddingHorizontal: SPACING.md,
  },
  chooseBtnText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 13.5,
    color: COLORS.textInk,
  },
  pressed: {
    opacity: 0.85,
  },
});
