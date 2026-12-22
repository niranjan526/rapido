import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { PrimaryButton, ScreenContainer } from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { SHADOWS } from '@/styles/shadows';
import type { AuthStackParamList } from '@/types';
import { AuthBrandLockup } from './AuthBrandLockup';

type Props = NativeStackScreenProps<AuthStackParamList, 'VerificationComplete'>;

interface MobilityPerk {
  title: string;
  sub: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconColor: string;
  iconBg: string;
}

const LOGIN_PERKS: MobilityPerk[] = [
  {
    title: 'Instant Ride',
    sub: 'Fast pickups',
    icon: 'flash',
    iconColor: COLORS.brandGoldText,
    iconBg: COLORS.creamTag,
  },
  {
    title: 'Safe Trips',
    sub: 'Verified fleet',
    icon: 'shield-checkmark',
    iconColor: COLORS.successGreen,
    iconBg: '#E8F7EE',
  },
  {
    title: 'Ultra Pass',
    sub: 'Daily savings',
    icon: 'ticket-outline',
    iconColor: COLORS.brandGoldText,
    iconBg: COLORS.creamTag,
  },
];

const SIGNUP_PERKS: MobilityPerk[] = [
  {
    title: 'Zero Wait',
    sub: 'Nearby fleet',
    icon: 'flash',
    iconColor: COLORS.brandGoldText,
    iconBg: COLORS.creamTag,
  },
  {
    title: 'Safety First',
    sub: 'Live ride PIN',
    icon: 'shield-checkmark',
    iconColor: COLORS.successGreen,
    iconBg: '#E8F7EE',
  },
  {
    title: 'Pass Perks',
    sub: 'Zero surge',
    icon: 'ticket-outline',
    iconColor: COLORS.brandGoldText,
    iconBg: COLORS.creamTag,
  },
];

/**
 * Login / Sign Up completion screen matching Figma `c-lgoin` (`125:443`) and
 * `c-verfication complete` (`250:362`).
 */
