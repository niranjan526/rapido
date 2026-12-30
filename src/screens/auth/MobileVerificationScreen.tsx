import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';

import { useAppState } from '@/hooks/AppStateContext';
import type { AuthStackParamList } from '@/types';
import { VerificationCodeView } from './VerificationCodeView';

type Props = NativeStackScreenProps<AuthStackParamList, 'MobileVerification'>;

function maskPhone(phone: string): string {
  const trimmed = phone.trim();
  const codeMatch = trimmed.match(/^(\+\d{1,3})\s*(.*)$/);
  const dialCode = codeMatch ? codeMatch[1] : '+91';
  const digits = (codeMatch ? codeMatch[2] : trimmed).replace(/\D/g, '');
  if (digits.length < 4) return trimmed || '+91 ******7890';
  const tail = digits.slice(-4);
  return `${dialCode} ******${tail}`;
}

function maskEmail(email: string): string {
  const [name, domain] = email.split('@');
  if (!name || !domain) return email;
  return `${name.length > 2 ? `${name.slice(0, 2)}***` : `${name[0]}***`}@${domain}`;
}

/**
 * Shared Mobile SMS & Email OTP verification screen matching Figma
 * `c-mobile verification` (`119:299`) & `c-mail verification`.
 */
export function MobileVerificationScreen({ navigation, route }: Props) {
  const {
    phone,
    target: targetParam,
    channel = 'sms',
    fullName,
    nextRoute,
    scope = 'customer',
    purpose = 'signup',
    devOtpHint: initialHint,
    previewUrl: initialPreviewUrl,
    otpLength: initialOtpLength,
    notice: initialNotice,
    resendCooldownSeconds = 30,
    rememberMe,
  } = route.params;
  const isEmailOtp = channel === 'email';
  const target = targetParam ?? phone ?? '';
  const { completeCustomerSignUp, pendingCustomerSignUp, resendAuthOtp, verifyAuthOtp } =
    useAppState();
  const [devOtpHint, setDevOtpHint] = useState<string | undefined>(
    initialHint ?? (isEmailOtp ? undefined : pendingCustomerSignUp?.devSmsOtp)
  );
  const [previewUrl, setPreviewUrl] = useState<string | undefined>(
    initialPreviewUrl
  );
  const [otpLength, setOtpLength] = useState<number>(
    initialOtpLength ?? (!isEmailOtp ? pendingCustomerSignUp?.smsOtpLength : undefined) ?? 4
  );
  const [notice, setNotice] = useState<string | undefined>(
    initialNotice ?? (!isEmailOtp ? pendingCustomerSignUp?.smsNotice : undefined)
  );

  return (
    <VerificationCodeView
      title={isEmailOtp ? 'Verify Email' : 'Verify Phone'}
      subtitle={
        isEmailOtp
          ? `Enter the ${otpLength}-digit email code sent to ${maskEmail(target)}`
          : `Enter the ${otpLength}-digit SMS code sent to ${maskPhone(target)}`
      }
      otpLength={otpLength}
      initialCooldownSeconds={resendCooldownSeconds}
      devOtpHint={devOtpHint}
      previewUrl={previewUrl}
      notice={notice}
      onBackPress={() => navigation.goBack()}
      onResend={async () => {
        const res = await resendAuthOtp({
          scope,
          target,
          channel,
          purpose,
        });
        const nextLen = res.codeLength ?? res.otpLength;
        if (nextLen) {
          setOtpLength(nextLen);
        }
        if (res.notice !== undefined) {
          setNotice(res.notice);
        }
        if (res.devOtpCode !== undefined) {
          setDevOtpHint(res.devOtpCode);
        } else if (nextLen === 6) {
          setDevOtpHint(undefined);
        }
        if (res.previewUrl !== undefined) {
          setPreviewUrl(res.previewUrl);
        }
        return {
          otpLength: nextLen,
          resendCooldownSeconds: res.resendCooldownSeconds,
        };
      }}
      onVerified={async (code) => {
        const result = await verifyAuthOtp({
          scope,
          target,
          code,
          channel,
          purpose,
          rememberMe,
        });

        if (nextRoute === 'RiderDocumentUpload') {
          navigation.navigate('RiderDocumentUpload');
          return;
        }
        if (nextRoute === 'Login') {
          navigation.navigate('Login', { role: scope });
          return;
        }
        if (purpose === 'login' || result.authenticated) {
          return;
        }
        if (scope === 'customer') {
          return;
        }
        await completeCustomerSignUp({ fullName, phone: phone ?? target });
      }}
    />
  );
}
