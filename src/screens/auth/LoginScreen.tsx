import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import {
  MobileFrameModal,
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
  validatePhone,
  validatePhoneOrEmail,
} from '@/utils/validation';
import { AuthBrandLockup, GoogleIcon } from './AuthBrandLockup';

type Props = NativeStackScreenProps<AuthStackParamList, 'Login'>;
type RoleMode = 'customer' | 'captain';
type CustomerLoginMethod = 'password' | 'otp';

const CUSTOMER_METHOD_OPTIONS = [
  { key: 'password', label: 'Email / Password' },
  { key: 'otp', label: 'Phone OTP' },
] as const;

const COUNTRY_CODES = [
  { code: '+91', iso: 'IN', label: 'India' },
  { code: '+1', iso: 'US', label: 'United States' },
  { code: '+44', iso: 'GB', label: 'United Kingdom' },
  { code: '+971', iso: 'AE', label: 'United Arab Emirates' },
  { code: '+65', iso: 'SG', label: 'Singapore' },
] as const;

const ROLE_OPTIONS = [
  { key: 'customer', label: 'Customer' },
  { key: 'captain', label: 'Rider Captain' },
] as const;

/**
 * Customer login screen matching Figma `layout0.1` (`90:68`) & `layout0.2` (`91:133`).
 */
