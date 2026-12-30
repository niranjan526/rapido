import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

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
  const {
    target,
    scope = 'customer',
    devOtpHint: initialHint,
    previewUrl: initialPreviewUrl,
    otpLength: initialOtpLength,
    resendCooldownSeconds = 30,
  } = route.params;
  const isPhoneTarget = !target.includes('@');
  const [devOtpHint, setDevOtpHint] = useState<string | undefined>(initialHint);
  const [previewUrl, setPreviewUrl] = useState<string | undefined>(
    initialPreviewUrl
  );
  const [otpLength, setOtpLength] = useState<number>(initialOtpLength ?? (isPhoneTarget ? 6 : 4));
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(resendCooldownSeconds);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const circleSize = isShortScreen || isVeryCompact ? 96 : 128;

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [secondsLeft]);

  const handleConfirmReset = async () => {
    if (submitting || resending) return;
    const cleanCode = otpCode.replace(/\D/g, '');
    if (isPhoneTarget ? !/^\d{4,8}$/.test(cleanCode) : !/^\d{4}$/.test(cleanCode)) {
      setFeedback({
        tone: 'error',
        text: isPhoneTarget
          ? `Enter the ${otpLength}-digit SMS OTP sent to your phone.`
          : 'Enter the 4-digit reset code sent to your email.',
      });
      return;
    }
    if (newPassword.length < 6) {
      setFeedback({ tone: 'error', text: 'New password must be at least 6 characters.' });
      return;
    }
    if (confirmPassword !== newPassword) {
      setFeedback({ tone: 'error', text: 'Passwords do not match.' });
      return;
    }
    setFeedback(null);
    setSubmitting(true);
    try {
      await authApi.confirmPasswordReset({
        scope,
        target,
        code: cleanCode,
        newPassword,
      });
      navigation.navigate('Login', {
        role: scope,
        notice: 'Password updated successfully. Please log in with your new password.',
      });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Unable to reset password.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (secondsLeft > 0 || submitting || resending) return;
    setFeedback(null);
    setResending(true);
    try {
      const res = await authApi.requestPasswordReset({ scope, target });
      if (res.devOtpCode) setDevOtpHint(res.devOtpCode);
      if (res.previewUrl) setPreviewUrl(res.previewUrl);
      if (res.codeLength) setOtpLength(res.codeLength);
      setSecondsLeft(res.resendCooldownSeconds ?? 30);
      setFeedback({ tone: 'success', text: `Reset OTP re-sent to ${target}.` });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Unable to resend reset OTP.',
      });
    } finally {
      setResending(false);
    }
  };

  return (
    <ScreenContainer
      scrollable
      keyboardAvoiding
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
              name={isPhoneTarget ? 'chatbubble-ellipses-outline' : 'mail-unread-outline'}
              size={isShortScreen || isVeryCompact ? 42 : 52}
              color={COLORS.brandDarkGoldText}
            />
          </View>

          <Text style={styles.heading}>Reset Code Sent</Text>
          <Text style={styles.description}>
            {`We sent a ${otpLength}-digit password reset code to ${target}. Enter the code and your new password below.`}
          </Text>
          {__DEV__ && devOtpHint ? (
            <Text style={styles.resentText}>{`Dev Reset OTP: ${devOtpHint}`}</Text>
          ) : null}
          {previewUrl ? (
            <Pressable
              onPress={() => void Linking.openURL(previewUrl)}
              style={styles.previewLinkBox}
            >
              <Text style={styles.previewLinkText}>Open Ethereal Test Email →</Text>
            </Pressable>
          ) : null}

          <View style={{ width: '100%', gap: SPACING.sm, marginTop: SPACING.md }}>
            <TextField
              value={otpCode}
              onChangeText={(text) => setOtpCode(text.replace(/\D/g, ''))}
              placeholder={`${otpLength}-digit OTP code`}
              leftIconName="key-outline"
              keyboardType="number-pad"
              maxLength={isPhoneTarget ? 8 : 4}
            />
            <TextField
              value={newPassword}
              onChangeText={setNewPassword}
              placeholder="New password (min 6 chars)"
              leftIconName="lock-closed-outline"
              autoCapitalize="none"
              isPassword
            />
            <TextField
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              placeholder="Confirm new password"
              leftIconName="lock-closed-outline"
              autoCapitalize="none"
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
            disabled={secondsLeft > 0 || resending || submitting}
            hitSlop={8}
            style={styles.secondaryAction}
          >
            <Text style={styles.secondaryText}>
              {resending
                ? 'Sending...'
                : secondsLeft > 0
                  ? `Resend code in ${secondsLeft}s`
                  : "Didn't receive the code? Send again"}
            </Text>
          </Pressable>

          {feedback ? (
            <Text
              style={[
                styles.resentText,
                feedback.tone === 'error' && { color: COLORS.dangerRed },
              ]}
            >
              {feedback.text}
            </Text>
          ) : null}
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
  previewLinkBox: {
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#F59E0B',
  },
  previewLinkText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12,
    color: '#92400E',
  },
});
