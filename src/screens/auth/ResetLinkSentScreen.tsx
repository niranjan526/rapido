import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton, ScreenContainer } from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import type { AuthStackParamList } from '@/types';
import { AuthBrandLockup } from './AuthBrandLockup';

type Props = NativeStackScreenProps<AuthStackParamList, 'ResetLinkSent'>;

/**
 * Reset link confirmation screen matching Figma `customer reset link` (`112:243`).
 */
export function ResetLinkSentScreen({ navigation, route }: Props) {
  const { authMaxWidth, horizontalPadding, isShortScreen, isVeryCompact } =
    useResponsiveLayout();
  const { target } = route.params;
  const [resentNote, setResentNote] = useState<string | null>(null);
  const circleSize = isShortScreen || isVeryCompact ? 96 : 128;

  return (
    <ScreenContainer
      scrollable
      maxWidth={authMaxWidth}
      backgroundColor={COLORS.white}
    >
      <View
        style={[
          styles.container,
          { paddingHorizontal: horizontalPadding },
        ]}
      >
        <AuthBrandLockup variant="header" />

        <View style={styles.centerContent}>
          <View
            style={[
              styles.iconCircle,
              { width: circleSize, height: circleSize },
            ]}
          >
            <Ionicons
              name="mail-unread-outline"
              size={isShortScreen || isVeryCompact ? 42 : 52}
              color={COLORS.brandDarkGoldText}
            />
          </View>

          <Text style={styles.heading}>Link Sent</Text>
          <Text style={styles.description}>
            {`We sent a password reset link to ${target}. Please check your messages and follow the instructions.`}
          </Text>
        </View>

        <View style={styles.bottomActions}>
          <PrimaryButton
            label="Back to Login"
            onPress={() => navigation.navigate('Login')}
            style={styles.primaryBtn}
            textStyle={styles.primaryBtnText}
          />

          <Pressable
            onPress={() =>
              setResentNote(`Reset link re-requested for ${target}.`)
            }
            hitSlop={8}
            style={styles.secondaryAction}
          >
            <Text style={styles.secondaryText}>
              {"Didn't receive the link? Send again"}
            </Text>
          </Pressable>

          {resentNote ? <Text style={styles.resentText}>{resentNote}</Text> : null}
        </View>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: SPACING.xl,
    paddingBottom: SPACING.xxxl,
    justifyContent: 'space-between',
  },
  centerContent: {
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    gap: SPACING.md,
  },
  iconCircle: {
    borderRadius: RADII.pill,
    backgroundColor: COLORS.creamTag,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.md,
  },
  heading: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 24,
    lineHeight: 32,
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
  description: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 15,
    lineHeight: 24,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  bottomActions: {
    gap: SPACING.lg,
    alignItems: 'center',
  },
  primaryBtn: {
    width: '100%',
    minHeight: 54,
    borderRadius: 14,
  },
  primaryBtnText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
  secondaryAction: {
    paddingVertical: SPACING.xs,
  },
  secondaryText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 14,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  resentText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: COLORS.successGreen,
    textAlign: 'center',
  },
});
