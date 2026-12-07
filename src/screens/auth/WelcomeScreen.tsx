import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Image, ImageBackground, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import type { AuthStackParamList } from '@/types';

type Props = NativeStackScreenProps<AuthStackParamList, 'Welcome'>;

const WELCOME_BG = require('../../../assets/images/welcome-bg.png');
const LOGO_IMG = require('../../../assets/images/ultra-rapido-logo.png');

/**
 * Welcome / landing screen matching Figma `starting point` (`351:652`).
 */
export function WelcomeScreen({ navigation }: Props) {
  return (
    <View style={styles.root}>
      <ImageBackground
        source={WELCOME_BG}
        style={styles.bgImage}
        imageStyle={styles.bgImageOpacity}
        resizeMode="cover"
      >
        <LinearGradient
          colors={['rgba(0,0,0,0.4)', 'rgba(0,0,0,0.2)', 'rgba(0,0,0,0.9)']}
          locations={[0, 0.5, 1]}
          style={StyleSheet.absoluteFill}
        />

        <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
          <View style={styles.logoWrap}>
            <View style={styles.logoCircle}>
              <Image source={LOGO_IMG} style={styles.logo} resizeMode="cover" />
            </View>
          </View>

          <View style={styles.centerBlock}>
            <Text style={styles.headlineWhite}>{"YOUR CITY'S\nSMARTEST"}</Text>
            <Text style={styles.headlineYellow}>{'WAY TO\nCOMMUTE'}</Text>

            <View style={styles.taglineCard}>
              <Text style={styles.taglineYellow}>The Yellow Line of Your City.</Text>
              <Text style={styles.taglineWhite}>
                Fast, energetic, and always on time.
              </Text>
            </View>
          </View>

          <View style={styles.bottomBlock}>
            <View style={styles.statPill}>
              <Ionicons name="people" size={16} color={COLORS.brandHeroYellow} />
              <Text style={styles.statText}>10M+ Happy Commuters</Text>
            </View>

            <View style={styles.ctaShadowWrap}>
              <PrimaryButton
                label="GET STARTED"
                variant="hero"
                onPress={() => navigation.navigate('Login')}
                rightIcon={
                  <Ionicons
                    name="arrow-forward"
                    size={20}
                    color={COLORS.brandDarkGoldText}
                  />
                }
                style={styles.ctaButton}
                textStyle={styles.ctaText}
              />
            </View>

            <View style={styles.safetyBanner}>
              <Ionicons
                name="shield-checkmark"
                size={20}
                color={COLORS.safetyBlueText}
                style={styles.safetyIcon}
              />
              <View style={styles.safetyTextBlock}>
                <Text style={styles.safetyTitle}>Safety First</Text>
                <Text style={styles.safetyBody}>
                  Helmets provided for every ride. Your safety is our priority.
                </Text>
              </View>
            </View>
          </View>
        </SafeAreaView>
      </ImageBackground>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.black,
  },
  bgImage: {
    flex: 1,
  },
  bgImageOpacity: {
    opacity: 0.6,
  },
  safeArea: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.xxl,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.xxl,
  },
  logoWrap: {
    alignItems: 'center',
    paddingTop: SPACING.md,
  },
  logoCircle: {
    width: 120,
    height: 120,
    borderRadius: RADII.pill,
    overflow: 'hidden',
    backgroundColor: COLORS.black,
  },
  logo: {
    width: '100%',
    height: '100%',
  },
  centerBlock: {
    alignItems: 'center',
  },
  headlineWhite: {
    fontFamily: FONT_FAMILIES.interExtraBold,
    fontSize: 40,
    lineHeight: 48,
    letterSpacing: -1,
    color: COLORS.white,
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  headlineYellow: {
    fontFamily: FONT_FAMILIES.interExtraBold,
    fontSize: 40,
    lineHeight: 48,
    letterSpacing: -1,
    color: COLORS.brandHeroYellow,
    textAlign: 'center',
    textTransform: 'uppercase',
    marginTop: 4,
  },
  taglineCard: {
    marginTop: SPACING.lg,
    backgroundColor: 'rgba(28, 27, 27, 0.55)',
    borderWidth: 1,
    borderColor: 'rgba(28, 27, 27, 0.25)',
    borderRadius: RADII.sm,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.lg,
    alignItems: 'center',
  },
  taglineYellow: {
    fontFamily: FONT_FAMILIES.interRegular,
    fontSize: 16,
    lineHeight: 24,
    color: COLORS.brandHeroYellow,
    textAlign: 'center',
  },
  taglineWhite: {
    fontFamily: FONT_FAMILIES.interRegular,
    fontSize: 15,
    lineHeight: 22,
    color: 'rgba(255, 255, 255, 0.9)',
    textAlign: 'center',
  },
  bottomBlock: {
    alignItems: 'center',
    gap: SPACING.lg,
  },
  statPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: 'rgba(28, 27, 27, 0.8)',
    borderWidth: 1,
    borderColor: 'rgba(246, 211, 45, 0.3)',
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
  },
  statText: {
    fontFamily: FONT_FAMILIES.interBold,
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.white,
  },
  ctaShadowWrap: {
    width: '100%',
    backgroundColor: COLORS.borderHeroDark,
    borderRadius: RADII.sm,
    paddingBottom: 4,
    paddingRight: 4,
  },
  ctaButton: {
    width: '100%',
    minHeight: 60,
  },
  ctaText: {
    fontSize: 21,
    lineHeight: 28,
  },
  safetyBanner: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.md,
    backgroundColor: COLORS.safetyBlueBg,
    borderWidth: 2,
    borderColor: COLORS.safetyBlue,
    borderRadius: RADII.sm,
    padding: SPACING.lg,
  },
  safetyIcon: {
    marginTop: 2,
  },
  safetyTextBlock: {
    flex: 1,
    gap: 2,
  },
  safetyTitle: {
    fontFamily: FONT_FAMILIES.interBold,
    fontSize: 12,
    lineHeight: 16,
    color: COLORS.safetyBlueText,
  },
  safetyBody: {
    fontFamily: FONT_FAMILIES.interMedium,
    fontSize: 12,
    lineHeight: 16,
    color: COLORS.safetyBlueText,
  },
});
