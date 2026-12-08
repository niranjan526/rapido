import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import {
  Image,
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
 * Fills compact/mobile viewports edge-to-edge and centers inside a vertical mobile
 * frame on tablet/desktop screens so the Figma portrait layout stays intact.
 */
export function WelcomeScreen({ navigation }: Props) {
  const { width, height, isVeryCompact } = useResponsiveLayout();

  const showMobileFrame = width >= 520;
  const frameWidth = showMobileFrame ? Math.min(width - 32, 430) : width;
  const frameHeight = showMobileFrame ? Math.min(height - 24, 860) : height;

  const isCompactWidth = isVeryCompact || frameWidth < 360;
  const isShortFrame = frameHeight < 700;
  const isTightHeight = frameHeight < 620;
  const framePadding = isCompactWidth ? 16 : 22;

  const logoSize = isTightHeight
    ? 66
    : isShortFrame || isCompactWidth
    ? 80
    : 108;

  const headlineFontSize = Math.min(
    36,
    Math.max(23, Math.round(Math.min(frameWidth * 0.082, frameHeight * 0.048)))
  );
  const headlineLineHeight = Math.round(headlineFontSize * 1.16);

  const ctaMinHeight = isTightHeight
    ? 46
    : isShortFrame || isCompactWidth
    ? 48
    : 56;
  const ctaFontSize = isTightHeight || isCompactWidth ? 16 : isShortFrame ? 18 : 20;

  const heroSection = (
    <View
      style={[
        styles.heroColumn,
        (isShortFrame || isCompactWidth) && styles.heroColumnCompact,
      ]}
    >
      <View
        style={[
          styles.logoCircle,
          { width: logoSize, height: logoSize },
        ]}
      >
        <Image source={LOGO_IMG} style={styles.logo} resizeMode="cover" />
      </View>

      <View style={styles.centerBlock}>
        <Text
          style={[
            styles.headlineWhite,
            {
              fontSize: headlineFontSize,
              lineHeight: headlineLineHeight,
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
            },
          ]}
        >
          {'WAY TO\nCOMMUTE'}
        </Text>

        <View
          style={[
            styles.taglineCard,
            (isCompactWidth || isShortFrame) && styles.taglineCardCompact,
          ]}
        >
          <Text
            style={[
              styles.taglineYellow,
              (isCompactWidth || isShortFrame) && styles.taglineCompactText,
            ]}
          >
            The Yellow Line of Your City.
          </Text>
          <Text
            style={[
              styles.taglineWhite,
              (isCompactWidth || isShortFrame) && styles.taglineCompactText,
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
        (isCompactWidth || isShortFrame) && styles.bottomBlockCompact,
      ]}
    >
      <View style={styles.statPill}>
        <Ionicons name="people" size={16} color={COLORS.brandHeroYellow} />
        <Text
          style={[
            styles.statText,
            isCompactWidth && styles.statTextCompact,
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
              size={isCompactWidth ? 18 : 20}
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
          (isCompactWidth || isShortFrame) && styles.safetyBannerCompact,
        ]}
      >
        <Ionicons
          name="shield-checkmark"
          size={isCompactWidth || isShortFrame ? 18 : 20}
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
    <View style={[styles.viewport, showMobileFrame && styles.viewportFramed]}>
      <View
        style={[
          styles.frameBase,
          showMobileFrame
            ? [
                styles.mobileFrameCard,
                { width: frameWidth, height: frameHeight },
              ]
            : styles.frameFull,
        ]}
      >
        <Image source={WELCOME_BG} style={styles.bgImage} resizeMode="cover" />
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
                paddingHorizontal: framePadding,
                paddingTop: isTightHeight
                  ? SPACING.sm
                  : isShortFrame
                  ? SPACING.md
                  : SPACING.xl,
                paddingBottom: isTightHeight
                  ? SPACING.sm
                  : isShortFrame
                  ? SPACING.md
                  : SPACING.xxl,
              },
            ]}
            showsVerticalScrollIndicator={false}
          >
            <View
              style={[
                styles.innerFrame,
                (isShortFrame || isCompactWidth) && styles.innerFrameCompact,
              ]}
            >
              {heroSection}
              {actionsSection}
            </View>
          </ScrollView>
        </SafeAreaView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  viewport: {
    flex: 1,
    width: '100%',
    height: '100%',
    backgroundColor: COLORS.black,
    overflow: 'hidden',
  },
  viewportFramed: {
    backgroundColor: '#0A0A0D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  frameBase: {
    backgroundColor: COLORS.black,
    overflow: 'hidden',
  },
  frameFull: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  mobileFrameCard: {
    flexGrow: 0,
    flexShrink: 0,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  bgImage: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: '100%',
    height: '100%',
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
    gap: SPACING.md,
  },
  innerFrameCompact: {
    gap: SPACING.sm,
  },
  heroColumn: {
    alignItems: 'center',
    gap: SPACING.md,
  },
  heroColumnCompact: {
    gap: SPACING.sm,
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
  headlineWhite: {
    fontFamily: FONT_FAMILIES.interExtraBold,
    letterSpacing: -1,
    color: COLORS.white,
    textAlign: 'center',
    textTransform: 'uppercase',
    flexShrink: 1,
  },
  headlineYellow: {
    fontFamily: FONT_FAMILIES.interExtraBold,
    letterSpacing: -1,
    color: COLORS.brandHeroYellow,
    textAlign: 'center',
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
    marginTop: SPACING.sm,
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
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
  bottomBlock: {
    width: '100%',
    alignItems: 'center',
    gap: SPACING.lg,
  },
  bottomBlockCompact: {
    gap: SPACING.sm + 2,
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
