import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';

import { useAppState } from '@/hooks/AppStateContext';
import type { AuthStackParamList } from '@/types';
import { VerificationCodeView } from './VerificationCodeView';

type Props = NativeStackScreenProps<AuthStackParamList, 'EmailVerification'>;

/**
 * Email OTP verification screen matching Figma `c-mail verification` (`119:329`).
 */
export function EmailVerificationScreen({ navigation, route }: Props) {
  const {
    email,
    fullName,
    phone,
    scope = 'customer',
    purpose = 'signup',
    devOtpHint: initialHint,
    nextRoute,
  } = route.params;
  const { completeCustomerSignUp, pendingCustomerSignUp, resendAuthOtp, verifyAuthOtp } =
    useAppState();
  const [devOtpHint, setDevOtpHint] = useState<string | undefined>(
    initialHint ?? (scope === 'customer' ? pendingCustomerSignUp?.devEmailOtp : undefined)
  );

  return (
    <VerificationCodeView
      title="Verify Email"
      subtitle={`Enter the 4-digit code sent to ${email || 'your email address'}`}
      devOtpHint={devOtpHint}
      onBackPress={() => navigation.goBack()}
      onResend={async () => {
        const res = await resendAuthOtp({
          scope,
          target: email,
          channel: 'email',
          purpose,
        });
        if (res.devOtpCode) {
          setDevOtpHint(res.devOtpCode);
        }
        return {
          otpLength: res.codeLength ?? res.otpLength,
          resendCooldownSeconds: res.resendCooldownSeconds,
        };
      }}
      onVerified={async (code) => {
        const result = await verifyAuthOtp({
          scope,
          target: email,
          code,
          channel: 'email',
          purpose,
        });

        if (nextRoute === 'Login') {
          navigation.navigate('Login', { role: scope });
          return;
        }
        if (scope === 'captain' || nextRoute === 'RiderDocumentUpload') {
          navigation.navigate('RiderDocumentUpload');
          return;
        }
        if (result.signupCompleted) {
          return;
        }
        await completeCustomerSignUp({ email, fullName, phone });
      }}
    />
  );
}
