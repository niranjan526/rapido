import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  MobileFrameModal,
  PrimaryButton,
  ScreenContainer,
  TextField,
} from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import { useOAuthAuth } from '@/hooks/useOAuthAuth';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { SHADOWS } from '@/styles/shadows';
import type { AuthStackParamList } from '@/types';
import {
  validateEmail,
  validateFullName,
  validatePhone,
} from '@/utils/validation';
import { AuthBrandLockup, GoogleIcon } from './AuthBrandLockup';

type Props = NativeStackScreenProps<AuthStackParamList, 'SignUp'>;

interface FormErrors {
  fullName?: string | null;
  phone?: string | null;
  email?: string | null;
  password?: string | null;
  confirmPassword?: string | null;
  terms?: string | null;
  notice?: string | null;
}

const COUNTRY_CODES = [
  { code: '+91', iso: 'IN', label: 'India' },
  { code: '+1', iso: 'US', label: 'United States' },
  { code: '+44', iso: 'GB', label: 'United Kingdom' },
  { code: '+971', iso: 'AE', label: 'United Arab Emirates' },
  { code: '+65', iso: 'SG', label: 'Singapore' },
] as const;

/**
 * Customer sign-up screen matching Figma `signup customer` (`96:268`).
 * Preserves optional Email OTP verification plus Google & iOS Apple quick sign-up.
 */
