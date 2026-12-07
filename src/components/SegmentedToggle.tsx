import React from 'react';
import { Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';

import { COLORS, FONT_FAMILIES, RADII } from '@/constants/theme';
import { SHADOWS } from '@/styles/shadows';

export interface SegmentedOption<T extends string> {
  key: T;
  label: string;
}

interface SegmentedToggleProps<T extends string> {
  options: readonly SegmentedOption<T>[];
  selectedKey: T;
  onSelect: (key: T) => void;
  style?: ViewStyle;
}

/**
 * Pill segmented control matching the Figma role switcher and pass duration selectors.
 */
export function SegmentedToggle<T extends string>({
  options,
  selectedKey,
  onSelect,
  style,
}: SegmentedToggleProps<T>) {
  return (
    <View style={[styles.track, style]}>
      {options.map((option) => {
        const isActive = option.key === selectedKey;
        return (
          <Pressable
            key={option.key}
            onPress={() => onSelect(option.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
            style={[styles.segment, isActive && styles.segmentActive]}
          >
            <Text style={[styles.label, isActive && styles.labelActive]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    backgroundColor: COLORS.borderLight,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.md,
    padding: 5,
  },
  segment: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: RADII.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentActive: {
    backgroundColor: COLORS.brandYellow,
    ...SHADOWS.cardSoft,
  },
  label: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 14,
    lineHeight: 18,
    color: COLORS.textMuted,
  },
  labelActive: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    color: COLORS.brandDarkOnYellow,
  },
});
