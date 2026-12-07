import React from 'react';
import { StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';

import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';

export type BadgeVariant =
  | 'completed'
  | 'upcoming'
  | 'cancelled'
  | 'pending'
  | 'active'
  | 'passExclusive'
  | 'promo'
  | 'duration';

interface StatusBadgeProps {
  label: string;
  variant: BadgeVariant;
  style?: ViewStyle;
}

const BADGE_PALETTE: Record<
  BadgeVariant,
  { container: ViewStyle; text: TextStyle; dotColor?: string }
> = {
  completed: {
    container: { backgroundColor: COLORS.textInk, borderRadius: RADII.md },
    text: { color: COLORS.white, fontSize: 10 },
  },
  upcoming: {
    container: { backgroundColor: COLORS.brandYellow, borderRadius: RADII.md },
    text: { color: COLORS.textInk, fontSize: 10 },
  },
  cancelled: {
    container: { backgroundColor: COLORS.cancelledBg, borderRadius: RADII.md },
    text: { color: COLORS.cancelledText, fontSize: 10 },
  },
  pending: {
    container: { backgroundColor: COLORS.creamTag, borderRadius: RADII.md },
    text: { color: COLORS.brandGoldText, fontSize: 10 },
  },
  active: {
    container: { backgroundColor: COLORS.surfaceChip, borderRadius: RADII.pill },
    text: { color: COLORS.textPrimary, fontSize: 11, fontFamily: FONT_FAMILIES.poppinsMedium },
    dotColor: COLORS.activeGreenDot,
  },
  passExclusive: {
    container: {
      backgroundColor: 'rgba(250, 204, 21, 0.2)',
      borderWidth: 1,
      borderColor: COLORS.borderYellowSoft,
      borderRadius: RADII.pill,
    },
    text: {
      color: '#17233C',
      fontSize: 10,
      fontFamily: FONT_FAMILIES.interBold,
      letterSpacing: 0.25,
      textTransform: 'uppercase',
    },
  },
  promo: {
    container: { backgroundColor: COLORS.promoBgGreen, borderRadius: RADII.md },
    text: { color: COLORS.promoTextGreen, fontSize: 13, fontFamily: FONT_FAMILIES.poppinsSemiBold },
  },
  duration: {
    container: { backgroundColor: COLORS.creamTag, borderRadius: RADII.xs },
    text: {
      color: COLORS.brandGoldText,
      fontSize: 12,
      fontFamily: FONT_FAMILIES.beVietnamMedium,
    },
  },
};

/**
 * Uniform badge/tag pill used across Trips, Passes, Profile, and Dashboard cards.
 */
export function StatusBadge({ label, variant, style }: StatusBadgeProps) {
  const palette = BADGE_PALETTE[variant];

  return (
    <View style={[styles.base, palette.container, style]}>
      {palette.dotColor ? (
        <View style={[styles.dot, { backgroundColor: palette.dotColor }]} />
      ) : null}
      <Text style={[styles.text, palette.text]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.sm,
    paddingVertical: 3,
    gap: 6,
    alignSelf: 'flex-start',
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: RADII.pill,
  },
  text: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    lineHeight: 15,
  },
});