export function SignUpScreen({ navigation }: Props) {
  const { horizontalPadding, authMaxWidth } = useResponsiveLayout();
  const { registerCustomerWithBackend, signInWithOAuth } = useAppState();
  const { requestGoogleCredential, requestAppleCredential } = useOAuthAuth();
  const [submitting, setSubmitting] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [countryCode, setCountryCode] = useState<(typeof COUNTRY_CODES)[number]>(COUNTRY_CODES[0]);
  const [countryPickerOpen, setCountryPickerOpen] = useState(false);
  const [phoneFocused, setPhoneFocused] = useState(false);
  const [agreedTerms, setAgreedTerms] = useState(false);
  const [termsModalOpen, setTermsModalOpen] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});

  const handleSignup = async () => {
    if (submitting) return;
    const nextErrors: FormErrors = {
      fullName: validateFullName(fullName),
      phone: validatePhone(phone, countryCode.code),
      email: email.trim() ? validateEmail(email) : null,
      password:
        password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)
          ? 'Password must be at least 8 characters and include a letter and a number.'
          : null,
      confirmPassword:
        confirmPassword.length === 0
          ? 'Please confirm your password.'
          : confirmPassword !== password
            ? 'Passwords do not match.'
            : null,
      terms: agreedTerms ? null : 'Please agree to the Terms & Conditions.',
    };

    const hasError = Object.values(nextErrors).some(Boolean);
    if (hasError) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setSubmitting(true);
    const trimmedName = fullName.trim();

    try {
      const res = await registerCustomerWithBackend({
        fullName: trimmedName,
        countryCode: countryCode.code,
        phone: phone.trim(),
        password,
        ...(email.trim() ? { email: email.trim().toLowerCase() } : {}),
      });
      if (res.signupOtpRequired) {
        const emailChallenge = res.verification?.email;
        if (!emailChallenge) {
          throw new Error('Email verification could not be started. Please try again.');
        }
        navigation.navigate('MobileVerification', {
          target: emailChallenge.target,
          email: emailChallenge.target,
          channel: 'email',
          scope: 'customer',
          purpose: 'signup',
          devOtpHint: emailChallenge.devOtpCode,
          previewUrl: emailChallenge.previewUrl,
          otpLength: emailChallenge.codeLength,
          resendCooldownSeconds: emailChallenge.resendCooldownSeconds,
          fullName: trimmedName,
          phone: `${countryCode.code} ${phone.trim()}`,
          nextRoute: 'MainTabs',
        });
      }
    } catch (err) {
      setErrors({
        notice: err instanceof Error ? err.message : 'Unable to create account right now.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSocialSignUp = async (provider: 'google' | 'apple') => {
    if (submitting) return;
    setErrors({});
    setSubmitting(true);
    try {
      const cred =
        provider === 'google'
          ? await requestGoogleCredential('customer')
          : await requestAppleCredential('customer');
      if (!cred) return;
      await signInWithOAuth({
        provider: cred.provider,
        role: 'customer',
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
            : `${provider === 'google' ? 'Google' : 'Apple'} sign-up failed.`,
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
        <View style={styles.topSection}>
          {/* Top Bar with Back Circle & Mobility Registration Pill */}
          <View style={styles.topBar}>
            <Pressable
              onPress={() => navigation.goBack()}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
            >
              <Ionicons name="arrow-back" size={17} color={COLORS.textPrimary} />
            </Pressable>

            <View style={styles.modeBadge}>
              <Ionicons name="shield-checkmark" size={11} color={COLORS.brandGoldText} />
              <Text style={styles.modeBadgeText}>CUSTOMER ACCOUNT</Text>
            </View>

            <View style={styles.topSpacer} />
          </View>

          <AuthBrandLockup
            variant="compact"
            subtitle="Create your account to ride fast & safe."
            style={styles.heroCompact}
          />

          {/* Signup details and verification */}
          <View style={styles.stepsStrip}>
            <View style={[styles.stepPill, styles.stepPillActive]}>
              <Text style={styles.stepPillTextActive}>1. Details</Text>
            </View>
            <Ionicons name="chevron-forward" size={11} color={COLORS.textMuted} />
            <View style={styles.stepPill}>
              <Text style={styles.stepPillText}>2. Verify Email (if provided)</Text>
            </View>
          </View>

          <View style={styles.formStack}>
            <TextField
              compact
              label="Full Name"
              leftIconName="person-outline"
              value={fullName}
              onChangeText={(text) => {
                setFullName(text);
                if (errors.fullName) setErrors((p) => ({ ...p, fullName: null }));
              }}
              placeholder="Enter your full name"
              error={errors.fullName}
            />

            <View style={styles.fieldGroup}>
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
                  style={({ pressed }) => [styles.countryBtn, pressed && styles.pressed]}
                >
                  <View style={styles.flagBadge}>
                    <Text style={styles.flagBadgeText}>{countryCode.iso}</Text>
                  </View>
                  <Text style={styles.countryCodeText}>{countryCode.code}</Text>
                  <Ionicons name="chevron-down" size={13} color={COLORS.textMuted} />
                </Pressable>
                <View style={styles.phoneDivider} />
                <TextInput
                  value={phone}
                  onChangeText={(text) => {
                    const maxLen = countryCode.code === '+91' ? 10 : 13;
                    setPhone(text.replace(/\D/g, '').slice(0, maxLen));
                    if (errors.phone) setErrors((previous) => ({ ...previous, phone: null }));
                  }}
                  placeholder="Enter your phone number"
                  placeholderTextColor={COLORS.textPlaceholder}
                  keyboardType="phone-pad"
                  maxLength={countryCode.code === '+91' ? 10 : 13}
                  onFocus={() => setPhoneFocused(true)}
                  onBlur={() => setPhoneFocused(false)}
                  style={styles.phoneInput}
                />
              </View>
              {errors.phone ? (
                <Text style={styles.errorText}>{errors.phone}</Text>
              ) : null}
            </View>

            <TextField
              compact
              label="Email Address (Optional)"
              leftIconName="mail-outline"
              value={email}
              onChangeText={(text) => {
                setEmail(text);
                if (errors.email) setErrors((previous) => ({ ...previous, email: null }));
              }}
              placeholder="Enter your email address (optional)"
              keyboardType="email-address"
              autoCapitalize="none"
              error={errors.email}
            />

            <TextField
              compact
              label="Create Password"
              leftIconName="lock-closed-outline"
              value={password}
              onChangeText={(text) => {
                setPassword(text);
                if (errors.password) setErrors((previous) => ({ ...previous, password: null }));
              }}
              placeholder="Create your password"
              autoCapitalize="none"
              isPassword
              error={errors.password}
            />

            <TextField
              compact
              label="Confirm Password"
              leftIconName="lock-closed-outline"
              value={confirmPassword}
              onChangeText={(text) => {
                setConfirmPassword(text);
                if (errors.confirmPassword) {
                  setErrors((previous) => ({ ...previous, confirmPassword: null }));
                }
              }}
              placeholder="Confirm your password"
              autoCapitalize="none"
              isPassword
              error={errors.confirmPassword}
            />

            {/* Highlighted Terms & Conditions Card */}
            <View>
              <View style={styles.termsCard}>
                <Pressable
                  onPress={() => {
                    setAgreedTerms((prev) => !prev);
                    if (errors.terms) setErrors((p) => ({ ...p, terms: null }));
                  }}
                  style={styles.termsCheckHit}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: agreedTerms }}
                >
                  <View
                    style={[styles.checkbox, agreedTerms && styles.checkboxChecked]}
                  >
                    {agreedTerms ? (
                      <Ionicons
                        name="checkmark"
                        size={14}
                        color={COLORS.brandDarkOnYellow}
                      />
                    ) : null}
                  </View>
                  <Text style={styles.termsText}>I agree to the</Text>
                </Pressable>
                <Pressable
                  onPress={() => setTermsModalOpen(true)}
                  hitSlop={6}
                  accessibilityRole="button"
                >
                  <Text style={styles.termsLink}>Terms & Conditions</Text>
                </Pressable>
              </View>
              {errors.terms ? (
                <Text style={styles.errorText}>{errors.terms}</Text>
              ) : null}
            </View>
          </View>
        </View>

        <View style={styles.bottomSection}>
          <PrimaryButton
            label={submitting ? 'Creating Account...' : 'Create Account'}
            onPress={() => {
              void handleSignup();
            }}
            disabled={submitting}
            rightIcon={
              <Ionicons name="arrow-forward" size={16} color={COLORS.textPrimary} />
            }
            style={styles.signUpButton}
            textStyle={styles.signUpButtonText}
          />

          {errors.notice ? (
            <View style={styles.noticeBanner}>
              <Ionicons
                name="information-circle-outline"
                size={16}
                color={COLORS.brandGoldText}
              />
              <Text style={styles.noticeText}>{errors.notice}</Text>
            </View>
          ) : null}

          <View style={styles.socialSection}>
            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>Or sign up with</Text>
              <View style={styles.dividerLine} />
            </View>

            <View style={styles.socialRow}>
              <Pressable
                onPress={() => {
                  void handleSocialSignUp('google');
                }}
                disabled={submitting}
                accessibilityRole="button"
                accessibilityLabel="Sign up with Google"
                testID="signup-google-btn"
                style={({ pressed }) => [
                  styles.socialGoogle,
                  pressed && styles.pressed,
                ]}
              >
                <GoogleIcon size={19} />
                <Text style={styles.socialGoogleText}>Google</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  void handleSocialSignUp('apple');
                }}
                disabled={submitting}
                accessibilityRole="button"
                accessibilityLabel="Sign up with Apple"
                testID="signup-apple-btn"
                style={({ pressed }) => [
                  styles.socialApple,
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons name="logo-apple" size={18} color={COLORS.white} />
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

          <Text style={styles.safetyNote}>
            Email OTP verification applies when an email address is provided.
          </Text>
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
              <Pressable onPress={() => setCountryPickerOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={20} color={COLORS.textPrimary} />
              </Pressable>
            </View>
            {COUNTRY_CODES.map((option) => (
              <Pressable
                key={option.code}
                onPress={() => {
                  setCountryCode(option);
                  setCountryPickerOpen(false);
                }}
                style={[
                  styles.countryOptionRow,
                  countryCode.code === option.code && styles.countryOptionSelected,
                ]}
              >
                <View style={styles.countryOptionLeft}>
                  <View style={styles.flagBadge}>
                    <Text style={styles.flagBadgeText}>{option.iso}</Text>
                  </View>
                  <Text style={styles.countryLabel}>{option.label}</Text>
                </View>
                <Text style={styles.countryDialText}>{option.code}</Text>
              </Pressable>
            ))}
          </Pressable>
        </Pressable>
      </MobileFrameModal>

      {/* Terms Preview Modal */}
      <MobileFrameModal
        visible={termsModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setTermsModalOpen(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setTermsModalOpen(false)}
        >
          <Pressable style={styles.modalSheet} onPress={() => undefined}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Terms & Conditions</Text>
              <Pressable
                onPress={() => setTermsModalOpen(false)}
                hitSlop={8}
                accessibilityLabel="Close"
              >
                <Ionicons name="close" size={20} color={COLORS.textPrimary} />
              </Pressable>
            </View>
            <Text style={styles.termsBody}>
              By creating an Ultra Rapido customer account, you agree to provide accurate contact information for ride pickups, OTP verification, fare receipts, and trusted safety alerts.
            </Text>
            <PrimaryButton
              label="Accept & Continue"
              onPress={() => {
                setAgreedTerms(true);
                if (errors.terms) setErrors((p) => ({ ...p, terms: null }));
                setTermsModalOpen(false);
              }}
              style={styles.modalBtn}
            />
          </Pressable>
        </Pressable>
      </MobileFrameModal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'space-between',
    paddingTop: 8,
    paddingBottom: 10,
    overflow: 'hidden',
  },
  topSection: {
    flexShrink: 1,
  },
  bottomSection: {
    flexShrink: 0,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F9F9FA',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.creamTag,
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  modeBadgeText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 10,
    letterSpacing: 0.4,
    color: COLORS.brandGoldText,
  },
  topSpacer: {
    width: 34,
  },
  heroCompact: {
    marginBottom: 6,
  },
  stepsStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    marginBottom: 8,
  },
  stepPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADII.pill,
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  stepPillActive: {
    backgroundColor: '#FFFBEB',
    borderColor: COLORS.brandYellow,
  },
  stepPillText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 9.5,
    color: COLORS.textMuted,
  },
  stepPillTextActive: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 9.5,
    color: COLORS.textInk,
  },
  formStack: {
    gap: 7,
  },
  fieldGroup: {
    width: '100%',
  },
  fieldLabel: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 11.5,
    lineHeight: 15,
    color: COLORS.textSecondary,
    marginBottom: 3,
  },
  phoneBox: {
    minHeight: 42,
    backgroundColor: COLORS.canvasLight,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: 11,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.sm,
    gap: 8,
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
    paddingHorizontal: 6,
    paddingVertical: 4,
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
    fontSize: 12.5,
    color: COLORS.textPrimary,
  },
  phoneDivider: {
    width: 1,
    height: 18,
    backgroundColor: COLORS.borderLight,
  },
  phoneInput: {
    flex: 1,
    minWidth: 0,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13.5,
    color: COLORS.textPrimary,
    paddingVertical: 7,
  },
  termsCard: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFDF5',
    borderWidth: 1,
    borderColor: '#ECEBE6',
    borderRadius: 11,
    paddingHorizontal: SPACING.md,
    paddingVertical: 7,
    marginTop: 1,
  },
  termsCheckHit: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  checkbox: {
    width: 18,
    height: 18,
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
  termsText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    lineHeight: 16,
    color: COLORS.textSecondary,
  },
  termsLink: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12,
    lineHeight: 16,
    color: COLORS.brandGoldText,
    textDecorationLine: 'underline',
  },
  errorText: {
    marginTop: 2,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 10.5,
    lineHeight: 13,
    color: COLORS.dangerRed,
  },
  signUpButton: {
    marginTop: 8,
    minHeight: 46,
    borderRadius: 12,
  },
  signUpButtonText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 14.5,
    color: COLORS.textPrimary,
  },
  noticeBanner: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.creamTag,
    borderWidth: 1,
    borderColor: COLORS.borderYellowSoft,
    borderRadius: RADII.sm,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 5,
  },
  noticeText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11,
    lineHeight: 14,
    color: COLORS.brandGoldText,
  },
  socialSection: {
    marginTop: 10,
    gap: 7,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#E5E7EB',
  },
  dividerText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 10.5,
    letterSpacing: 0.5,
    color: COLORS.textPlaceholder,
  },
  socialRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  socialGoogle: {
    flex: 1,
    height: 42,
    borderRadius: 11,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    ...SHADOWS.cardSoft,
  },
  socialGoogleText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13.5,
    color: COLORS.textPrimary,
  },
  socialApple: {
    flex: 1,
    height: 42,
    borderRadius: 11,
    backgroundColor: COLORS.textPrimary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    ...SHADOWS.cardSoft,
  },
  socialAppleText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13.5,
    color: COLORS.white,
  },
  footerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
  },
  footerText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12.5,
    color: COLORS.textMuted,
  },
  footerLink: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 12.5,
    color: COLORS.brandGoldText,
    textDecorationLine: 'underline',
  },
  safetyNote: {
    marginTop: 3,
    textAlign: 'center',
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 10.5,
    color: COLORS.textPlaceholder,
  },
  pressed: {
    opacity: 0.8,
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
    paddingVertical: 11,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.md,
  },
  countryOptionSelected: {
    backgroundColor: COLORS.creamTag,
  },
  countryOptionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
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
  termsBody: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13.5,
    lineHeight: 20,
    color: COLORS.textSecondary,
    marginBottom: SPACING.sm,
  },
  modalBtn: {
    minHeight: 48,
    borderRadius: 12,
  },
});
