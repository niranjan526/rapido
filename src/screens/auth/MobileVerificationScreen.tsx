import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';

import type { AuthStackParamList } from '@/types';
import { VerificationCodeView } from './VerificationCodeView';

type Props = NativeStackScreenProps<AuthStackParamList, 'MobileVerification'>;

function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return phone || '+91 ******7890';
  const tail = digits.slice(-4);
  return `+91 ******${tail}`;
}

/**
 * Mobile OTP verification screen matching Figma `c-mobile verification` (`119:299`).
 */
export function MobileVerificationScreen({ navigation, route }: Props) {
  const { phone, email, nextRoute } = route.params;

  return (
    <VerificationCodeView
      title="Verify Phone"
      subtitle={`Enter the 4-digit code sent to ${maskPhone(phone)}`}
      onBackPress={() => navigation.goBack()}
      onVerified={() => {
        if (nextRoute === 'EmailVerification') {
          navigation.navigate('EmailVerification', {
            email: email ?? 'your email address',
          });
          return;
        }
        navigation.navigate('VerificationComplete', { mode: 'signup' });
      }}
    />
  );
}
