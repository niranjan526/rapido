import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton, ScreenContainer, TextField } from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { authApi } from '@/services/authApi';
import type { AuthStackParamList } from '@/types';
import { AuthBrandLockup } from './AuthBrandLockup';

type Props = NativeStackScreenProps<AuthStackParamList, 'ResetLinkSent'>;

/**
 * Reset link confirmation screen matching Figma `customer reset link` (`112:243`).
 */
export function ResetLinkSentScreen({ navigation, route }: Props) {
  const { authMaxWidth, horizontalPadding, isShortScreen, isVeryCompact } =
    useResponsiveLayout();
  const { target, scope = 'customer', devOtpHint: initialHint } = route.params;
  const [devOtpHint, setDevOtpHint] = useState<string | undefined>(initialHint);
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resentNote, setResentNote] = useState<string | null>(null);
  const circleSize = isShortScreen || isVeryCompact ? 96 : 128;

  const handleConfirmReset = async () => {
    if (submitting) return;
    if (!/^\d{4}$/.test(otpCode.trim())) {
      setResentNote('Enter the 4-digit reset code sent to your email or phone.');
      return;
    }
    if (newPassword.length < 6) {
      setResentNote('New password must be at least 6 characters.');
      return;
    }
    setSubmitting(true);
    try {
      await authApi.confirmPasswordReset({
        scope,
        target,
        code: otpCode.trim(),
        newPassword,
      });
      navigation.navigate('Login', { role: scope });
    } catch (err) {
      setResentNote(
        err instanceof Error ? err.message : 'Unable to reset password.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    try {
      const res = await authApi.requestPasswordReset({ scope, target });
      if (res.devOtpCode) setDevOtpHint(res.devOtpCode);
      setResentNote(`Reset OTP re-sent to ${target}.`);
    } catch (err) {
      setResentNote(
        err instanceof Error ? err.message : 'Unable to resend reset OTP.'
      );
    }
  };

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
            {`We sent a 4-digit password reset code to ${target}. Enter the code and your new password below.`}
          </Text>
          {__DEV__ && devOtpHint ? (
            <Text style={styles.resentText}>{`Dev Reset OTP: ${devOtpHint}`}</Text>
          ) : null}

          <View style={{ width: '100%', gap: SPACING.sm, marginTop: SPACING.md }}>
            <TextField
              value={otpCode}
              onChangeText={setOtpCode}
              placeholder="4-digit OTP code"
              keyboardType="number-pad"
              maxLength={4}
            />
            <TextField
              value={newPassword}
              onChangeText={setNewPassword}
              placeholder="New password (min 6 chars)"
              isPassword
            />
          </View>
        </View>

        <View style={styles.bottomActions}>
          <PrimaryButton
            label={submitting ? 'Updating Password...' : 'Update Password'}
            onPress={() => {
              void handleConfirmReset();
            }}
            disabled={submitting}
            style={styles.primaryBtn}
            textStyle={styles.primaryBtnText}
          />

          <Pressable
            onPress={() => navigation.navigate('Login', { role: scope })}
            hitSlop={8}
            style={styles.secondaryAction}
          >
            <Text style={styles.secondaryText}>Back to Login</Text>
          </Pressable>

          <Pressable
            onPress={() => {
              void handleResend();
            }}
            hitSlop={8}
            style={styles.secondaryAction}
          >
            <Text style={styles.secondaryText}>
              {"Didn't receive the code? Send again"}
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
