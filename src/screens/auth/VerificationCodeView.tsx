import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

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
  otpLength?: 4 | 6;
  devOtpHint?: string;
  notice?: string;
  onBackPress: () => void;
  onVerified: (code: string) => void | Promise<void>;
  onResend?: () => void | Promise<void>;
}

/**
 * Shared 4-digit/6-digit verification code screen matching Figma `c-mobile verification` and `c-mail verification`.
 */
export function VerificationCodeView({
  title,
  subtitle,
  otpLength = 4,
  devOtpHint,
  notice,
  onBackPress,
  onVerified,
  onResend,
}: VerificationCodeViewProps) {
  const { horizontalPadding, authMaxWidth, isVeryCompact } = useResponsiveLayout();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(30);
  const [resentMessage, setResentMessage] = useState<string | null>(null);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [secondsLeft]);

  const handleVerify = async () => {
    if (submitting) return;
    const validationError = validateOtp(code, otpLength);
    if (validationError) {
      setError(validationError);
      return;
    }
    setError(null);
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
    if (secondsLeft > 0 || submitting) return;
    setError(null);
    try {
      if (onResend) {
        await onResend();
      }
      setSecondsLeft(30);
      setResentMessage(`A new ${otpLength}-digit verification code has been requested.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to resend verification code.'
      );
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
              disabled={secondsLeft > 0}
              hitSlop={8}
            >
              <Text
                style={[
                  styles.resendLink,
                  secondsLeft > 0 && styles.resendDisabled,
                ]}
              >
                {secondsLeft > 0 ? `Resend in ${secondsLeft}s` : 'Resend Code'}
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
            disabled={submitting}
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
