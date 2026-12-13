import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton, ScreenContainer } from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { SHADOWS } from '@/styles/shadows';
import type { AuthStackParamList } from '@/types';
import { AuthBrandLockup } from '../AuthBrandLockup';

type Props = NativeStackScreenProps<AuthStackParamList, 'RiderWelcome'>;

const LOGO_IMG = require('../../../../assets/images/ultra-rapido-logo.png');

const ROADMAP_ITEMS = [
  { num: '1', label: 'Profile Setup', desc: 'Photo, identity & DOB' },
  { num: '2', label: 'Document Upload', desc: 'Licence, RC, Aadhaar & PAN' },
  { num: '3', label: 'Vehicle Details', desc: 'Category, plate & year' },
] as const;

/**
 * Rider Sign Up Welcome screen matching Figma `Rider signup 1` (`2708:13`).
 */
export function RiderWelcomeScreen({ navigation }: Props) {
  const { authMaxWidth, horizontalPadding, isVeryCompact, isShortScreen } =
    useResponsiveLayout();

  return (
    <ScreenContainer
      scrollable
      maxWidth={authMaxWidth}
      backgroundColor={COLORS.white}
    >
      <View
        style={[
          styles.container,
          { paddingHorizontal: horizontalPadding },
        ]}
      >
        {/* Top Bar with Back Arrow & Branding */}
        <View style={styles.topRow}>
          <Pressable
            onPress={() => navigation.goBack()}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
          >
            <Ionicons name="arrow-back" size={19} color={COLORS.textPrimary} />
          </Pressable>

          <AuthBrandLockup variant="compact" />

          <View style={styles.topSpacer} />
        </View>

        {/* Rider Hero Banner Card with Illustration & Stats (Figma 2708:13) */}
        <View style={[styles.heroCard, isShortScreen && styles.heroCardCompact]}>
          <View style={styles.heroTopRow}>
            <View style={styles.earnBadge}>
              <Ionicons name="flash" size={12} color={COLORS.textPrimary} />
              <Text style={styles.earnBadgeText}>EARN IN 24 HRS</Text>
            </View>
            <View style={styles.fleetPill}>
              <Text style={styles.fleetPillText}>Join 50k+ Captains</Text>
            </View>
          </View>

          <View style={styles.illustrationRow}>
            <View style={styles.heroCopyCol}>
              <Text style={styles.heroEyebrow}>Be a Rider. Earn Your Way.</Text>
              <Text style={styles.heroPerks}>
                Instant payouts • Flexible hours • Fuel perks
              </Text>
            </View>

            <View style={styles.riderArtWrap}>
              <View style={styles.riderArtOuter}>
                <Image
                  source={LOGO_IMG}
                  style={styles.riderLogoImg}
                  resizeMode="cover"
                />
                <View style={styles.scooterOverlay}>
                  <Ionicons
                    name="bicycle"
                    size={16}
                    color={COLORS.textPrimary}
                  />
                </View>
              </View>
            </View>
          </View>
        </View>

        {/* Main Heading & Supporting Copy */}
        <View style={styles.titleBlock}>
          <Text style={[styles.heading, isVeryCompact && styles.headingCompact]}>
            Rider Signup
          </Text>
          <Text style={styles.subtitle}>
            Create your account and start earning with Ultra Rapido.
          </Text>
        </View>

        {/* 3-Step Registration Roadmap */}
        <View style={styles.roadmapCard}>
          <Text style={styles.roadmapHeader}>3 EASY ONBOARDING STEPS</Text>
          <View style={styles.roadmapList}>
            {ROADMAP_ITEMS.map((step) => (
              <View key={step.num} style={styles.roadmapRow}>
                <View style={styles.stepNumBadge}>
                  <Text style={styles.stepNumText}>{step.num}</Text>
                </View>
                <View style={styles.stepInfoCol}>
                  <Text style={styles.stepLabel}>{step.label}</Text>
                  <Text style={styles.stepDesc}>{step.desc}</Text>
                </View>
                <Ionicons
                  name="chevron-forward"
                  size={15}
                  color={COLORS.textPlaceholder}
                />
              </View>
            ))}
          </View>
        </View>

        {/* Bottom CTA & Login Link */}
        <View style={styles.bottomBlock}>
          <PrimaryButton
            label="Start Rider Registration"
            onPress={() => navigation.navigate('RiderProfileSetup')}
            rightIcon={
              <Ionicons
                name="arrow-forward"
                size={18}
                color={COLORS.textPrimary}
              />
            }
            style={styles.startButton}
            textStyle={styles.startButtonText}
          />

          <View style={styles.loginRow}>
            <Text style={styles.loginPrompt}>Already have a rider account? </Text>
            <Pressable
              onPress={() => navigation.navigate('Login', { role: 'captain' })}
              hitSlop={8}
              accessibilityRole="button"
            >
              <Text style={styles.loginLink}>Login</Text>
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
    paddingTop: SPACING.md,
    paddingBottom: SPACING.xxl,
    gap: SPACING.lg,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#F9F9FA',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topSpacer: {
    width: 38,
  },
  heroCard: {
    backgroundColor: COLORS.textPrimary,
    borderRadius: 22,
    padding: SPACING.lg,
    gap: SPACING.md,
    ...SHADOWS.darkCard,
  },
  heroCardCompact: {
    padding: SPACING.md,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  earnBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.brandYellow,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  earnBadgeText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 10.5,
    color: COLORS.textPrimary,
    letterSpacing: 0.4,
  },
  fleetPill: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  fleetPillText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 11,
    color: '#FDE68A',
  },
  illustrationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  heroCopyCol: {
    flex: 1,
    gap: 6,
  },
  heroEyebrow: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 18,
    lineHeight: 24,
    color: COLORS.white,
  },
  heroPerks: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    lineHeight: 17,
    color: '#D1D5DB',
  },
  riderArtWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  riderArtOuter: {
    width: 78,
    height: 78,
    borderRadius: 20,
    backgroundColor: COLORS.brandYellow,
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  riderLogoImg: {
    width: '100%',
    height: '100%',
    borderRadius: 16,
  },
  scooterOverlay: {
    position: 'absolute',
    bottom: -6,
    right: -6,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.brandYellow,
    borderWidth: 2,
    borderColor: COLORS.textPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleBlock: {
    gap: 4,
  },
  heading: {
    fontFamily: FONT_FAMILIES.poppinsExtraBold,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.6,
    color: COLORS.textPrimary,
  },
  headingCompact: {
    fontSize: 24,
    lineHeight: 30,
  },
  subtitle: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14.5,
    lineHeight: 22,
    color: COLORS.textMuted,
  },
  roadmapCard: {
    backgroundColor: '#F9F9FC',
    borderWidth: 1,
    borderColor: '#ECEBE6',
    borderRadius: 18,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  roadmapHeader: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 11,
    letterSpacing: 0.6,
    color: COLORS.brandGoldText,
  },
  roadmapList: {
    gap: SPACING.md,
  },
  roadmapRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#EFECE6',
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  stepNumBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.creamTag,
    borderWidth: 1,
    borderColor: '#FDE68A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 13,
    color: COLORS.brandGoldText,
  },
  stepInfoCol: {
    flex: 1,
    gap: 1,
  },
  stepLabel: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  stepDesc: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: COLORS.textMuted,
  },
  bottomBlock: {
    marginTop: 'auto',
    gap: SPACING.lg,
    paddingTop: SPACING.sm,
  },
  startButton: {
    minHeight: 56,
    borderRadius: 14,
  },
  startButtonText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 15.5,
    color: COLORS.textPrimary,
  },
  loginRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
  },
  loginPrompt: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    color: COLORS.textMuted,
  },
  loginLink: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 14,
    color: COLORS.brandGoldText,
    textDecorationLine: 'underline',
  },
  pressed: {
    opacity: 0.78,
  },
});