export function VerificationCompleteScreen({ route }: Props) {
  const { authMaxWidth, horizontalPadding, isShortScreen, isVeryCompact } =
    useResponsiveLayout();
  const { completeCustomerSignUp, signInCustomer, user } = useAppState();
  const isLogin = route.params?.mode === 'login';

  const heading = isLogin ? 'Account Logged In' : 'Account Created Successfully';
  const subtitle = isLogin
    ? 'Welcome back! Your journey continues.'
    : 'Welcome to Ultra Rapido! Your account is verified and ready for your first ride.';
  const readinessNote = isLogin
    ? 'Saved places, Ultra Passes & ride wallet are ready'
    : 'First-ride perks unlocked for your customer account';
  const ctaLabel = isLogin ? 'Continue' : 'Get Started';
  const perks = isLogin ? LOGIN_PERKS : SIGNUP_PERKS;

  const compact = isShortScreen || isVeryCompact;
  const outerSize = compact ? 92 : 112;
  const midSize = compact ? 70 : 84;
  const innerSize = compact ? 48 : 56;

  const handleContinue = () => {
    if (isLogin) {
      void signInCustomer({ identifier: user.phone || user.email, rememberMe: true });
      return;
    }
    void completeCustomerSignUp();
  };

  return (
    <ScreenContainer
      scrollable
      maxWidth={authMaxWidth}
      backgroundColor="#F9F9FC"
    >
      <View style={styles.root}>
        <AuthBrandLockup variant="header" />

        <View
          style={[
            styles.main,
            { paddingHorizontal: horizontalPadding },
            compact && styles.mainCompact,
          ]}
        >
          <View style={[styles.successCard, compact && styles.successCardCompact]}>
            {/* Concentric Yellow + White + Green Checkmark Medallion */}
            <View
              style={[
                styles.medallionOuter,
                {
                  width: outerSize,
                  height: outerSize,
                  borderRadius: outerSize / 2,
                },
              ]}
            >
              <View
                style={[
                  styles.medallionYellow,
                  {
                    width: midSize,
                    height: midSize,
                    borderRadius: midSize / 2,
                  },
                ]}
              >
                <View
                  style={[
                    styles.medallionInner,
                    {
                      width: innerSize,
                      height: innerSize,
                      borderRadius: innerSize / 2,
                    },
                  ]}
                >
                  <Ionicons
                    name="checkmark"
                    size={compact ? 26 : 30}
                    color={COLORS.successGreen}
                  />
                </View>
              </View>
            </View>

            <View style={styles.messageBlock}>
              <View style={styles.verifiedPill}>
                <View style={styles.verifiedDot} />
                <Text style={styles.verifiedPillText}>
                  CUSTOMER ACCOUNT • VERIFIED
                </Text>
              </View>

              <Text
                style={[styles.heading, isVeryCompact && styles.headingCompact]}
              >
                {heading}
              </Text>
              <Text style={styles.subtitle}>{subtitle}</Text>
            </View>

            <View style={styles.cardDivider} />

            <View style={styles.perksRow}>
              {perks.map((perk) => (
                <View key={perk.title} style={styles.perkCard}>
                  <View
                    style={[
                      styles.perkIconCircle,
                      { backgroundColor: perk.iconBg },
                    ]}
                  >
                    <Ionicons
                      name={perk.icon}
                      size={15}
                      color={perk.iconColor}
                    />
                  </View>
                  <Text style={styles.perkTitle} numberOfLines={1}>
                    {perk.title}
                  </Text>
                  <Text style={styles.perkSub} numberOfLines={1}>
                    {perk.sub}
                  </Text>
                </View>
              ))}
            </View>
          </View>

          <View style={styles.readinessBanner}>
            <View style={styles.readinessDot} />
            <Text style={styles.readinessText}>{readinessNote}</Text>
          </View>
        </View>

        <View style={[styles.footer, { paddingHorizontal: horizontalPadding }]}>
          <PrimaryButton
            label={ctaLabel}
            onPress={handleContinue}
            rightIcon={
              <Ionicons
                name="arrow-forward"
                size={18}
                color={COLORS.textPrimary}
              />
            }
            style={styles.continueButton}
            textStyle={styles.continueText}
          />
        </View>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'space-between',
  },
  main: {
    flex: 1,
    justifyContent: 'center',
    paddingVertical: SPACING.xl,
    gap: SPACING.lg,
  },
  mainCompact: {
    paddingVertical: SPACING.md,
    gap: SPACING.md,
  },
  successCard: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#ECEBE6',
    borderRadius: 24,
    paddingTop: 28,
    paddingBottom: 22,
    paddingHorizontal: SPACING.xl,
    alignItems: 'center',
    gap: SPACING.lg,
    ...SHADOWS.card,
  },
  successCardCompact: {
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.lg,
    paddingHorizontal: SPACING.lg,
    gap: SPACING.md,
  },
  medallionOuter: {
    backgroundColor: COLORS.creamTag,
    borderWidth: 1.5,
    borderColor: '#FDE68A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  medallionYellow: {
    backgroundColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOWS.buttonYellow,
  },
  medallionInner: {
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  messageBlock: {
    alignItems: 'center',
    gap: 10,
  },
  verifiedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#E8F7EE',
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  verifiedDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.successGreen,
  },
  verifiedPillText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 10.5,
    lineHeight: 14,
    letterSpacing: 0.4,
    color: '#157347',
  },
  heading: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 25,
    lineHeight: 32,
    letterSpacing: -0.5,
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
  headingCompact: {
    fontSize: 22,
    lineHeight: 28,
  },
  subtitle: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14.5,
    lineHeight: 22,
    color: COLORS.textSecondary,
    textAlign: 'center',
    paddingHorizontal: SPACING.xs,
  },
  cardDivider: {
    width: '100%',
    height: 1,
    backgroundColor: '#F1EFEA',
  },
  perksRow: {
    flexDirection: 'row',
    width: '100%',
    gap: SPACING.sm,
  },
  perkCard: {
    flex: 1,
    backgroundColor: '#FFFDF5',
    borderWidth: 1,
    borderColor: '#F3EAD0',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 5,
  },
  perkIconCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  perkTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 11.5,
    lineHeight: 15,
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
  perkSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 10,
    lineHeight: 13,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  readinessBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 14,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  readinessDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.successGreen,
  },
  readinessText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 12.5,
    lineHeight: 18,
    color: '#166534',
  },
  footer: {
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderTopColor: '#ECEBE6',
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.xxl,
  },
  continueButton: {
    minHeight: 56,
    borderRadius: 14,
  },
  continueText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 15.5,
    letterSpacing: 0.2,
    color: COLORS.textPrimary,
  },
});
