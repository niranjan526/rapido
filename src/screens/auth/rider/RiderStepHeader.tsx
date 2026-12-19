import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';

interface RiderStepHeaderProps {
  title: string;
  step: 1 | 2 | 3;
  onBackPress: () => void;
  finalStepBadge?: boolean;
}

const STEP_LABELS: { step: 1 | 2 | 3; label: string }[] = [
  { step: 1, label: 'Profile' },
  { step: 2, label: 'Documents' },
  { step: 3, label: 'Vehicle' },
];

/**
 * Shared top bar and 3-step progress bar for Rider Sign Up Steps 1–3.
 * Active steps use primary yellow `#FDCB2D`; remaining steps use neutral gray `#E5E7EB`.
 */
export function RiderStepHeader({
  title,
  step,
  onBackPress,
  finalStepBadge = false,
}: RiderStepHeaderProps) {
  const { horizontalPadding } = useResponsiveLayout();

  return (
    <View style={[styles.wrap, { paddingHorizontal: horizontalPadding }]}>
      <View style={styles.topRow}>
        <Pressable
          onPress={onBackPress}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
        >
          <Ionicons name="arrow-back" size={19} color={COLORS.textPrimary} />
        </Pressable>

        <Text style={styles.headerTitle} numberOfLines={1}>
          {title}
        </Text>

        <View
          style={[
            styles.stepBadge,
            finalStepBadge && styles.stepBadgeFinal,
          ]}
        >
          <Text
            style={[
              styles.stepBadgeText,
              finalStepBadge && styles.stepBadgeTextFinal,
            ]}
          >
            {finalStepBadge ? 'Final • 3/3' : `Step ${step} of 3`}
          </Text>
        </View>
      </View>

      {/* 3-Step Horizontal Progress Segments */}
      <View style={styles.segmentsRow}>
        {STEP_LABELS.map((item) => {
          const isCompleted = item.step < step;
          const isActive = item.step === step;
          return (
            <View key={item.step} style={styles.segmentCol}>
              <View
                style={[
                  styles.barTrack,
                  isCompleted && styles.barCompleted,
                  isActive && styles.barActive,
                ]}
              />
              <View style={styles.labelRow}>
                {isCompleted ? (
                  <Ionicons
                    name="checkmark-circle"
                    size={12}
                    color={COLORS.successGreen}
                  />
                ) : (
                  <View
                    style={[
                      styles.stepDot,
                      isActive ? styles.stepDotActive : styles.stepDotIdle,
                    ]}
                  />
                )}
                <Text
                  style={[
                    styles.stepLabel,
                    isActive && styles.stepLabelActive,
                    isCompleted && styles.stepLabelCompleted,
                  ]}
                >
                  {`${item.step}. ${item.label}`}
                </Text>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: COLORS.white,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.md,
    gap: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: '#ECEBE6',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#F9F9FA',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 17,
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
  stepBadge: {
    backgroundColor: '#F3F4F6',
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  stepBadgeFinal: {
    backgroundColor: COLORS.creamTag,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  stepBadgeText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  stepBadgeTextFinal: {
    color: COLORS.brandGoldText,
  },
  segmentsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  segmentCol: {
    flex: 1,
    gap: 5,
  },
  barTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: '#E5E7EB',
  },
  barActive: {
    backgroundColor: COLORS.brandYellow,
  },
  barCompleted: {
    backgroundColor: COLORS.successGreen,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  stepDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  stepDotActive: {
    backgroundColor: COLORS.brandYellow,
  },
  stepDotIdle: {
    backgroundColor: '#D1D5DB',
  },
  stepLabel: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 11,
    color: COLORS.textPlaceholder,
  },
  stepLabelActive: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    color: COLORS.textPrimary,
  },
  stepLabelCompleted: {
    color: COLORS.successGreen,
  },
  pressed: {
    opacity: 0.78,
  },
});
