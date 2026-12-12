import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';

import { useAppState } from '@/hooks/AppStateContext';
import type { AuthStackParamList } from '@/types';
import { VerificationCodeView } from './VerificationCodeView';

type Props = NativeStackScreenProps<AuthStackParamList, 'EmailVerification'>;

/**
 * Email OTP verification screen matching Figma `c-mail verification` (`119:329`).
 */
export function EmailVerificationScreen({ navigation, route }: Props) {
  const { email, fullName, phone } = route.params;
  const { completeCustomerSignUp } = useAppState();

  return (
    <VerificationCodeView
      title="Verify Email"
      subtitle={`Enter the 4-digit code sent to ${email || 'your email address'}`}
      onBackPress={() => navigation.goBack()}
      onVerified={() => {
        void completeCustomerSignUp({ email, fullName, phone });
      }}
    />
  );
}
