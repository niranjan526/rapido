import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { type ExtraFigmaIconName, FigmaIcon, ScreenContainer } from '@/components';
import { COLORS, FONT_FAMILIES } from '@/constants/theme';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'SafetyTips'>;

interface TipItemSpec {
  title: string;
  body: string;
  icon: ExtraFigmaIconName;
  w: number;
  h: number;
  isEmergency?: boolean;
  onPress?: () => void;
}

/**
 * Safety Tips screen matching Figma Prototype node `1710:115`.
 */
export function SafetyTipsScreen({ navigation }: Props) {
  const tips: TipItemSpec[] = [
    {
      title: 'Verify Your Ride',
      body: 'Check the vehicle number and driver details before getting in.',
      icon: 'stip-1',
      w: 18,
      h: 18,
      onPress: () => navigation.navigate('VerifyRide', {}),
    },
    {
      title: 'Share Your Ride',
      body: 'Share your live ride details with a trusted contact when needed.',
      icon: 'stip-2',
      w: 15,
      h: 17,
      onPress: () => navigation.navigate('ShareRideDetails', {}),
    },
    {
      title: 'Stay Alert',
      body: 'Keep your belongings secure and stay aware of your surroundings.',
      icon: 'stip-3',
      w: 18,
      h: 13,
      onPress: () => navigation.navigate('TrustedContacts'),
    },
    {
      title: 'Meet in a Safe Place',
      body: 'Choose a well-lit and public pickup or drop-off location.',
      icon: 'stip-4',
      w: 13,
      h: 17,
      onPress: () => navigation.navigate('MeetInSafePlace'),
    },
    {
      title: 'Use Emergency Help',
      body: 'Use the emergency/SOS feature if you feel unsafe.',
      icon: 'stip-5',
      w: 18,
      h: 8,
      isEmergency: true,
      onPress: () => navigation.navigate('EmergencyAlert', { mode: 'standard' }),
    },
  ];

  return (
    <ScreenContainer scrollable backgroundColor={COLORS.white} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable
          onPress={() => navigation.goBack()}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}>
          <FigmaIcon name="stip-back" width={16} height={16} />
        </Pressable>
        <Text style={styles.headerTitle}>Safety Tips</Text>
        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.main}>
        <View style={styles.introCard}>
          <View style={styles.heroCircle}>
            <FigmaIcon name="stip-hero" width={20} height={25} />
          </View>
          <Text style={styles.introTitle}>Stay Safe on Every Ride</Text>
          <Text style={styles.introBody}>
            Simple tips to help you have a safer and more comfortable ride.
          </Text>
        </View>

        <View style={styles.cardsList}>
          {tips.map((tip) => (
            <Pressable
              key={tip.title}
              onPress={tip.onPress}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.tipCard,
                tip.isEmergency && styles.tipCardEmergency,
                pressed && styles.pressed,
              ]}>
              <View
                style={[
                  styles.tipIconCircle,
                  tip.isEmergency && styles.tipIconCircleEmergency,
                ]}>
                <FigmaIcon name={tip.icon} width={tip.w} height={tip.h} />
              </View>
              <View style={styles.tipTextCol}>
                <Text style={styles.tipTitle}>{tip.title}</Text>
                <Text style={styles.tipDesc}>{tip.body}</Text>
              </View>
              <FigmaIcon name="stip-chev" width={6} height={9} />
            </Pressable>
          ))}
        </View>

        <Text style={styles.footerText}>
          Your safety is our priority. Always stay alert during your journey.
        </Text>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    height: 56,
    backgroundColor: '#FCF9F8',
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 1,
    elevation: 1,
  },
  backBtn: {
    width: 32,
    height: 44,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  headerTitle: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.22,
    color: '#1C1B1B',
  },
  headerSpacer: {
    width: 32,
  },
  main: {
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 28,
    gap: 24,
  },
  introCard: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#F0EDED',
    borderRadius: 12,
    padding: 25,
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  heroCircle: {
    width: 64,
    height: 64,
    borderRadius: 9999,
    backgroundColor: '#FFDF90',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  introTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 16,
    lineHeight: 24,
    color: '#1C1B1B',
    textAlign: 'center',
    marginBottom: 8,
  },
  introBody: {
    maxWidth: 280,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    lineHeight: 20,
    color: '#4E4633',
    textAlign: 'center',
  },
  cardsList: {
    gap: 12,
  },
  tipCard: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#F0EDED',
    borderRadius: 8,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  tipCardEmergency: {
    borderColor: '#FFDAD6',
  },
  tipIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 9999,
    backgroundColor: '#F0EDED',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tipIconCircleEmergency: {
    backgroundColor: '#FFDAD6',
  },
  tipTextCol: {
    flex: 1,
    gap: 4,
  },
  tipTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 16,
    lineHeight: 24,
    color: '#1C1B1B',
  },
  tipDesc: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    lineHeight: 20,
    color: '#4E4633',
  },
  footerText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    lineHeight: 20,
    color: '#4E4633',
    textAlign: 'center',
    paddingVertical: 12,
  },
  pressed: {
    opacity: 0.85,
  },
});
