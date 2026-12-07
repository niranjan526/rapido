import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';

import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';

interface RadioOptionRowProps {
  title: string;
  subtitle?: string;
  iconName: keyof typeof Ionicons.glyphMap;
  selected: boolean;
  onPress: () => void;
  style?: ViewStyle;
}

/**
 * Selectable radio row matching the Figma Wallet Payment Methods and Ride Payment options.
 */
export function RadioOptionRow({
  title,
  subtitle,
  iconName,
  selected,
  onPress,
  style,
}: RadioOptionRowProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.container,
        selected && styles.containerSelected,
        pressed && styles.pressed,
        style,
      ]}
    >
      <View style={styles.iconBox}>
        <Ionicons name={iconName} size={20} color={COLORS.textSecondary} />
      </View>
      <View style={styles.textBlock}>
        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      <View style={[styles.radioOuter, selected && styles.radioOuterSelected]}>
        {selected ? <View style={styles.radioInner} /> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: 'rgba(210, 197, 172, 0.35)',
    borderRadius: RADII.sm,
    padding: SPACING.lg,
    gap: SPACING.lg,
  },
  containerSelected: {
    borderColor: COLORS.brandGoldText,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: RADII.sm,
    backgroundColor: COLORS.surfaceChip,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textBlock: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 15,
    lineHeight: 20,
    color: COLORS.textPrimary,
  },
  subtitle: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    lineHeight: 16,
    color: COLORS.textSecondary,
  },
  radioOuter: {
    width: 24,
    height: 24,
    borderRadius: RADII.pill,
    borderWidth: 1.5,
    borderColor: COLORS.borderWarm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOuterSelected: {
    borderColor: COLORS.brandGoldText,
  },
  radioInner: {
    width: 12,
    height: 12,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.brandGoldText,
  },
  pressed: {
    opacity: 0.85,
  },
});
