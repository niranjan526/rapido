import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  FigmaIcon,
  PrimaryButton,
  ScreenContainer,
  SegmentedToggle,
  TextField,
} from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { SHADOWS } from '@/styles/shadows';
import type { AuthStackParamList } from '@/types';
import { validatePassword, validatePhoneOrEmail } from '@/utils/validation';

type Props = NativeStackScreenProps<AuthStackParamList, 'Login'>;
type RoleMode = 'customer' | 'captain';

const ROLE_OPTIONS = [
  { key: 'customer', label: 'Customer' },
  { key: 'captain', label: 'Rider Captain' },
] as const;

/**
 * Customer login screen matching Figma `layout0.1` (`90:68`) & `layout0.2` (`91:133`).
 */
export function LoginScreen({ navigation }: Props) {
  const { isVeryCompact, isShortScreen, horizontalPadding, authMaxWidth } =
    useResponsiveLayout();
  const [role, setRole] = useState<RoleMode>('customer');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [errors, setErrors] = useState<{
    identifier?: string | null;
    password?: string | null;
    notice?: string | null;
  }>({});

  const handleLogin = () => {
    if (role === 'captain') {
      setErrors({
        notice: 'This app is built for Customer bookings. Switch to Customer to sign in.',
      });
      return;
    }

    const identifierError = validatePhoneOrEmail(identifier);
    const passwordError = validatePassword(password);

    if (identifierError || passwordError) {
      setErrors({ identifier: identifierError, password: passwordError, notice: null });
      return;
    }

    setErrors({});
    navigation.navigate('VerificationComplete', { mode: 'login' });
  };

  const handleSocialNotice = (provider: 'Google' | 'Apple') => {
    setErrors({
      notice: `${provider} sign-in will be connected once backend OAuth is configured in Stage 6.`,
    });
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
        <View
          style={[
            styles.brandBlock,
            isShortScreen && styles.brandBlockCompact,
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
          <Text style={styles.subtitle}>Welcome back</Text>
        </View>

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
                    ? 'Rider Captain portal is outside the Customer flow.'
                    : null,
              }));
            }}
            style={styles.roleToggle}
          />

          {errors.notice ? (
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
              value={password}
              onChangeText={(text) => {
                setPassword(text);
                if (errors.password) {
                  setErrors((prev) => ({ ...prev, password: null }));
                }
              }}
              placeholder="Password"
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
              onPress={() => navigation.navigate('ResetPassword')}
              hitSlop={8}
            >
              <Text style={styles.forgotText}>Forgot Password?</Text>
            </Pressable>
          </View>

          <PrimaryButton
            label="Login"
            onPress={handleLogin}
            rightIcon={
              <Ionicons name="arrow-forward" size={16} color={COLORS.textPrimary} />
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
              onPress={() => handleSocialNotice('Google')}
              style={({ pressed }) => [
                styles.socialGoogle,
                pressed && styles.pressed,
              ]}
            >
              <FigmaIcon name="auth-google" width={24} height={24} />
            </Pressable>
            <Pressable
              onPress={() => handleSocialNotice('Apple')}
              style={({ pressed }) => [
                styles.socialApple,
                pressed && styles.pressed,
              ]}
            >
              <FigmaIcon name="auth-apple" width={24} height={24} />
            </Pressable>
          </View>

          <View style={styles.footerRow}>
            <Text style={styles.footerText}>{"Don't have an account? "}</Text>
            <Pressable onPress={() => navigation.navigate('SignUp')} hitSlop={8}>
              <Text style={styles.footerLink}>Sign Up</Text>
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
    alignItems: 'center',
    paddingTop: 48,
    paddingBottom: SPACING.xxl,
  },
  brandBlockCompact: {
    paddingTop: SPACING.xl,
    paddingBottom: SPACING.lg,
  },
  brandTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 32,
    lineHeight: 38,
    letterSpacing: -0.8,
    color: COLORS.textPrimary,
  },
  brandTitleCompact: {
    fontSize: 26,
    lineHeight: 32,
  },
  subtitle: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 16,
    lineHeight: 24,
    color: COLORS.textMuted,
    marginTop: 4,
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
  inputsStack: {
    gap: SPACING.lg,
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
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    backgroundColor: COLORS.canvasLight,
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
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  loginButton: {
    marginTop: SPACING.xxl,
    minHeight: 56,
  },
  loginButtonText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
  bottomArea: {
    gap: SPACING.lg,
    paddingTop: SPACING.xxl,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.lg,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: COLORS.borderLight,
  },
  dividerText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    color: COLORS.textMuted,
  },
  socialRow: {
    flexDirection: 'row',
    gap: SPACING.lg,
  },
  socialGoogle: {
    flex: 1,
    height: 54,
    borderRadius: RADII.md,
    backgroundColor: COLORS.canvasLight,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOWS.cardSoft,
  },
  socialApple: {
    flex: 1,
    height: 54,
    borderRadius: RADII.md,
    backgroundColor: COLORS.textPrimary,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOWS.cardSoft,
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
    fontSize: 15,
    color: COLORS.textMuted,
  },
  footerLink: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
  pressed: {
    opacity: 0.8,
  },
});
