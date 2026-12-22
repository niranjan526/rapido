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
 * Mobile OTP verification screen matching Figma `c-mobile verification` (`119:299`).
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
    otpLength: initialOtpLength,
    resendCooldownSeconds = 30,
    rememberMe,
  } = route.params;
  const target = targetParam ?? phone ?? '';
  const isEmailOtp = channel === 'email';
  const { completeCustomerSignUp, pendingCustomerSignUp, resendAuthOtp, verifyAuthOtp } =
    useAppState();
  const [devOtpHint, setDevOtpHint] = useState<string | undefined>(
    initialHint ?? pendingCustomerSignUp?.devSmsOtp
  );
  const [otpLength, setOtpLength] = useState<number>(initialOtpLength ?? 4);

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
      onBackPress={() => navigation.goBack()}
      onResend={async () => {
        const res = await resendAuthOtp({
          scope,
          target,
          channel,
          purpose,
        });
        if (res.devOtpCode) {
          setDevOtpHint(res.devOtpCode);
        }
        if (res.codeLength) {
          setOtpLength(res.codeLength);
        }
        return {
          otpLength: res.codeLength,
          resendCooldownSeconds: res.resendCooldownSeconds,
        };
      }}
      onVerified={async (code) => {
        await verifyAuthOtp({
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
        if (scope === 'customer') {
          // verifyAuthOtp already sets authenticated session when backend returns tokens;
          // completeCustomerSignUp is a safe no-op fallback only if no tokens were returned.
          return;
        }
        await completeCustomerSignUp({ fullName, phone: phone ?? target });
      }}
    />
  );
}
