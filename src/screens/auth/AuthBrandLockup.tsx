import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View, ViewStyle } from 'react-native';

import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';

interface AuthBrandLockupProps {
  variant?: 'header' | 'hero' | 'compact';
  subtitle?: string;
  centered?: boolean;
  style?: ViewStyle;
}

/**
 * Shared Ultra Rapido brand mark and header lockup used across authentication screens.
 */
export function AuthBrandLockup({
  variant = 'hero',
  subtitle,
  centered = false,
  style,
}: AuthBrandLockupProps) {
  if (variant === 'header') {
    return (
      <View style={[styles.headerShell, style]}>
        <View style={styles.lockupRow}>
          <View style={styles.emblemBox}>
            <Ionicons name="flash" size={18} color={COLORS.textPrimary} />
          </View>
          <Text style={styles.headerBrandText}>Ultra Rapido</Text>
        </View>
        <Text style={styles.taglineText}>RAPID  •  SAFE  •  RELIABLE</Text>
      </View>
    );
  }

  const isCompact = variant === 'compact';

  return (
    <View
      style={[
        styles.heroWrap,
        centered && styles.heroCentered,
        style,
      ]}
    >
      <View style={[styles.lockupRow, centered && styles.lockupCentered]}>
        <View style={[styles.emblemBox, isCompact && styles.emblemBoxSmall]}>
          <Ionicons
            name="flash"
            size={isCompact ? 16 : 19}
            color={COLORS.textPrimary}
          />
        </View>
        <Text
          style={[
            styles.heroBrandText,
            isCompact && styles.heroBrandCompact,
          ]}
        >
          Ultra Rapido
        </Text>
      </View>
      {subtitle ? (
        <Text style={[styles.subtitle, centered && styles.subtitleCentered]}>
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  headerShell: {
    width: '100%',
    backgroundColor: COLORS.white,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#ECEBE6',
  },
  lockupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  lockupCentered: {
    justifyContent: 'center',
  },
  emblemBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emblemBoxSmall: {
    width: 30,
    height: 30,
    borderRadius: RADII.sm,
  },
  headerBrandText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.4,
    color: COLORS.textPrimary,
  },
  taglineText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 10,
    lineHeight: 14,
    letterSpacing: 1.2,
    color: COLORS.brandGoldText,
  },
  heroWrap: {
    gap: 6,
  },
  heroCentered: {
    alignItems: 'center',
  },
  heroBrandText: {
    fontFamily: FONT_FAMILIES.poppinsExtraBold,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.6,
    color: COLORS.textPrimary,
  },
  heroBrandCompact: {
    fontSize: 24,
    lineHeight: 30,
  },
  subtitle: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14.5,
    lineHeight: 21,
    color: COLORS.textMuted,
  },
  subtitleCentered: {
    textAlign: 'center',
  },
});
