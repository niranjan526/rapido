import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AppHeader, PrimaryButton, ScreenContainer } from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import type { AuthStackParamList } from '@/types';

type Props = NativeStackScreenProps<AuthStackParamList, 'ResetLinkSent'>;

/**
 * Reset link confirmation screen matching Figma `customer reset link` (`112:243`).
 */
export function ResetLinkSentScreen({ navigation, route }: Props) {
  const { target } = route.params;
  const [resentNote, setResentNote] = useState<string | null>(null);

  return (
    <ScreenContainer backgroundColor={COLORS.white}>
      <View style={styles.container}>
        <AppHeader
          variant="title"
          title="Ultra Rapido"
          backgroundColor={COLORS.white}
        />

        <View style={styles.centerContent}>
          <View style={styles.iconCircle}>
            <Ionicons
              name="mail-unread-outline"
              size={52}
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
    width: 128,
    height: 128,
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
    minHeight: 56,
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
