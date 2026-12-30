import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { OtpInput, PrimaryButton } from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import {
  riderSignupOtpService,
  type RiderSignupOtpChannel,
} from '@/services/backendContract';
import { validateOtp } from '@/utils/validation';
import type { ChannelOtpDraft } from './RiderSignupContext';

interface RiderOtpVerificationCardProps {
  channel: RiderSignupOtpChannel;
  destination: string;
  displayDestination: string;
  isDestinationValid: boolean;
  onValidateDestination: () => boolean;
  state: ChannelOtpDraft;
  onChangeState: (patch: Partial<ChannelOtpDraft>) => void;
  stepError?: string | null;
}

function getRemainingSeconds(
  cooldownUntilMs: number | null,
  nowMs: number
): number {
  if (!cooldownUntilMs) return 0;
  return Math.max(0, Math.ceil((cooldownUntilMs - nowMs) / 1000));
}

/**
 * Channel-independent OTP request, 30s resend countdown, and backend verification section
 * used inside Rider Signup Step 1 for mobile number and email address verification.
 */
export function RiderOtpVerificationCard({
  channel,
  destination,
  displayDestination,
  isDestinationValid,
  onValidateDestination,
  state,
  onChangeState,
  stepError,
}: RiderOtpVerificationCardProps) {
  const [isSending, setIsSending] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [feedback, setFeedback] = useState<{
    tone: 'success' | 'error';
    text: string;
    previewUrl?: string;
  } | null>(null);
  const [otpInputError, setOtpInputError] = useState<string | null>(null);

  const sendingRef = useRef(false);
  const verifyingRef = useRef(false);

  const channelTitle = channel === 'phone' ? 'Phone' : 'Email';
  const secondsLeft = getRemainingSeconds(state.cooldownUntilMs, nowMs);
  const visibleFeedback = state.otpRequested || state.verified ? feedback : null;
  const visibleOtpError =
    state.otpRequested && !state.verified ? otpInputError : null;
  const showSeparateFeedbackBox =
    Boolean(visibleFeedback) &&
    !(
      visibleFeedback?.tone === 'error' &&
      visibleFeedback.text === visibleOtpError
    );

  useEffect(() => {
    if (!state.cooldownUntilMs) {
      return;
    }

    const interval = setInterval(() => {
      const tick = Date.now();
      setNowMs(tick);
      if (state.cooldownUntilMs && tick >= state.cooldownUntilMs) {
        clearInterval(interval);
      }
    }, 500);

    return () => clearInterval(interval);
  }, [state.cooldownUntilMs]);

  const handleRequestOtp = async () => {
    if (sendingRef.current || verifyingRef.current || state.verified) {
      return;
    }
    if (!onValidateDestination() || !isDestinationValid) {
      return;
    }

    sendingRef.current = true;
    setIsSending(true);
    setFeedback(null);
    setOtpInputError(null);

    try {
      const result = await riderSignupOtpService.sendOtp({
        channel,
        destination,
      });
      const now = Date.now();
      setNowMs(now);

      if (result.sent) {
        const cooldownSecs = result.resendCooldownSeconds ?? 30;
        onChangeState({
          otpRequested: true,
          deliveryConfirmed: true,
          otpCode: '',
          verificationToken: result.verificationToken,
          cooldownUntilMs: now + cooldownSecs * 1000,
          otpLength: result.otpLength ?? 4,
        });
        setFeedback({
          tone: 'success',
          text:
            __DEV__ && result.devOtpCode
              ? `${result.message} (Dev OTP: ${result.devOtpCode})`
              : result.message,
          ...(result.previewUrl ? { previewUrl: result.previewUrl } : {}),
        });
        return;
      }

      const rateLimitCooldown =
        result.status === 'rate_limited' && result.resendCooldownSeconds
          ? now + result.resendCooldownSeconds * 1000
          : null;

      onChangeState({
        otpRequested: result.status !== 'duplicate',
        deliveryConfirmed: false,
        cooldownUntilMs: rateLimitCooldown,
      });
      setFeedback({
        tone: 'error',
        text: result.message,
      });
    } finally {
      sendingRef.current = false;
      setIsSending(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (verifyingRef.current || sendingRef.current || state.verified) {
      return;
    }

    const otpDigits = state.otpLength ?? 4;
    const formatError = validateOtp(state.otpCode, otpDigits);
    if (formatError) {
      setOtpInputError(formatError);
      return;
    }

    verifyingRef.current = true;
    setIsVerifying(true);
    setOtpInputError(null);
    setFeedback(null);

    try {
      const result = await riderSignupOtpService.verifyOtp({
        channel,
        destination,
        otp: state.otpCode,
        verificationToken: state.verificationToken,
      });

      if (result.verified) {
        onChangeState({
          verified: true,
          verifiedTarget: destination,
          otpRequested: false,
          deliveryConfirmed: true,
          cooldownUntilMs: null,
        });
        setFeedback({
          tone: 'success',
          text: result.message,
        });
        return;
      }

      setOtpInputError(result.message);
      setFeedback({
        tone: 'error',
        text: result.message,
      });
    } finally {
      verifyingRef.current = false;
      setIsVerifying(false);
    }
  };

  return (
    <View style={styles.container}>
      {/* Status + Send OTP Row */}
      <View style={styles.actionRow}>
        <View
          style={[
            styles.statusBadge,
            state.verified ? styles.statusBadgeVerified : styles.statusBadgePending,
          ]}
          testID={`rider-${channel}-verification-status`}
        >
          <Ionicons
            name={state.verified ? 'checkmark-circle' : 'time-outline'}
            size={14}
            color={state.verified ? COLORS.successGreen : COLORS.brandGoldText}
          />
          <Text
            style={[
              styles.statusBadgeText,
              state.verified
                ? styles.statusBadgeTextVerified
                : styles.statusBadgeTextPending,
            ]}
          >
            {state.verified ? `${channelTitle} Verified` : `${channelTitle} Pending`}
          </Text>
        </View>

        {!state.verified ? (
          <Pressable
            onPress={() => void handleRequestOtp()}
            disabled={isSending || isVerifying || (state.otpRequested && secondsLeft > 0)}
            accessibilityRole="button"
            accessibilityLabel={`Send ${channelTitle} OTP`}
            testID={`rider-${channel}-send-otp-btn`}
            style={({ pressed }) => [
              styles.sendOtpBtn,
              (isSending || isVerifying || (state.otpRequested && secondsLeft > 0)) &&
                styles.sendOtpBtnDisabled,
              pressed && styles.pressed,
            ]}
          >
            {isSending ? (
              <ActivityIndicator size="small" color={COLORS.brandDarkOnYellow} />
            ) : (
              <Ionicons
                name="paper-plane-outline"
                size={13}
                color={COLORS.brandDarkOnYellow}
              />
            )}
            <Text style={styles.sendOtpBtnText}>
              {isSending
                ? 'Sending...'
                : state.otpRequested
                  ? 'OTP Requested'
                  : 'Send OTP'}
            </Text>
          </Pressable>
        ) : (
          <Text style={styles.verifiedHint} numberOfLines={1}>
            Edit above to change
          </Text>
        )}
      </View>

      {/* Inline Step Requirement Error when Next pressed before verifying */}
      {stepError && !state.verified ? (
        <View style={styles.feedbackErrorBox}>
          <Ionicons name="alert-circle-outline" size={15} color={COLORS.dangerRed} />
          <Text style={styles.feedbackErrorText}>{stepError}</Text>
        </View>
      ) : null}

      {/* Success feedback after verification even when OTP box collapses */}
      {state.verified && visibleFeedback?.tone === 'success' ? (
        <View style={styles.feedbackSuccessBox}>
          <Ionicons name="checkmark-circle-outline" size={15} color={COLORS.successGreen} />
          <Text style={styles.feedbackSuccessText}>{visibleFeedback.text}</Text>
        </View>
      ) : null}

      {/* OTP Entry Section shown after requesting OTP */}
      {state.otpRequested && !state.verified ? (
        <View style={styles.otpPanel} testID={`rider-${channel}-otp-panel`}>
          <View style={styles.otpPanelHeader}>
            <Text style={styles.otpPanelTitle}>
              {`Verify ${channelTitle} OTP`}
            </Text>
            <Text style={styles.otpPanelSub}>
              {state.deliveryConfirmed
                ? `Enter the ${state.otpLength ?? 4}-digit code sent to ${displayDestination}`
                : `Enter the ${state.otpLength ?? 4}-digit verification code for ${displayDestination}`}
            </Text>
          </View>

          <OtpInput
            value={state.otpCode}
            onChangeText={(nextCode) => {
              onChangeState({ otpCode: nextCode });
              if (otpInputError) setOtpInputError(null);
            }}
            length={state.otpLength ?? 4}
            error={visibleOtpError}
          />

          {showSeparateFeedbackBox && visibleFeedback ? (
            <View
              style={
                visibleFeedback.tone === 'success'
                  ? styles.feedbackSuccessBox
                  : styles.feedbackErrorBox
              }
            >
              <Ionicons
                name={
                  visibleFeedback.tone === 'success'
                    ? 'checkmark-circle-outline'
                    : 'alert-circle-outline'
                }
                size={15}
                color={
                  visibleFeedback.tone === 'success'
                    ? COLORS.successGreen
                    : COLORS.dangerRed
                }
              />
              <Text
                style={
                  visibleFeedback.tone === 'success'
                    ? styles.feedbackSuccessText
                    : styles.feedbackErrorText
                }
              >
                {visibleFeedback.text}
              </Text>
              {visibleFeedback.previewUrl ? (
                <Pressable
                  onPress={() => void Linking.openURL(visibleFeedback.previewUrl!)}
                  hitSlop={6}
                >
                  <Text style={styles.previewLinkText}>Open Email →</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          <View style={styles.otpFooterActions}>
            <PrimaryButton
              label={isVerifying ? 'Verifying...' : 'Verify OTP'}
              onPress={() => void handleVerifyOtp()}
              loading={isVerifying}
              disabled={isSending || isVerifying}
              style={styles.verifyBtn}
              textStyle={styles.verifyBtnText}
            />

            <Pressable
              onPress={() => void handleRequestOtp()}
              disabled={isSending || isVerifying || secondsLeft > 0}
              accessibilityRole="button"
              accessibilityLabel={`Resend ${channelTitle} OTP`}
              testID={`rider-${channel}-resend-otp-btn`}
              style={({ pressed }) => [
                styles.resendBtn,
                (isSending || isVerifying || secondsLeft > 0) &&
                  styles.resendBtnDisabled,
                pressed && styles.pressed,
              ]}
            >
              <Text
                style={[
                  styles.resendBtnText,
                  (secondsLeft > 0 || isSending) && styles.resendBtnTextMuted,
                ]}
              >
                {isSending
                  ? 'Sending...'
                  : secondsLeft > 0
                    ? `Resend OTP in ${secondsLeft}s`
                    : 'Resend OTP'}
              </Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 8,
    gap: 8,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  statusBadgeVerified: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  statusBadgePending: {
    backgroundColor: COLORS.creamTag,
    borderColor: '#FDE68A',
  },
  statusBadgeText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 11.5,
  },
  statusBadgeTextVerified: {
    color: COLORS.successGreen,
  },
  statusBadgeTextPending: {
    color: COLORS.brandGoldText,
  },
  sendOtpBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.brandYellow,
    borderRadius: RADII.pill,
    paddingHorizontal: 14,
    minHeight: 34,
  },
  sendOtpBtnDisabled: {
    opacity: 0.65,
  },
  sendOtpBtnText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12,
    color: COLORS.brandDarkOnYellow,
  },
  verifiedHint: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11,
    color: COLORS.textMuted,
  },
  otpPanel: {
    backgroundColor: '#FFFDF7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  otpPanelHeader: {
    gap: 2,
  },
  otpPanelTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13.5,
    color: COLORS.textPrimary,
  },
  otpPanelSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.textMuted,
  },
  feedbackSuccessBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: RADII.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  feedbackSuccessText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 11.5,
    lineHeight: 16,
    color: COLORS.successGreen,
  },
  feedbackErrorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: RADII.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  feedbackErrorText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 11.5,
    lineHeight: 16,
    color: COLORS.dangerRed,
  },
  otpFooterActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    marginTop: 2,
  },
  verifyBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: RADII.sm,
  },
  verifyBtnText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13,
  },
  resendBtn: {
    paddingHorizontal: 10,
    minHeight: 42,
    justifyContent: 'center',
    alignItems: 'center',
  },
  resendBtnDisabled: {
    opacity: 0.7,
  },
  resendBtnText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12,
    color: COLORS.brandGoldText,
  },
  resendBtnTextMuted: {
    color: COLORS.textMuted,
  },
  pressed: {
    opacity: 0.82,
  },
  previewLinkText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 11.5,
    color: '#92400E',
  },
});
