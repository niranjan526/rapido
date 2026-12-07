import React from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';

import { COLORS, RADII, SPACING } from '@/constants/theme';
import { SHADOWS } from '@/styles/shadows';

type CardVariant = 'default' | 'cream' | 'dark' | 'subtle' | 'outlined';

interface SectionCardProps {
  children: React.ReactNode;
  variant?: CardVariant;
  padded?: boolean;
  style?: ViewStyle;
}

const VARIANT_MAP: Record<CardVariant, ViewStyle> = {
  default: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: 'rgba(226, 226, 226, 0.5)',
    ...SHADOWS.card,
  },
  cream: {
    backgroundColor: COLORS.creamBanner,
    borderWidth: 1,
    borderColor: COLORS.borderYellowSoft,
    ...SHADOWS.cardSoft,
  },
  dark: {
    backgroundColor: COLORS.darkCard,
    ...SHADOWS.darkCard,
  },
  subtle: {
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: 'rgba(226, 226, 226, 0.3)',
  },
  outlined: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
};

/**
 * Reusable surface container matching Figma cards across Profile, Wallet, Passes, and Safety Center.
 */
export function SectionCard({
  children,
  variant = 'default',
  padded = true,
  style,
}: SectionCardProps) {
  return (
    <View
      style={[
        styles.base,
        VARIANT_MAP[variant],
        padded && styles.padded,
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: RADII.md,
    width: '100%',
  },
  padded: {
    padding: SPACING.lg,
  },
});
