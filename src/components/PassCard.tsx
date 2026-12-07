import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { SHADOWS } from '@/styles/shadows';
import { PrimaryButton } from './PrimaryButton';
import { StatusBadge } from './StatusBadge';

interface PassCardProps {
  title: string;
  subtitle: string;
  durationLabel: string;
  ctaLabel: string;
  onPress: () => void;
  iconName?: keyof typeof Ionicons.glyphMap;
}

/**
 * Pass tier card matching the Figma `Passes` screen (`1915:426`) Daily/Weekly/Monthly cards.
 */
export function PassCard({
  title,
  subtitle,
  durationLabel,
  ctaLabel,
  onPress,
  iconName = 'calendar-outline',
}: PassCardProps) {
  return (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <View style={styles.leftGroup}>
          <View style={styles.iconBadge}>
            <Ionicons name={iconName} size={20} color={COLORS.brandGoldText} />
          </View>
          <View style={styles.titleBlock}>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.subtitle}>{subtitle}</Text>
          </View>
        </View>
        <StatusBadge label={durationLabel} variant="duration" />
      </View>

      <PrimaryButton
        label={ctaLabel}
        variant="pill"
        onPress={onPress}
        style={styles.ctaButton}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: 'rgba(226, 223, 222, 0.5)',
    borderRadius: RADII.xl,
    padding: 17,
    gap: SPACING.md,
    ...SHADOWS.card,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  leftGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  iconBadge: {
    width: 40,
    height: 40,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.creamIconBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleBlock: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontFamily: FONT_FAMILIES.beVietnamSemiBold,
    fontSize: 18,
    lineHeight: 24,
    color: COLORS.textDark,
  },
  subtitle: {
    fontFamily: FONT_FAMILIES.beVietnamMedium,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.24,
    color: COLORS.textSecondary,
  },
  ctaButton: {
    marginTop: SPACING.xs,
    minHeight: 44,
  },
});
