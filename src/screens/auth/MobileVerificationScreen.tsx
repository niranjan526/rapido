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

/**
 * Mobile OTP verification screen matching Figma `c-mobile verification` (`119:299`).
 */
export function MobileVerificationScreen({ navigation, route }: Props) {
  const {
    phone,
    fullName,
    nextRoute,
    scope = 'customer',
    purpose = 'signup',
    devOtpHint: initialHint,
    otpLength: initialOtpLength,
    resendCooldownSeconds = 30,
    rememberMe,
  } = route.params;
  const { completeCustomerSignUp, pendingCustomerSignUp, resendAuthOtp, verifyAuthOtp } =
    useAppState();
  const [devOtpHint, setDevOtpHint] = useState<string | undefined>(
    initialHint ?? pendingCustomerSignUp?.devSmsOtp
  );
  const [otpLength, setOtpLength] = useState<number>(initialOtpLength ?? 4);

  return (
    <VerificationCodeView
      title="Verify Phone"
      subtitle={`Enter the ${otpLength}-digit SMS code sent to ${maskPhone(phone)}`}
      otpLength={otpLength}
      initialCooldownSeconds={resendCooldownSeconds}
      devOtpHint={devOtpHint}
      onBackPress={() => navigation.goBack()}
      onResend={async () => {
        const res = await resendAuthOtp({
          scope,
          target: phone,
          channel: 'sms',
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
          target: phone,
          code,
          channel: 'sms',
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
        await completeCustomerSignUp({ fullName, phone });
      }}
    />
  );
}
