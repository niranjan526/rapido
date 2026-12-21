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
    email,
    fullName,
    nextRoute,
    scope = 'customer',
    purpose = 'signup',
    devOtpHint: initialHint,
    otpLength: initialOtpLength,
    notice: initialNotice,
    resendCooldownSeconds = 30,
    rememberMe,
  } = route.params;
  const { completeCustomerSignUp, pendingCustomerSignUp, resendAuthOtp, verifyAuthOtp } =
    useAppState();
  const [devOtpHint, setDevOtpHint] = useState<string | undefined>(
    initialHint ?? pendingCustomerSignUp?.devSmsOtp
  );
  const [otpLength, setOtpLength] = useState<number>(
    initialOtpLength ?? pendingCustomerSignUp?.smsOtpLength ?? 4
  );
  const [notice, setNotice] = useState<string | undefined>(
    initialNotice ?? pendingCustomerSignUp?.smsNotice
  );

  return (
    <VerificationCodeView
      title="Verify Phone"
      subtitle={`Enter the ${otpLength}-digit SMS code sent to ${maskPhone(phone)}`}
      otpLength={otpLength}
      initialCooldownSeconds={resendCooldownSeconds}
      devOtpHint={devOtpHint}
      notice={notice}
      onBackPress={() => navigation.goBack()}
      onResend={async () => {
        const res = await resendAuthOtp({
          scope,
          target: phone,
          channel: 'sms',
          purpose,
        });
        if (res.otpLength) {
          setOtpLength(res.otpLength);
        }
        if (res.notice !== undefined) {
          setNotice(res.notice);
        }
        if (res.devOtpCode !== undefined) {
          setDevOtpHint(res.devOtpCode);
        } else if (res.otpLength === 6) {
          setDevOtpHint(undefined);
        }
        if (res.codeLength ?? res.otpLength) {
          setOtpLength(res.codeLength ?? res.otpLength ?? 4);
        }
        return {
          otpLength: res.codeLength ?? res.otpLength,
          resendCooldownSeconds: res.resendCooldownSeconds,
        };
      }}
      onVerified={async (code) => {
        const result = await verifyAuthOtp({
          scope,
          target: phone,
          code,
          channel: 'sms',
          purpose,
          rememberMe,
        });

        if (nextRoute === 'EmailVerification' && !result.signupCompleted) {
          navigation.navigate('EmailVerification', {
            email: email ?? 'your email address',
            fullName,
            phone,
            scope,
            purpose,
            devOtpHint: pendingCustomerSignUp?.devEmailOtp,
            nextRoute: scope === 'captain' ? 'RiderDocumentUpload' : 'MainTabs',
          });
          return;
        }
        if (nextRoute === 'RiderDocumentUpload') {
          navigation.navigate('RiderDocumentUpload');
          return;
        }
        if (nextRoute === 'Login') {
          navigation.navigate('Login', { role: scope });
          return;
        }
        if (scope === 'customer' && result.signupCompleted) {
          return;
        }
        await completeCustomerSignUp({ email, fullName, phone });
      }}
    />
  );
}
