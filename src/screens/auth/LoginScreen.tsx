import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  PrimaryButton,
  ScreenContainer,
  SegmentedToggle,
  TextField,
} from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import { useOAuthAuth } from '@/hooks/useOAuthAuth';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { ApiRequestError } from '@/services/authApi';
import { SHADOWS } from '@/styles/shadows';
import type { AuthStackParamList } from '@/types';
import {
  validatePassword,
  validatePhoneOrEmail,
} from '@/utils/validation';
import { AuthBrandLockup, GoogleIcon } from './AuthBrandLockup';

type Props = NativeStackScreenProps<AuthStackParamList, 'Login'>;
type RoleMode = 'customer' | 'captain';

const ROLE_OPTIONS = [
  { key: 'customer', label: 'Customer' },
  { key: 'captain', label: 'Rider Captain' },
] as const;

/**
 * Customer & Captain login screen matching Figma `layout0.1` (`90:68`) & `layout0.2` (`91:133`).
 * Supports Password login, Google OAuth, and iOS Apple Sign-In.
 */
export function LoginScreen({ navigation, route }: Props) {
  const { isVeryCompact, isShortScreen, horizontalPadding, authMaxWidth } =
    useResponsiveLayout();
  const {
    resendAuthOtp,
    signInCustomer,
    signInRider,
    signInWithOAuth,
  } = useAppState();
  const { requestGoogleCredential, requestAppleCredential } = useOAuthAuth();

  const routeRole = route.params?.role;
  const routeNotice = route.params?.notice;
  const [prevRouteParams, setPrevRouteParams] = useState<{
    role?: 'customer' | 'captain';
    notice?: string;
  }>({ role: routeRole, notice: routeNotice });
  const [role, setRole] = useState<RoleMode>(
    routeRole === 'captain' ? 'captain' : 'customer'
  );
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<{
    identifier?: string | null;
    password?: string | null;
    notice?: string | null;
  }>(() => (routeNotice ? { notice: routeNotice } : {}));

  if (prevRouteParams.role !== routeRole || prevRouteParams.notice !== routeNotice) {
    setPrevRouteParams({ role: routeRole, notice: routeNotice });
    if (routeRole) {
      setRole(routeRole === 'captain' ? 'captain' : 'customer');
    }
    if (routeNotice) {
      setErrors((prev) => ({ ...prev, notice: routeNotice }));
    }
  }

  const handleLogin = async () => {
    if (submitting) return;

    const identifierError = validatePhoneOrEmail(identifier);
    const passwordError = validatePassword(password);

    if (identifierError || passwordError) {
      setErrors({ identifier: identifierError, password: passwordError, notice: null });
      return;
    }

    setErrors({});
    setSubmitting(true);

    try {
      if (role === 'customer') {
        await signInCustomer({
          identifier: identifier.trim(),
          password,
          rememberMe,
          role: 'customer',
        });
      } else {
        await signInRider({
          identifier: identifier.trim(),
          password,
          rememberMe,
        });
      }
    } catch (err) {
      if (
        err instanceof ApiRequestError &&
        (err.code === 'EMAIL_NOT_VERIFIED' ||
          err.code === 'SIGNUP_EMAIL_VERIFICATION_REQUIRED')
      ) {
        const pendingEmail =
          typeof err.details?.email === 'string' ? err.details.email : '';
        if (pendingEmail) {
          const otp = await resendAuthOtp({
            scope: 'customer',
            target: pendingEmail,
            channel: 'email',
            purpose: 'signup',
          }).catch(() => ({
            devOtpCode: undefined,
            previewUrl: undefined,
            codeLength: undefined,
            resendCooldownSeconds: undefined,
          }));
          navigation.navigate('MobileVerification', {
            target: pendingEmail,
            email: pendingEmail,
            channel: 'email',
            scope: 'customer',
            purpose: 'signup',
            devOtpHint: otp.devOtpCode,
            previewUrl: otp.previewUrl,
            otpLength: otp.codeLength,
            resendCooldownSeconds: otp.resendCooldownSeconds,
            rememberMe,
            nextRoute: 'MainTabs',
          });
          return;
        }
      }

      if (err instanceof ApiRequestError && err.code === 'SIGNUP_OTP_VERIFICATION_REQUIRED') {
        const pendingChannels = Array.isArray(err.details?.pendingChannels)
          ? (err.details.pendingChannels as ('sms' | 'email')[])
          : [];
        const pendingPhone =
          typeof err.details?.phone === 'string' ? err.details.phone : '';
        const pendingEmail =
          typeof err.details?.email === 'string' ? err.details.email : '';

        if (pendingChannels.includes('sms') && pendingPhone) {
          const otp = await resendAuthOtp({
            scope: role,
            target: pendingPhone,
            channel: 'sms',
            purpose: 'signup',
          }).catch(() => ({
            devOtpCode: undefined,
            codeLength: undefined,
            resendCooldownSeconds: undefined,
          }));
          navigation.navigate('MobileVerification', {
            phone: pendingPhone,
            target: pendingPhone,
            channel: 'sms',
            email: pendingEmail || undefined,
            scope: role,
            purpose: 'signup',
            devOtpHint: otp.devOtpCode,
            otpLength: otp.codeLength,
            resendCooldownSeconds: otp.resendCooldownSeconds,
            nextRoute: 'Login',
          });
          return;
        }

        if (pendingChannels.includes('email') && pendingEmail) {
          const otp = await resendAuthOtp({
            scope: role,
            target: pendingEmail,
            channel: 'email',
            purpose: 'signup',
          }).catch(() => ({
            devOtpCode: undefined,
            previewUrl: undefined,
            codeLength: undefined,
            resendCooldownSeconds: undefined,
          }));
          navigation.navigate('MobileVerification', {
            target: pendingEmail,
            email: pendingEmail,
            phone: pendingPhone || undefined,
            channel: 'email',
            scope: role,
            purpose: 'signup',
            devOtpHint: otp.devOtpCode,
            previewUrl: otp.previewUrl,
            otpLength: otp.codeLength,
            resendCooldownSeconds: otp.resendCooldownSeconds,
            nextRoute: 'Login',
          });
          return;
        }
      }
      setErrors({
        notice: err instanceof Error ? err.message : 'Unable to log in. Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSocialLogin = async (provider: 'google' | 'apple') => {
    if (submitting) return;
    setErrors({});
    setSubmitting(true);
    try {
      const cred =
        provider === 'google'
          ? await requestGoogleCredential(role)
          : await requestAppleCredential(role);
      if (!cred) return;
      await signInWithOAuth({
        provider: cred.provider,
        role,
        idToken: cred.idToken,
        firebaseIdToken: cred.firebaseIdToken,
        authorizationCode: cred.authorizationCode,
        email: cred.email,
        fullName: cred.fullName,
        firstName: cred.firstName,
        lastName: cred.lastName,
      });
    } catch (err) {
      setErrors({
        notice:
          err instanceof Error
            ? err.message
            : `${provider === 'google' ? 'Google' : 'Apple'} sign-in failed.`,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScreenContainer
      scrollable
      keyboardAvoiding
      maxWidth={authMaxWidth}
      backgroundColor={COLORS.white}
    >
      <View
        style={[
          styles.container,
          { paddingHorizontal: horizontalPadding },
        ]}
      >
        <AuthBrandLockup
          centered
          variant={isVeryCompact ? 'compact' : 'hero'}
          subtitle="Welcome back • Fast, safe city commutes"
          style={isShortScreen ? styles.brandBlockCompact : styles.brandBlock}
        />

        <View style={styles.formArea}>
          <SegmentedToggle
            options={ROLE_OPTIONS}
            selectedKey={role}
            onSelect={(nextRole) => {
              setRole(nextRole);
              setErrors((prev) => ({
                ...prev,
                notice:
                  nextRole === 'captain'
                    ? 'New to Ultra Rapido? Complete Rider Signup to start earning.'
                    : null,
              }));
            }}
            style={styles.roleToggle}
          />

          {role === 'captain' ? (
            <View style={styles.captainCard}>
              <View style={styles.captainCardBody}>
                <Text style={styles.captainCardTitle}>
                  Become a Rider Captain
                </Text>
                <Text style={styles.captainCardSubtitle}>
                  {errors.notice ??
                    'Register your profile, documents, and vehicle in 3 quick steps.'}
                </Text>
              </View>
              <Pressable
                onPress={() => navigation.navigate('RiderWelcome')}
                style={({ pressed }) => [
                  styles.captainSignupPill,
                  pressed && { opacity: 0.88 },
                ]}
                accessibilityRole="button"
                testID="login-rider-signup-btn"
              >
                <Text style={styles.captainSignupPillText}>Rider Signup</Text>
                <Ionicons
                  name="arrow-forward"
                  size={14}
                  color={COLORS.brandDarkOnYellow}
                />
              </Pressable>
            </View>
          ) : errors.notice ? (
            <View style={styles.noticeBanner}>
              <Ionicons
                name="information-circle-outline"
                size={18}
                color={COLORS.brandGoldText}
              />
              <Text style={styles.noticeText}>{errors.notice}</Text>
            </View>
          ) : null}

          <View style={styles.inputsStack}>
            <TextField
              label={role === 'customer' ? 'Phone Number or Email' : 'Email Address or Phone Number'}
              value={identifier}
              onChangeText={(text) => {
                setIdentifier(text);
                if (errors.identifier) {
                  setErrors((previous) => ({ ...previous, identifier: null }));
                }
              }}
              placeholder={
                role === 'customer'
                  ? 'Enter phone number or email address'
                  : 'Enter your email or phone number'
              }
              leftIconName="person-outline"
              keyboardType="email-address"
              autoCapitalize="none"
              error={errors.identifier}
            />

            <TextField
              label="Password"
              value={password}
              onChangeText={(text) => {
                setPassword(text);
                if (errors.password) {
                  setErrors((previous) => ({ ...previous, password: null }));
                }
              }}
              placeholder="Enter your password"
              leftIconName="lock-closed-outline"
              isPassword
              error={errors.password}
            />
          </View>

          <View style={styles.optionsRow}>
            <Pressable
              onPress={() => setRememberMe((prev) => !prev)}
              style={styles.rememberRow}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: rememberMe }}
            >
              <View style={[styles.checkbox, rememberMe && styles.checkboxChecked]}>
                {rememberMe ? (
                  <Ionicons name="checkmark" size={14} color={COLORS.brandDarkOnYellow} />
                ) : null}
              </View>
              <Text style={styles.rememberText}>Remember me</Text>
            </Pressable>

            <Pressable
              onPress={() =>
                navigation.navigate('ResetPassword', {
                  role,
                  identifier: identifier.trim() || undefined,
                })
              }
              hitSlop={8}
              accessibilityRole="button"
              testID="login-forgot-password-btn"
            >
              <Text style={styles.forgotText}>Forgot Password?</Text>
            </Pressable>
          </View>

          <PrimaryButton
            label={submitting ? 'Signing In...' : 'Login'}
            onPress={() => {
              void handleLogin();
            }}
            disabled={submitting}
            rightIcon={
              <Ionicons name="arrow-forward" size={17} color={COLORS.textPrimary} />
            }
            style={styles.loginButton}
            textStyle={styles.loginButtonText}
          />
        </View>

        <View style={styles.bottomArea}>
          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>Or login with</Text>
            <View style={styles.dividerLine} />
          </View>

          <View style={styles.socialRow}>
            <Pressable
              onPress={() => {
                void handleSocialLogin('google');
              }}
              disabled={submitting}
              accessibilityRole="button"
              accessibilityLabel="Continue with Google"
              testID="login-google-btn"
              style={({ pressed }) => [
                styles.socialGoogle,
                pressed && styles.pressed,
              ]}
            >
              <GoogleIcon size={20} />
              <Text style={styles.socialGoogleText}>Google</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                void handleSocialLogin('apple');
              }}
              disabled={submitting}
              accessibilityRole="button"
              accessibilityLabel="Continue with Apple"
              testID="login-apple-btn"
              style={({ pressed }) => [
                styles.socialApple,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons name="logo-apple" size={20} color={COLORS.white} />
              <Text style={styles.socialAppleText}>Apple</Text>
            </Pressable>
          </View>

          <View style={styles.footerRow}>
            <Text style={styles.footerText}>
              {role === 'captain'
                ? 'Want to drive with us? '
                : "Don't have an account? "}
            </Text>
            <Pressable
              onPress={() =>
                navigation.navigate(
                  role === 'captain' ? 'RiderWelcome' : 'SignUp',
                )
              }
              hitSlop={8}
            >
              <Text style={styles.footerLink}>
                {role === 'captain' ? 'Rider Signup' : 'Sign Up'}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: SPACING.xl,
    paddingBottom: SPACING.xxl,
    justifyContent: 'space-between',
  },
  brandBlock: {
    paddingTop: 36,
    paddingBottom: SPACING.xl,
  },
  brandBlockCompact: {
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.md,
  },
  formArea: {
    flex: 1,
  },
  roleToggle: {
    marginBottom: SPACING.xxl,
  },
  noticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.creamTag,
    borderWidth: 1,
    borderColor: COLORS.borderYellowSoft,
    borderRadius: RADII.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    marginBottom: SPACING.md,
  },
  noticeText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.brandGoldText,
  },
  captainCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    backgroundColor: COLORS.creamTag,
    borderWidth: 1,
    borderColor: COLORS.borderYellowSoft,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    marginBottom: SPACING.md,
  },
  captainCardBody: {
    flex: 1,
  },
  captainCardTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13,
    color: COLORS.brandDarkOnYellow,
    marginBottom: 2,
  },
  captainCardSubtitle: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    lineHeight: 16,
    color: COLORS.brandGoldText,
  },
  captainSignupPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.brandYellow,
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.md,
    paddingVertical: 9,
  },
  captainSignupPillText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12,
    color: COLORS.brandDarkOnYellow,
  },
  inputsStack: {
    gap: SPACING.md,
  },
  optionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    marginTop: SPACING.lg,
    paddingHorizontal: SPACING.xs,
  },
  rememberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: RADII.xs,
    borderWidth: 1.5,
    borderColor: COLORS.borderInput,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: COLORS.brandYellow,
    borderColor: COLORS.brandYellow,
  },
  rememberText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    color: COLORS.textMuted,
  },
  forgotText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 14,
    color: COLORS.brandGoldText,
  },
  loginButton: {
    marginTop: SPACING.xl,
    minHeight: 56,
    borderRadius: 14,
  },
  loginButtonText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
  bottomArea: {
    gap: SPACING.lg,
    paddingTop: SPACING.xl,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: COLORS.borderLight,
  },
  dividerText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 11.5,
    letterSpacing: 0.6,
    color: COLORS.textPlaceholder,
  },
  socialRow: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  socialGoogle: {
    flex: 1,
    height: 52,
    borderRadius: RADII.md,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    ...SHADOWS.cardSoft,
  },
  socialGoogleText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  socialApple: {
    flex: 1,
    height: 52,
    borderRadius: RADII.md,
    backgroundColor: COLORS.textPrimary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    ...SHADOWS.cardSoft,
  },
  socialAppleText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 14,
    color: COLORS.white,
  },
  footerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: SPACING.xs,
  },
  footerText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14.5,
    color: COLORS.textMuted,
  },
  footerLink: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 14.5,
    color: COLORS.brandGoldText,
    textDecorationLine: 'underline',
  },
  pressed: {
    opacity: 0.8,
  },
});
