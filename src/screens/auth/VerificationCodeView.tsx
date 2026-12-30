import React, { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import {
  AppHeader,
  OtpInput,
  PrimaryButton,
  ScreenContainer,
} from '@/components';
import { COLORS, FONT_FAMILIES, SPACING } from '@/constants/theme';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { validateOtp } from '@/utils/validation';

interface VerificationCodeViewProps {
  title: string;
  subtitle: string;
  otpLength?: number;
  initialCooldownSeconds?: number;
  devOtpHint?: string;
  previewUrl?: string;
  notice?: string;
  onBackPress: () => void;
  onVerified: (code: string) => void | Promise<void>;
  onResend?: () =>
    | void
    | { resendCooldownSeconds?: number; otpLength?: number }
    | Promise<void | { resendCooldownSeconds?: number; otpLength?: number }>;
}

/**
 * Shared verification code screen supporting 4-digit dev/Email OTPs and 6-digit Firebase/Twilio SMS OTPs.
 */
export function VerificationCodeView({
  title,
  subtitle,
  otpLength = 4,
  initialCooldownSeconds = 30,
  devOtpHint,
  previewUrl,
  notice,
  onBackPress,
  onVerified,
  onResend,
}: VerificationCodeViewProps) {
  const { horizontalPadding, authMaxWidth, isVeryCompact } = useResponsiveLayout();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(initialCooldownSeconds);
  const [resentMessage, setResentMessage] = useState<string | null>(null);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [secondsLeft]);

  const handleVerify = async () => {
    if (submitting || resending) return;
    const validationError = validateOtp(code, otpLength);
    if (validationError) {
      setError(validationError);
      return;
    }
    setError(null);
    setResentMessage(null);
    setSubmitting(true);
    try {
      await onVerified(code);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Verification failed. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (secondsLeft > 0 || submitting || resending) return;
    setError(null);
    setResending(true);
    try {
      let nextCooldown = 30;
      let nextLength = otpLength;
      if (onResend) {
        const res = await onResend();
        if (res?.resendCooldownSeconds && res.resendCooldownSeconds > 0) {
          nextCooldown = res.resendCooldownSeconds;
        }
        if (res?.otpLength && res.otpLength > 0) {
          nextLength = res.otpLength;
        }
      }
      setCode('');
      setSecondsLeft(nextCooldown);
      setResentMessage(`A new ${nextLength}-digit verification code has been sent.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to resend verification code.'
      );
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
      <AppHeader
        variant="back"
        title=""
        backgroundColor={COLORS.white}
        onBackPress={onBackPress}
      />

      <View
        style={[
          styles.container,
          { paddingHorizontal: horizontalPadding },
        ]}
      >
        <View style={styles.topSection}>
          <Text style={[styles.title, isVeryCompact && styles.titleCompact]}>
            {title}
          </Text>
          <Text style={styles.subtitle}>{subtitle}</Text>
          {notice ? <Text style={styles.resentInfo}>{notice}</Text> : null}
          {previewUrl ? (
            <Pressable
              onPress={() => void Linking.openURL(previewUrl)}
              style={styles.previewLinkBox}
            >
              <Text style={styles.previewLinkText}>Open Ethereal Test Email →</Text>
            </Pressable>
          ) : null}
          {__DEV__ && devOtpHint ? (
            <Text style={styles.resentInfo}>{`Dev OTP Code: ${devOtpHint}`}</Text>
          ) : null}

          <View style={styles.otpWrap}>
            <OtpInput
              value={code}
              onChangeText={(next) => {
                setCode(next);
                if (error) setError(null);
              }}
              length={otpLength}
              error={error}
            />
          </View>
        </View>

        <View style={styles.footerActions}>
          <View style={styles.resendBlock}>
            <Text style={styles.resendPrompt}>{"Didn't receive the code?"}</Text>
            <Pressable
              onPress={handleResend}
              disabled={secondsLeft > 0 || resending || submitting}
              hitSlop={8}
            >
              <Text
                style={[
                  styles.resendLink,
                  (secondsLeft > 0 || resending) && styles.resendDisabled,
                ]}
              >
                {resending
                  ? 'Sending...'
                  : secondsLeft > 0
                    ? `Resend in ${secondsLeft}s`
                    : 'Resend Code'}
              </Text>
            </Pressable>
            {resentMessage ? (
              <Text style={styles.resentInfo}>{resentMessage}</Text>
            ) : null}
          </View>

          <PrimaryButton
            label={submitting ? 'Verifying...' : 'Verify'}
            onPress={() => {
              void handleVerify();
            }}
            disabled={submitting || resending}
            style={styles.verifyButton}
            textStyle={styles.verifyButtonText}
          />
        </View>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: SPACING.xxl,
    paddingTop: SPACING.xl,
    paddingBottom: SPACING.xxxl,
    justifyContent: 'space-between',
  },
  topSection: {
    gap: SPACING.md,
  },
  title: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 28,
    lineHeight: 36,
    color: COLORS.textPrimary,
  },
  titleCompact: {
    fontSize: 24,
    lineHeight: 30,
  },
  subtitle: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 15,
    lineHeight: 22,
    color: COLORS.textMuted,
  },
  otpWrap: {
    marginTop: SPACING.xxl,
    paddingHorizontal: SPACING.sm,
  },
  footerActions: {
    gap: SPACING.xl,
  },
  resendBlock: {
    alignItems: 'center',
    gap: 4,
  },
  resendPrompt: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    color: COLORS.textMuted,
  },
  resendLink: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 14,
    color: COLORS.brandGoldText,
  },
  resendDisabled: {
    color: COLORS.textPlaceholder,
  },
  resentInfo: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: COLORS.successGreen,
    textAlign: 'center',
    marginTop: 4,
  },
  previewLinkBox: {
    alignSelf: 'center',
    marginTop: 6,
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
  verifyButton: {
    minHeight: 54,
    borderRadius: 14,
  },
  verifyButtonText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
});
