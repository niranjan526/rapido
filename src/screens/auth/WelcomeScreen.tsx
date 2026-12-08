import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import {
  Image,
  ImageBackground,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import type { AuthStackParamList } from '@/types';

type Props = NativeStackScreenProps<AuthStackParamList, 'Welcome'>;

const WELCOME_BG = require('../../../assets/images/welcome-bg.png');
const LOGO_IMG = require('../../../assets/images/ultra-rapido-logo.png');

/**
 * Responsive Welcome / landing screen matching Figma `starting point` (`351:652`).
 * Uses a vertical stack on mobile/tablet and a balanced two-column hero on desktop.
 */
export function WelcomeScreen({ navigation }: Props) {
  const {
    width,
    isVeryCompact,
    isCompactMobile,
    isShortScreen,
    isDesktop,
    horizontalPadding,
    heroMaxWidth,
  } = useResponsiveLayout();

  const logoSize = isDesktop
    ? 132
    : isShortScreen || isVeryCompact
    ? 78
    : isCompactMobile
    ? 96
    : 118;

  const headlineFontSize = isDesktop
    ? 46
    : Math.min(40, Math.max(25, Math.round(width * 0.088)));
  const headlineLineHeight = Math.round(headlineFontSize * 1.18);

  const ctaMinHeight = isVeryCompact || isShortScreen ? 48 : isDesktop ? 60 : 56;
  const ctaFontSize = isVeryCompact ? 16 : isCompactMobile ? 18 : 21;

  const heroSection = (
    <View style={[styles.heroColumn, isDesktop && styles.desktopLeftCol]}>
      <View
        style={[
          styles.logoCircle,
          { width: logoSize, height: logoSize },
        ]}
      >
        <Image source={LOGO_IMG} style={styles.logo} resizeMode="cover" />
      </View>

      <View
        style={[
          styles.centerBlock,
          isDesktop && styles.desktopCenterBlock,
        ]}
      >
        <Text
          style={[
            styles.headlineWhite,
            {
              fontSize: headlineFontSize,
              lineHeight: headlineLineHeight,
              textAlign: isDesktop ? 'left' : 'center',
            },
          ]}
        >
          {"YOUR CITY'S\nSMARTEST"}
        </Text>
        <Text
          style={[
            styles.headlineYellow,
            {
              fontSize: headlineFontSize,
              lineHeight: headlineLineHeight,
              textAlign: isDesktop ? 'left' : 'center',
            },
          ]}
        >
          {'WAY TO\nCOMMUTE'}
        </Text>

        <View
          style={[
            styles.taglineCard,
            isVeryCompact && styles.taglineCardCompact,
            isDesktop && styles.desktopTaglineCard,
          ]}
        >
          <Text
            style={[
              styles.taglineYellow,
              isVeryCompact && styles.taglineCompactText,
              isDesktop && styles.desktopTextLeft,
            ]}
          >
            The Yellow Line of Your City.
          </Text>
          <Text
            style={[
              styles.taglineWhite,
              isVeryCompact && styles.taglineCompactText,
              isDesktop && styles.desktopTextLeft,
            ]}
          >
            Fast, energetic, and always on time.
          </Text>
        </View>
      </View>
    </View>
  );

  const actionsSection = (
    <View
      style={[
        styles.bottomBlock,
        isVeryCompact && styles.bottomBlockCompact,
        isDesktop && styles.desktopRightCol,
      ]}
    >
      <View style={styles.statPill}>
        <Ionicons name="people" size={16} color={COLORS.brandHeroYellow} />
        <Text
          style={[
            styles.statText,
            isVeryCompact && styles.statTextCompact,
          ]}
        >
          10M+ Happy Commuters
        </Text>
      </View>

      <View style={styles.ctaShadowWrap}>
        <PrimaryButton
          label="GET STARTED"
          variant="hero"
          onPress={() => navigation.navigate('Login')}
          rightIcon={
            <Ionicons
              name="arrow-forward"
              size={isVeryCompact ? 18 : 20}
              color={COLORS.brandDarkGoldText}
            />
          }
          style={{ ...styles.ctaButton, minHeight: ctaMinHeight }}
          textStyle={{
            ...styles.ctaText,
            fontSize: ctaFontSize,
            lineHeight: ctaFontSize + 6,
          }}
        />
      </View>

      <View
        style={[
          styles.safetyBanner,
          isVeryCompact && styles.safetyBannerCompact,
        ]}
      >
        <Ionicons
          name="shield-checkmark"
          size={isVeryCompact ? 18 : 20}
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
  );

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
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={[
              styles.scrollContent,
              {
                paddingHorizontal: horizontalPadding,
                paddingTop: isShortScreen ? SPACING.sm : SPACING.lg,
                paddingBottom: isShortScreen ? SPACING.lg : SPACING.xxl,
              },
            ]}
            showsVerticalScrollIndicator={false}
          >
            <View
              style={[
                styles.innerFrame,
                { maxWidth: heroMaxWidth },
                isDesktop && styles.desktopGrid,
              ]}
            >
              {heroSection}
              {actionsSection}
            </View>
          </ScrollView>
        </SafeAreaView>
      </ImageBackground>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    width: '100%',
    backgroundColor: COLORS.black,
    overflow: 'hidden',
  },
  bgImage: {
    flex: 1,
    width: '100%',
  },
  bgImageOpacity: {
    opacity: 0.6,
  },
  safeArea: {
    flex: 1,
    width: '100%',
  },
  scroll: {
    flex: 1,
    width: '100%',
  },
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  innerFrame: {
    width: '100%',
    flexGrow: 1,
    justifyContent: 'space-between',
    gap: SPACING.lg,
  },
  desktopGrid: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 48,
  },
  heroColumn: {
    alignItems: 'center',
    gap: SPACING.md,
  },
  desktopLeftCol: {
    flex: 1.15,
    alignItems: 'flex-start',
    gap: SPACING.xl,
  },
  desktopRightCol: {
    flex: 0.85,
    maxWidth: 440,
  },
  logoCircle: {
    borderRadius: RADII.pill,
    overflow: 'hidden',
    backgroundColor: COLORS.black,
  },
  logo: {
    width: '100%',
    height: '100%',
  },
  centerBlock: {
    width: '100%',
    alignItems: 'center',
  },
  desktopCenterBlock: {
    alignItems: 'flex-start',
  },
  headlineWhite: {
    fontFamily: FONT_FAMILIES.interExtraBold,
    letterSpacing: -1,
    color: COLORS.white,
    textTransform: 'uppercase',
    flexShrink: 1,
  },
  headlineYellow: {
    fontFamily: FONT_FAMILIES.interExtraBold,
    letterSpacing: -1,
    color: COLORS.brandHeroYellow,
    textTransform: 'uppercase',
    marginTop: 4,
    flexShrink: 1,
  },
  taglineCard: {
    width: '100%',
    maxWidth: 384,
    marginTop: SPACING.md,
    backgroundColor: 'rgba(28, 27, 27, 0.55)',
    borderWidth: 1,
    borderColor: 'rgba(28, 27, 27, 0.25)',
    borderRadius: RADII.sm,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.lg,
    alignItems: 'center',
  },
  taglineCardCompact: {
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
  },
  desktopTaglineCard: {
    maxWidth: 440,
    alignItems: 'flex-start',
  },
  taglineYellow: {
    fontFamily: FONT_FAMILIES.interRegular,
    fontSize: 16,
    lineHeight: 23,
    color: COLORS.brandHeroYellow,
    textAlign: 'center',
  },
  taglineWhite: {
    fontFamily: FONT_FAMILIES.interRegular,
    fontSize: 15,
    lineHeight: 21,
    color: 'rgba(255, 255, 255, 0.9)',
    textAlign: 'center',
  },
  taglineCompactText: {
    fontSize: 13.5,
    lineHeight: 19,
  },
  desktopTextLeft: {
    textAlign: 'left',
  },
  bottomBlock: {
    width: '100%',
    alignItems: 'center',
    gap: SPACING.lg,
  },
  bottomBlockCompact: {
    gap: SPACING.md,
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
    maxWidth: '100%',
  },
  statText: {
    fontFamily: FONT_FAMILIES.interBold,
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.white,
    flexShrink: 1,
  },
  statTextCompact: {
    fontSize: 12,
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
  },
  ctaText: {
    textAlign: 'center',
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
  safetyBannerCompact: {
    padding: SPACING.md,
    gap: SPACING.sm,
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
    flexShrink: 1,
  },
});