export function LoginScreen({ navigation, route }: Props) {
  const { isVeryCompact, isShortScreen, horizontalPadding, authMaxWidth } =
    useResponsiveLayout();
  const { resendAuthOtp, requestCustomerLoginOtp, signInCustomer, signInRider, signInWithOAuth } = useAppState();
  const { requestGoogleCredential, requestAppleCredential } = useOAuthAuth();
  const [role, setRole] = useState<RoleMode>(
    route.params?.role === 'captain' ? 'captain' : 'customer'
  );
  const [customerLoginMethod, setCustomerLoginMethod] =
    useState<CustomerLoginMethod>('password');
  const [countryCode, setCountryCode] = useState<(typeof COUNTRY_CODES)[number]>(
    COUNTRY_CODES[0]
  );
  const [countryPickerOpen, setCountryPickerOpen] = useState(false);
  const [phoneFocused, setPhoneFocused] = useState(false);
  const [customerPhone, setCustomerPhone] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<{
    identifier?: string | null;
    phone?: string | null;
    password?: string | null;
    notice?: string | null;
  }>({});

  const isCustomerPhoneValid =
    customerPhone.trim().length > 0 && !validatePhone(customerPhone, countryCode.code);

  const handleLogin = async () => {
    if (submitting) return;

    // Customer supports Phone OTP mode OR Email/Phone + Password mode
    if (role === 'customer' && customerLoginMethod === 'otp') {
      const phoneError = validatePhone(customerPhone, countryCode.code);
      if (phoneError) {
        setErrors({ phone: phoneError, notice: null });
        return;
      }
      setErrors({});
      setSubmitting(true);
      const formattedPhone = `${countryCode.code} ${customerPhone.trim()}`;
      try {
        const res = await requestCustomerLoginOtp({
          countryCode: countryCode.code,
          phone: customerPhone.trim(),
          rememberMe,
        });
        navigation.navigate('MobileVerification', {
          phone: formattedPhone,
          scope: 'customer',
          purpose: res.purpose,
          devOtpHint: res.devOtpCode,
          otpLength: res.codeLength,
          resendCooldownSeconds: res.resendCooldownSeconds,
          rememberMe,
          nextRoute: 'MainTabs',
        });
      } catch (err) {
        setErrors({
          notice:
            err instanceof Error
              ? err.message
              : 'Unable to send OTP. Please try again.',
        });
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Customer Email/Phone + Password or Rider Captain login
    const identifierError = validatePhoneOrEmail(identifier);
    const passwordError = validatePassword(password);

    if (identifierError || passwordError) {
      setErrors({ identifier: identifierError, password: passwordError, notice: null });
      return;
    }

    setErrors({});
    setSubmitting(true);
    const payload = {
      identifier: identifier.trim(),
      password,
      rememberMe,
    };

    try {
      if (role === 'captain') {
        await signInRider(payload);
      } else {
        await signInCustomer({ ...payload, role: 'customer' });
      }
    } catch (err) {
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
            email: pendingEmail || undefined,
            scope: role,
            purpose: 'signup',
            devOtpHint: otp.devOtpCode,
            otpLength: otp.codeLength,
            resendCooldownSeconds: otp.resendCooldownSeconds,
            nextRoute: pendingChannels.includes('email') ? 'EmailVerification' : 'Login',
          });
          return;
        }
        if (pendingChannels.includes('email') && pendingEmail) {
          const otp = await resendAuthOtp({
            scope: role,
            target: pendingEmail,
            channel: 'email',
            purpose: 'signup',
          }).catch(() => ({ devOtpCode: undefined }));
          navigation.navigate('EmailVerification', {
            email: pendingEmail,
            phone: pendingPhone || undefined,
            scope: role,
            purpose: 'signup',
            devOtpHint: otp.devOtpCode,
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

          {role === 'customer' ? (
            <SegmentedToggle
              options={CUSTOMER_METHOD_OPTIONS}
              selectedKey={customerLoginMethod}
              onSelect={(nextMethod) => {
                setCustomerLoginMethod(nextMethod);
                setErrors({});
              }}
              style={styles.methodToggle}
            />
          ) : null}

          <View style={styles.inputsStack}>
            {role === 'customer' && customerLoginMethod === 'otp' ? (
              <View>
                <Text style={styles.fieldLabel}>Phone Number</Text>
                <View
                  style={[
                    styles.phoneBox,
                    phoneFocused && styles.phoneBoxFocused,
                    Boolean(errors.phone) && styles.phoneBoxError,
                  ]}
                >
                  <Pressable
                    onPress={() => setCountryPickerOpen(true)}
                    accessibilityRole="button"
                    accessibilityLabel="Select country code"
                    style={({ pressed }) => [
                      styles.countryBtn,
                      pressed && styles.pressed,
                    ]}
                  >
                    <View style={styles.flagBadge}>
                      <Text style={styles.flagBadgeText}>{countryCode.iso}</Text>
                    </View>
                    <Text style={styles.countryCodeText}>{countryCode.code}</Text>
                    <Ionicons
                      name="chevron-down"
                      size={13}
                      color={COLORS.textMuted}
                    />
                  </Pressable>

                  <View style={styles.phoneDivider} />

                  <TextInput
                    value={customerPhone}
                    onChangeText={(text) => {
                      const maxLen = countryCode.code === '+91' ? 10 : 13;
                      setCustomerPhone(text.replace(/\D/g, '').slice(0, maxLen));
                      if (errors.phone) {
                        setErrors((prev) => ({ ...prev, phone: null }));
                      }
                    }}
                    placeholder={
                      countryCode.code === '+91'
                        ? '10-digit mobile (6–9...)'
                        : 'Enter mobile number'
                    }
                    placeholderTextColor={COLORS.textPlaceholder}
                    keyboardType="phone-pad"
                    maxLength={countryCode.code === '+91' ? 10 : 13}
                    onFocus={() => setPhoneFocused(true)}
                    onBlur={() => setPhoneFocused(false)}
                    style={styles.phoneInput}
                  />

                  {isCustomerPhoneValid ? (
                    <Ionicons
                      name="checkmark-circle"
                      size={18}
                      color={COLORS.successGreen}
                    />
                  ) : null}
                </View>
                {errors.phone ? (
                  <Text style={styles.fieldError}>{errors.phone}</Text>
                ) : (
                  <Text style={styles.phoneHelper}>
                    We will send a one-time SMS verification code to log you in.
                  </Text>
                )}
              </View>
            ) : (
              <>
                <TextField
                  label="Phone or Email"
                  value={identifier}
                  onChangeText={(text) => {
                    setIdentifier(text);
                    if (errors.identifier) {
                      setErrors((prev) => ({ ...prev, identifier: null }));
                    }
                  }}
                  placeholder="Phone Number or Email"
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
                      setErrors((prev) => ({ ...prev, password: null }));
                    }
                  }}
                  placeholder="Enter password"
                  leftIconName="lock-closed-outline"
                  isPassword
                  error={errors.password}
                />
              </>
            )}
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

            {role === 'captain' || customerLoginMethod === 'password' ? (
              <Pressable
                onPress={() => navigation.navigate('ResetPassword', { role })}
                hitSlop={8}
              >
                <Text style={styles.forgotText}>Forgot Password?</Text>
              </Pressable>
            ) : null}
          </View>

          <PrimaryButton
            label={
              role === 'customer' && customerLoginMethod === 'otp'
                ? submitting
                  ? 'Sending OTP...'
                  : 'Send OTP'
                : submitting
                  ? 'Signing In...'
                  : 'Login'
            }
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
            <Text style={styles.dividerText}>OR LOGIN WITH</Text>
            <View style={styles.dividerLine} />
          </View>

          <View style={styles.socialRow}>
            <Pressable
              onPress={() => {
                void handleSocialLogin('google');
              }}
              disabled={submitting}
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

      <MobileFrameModal
        visible={countryPickerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setCountryPickerOpen(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setCountryPickerOpen(false)}
        >
          <Pressable style={styles.modalSheet} onPress={() => undefined}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Country Code</Text>
              <Pressable
                onPress={() => setCountryPickerOpen(false)}
                hitSlop={8}
                accessibilityLabel="Close"
              >
                <Ionicons name="close" size={20} color={COLORS.textPrimary} />
              </Pressable>
            </View>
            {COUNTRY_CODES.map((opt) => {
              const selected = opt.code === countryCode.code;
              return (
                <Pressable
                  key={opt.code}
                  onPress={() => {
                    setCountryCode(opt);
                    setCountryPickerOpen(false);
                  }}
                  style={[
                    styles.countryOptionRow,
                    selected && styles.countryOptionSelected,
                  ]}
                >
                  <View style={styles.countryOptionLeft}>
                    <View style={styles.flagBadge}>
                      <Text style={styles.flagBadgeText}>{opt.iso}</Text>
                    </View>
                    <Text style={styles.countryLabel}>{opt.label}</Text>
                  </View>
                  <Text style={styles.countryDialText}>{opt.code}</Text>
                </Pressable>
              );
            })}
          </Pressable>
        </Pressable>
      </MobileFrameModal>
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
    marginBottom: SPACING.md,
  },
  methodToggle: {
    marginBottom: SPACING.md,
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
  fieldLabel: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 13,
    color: COLORS.textSecondary,
    marginBottom: 6,
  },
  phoneBox: {
    minHeight: 54,
    backgroundColor: COLORS.canvasLight,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    gap: 10,
  },
  phoneBoxFocused: {
    borderColor: COLORS.brandYellow,
    backgroundColor: COLORS.white,
  },
  phoneBoxError: {
    borderColor: COLORS.dangerRed,
  },
  countryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: RADII.sm,
    paddingHorizontal: 7,
    paddingVertical: 5,
  },
  flagBadge: {
    backgroundColor: COLORS.creamTag,
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  flagBadgeText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 9.5,
    color: COLORS.brandGoldText,
  },
  countryCodeText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  phoneDivider: {
    width: 1,
    height: 22,
    backgroundColor: COLORS.borderLight,
  },
  phoneInput: {
    flex: 1,
    minWidth: 0,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 15,
    color: COLORS.textPrimary,
    paddingVertical: 10,
  },
  phoneHelper: {
    marginTop: 6,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: COLORS.textMuted,
  },
  fieldError: {
    marginTop: 6,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: COLORS.dangerRed,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.xl,
  },
  modalSheet: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: COLORS.white,
    borderRadius: 20,
    padding: SPACING.xl,
    gap: SPACING.sm,
    ...SHADOWS.card,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.xs,
  },
  modalTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 16,
    color: COLORS.textPrimary,
  },
  countryOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.sm,
  },
  countryOptionSelected: {
    backgroundColor: COLORS.creamTag,
  },
  countryOptionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  countryLabel: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  countryDialText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 14,
    color: COLORS.brandGoldText,
  },
});
