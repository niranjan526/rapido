import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { COLORS, FONT_FAMILIES, SPACING } from '@/constants/theme';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';

export type PassFlowStep = 1 | 2 | 3 | 4;

interface PassStepHeaderProps {
  title: string;
  activeStep: PassFlowStep;
  onBackPress: () => void;
  titleWeight?: 'bold' | 'regular';
}

const STEPS: { step: PassFlowStep; label: string }[] = [
  { step: 1, label: 'Details' },
  { step: 2, label: 'Vehicle' },
  { step: 3, label: 'Pass' },
  { step: 4, label: 'Pay' },
];

/**
 * Shared Figma top header + 4-step progress indicator for the Passes flow.
 */
export function PassStepHeader({
  title,
  activeStep,
  onBackPress,
  titleWeight = 'bold',
}: PassStepHeaderProps) {
  const { horizontalPadding } = useResponsiveLayout();

  return (
    <View style={styles.wrapper}>
      <View style={[styles.topBar, { paddingHorizontal: horizontalPadding }]}>
        <Pressable
          onPress={onBackPress}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
        >
          <Ionicons name="arrow-back" size={20} color="#755B00" />
        </Pressable>

        <Text
          style={[
            styles.title,
            titleWeight === 'regular' ? styles.titleRegular : styles.titleBold,
          ]}
          numberOfLines={1}
        >
          {title}
        </Text>
      </View>

      <View style={styles.topDivider} />

      <View
        style={[
          styles.stepperRow,
          { paddingHorizontal: Math.max(horizontalPadding, 24) },
        ]}
      >
        {STEPS.map((item, idx) => {
          const isReached = item.step <= activeStep;
          const isCurrent = item.step === activeStep;

          return (
            <React.Fragment key={item.step}>
              <View style={styles.stepItem}>
                <View
                  style={[
                    styles.stepCircle,
                    isReached ? styles.stepCircleActive : styles.stepCircleIdle,
                  ]}
                >
                  <Text
                    style={[
                      styles.stepNum,
                      isReached ? styles.stepNumActive : styles.stepNumIdle,
                    ]}
                  >
                    {item.step}
                  </Text>
                </View>
                <Text
                  style={[
                    styles.stepLabel,
                    isCurrent || isReached
                      ? styles.stepLabelActive
                      : styles.stepLabelIdle,
                  ]}
                >
                  {item.label}
                </Text>
              </View>

              {idx < STEPS.length - 1 ? <View style={styles.connector} /> : null}
            </React.Fragment>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    backgroundColor: '#FFFFFF',
    paddingBottom: 14,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: SPACING.sm,
    paddingBottom: 10,
    gap: 10,
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.72,
    backgroundColor: '#F3F3F3',
  },
  title: {
    flex: 1,
    color: '#1A1C1C',
  },
  titleBold: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 20,
    lineHeight: 26,
  },
  titleRegular: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 16,
    lineHeight: 22,
  },
  topDivider: {
    height: 1,
    backgroundColor: '#F1EFEA',
    marginBottom: 14,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  stepItem: {
    alignItems: 'center',
    gap: 5,
    minWidth: 42,
  },
  stepCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepCircleActive: {
    backgroundColor: COLORS.brandYellow,
  },
  stepCircleIdle: {
    backgroundColor: '#E5E5E5',
  },
  stepNum: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13,
    lineHeight: 16,
  },
  stepNumActive: {
    color: '#755B00',
  },
  stepNumIdle: {
    color: '#707070',
  },
  stepLabel: {
    fontSize: 11,
    lineHeight: 14,
  },
  stepLabelActive: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    color: '#1A1C1C',
  },
  stepLabelIdle: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    color: '#707070',
  },
  connector: {
    flex: 1,
    height: 1.5,
    marginTop: 15,
    marginHorizontal: 6,
    backgroundColor: '#E2E2E2',
  },
});
