import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { SHADOWS } from '@/styles/shadows';
import type { DistancePassRecord, DistancePassStatus } from '@/types';
import {
  deriveDistancePassStatus,
  getDistancePassUsagePercent,
} from '@/utils/distancePass';

interface DistancePassBannerProps {
  pass?: DistancePassRecord;
  syncError?: string | null;
  onBuyPassPress: () => void;
  onViewUsagePress?: () => void;
}

const STATUS_BADGE_MAP: Record<
  DistancePassStatus,
  { label: string; bg: string; text: string }
> = {
  ACTIVE: { label: 'ACTIVE', bg: '#DCFCE7', text: '#166534' },
  EXHAUSTED: { label: 'EXHAUSTED', bg: '#FEE2E2', text: '#991B1B' },
  EXPIRED: { label: 'EXPIRED', bg: '#F3F4F6', text: '#4B5563' },
  INACTIVE: { label: 'INACTIVE', bg: '#FEF3C7', text: '#755B00' },
};

/**
 * Customer Dashboard & Pass Usage Distance Pass coverage summary card.
 * Renders real pass kilometer allowance, usage progress bar, expiry, and exhaustion CTA.
 */
export function DistancePassBanner({
  pass,
  syncError,
  onBuyPassPress,
  onViewUsagePress,
}: DistancePassBannerProps) {
  if (!pass) {
    return (
      <View style={styles.emptyCard}>
        <View style={styles.headerRow}>
          <View style={styles.iconCircle}>
            <Ionicons name="speedometer-outline" size={18} color={COLORS.textInk} />
          </View>
          <View style={styles.headerCopy}>
            <Text style={styles.titleText}>Distance Pass Coverage</Text>
            <Text style={styles.subText}>
              Auto-cover eligible rides using a pre-purchased KM allowance
            </Text>
          </View>
        </View>

        <Text style={styles.emptyNotice}>
          {syncError
            ? 'No Distance Pass loaded yet. Backend Distance Pass ledger API is not configured.'
            : 'No active Distance Pass on your account.'}
        </Text>

        <Pressable
          onPress={onBuyPassPress}
          accessibilityRole="button"
          style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
        >
          <Text style={styles.primaryBtnText}>Choose Distance Pass</Text>
          <Ionicons name="arrow-forward" size={15} color={COLORS.textInk} />
        </Pressable>
      </View>
    );
  }

  const status = deriveDistancePassStatus(pass);
  const badge = STATUS_BADGE_MAP[status];
  const percentUsed = getDistancePassUsagePercent(pass);
  const isExhausted = status === 'EXHAUSTED' || pass.remainingKm <= 0;

  return (
    <View style={[styles.card, isExhausted && styles.cardExhausted]}>
      <View style={styles.ribbon}>
        <View style={styles.ribbonLeft}>
          <Ionicons name="speedometer" size={15} color={COLORS.brandDarkOnYellow} />
          <Text style={styles.ribbonText} numberOfLines={1}>
            {`${pass.passName} – ${status === 'ACTIVE' ? 'Active' : status}`}
          </Text>
        </View>
        <View style={[styles.statusChip, { backgroundColor: badge.bg }]}>
          <Text style={[styles.statusChipText, { color: badge.text }]}>
            {badge.label}
          </Text>
        </View>
      </View>

      <View style={styles.body}>
        <View style={styles.statsRow}>
          <View style={styles.statCol}>
            <Text style={styles.statLabel}>Total</Text>
            <Text style={styles.statValue}>{`${pass.totalKm} KM`}</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statCol}>
            <Text style={styles.statLabel}>Used</Text>
            <Text style={styles.statValue}>{`${pass.usedKm} KM`}</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statCol}>
            <Text style={styles.statLabel}>Remaining</Text>
            <Text
              style={[
                styles.statValue,
                isExhausted ? styles.statValueDanger : styles.statValueGreen,
              ]}
            >
              {`${pass.remainingKm} KM`}
            </Text>
          </View>
        </View>

        <View style={styles.progressBlock}>
          <View style={styles.progressHeader}>
            <Text style={styles.progressLabel}>Kilometer Usage</Text>
            <Text style={styles.progressPercent}>{`${percentUsed}% used`}</Text>
          </View>
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                { width: `${percentUsed}%` },
                isExhausted && styles.progressFillExhausted,
              ]}
            />
          </View>
        </View>

        {isExhausted ? (
          <View style={styles.exhaustedAlert}>
            <Ionicons name="alert-circle" size={16} color="#991B1B" />
            <Text style={styles.exhaustedText}>
              Your Distance Pass has been fully used.
            </Text>
          </View>
        ) : (
          <View style={styles.metaRow}>
            <Ionicons name="checkmark-circle" size={14} color={COLORS.successGreen} />
            <Text style={styles.metaText}>
              {`Covered by Distance Pass • Valid till ${pass.validUntilIso}`}
            </Text>
          </View>
        )}

        <View style={styles.actionsRow}>
          {isExhausted || status === 'EXPIRED' ? (
            <Pressable
              onPress={onBuyPassPress}
              accessibilityRole="button"
              style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
            >
              <Text style={styles.primaryBtnText}>Buy New Distance Pass</Text>
              <Ionicons name="arrow-forward" size={15} color={COLORS.textInk} />
            </Pressable>
          ) : onViewUsagePress ? (
            <Pressable
              onPress={onViewUsagePress}
              accessibilityRole="button"
              style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
            >
              <Text style={styles.secondaryBtnText}>View Pass Usage</Text>
              <Ionicons name="arrow-forward" size={14} color={COLORS.textInk} />
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  emptyCard: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderNeutral,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    gap: SPACING.sm,
    ...SHADOWS.cardSoft,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  iconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCopy: {
    flex: 1,
    gap: 1,
  },
  titleText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 14,
    color: COLORS.textInk,
  },
  subText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    color: COLORS.textSecondary,
  },
  emptyNotice: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.textMuted,
  },
  card: {
    backgroundColor: '#FFFBEB',
    borderWidth: 2,
    borderColor: COLORS.brandYellow,
    borderRadius: RADII.lg,
    overflow: 'hidden',
    ...SHADOWS.cardSoft,
  },
  cardExhausted: {
    borderColor: '#FCA5A5',
    backgroundColor: '#FEF2F2',
  },
  ribbon: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    backgroundColor: COLORS.brandYellow,
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
  },
  ribbonLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  ribbonText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 12.5,
    color: COLORS.brandDarkOnYellow,
  },
  statusChip: {
    borderRadius: RADII.pill,
    paddingHorizontal: 9,
    paddingVertical: 2,
  },
  statusChipText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 10,
    letterSpacing: 0.4,
  },
  body: {
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
  },
  statCol: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  statDivider: {
    width: 1,
    height: 26,
    backgroundColor: COLORS.borderSubtle,
  },
  statLabel: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11,
    color: COLORS.textMuted,
  },
  statValue: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 14,
    color: COLORS.textInk,
  },
  statValueGreen: {
    color: '#15803D',
  },
  statValueDanger: {
    color: '#B91C1C',
  },
  progressBlock: {
    gap: 6,
  },
  progressHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  progressLabel: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  progressPercent: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 12,
    color: COLORS.textInk,
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: '#E5E7EB',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: COLORS.brandYellow,
  },
  progressFillExhausted: {
    backgroundColor: '#EF4444',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metaText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 11.5,
    color: COLORS.textSecondary,
  },
  exhaustedAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.white,
    borderRadius: RADII.sm,
    borderWidth: 1,
    borderColor: '#FECACA',
    padding: SPACING.sm,
  },
  exhaustedText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12,
    color: '#991B1B',
  },
  actionsRow: {
    flexDirection: 'row',
  },
  primaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.brandYellow,
    borderRadius: RADII.md,
    paddingVertical: 10,
    paddingHorizontal: SPACING.md,
  },
  primaryBtnText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13,
    color: COLORS.textInk,
  },
  secondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.brandYellow,
    borderRadius: RADII.md,
    paddingVertical: 9,
    paddingHorizontal: SPACING.md,
  },
  secondaryBtnText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12.5,
    color: COLORS.textInk,
  },
  pressed: {
    opacity: 0.85,
  },
});
