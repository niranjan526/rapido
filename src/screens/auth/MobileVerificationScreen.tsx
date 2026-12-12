import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';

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
  const { phone, email, fullName, nextRoute } = route.params;
  const { completeCustomerSignUp } = useAppState();

  return (
    <VerificationCodeView
      title="Verify Phone"
      subtitle={`Enter the 4-digit code sent to ${maskPhone(phone)}`}
      onBackPress={() => navigation.goBack()}
      onVerified={() => {
        if (nextRoute === 'EmailVerification') {
          navigation.navigate('EmailVerification', {
            email: email ?? 'your email address',
            fullName,
            phone,
          });
          return;
        }
        void completeCustomerSignUp({ fullName, email, phone });
      }}
    />
  );
}
