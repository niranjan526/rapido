import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';

import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';

interface ListMenuRowProps {
  title: string;
  subtitle?: string;
  iconName: keyof typeof Ionicons.glyphMap;
  iconColor?: string;
  iconBgColor?: string;
  onPress?: () => void;
  rightAccessory?: React.ReactNode;
  showDivider?: boolean;
  style?: ViewStyle;
}

/**
 * Reusable menu and settings row matching the Profile and Safety Center item lists.
 */
export function ListMenuRow({
  title,
  subtitle,
  iconName,
  iconColor = COLORS.textSecondary,
  iconBgColor = COLORS.surfaceChip,
  onPress,
  rightAccessory,
  showDivider = true,
  style,
}: ListMenuRowProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => [
        styles.row,
        showDivider && styles.divider,
        pressed && onPress && styles.pressed,
        style,
      ]}
    >
      <View style={[styles.iconCircle, { backgroundColor: iconBgColor }]}>
        <Ionicons name={iconName} size={18} color={iconColor} />
      </View>
      <View style={styles.textBlock}>
        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {rightAccessory ?? (
        <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.lg,
    gap: SPACING.lg,
  },
  divider: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textBlock: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 16,
    lineHeight: 22,
    color: COLORS.textPrimary,
  },
  subtitle: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textSecondary,
  },
  pressed: {
    backgroundColor: COLORS.canvasLight,
  },
});
