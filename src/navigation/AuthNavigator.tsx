import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React from 'react';

import {
  EmailVerificationScreen,
  LoginScreen,
  MobileVerificationScreen,
  ResetLinkSentScreen,
  ResetPasswordScreen,
  SignUpScreen,
  VerificationCompleteScreen,
  WelcomeScreen,
} from '@/screens/auth';
import type { AuthStackParamList } from '@/types';

const AuthStack = createNativeStackNavigator<AuthStackParamList>();

export function AuthNavigator() {
  return (
    <AuthStack.Navigator
      initialRouteName="Welcome"
      screenOptions={{ headerShown: false, animation: 'slide_from_right' }}
    >
      <AuthStack.Screen name="Welcome" component={WelcomeScreen} />
      <AuthStack.Screen name="Login" component={LoginScreen} />
      <AuthStack.Screen name="SignUp" component={SignUpScreen} />
      <AuthStack.Screen
        name="MobileVerification"
        component={MobileVerificationScreen}
      />
      <AuthStack.Screen
        name="EmailVerification"
        component={EmailVerificationScreen}
      />
      <AuthStack.Screen
        name="VerificationComplete"
        component={VerificationCompleteScreen}
      />
      <AuthStack.Screen name="ResetPassword" component={ResetPasswordScreen} />
      <AuthStack.Screen name="ResetLinkSent" component={ResetLinkSentScreen} />
    </AuthStack.Navigator>
  );
}
