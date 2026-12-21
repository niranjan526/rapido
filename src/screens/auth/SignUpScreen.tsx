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
import { ApiRequestError } from '@/services/authApi';
import { SHADOWS } from '@/styles/shadows';
import type { AuthStackParamList } from '@/types';
import {
  validateEmail,
  validateFullName,
  validatePassword,
  validatePhone,
} from '@/utils/validation';
import { AuthBrandLockup, GoogleIcon } from './AuthBrandLockup';

type Props = NativeStackScreenProps<AuthStackParamList, 'SignUp'>;

interface CountryOption {
  code: string;
  iso: string;
  label: string;
}

const COUNTRY_CODES: CountryOption[] = [
  { code: '+91', iso: 'IN', label: 'India' },
  { code: '+1', iso: 'US', label: 'United States' },
  { code: '+44', iso: 'GB', label: 'United Kingdom' },
  { code: '+971', iso: 'AE', label: 'United Arab Emirates' },
  { code: '+65', iso: 'SG', label: 'Singapore' },
];

interface FormErrors {
  fullName?: string | null;
  email?: string | null;
  phone?: string | null;
  password?: string | null;
  confirmPassword?: string | null;
  terms?: string | null;
  notice?: string | null;
}

function getPasswordStrength(pw: string): {
  level: 1 | 2 | 3;
  label: string;
  color: string;
} | null {
  if (!pw) return null;
  let score = 0;
  if (pw.length >= 6) score += 1;
  if (pw.length >= 8 && /[A-Za-z]/.test(pw) && /\d/.test(pw)) score += 1;
  if (pw.length >= 10 && /[^A-Za-z0-9]/.test(pw)) score += 1;
  if (score <= 1) {
    return {
      level: 1,
      label: pw.length < 6 ? 'Too short (min. 6 chars)' : 'Fair password',
      color: pw.length < 6 ? COLORS.dangerRed : '#D97706',
    };
  }
  if (score === 2) {
    return { level: 2, label: 'Good password', color: '#D97706' };
  }
  return { level: 3, label: 'Strong password', color: COLORS.successGreen };
}

/**
 * Customer sign-up screen matching Figma `signup customer` (`96:268`).
 */
