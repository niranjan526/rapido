import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  AppHeader,
  PrimaryButton,
  ScreenContainer,
  TextField,
} from '@/components';
import { COLORS, FONT_FAMILIES, SPACING } from '@/constants/theme';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import type { AuthStackParamList } from '@/types';
import { validatePhoneOrEmail } from '@/utils/validation';
import { AuthBrandLockup } from './AuthBrandLockup';

type Props = NativeStackScreenProps<AuthStackParamList, 'ResetPassword'>;

/**
 * Forgot password screen matching Figma `customer reset` (`71:226`).
 */
export function ResetPasswordScreen({ navigation }: Props) {
  const { authMaxWidth, horizontalPadding, isShortScreen } =
    useResponsiveLayout();
  const [target, setTarget] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = () => {
    const validationError = validatePhoneOrEmail(target);
    if (validationError) {
      setError(validationError);
      return;
    }
    setError(null);
    navigation.navigate('ResetLinkSent', { target: target.trim() });
  };

  return (
    <ScreenContainer
      scrollable
      keyboardAvoiding
      maxWidth={authMaxWidth}
      backgroundColor={COLORS.white}
    >
      <AppHeader
        variant="back"
        title=""
        backgroundColor={COLORS.white}
        onBackPress={() => navigation.goBack()}
      />

      <View
        style={[
          styles.container,
          { paddingHorizontal: horizontalPadding },
        ]}
      >
        <AuthBrandLockup centered variant="compact" />

        <View
          style={[
            styles.headerBlock,
            isShortScreen && styles.headerBlockCompact,
          ]}
        >
          <Text style={styles.heading}>Forgot Password</Text>
          <Text style={styles.description}>
            {
              "Enter your email address or phone number and we'll send you a link to reset your password."
            }
          </Text>
        </View>

        <View style={styles.formBlock}>
          <TextField
            value={target}
            onChangeText={(text) => {
              setTarget(text);
              if (error) setError(null);
            }}
            placeholder="Email or Phone Number"
            leftIconName="mail-outline"
            keyboardType="email-address"
            autoCapitalize="none"
            error={error}
          />

          <PrimaryButton
            label="Send Reset Link"
            onPress={handleSubmit}
            style={styles.submitButton}
            textStyle={styles.submitButtonText}
          />
        </View>

        <Pressable
          onPress={() => navigation.navigate('Login')}
          hitSlop={8}
          style={styles.backLoginWrap}
        >
          <Text style={styles.backLoginText}>Back to Login</Text>
        </Pressable>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.xl,
    paddingBottom: SPACING.xxxl,
  },
  headerBlock: {
    marginTop: 48,
    gap: SPACING.sm,
  },
  headerBlockCompact: {
    marginTop: SPACING.xxl,
  },
  heading: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 24,
    lineHeight: 32,
    color: COLORS.textPrimary,
  },
  description: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 15,
    lineHeight: 23,
    color: COLORS.textMuted,
  },
  formBlock: {
    marginTop: SPACING.xxl,
    gap: SPACING.xl,
  },
  submitButton: {
    minHeight: 54,
    borderRadius: 14,
  },
  submitButtonText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
  backLoginWrap: {
    marginTop: SPACING.xxl,
    alignItems: 'center',
  },
  backLoginText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
});
