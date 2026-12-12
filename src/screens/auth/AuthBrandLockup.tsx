import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View, ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';

interface GoogleIconProps {
  size?: number;
}

/**
 * Official 4-color Google "G" mark rendered with crisp vector paths.
 */
export function GoogleIcon({ size = 20 }: GoogleIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityLabel="Google">
      <Path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <Path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <Path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <Path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </Svg>
  );
}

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