export function SignUpScreen({ navigation }: Props) {
  const { horizontalPadding, authMaxWidth } = useResponsiveLayout();
  const { registerCustomerWithBackend, signInWithOAuth } = useAppState();
  const { requestGoogleCredential, requestAppleCredential } = useOAuthAuth();
  const [submitting, setSubmitting] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [countryCode, setCountryCode] = useState<CountryOption>(
    COUNTRY_CODES[0]
  );
  const [countryPickerOpen, setCountryPickerOpen] = useState(false);
  const [phoneFocused, setPhoneFocused] = useState(false);
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [agreedTerms, setAgreedTerms] = useState(false);
  const [termsModalOpen, setTermsModalOpen] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});

  const cleanPhoneTrimmed = phone.trim();
  const phoneErrorLive =
    cleanPhoneTrimmed.length > 0 ? validatePhone(phone, countryCode.code) : null;
  const isPhoneReady = cleanPhoneTrimmed.length > 0 && !phoneErrorLive;
  const passwordStrength = getPasswordStrength(password);
  const passwordsMatch =
    confirmPassword.length > 0 && confirmPassword === password;
  const passwordsMismatch =
    confirmPassword.length > 0 && confirmPassword !== password;

  const handleSignUp = async () => {
    if (submitting) return;
    const nextErrors: FormErrors = {
      fullName: validateFullName(fullName),
      email: validateEmail(email),
      phone: validatePhone(phone, countryCode.code),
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
    setSubmitting(true);
    const formattedPhone = `${countryCode.code} ${phone.trim()}`;
    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();

    try {
      const res = await registerCustomerWithBackend({
        fullName: trimmedName,
        email: trimmedEmail,
        countryCode: countryCode.code,
        phone: phone.trim(),
        password,
      });

      navigation.navigate('MobileVerification', {
        phone: formattedPhone,
        email: trimmedEmail,
        fullName: trimmedName,
        scope: 'customer',
        purpose: 'signup',
        devOtpHint: res.verification?.sms?.devOtpCode,
        otpLength: res.verification?.sms?.codeLength,
        resendCooldownSeconds: res.verification?.sms?.resendCooldownSeconds,
        nextRoute: res.verification?.email ? 'EmailVerification' : 'MainTabs',
      });
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setErrors({
          notice: err.message,
        });
      } else {
        setErrors({
          notice: err instanceof Error ? err.message : 'Unable to create account right now.',
        });
      }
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
      scrollable={false}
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

        {/* 3-Step Registration Clarity Strip */}
        <View style={styles.stepsStrip}>
          <View style={[styles.stepPill, styles.stepPillActive]}>
            <Text style={styles.stepPillTextActive}>1. Details</Text>
          </View>
          <Ionicons name="chevron-forward" size={11} color={COLORS.textMuted} />
          <View style={styles.stepPill}>
            <Text style={styles.stepPillText}>2. Mobile OTP</Text>
          </View>
          <Ionicons name="chevron-forward" size={11} color={COLORS.textMuted} />
          <View style={styles.stepPill}>
            <Text style={styles.stepPillText}>3. Email OTP</Text>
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

          <TextField
            compact
            label="Email Address"
            leftIconName="mail-outline"
            value={email}
            onChangeText={(text) => {
              setEmail(text);
              if (errors.email) setErrors((p) => ({ ...p, email: null }));
            }}
            placeholder="name@example.com"
            keyboardType="email-address"
            autoCapitalize="none"
            error={errors.email}
          />

          {/* Phone Number with Country Code Selector */}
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
                value={phone}
                onChangeText={(text) => {
                  const maxLen = countryCode.code === '+91' ? 10 : 13;
                  const digitsOnly = text.replace(/\D/g, '').slice(0, maxLen);
                  setPhone(digitsOnly);
                  if (errors.phone) setErrors((p) => ({ ...p, phone: null }));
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
                onBlur={() => {
                  setPhoneFocused(false);
                  if (phone.trim().length > 0) {
                    const blurErr = validatePhone(phone, countryCode.code);
                    if (blurErr) {
                      setErrors((p) => ({ ...p, phone: blurErr }));
                    }
                  }
                }}
                style={styles.phoneInput}
              />

              {isPhoneReady ? (
                <View style={styles.validChip}>
                  <Ionicons
                    name="checkmark-circle"
                    size={14}
                    color={COLORS.successGreen}
                  />
                  <Text style={styles.validChipText}>Valid</Text>
                </View>
              ) : phone.length > 0 && countryCode.code === '+91' ? (
                <Text style={styles.digitCounter}>{`${phone.length}/10`}</Text>
              ) : null}
            </View>
            {errors.phone ? (
              <Text style={styles.errorText}>{errors.phone}</Text>
            ) : null}
          </View>

          <View>
            <TextField
              compact
              label="Password"
              leftIconName="lock-closed-outline"
              value={password}
              onChangeText={(text) => {
                setPassword(text);
                if (errors.password) setErrors((p) => ({ ...p, password: null }));
              }}
              placeholder="Create password (min. 6 chars)"
              isPassword
              error={errors.password}
            />
            {passwordStrength ? (
              <View style={styles.strengthRow}>
                <View style={styles.strengthBars}>
                  {[1, 2, 3].map((seg) => (
                    <View
                      key={seg}
                      style={[
                        styles.strengthBar,
                        {
                          backgroundColor:
                            passwordStrength.level >= seg
                              ? passwordStrength.color
                              : '#E5E7EB',
                        },
                      ]}
                    />
                  ))}
                </View>
                <Text
                  style={[styles.strengthLabel, { color: passwordStrength.color }]}
                >
                  {passwordStrength.label}
                </Text>
              </View>
            ) : null}
          </View>

          <View>
            <TextField
              compact
              label="Confirm Password"
              leftIconName="shield-checkmark-outline"
              value={confirmPassword}
              onChangeText={(text) => {
                setConfirmPassword(text);
                if (errors.confirmPassword) {
                  setErrors((p) => ({ ...p, confirmPassword: null }));
                }
              }}
              placeholder="Re-enter your password"
              isPassword
              error={errors.confirmPassword}
            />
            {!errors.confirmPassword && passwordsMatch ? (
              <View style={styles.matchRow}>
                <Ionicons
                  name="checkmark-circle"
                  size={13}
                  color={COLORS.successGreen}
                />
                <Text style={styles.matchText}>Passwords match</Text>
              </View>
            ) : !errors.confirmPassword && passwordsMismatch ? (
              <Text style={styles.errorText}>Passwords do not match yet.</Text>
            ) : null}
          </View>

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
          label={submitting ? 'Creating Account...' : 'Sign Up & Verify'}
          onPress={() => {
            void handleSignUp();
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
            <Text style={styles.dividerText}>OR SIGN UP WITH</Text>
            <View style={styles.dividerLine} />
          </View>

          <View style={styles.socialRow}>
            <Pressable
              onPress={() => {
                void handleSocialSignUp('google');
              }}
              disabled={submitting}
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
          Protected with OTP verification & live ride PIN security
        </Text>
        </View>
      </View>

      {/* Country Code Picker Modal */}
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
          <Pressable
            style={styles.modalSheet}
            onPress={() => undefined}
          >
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
  heroBlock: {
    marginBottom: 6,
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
  validChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#DCFCE7',
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  validChipText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 10.5,
    color: '#166534',
  },
  digitCounter: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 11,
    color: COLORS.textMuted,
  },
  strengthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 5,
  },
  strengthBars: {
    flexDirection: 'row',
    gap: 4,
    width: 72,
  },
  strengthBar: {
    flex: 1,
    height: 4,
    borderRadius: 2,
  },
  strengthLabel: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 11,
  },
  matchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  matchText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 11.5,
    color: COLORS.successGreen,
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
