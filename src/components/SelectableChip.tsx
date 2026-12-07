import React from 'react';
import { Pressable, StyleSheet, Text, ViewStyle } from 'react-native';

import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';

interface SelectableChipProps {
  label: string;
  selected?: boolean;
  onPress: () => void;
  variant?: 'filter' | 'amount';
  style?: ViewStyle;
}

/**
 * Pill chip for trip filters (All/Upcoming/Completed/Cancelled) and wallet quick-recharge amounts.
 */
export function SelectableChip({
  label,
  selected = false,
  onPress,
  variant = 'filter',
  style,
}: SelectableChipProps) {
  const isFilter = variant === 'filter';

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.base,
        isFilter ? styles.filterBase : styles.amountBase,
        selected && (isFilter ? styles.filterSelected : styles.amountSelected),
        pressed && styles.pressed,
        style,
      ]}
    >
      <Text
        style={[
          styles.label,
          selected && (isFilter ? styles.filterLabelSelected : styles.amountLabelSelected),
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderWidth: 1,
    borderColor: COLORS.borderWarm,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBase: {
    height: 34,
    paddingHorizontal: SPACING.lg,
    borderRadius: RADII.lg,
  },
  amountBase: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    borderRadius: RADII.pill,
  },
  filterSelected: {
    backgroundColor: COLORS.textInk,
    borderColor: COLORS.textInk,
  },
  amountSelected: {
    backgroundColor: COLORS.creamTag,
    borderColor: COLORS.brandYellow,
  },
  label: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.textSecondary,
  },
  filterLabelSelected: {
    color: COLORS.white,
  },
  amountLabelSelected: {
    color: COLORS.brandDarkOnYellow,
  },
  pressed: {
    opacity: 0.75,
  },
});
