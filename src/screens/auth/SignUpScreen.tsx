import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  AppHeader,
  FigmaIcon,
  PrimaryButton,
  ScreenContainer,
  TextField,
} from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { SHADOWS } from '@/styles/shadows';
import type { AuthStackParamList } from '@/types';
import {
  validateEmail,
  validateFullName,
  validatePassword,
  validatePhone,
} from '@/utils/validation';

type Props = NativeStackScreenProps<AuthStackParamList, 'SignUp'>;

interface FormErrors {
  fullName?: string | null;
  email?: string | null;
  phone?: string | null;
  password?: string | null;
  confirmPassword?: string | null;
  terms?: string | null;
  notice?: string | null;
}

/**
 * Customer sign-up screen matching Figma `signup customer` (`96:268`).
 */
export function SignUpScreen({ navigation }: Props) {
  const { isVeryCompact, isShortScreen, horizontalPadding, authMaxWidth } =
    useResponsiveLayout();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [agreedTerms, setAgreedTerms] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});

  const handleSignUp = () => {
    const nextErrors: FormErrors = {
      fullName: validateFullName(fullName),
      email: validateEmail(email),
      phone: validatePhone(phone),
      password: validatePassword(password),
      confirmPassword:
        confirmPassword !== password
          ? 'Passwords do not match.'
          : validatePassword(confirmPassword),
      terms: agreedTerms ? null : 'Please agree to the Terms & Conditions.',
    };

    const hasError = Object.values(nextErrors).some(Boolean);
    if (hasError) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    navigation.navigate('MobileVerification', {
      phone: phone.trim(),
      email: email.trim(),
      nextRoute: 'EmailVerification',
    });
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
        <View
          style={[
            styles.headerBlock,
            isShortScreen && styles.headerBlockCompact,
          ]}
        >
          <Text
            style={[
              styles.brandTitle,
              isVeryCompact && styles.brandTitleCompact,
            ]}
          >
            Ultra Rapido
          </Text>
          <Text style={styles.subtitle}>Create an account to get started.</Text>
        </View>

        <View style={styles.formStack}>
          <TextField
            value={fullName}
            onChangeText={(text) => {
              setFullName(text);
              if (errors.fullName) setErrors((p) => ({ ...p, fullName: null }));
            }}
            placeholder="Full Name"
            error={errors.fullName}
          />
          <TextField
            value={email}
            onChangeText={(text) => {
              setEmail(text);
              if (errors.email) setErrors((p) => ({ ...p, email: null }));
            }}
            placeholder="Email Address"
            keyboardType="email-address"
            autoCapitalize="none"
            error={errors.email}
          />
          <TextField
            value={phone}
            onChangeText={(text) => {
              setPhone(text);
              if (errors.phone) setErrors((p) => ({ ...p, phone: null }));
            }}
            placeholder="Phone Number"
            keyboardType="phone-pad"
            error={errors.phone}
          />
          <TextField
            value={password}
            onChangeText={(text) => {
              setPassword(text);
              if (errors.password) setErrors((p) => ({ ...p, password: null }));
            }}
            placeholder="Password"
            isPassword
            error={errors.password}
          />
          <TextField
            value={confirmPassword}
            onChangeText={(text) => {
              setConfirmPassword(text);
              if (errors.confirmPassword) {
                setErrors((p) => ({ ...p, confirmPassword: null }));
              }
            }}
            placeholder="Confirm Password"
            isPassword
            error={errors.confirmPassword}
          />

          <View>
            <Pressable
              onPress={() => {
                setAgreedTerms((prev) => !prev);
                if (errors.terms) setErrors((p) => ({ ...p, terms: null }));
              }}
              style={styles.termsRow}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: agreedTerms }}
            >
              <View style={[styles.checkbox, agreedTerms && styles.checkboxChecked]}>
                {agreedTerms ? (
                  <Ionicons name="checkmark" size={14} color={COLORS.brandDarkOnYellow} />
                ) : null}
              </View>
              <Text style={styles.termsText}>
                {'I agree to the '}
                <Text style={styles.termsLink}>{'Terms & Conditions'}</Text>
              </Text>
            </Pressable>
            {errors.terms ? <Text style={styles.errorText}>{errors.terms}</Text> : null}
          </View>
        </View>

        <PrimaryButton
          label="Sign Up"
          variant="pill"
          onPress={handleSignUp}
          style={styles.signUpButton}
          textStyle={styles.signUpButtonText}
        />

        {errors.notice ? (
          <Text style={styles.noticeText}>{errors.notice}</Text>
        ) : null}

        <View style={styles.socialSection}>
          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>OR SIGN UP WITH</Text>
            <View style={styles.dividerLine} />
          </View>

          <View style={styles.socialRow}>
            <Pressable
              onPress={() =>
                setErrors((p) => ({
                  ...p,
                  notice:
                    'Google sign-up will be connected once backend OAuth is configured in Stage 6.',
                }))
              }
              style={({ pressed }) => [styles.socialGoogle, pressed && styles.pressed]}
            >
              <FigmaIcon name="auth-google" width={20} height={20} />
              <Text style={styles.socialGoogleText}>Google</Text>
            </Pressable>
            <Pressable
              onPress={() =>
                setErrors((p) => ({
                  ...p,
                  notice:
                    'Apple sign-up will be connected once backend OAuth is configured in Stage 6.',
                }))
              }
              style={({ pressed }) => [styles.socialApple, pressed && styles.pressed]}
            >
              <FigmaIcon name="auth-apple" width={20} height={20} />
              <Text style={styles.socialAppleText}>Apple</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.footerRow}>
          <Text style={styles.footerText}>{'Already have an account? '}</Text>
          <Pressable onPress={() => navigation.navigate('Login')} hitSlop={8}>
            <Text style={styles.footerLink}>Login</Text>
          </Pressable>
        </View>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.xxl,
  },
  headerBlock: {
    paddingTop: SPACING.md,
    paddingBottom: SPACING.xxl,
    gap: 4,
  },
  headerBlockCompact: {
    paddingTop: SPACING.xs,
    paddingBottom: SPACING.lg,
  },
  brandTitle: {
    fontFamily: FONT_FAMILIES.poppinsExtraBold,
    fontSize: 32,
    lineHeight: 38,
    letterSpacing: -0.64,
    color: COLORS.textSlate,
  },
  brandTitleCompact: {
    fontSize: 26,
    lineHeight: 32,
  },
  subtitle: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 16,
    lineHeight: 24,
    color: '#4B5563',
  },
  formStack: {
    gap: SPACING.lg,
  },
  termsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingTop: SPACING.xs,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: RADII.xs,
    borderWidth: 2,
    borderColor: COLORS.borderInput,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: COLORS.brandYellow,
    borderColor: COLORS.brandYellow,
  },
  termsText: {
    flex: 1,
    flexShrink: 1,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    lineHeight: 20,
    color: '#4B5563',
  },
  termsLink: {
    color: COLORS.brandYellow,
    fontFamily: FONT_FAMILIES.poppinsMedium,
  },
  errorText: {
    marginTop: 4,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: COLORS.dangerRed,
  },
  signUpButton: {
    marginTop: SPACING.xxl,
    minHeight: 48,
  },
  signUpButtonText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 14,
    color: COLORS.brandDarkGoldText,
  },
  noticeText: {
    marginTop: SPACING.sm,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: COLORS.brandGoldText,
    textAlign: 'center',
  },
  socialSection: {
    marginTop: SPACING.xxl,
    gap: SPACING.lg,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#E5E7EB',
  },
  dividerText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 12,
    letterSpacing: 0.6,
    color: COLORS.textPlaceholder,
  },
  socialRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.md,
  },
  socialGoogle: {
    flex: 1,
    height: 48,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderInput,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    ...SHADOWS.cardSoft,
  },
  socialGoogleText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 14,
    color: COLORS.textSlate,
  },
  socialApple: {
    flex: 1,
    height: 48,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.black,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    ...SHADOWS.cardSoft,
  },
  socialAppleText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 14,
    color: COLORS.white,
  },
  footerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: SPACING.xxl,
  },
  footerText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 15,
    color: '#4B5563',
  },
  footerLink: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 15,
    color: COLORS.brandYellow,
  },
  pressed: {
    opacity: 0.8,
  },
});
