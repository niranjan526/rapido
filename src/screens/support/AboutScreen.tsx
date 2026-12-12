import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { type ExtraFigmaIconName, FigmaIcon, ScreenContainer } from '@/components';
import { COLORS, FONT_FAMILIES } from '@/constants/theme';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'About'>;

interface FeatureRow {
  title: string;
  icon: ExtraFigmaIconName;
  w: number;
  h: number;
  onPress: () => void;
}

/**
 * About screen matching Figma Prototype node `1750:202`.
 */
export function AboutScreen({ navigation }: Props) {
  const features: FeatureRow[] = [
    {
      title: 'Ride Booking',
      icon: 'about-ride',
      w: 18,
      h: 16,
      onPress: () => navigation.navigate('MainTabs', { screen: 'HomeTab' }),
    },
    {
      title: 'Monthly Pass',
      icon: 'about-pass',
      w: 18,
      h: 20,
      onPress: () => navigation.navigate('MainTabs', { screen: 'PassesTab' }),
    },
    {
      title: 'Ride Tracking',
      icon: 'about-track',
      w: 16,
      h: 20,
      onPress: () => navigation.navigate('MainTabs', { screen: 'TripsTab' }),
    },
    {
      title: 'Safety Center',
      icon: 'about-safety',
      w: 16,
      h: 20,
      onPress: () => navigation.navigate('SafetyCenter'),
    },
    {
      title: 'Emergency Assistance',
      icon: 'about-sos',
      w: 18,
      h: 18,
      onPress: () => navigation.navigate('EmergencyAlert', { mode: 'standard' }),
    },
    {
      title: 'Trusted Contacts',
      icon: 'about-contacts',
      w: 22,
      h: 16,
      onPress: () => navigation.navigate('TrustedContacts'),
    },
    {
      title: 'Help & Support',
      icon: 'about-support',
      w: 20,
      h: 20,
      onPress: () => navigation.navigate('ContactSupport'),
    },
  ];

  return (
    <ScreenContainer scrollable backgroundColor={COLORS.white} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable
          onPress={() => navigation.goBack()}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}>
          <FigmaIcon name="about-back" width={16} height={16} />
        </Pressable>
        <Text style={styles.headerTitle}>About</Text>
      </View>

      <View style={styles.main}>
        <View style={styles.heroSection}>
          <View style={styles.heroCircle}>
            <FigmaIcon name="about-logo" width={27} height={27} />
          </View>
          <Text style={styles.heroTitle}>About This Project</Text>
          <Text style={styles.heroSubtitle}>
            A smart and user-friendly ride booking platform designed to make daily travel simple, convenient, and safe.
          </Text>
        </View>

        <View style={styles.featuresSection}>
          <Text style={styles.sectionHeading}>Key Features</Text>
          <View style={styles.featuresCard}>
            {features.map((item, index) => (
              <Pressable
                key={item.title}
                onPress={item.onPress}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.featureRow,
                  index < features.length - 1 && styles.featureDivider,
                  pressed && styles.rowPressed,
                ]}>
                <View style={styles.featureIconSlot}>
                  <FigmaIcon name={item.icon} width={item.w} height={item.h} />
                </View>
                <Text style={styles.featureLabel}>{item.title}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.purposeCard}>
          <Text style={styles.sectionHeading}>Our Purpose</Text>
          <Text style={styles.purposeText}>
            Our goal is to provide a convenient and safer travel experience by combining ride booking, travel management, and essential safety features in one application.
          </Text>
        </View>

        <Pressable
          onPress={() => navigation.navigate('TermsAndConditions')}
          style={({ pressed }) => [styles.versionWrap, pressed && styles.pressed]}>
          <Text style={styles.versionText}>Version 1.0.0</Text>
        </Pressable>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    height: 48,
    backgroundColor: '#FCF9F8',
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 1,
    elevation: 1,
  },
  backBtn: {
    width: 36,
    height: 48,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  headerTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.22,
    color: '#1C1B1B',
  },
  main: {
    paddingHorizontal: 20,
    paddingVertical: 24,
    gap: 24,
  },
  heroSection: {
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  heroCircle: {
    width: 64,
    height: 64,
    borderRadius: 9999,
    backgroundColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  heroTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.56,
    color: '#1C1B1B',
    textAlign: 'center',
    marginBottom: 8,
  },
  heroSubtitle: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    lineHeight: 20,
    color: '#4E4633',
    textAlign: 'center',
  },
  featuresSection: {
    gap: 12,
  },
  sectionHeading: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.22,
    color: '#1C1B1B',
  },
  featuresCard: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
    overflow: 'hidden',
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    padding: 16,
  },
  featureDivider: {
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(229, 226, 225, 0.3)',
  },
  featureIconSlot: {
    width: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureLabel: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 16,
    lineHeight: 24,
    color: '#1C1B1B',
  },
  purposeCard: {
    backgroundColor: COLORS.white,
    borderLeftWidth: 4,
    borderLeftColor: COLORS.brandYellow,
    borderRadius: 12,
    paddingLeft: 20,
    paddingRight: 20,
    paddingVertical: 20,
    gap: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  purposeText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    lineHeight: 22.75,
    color: '#4E4633',
  },
  versionWrap: {
    paddingTop: 12,
    paddingBottom: 12,
    alignItems: 'center',
  },
  versionText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.6,
    color: '#807661',
  },
  rowPressed: {
    backgroundColor: '#FAF8F6',
  },
  pressed: {
    opacity: 0.8,
  },
});
