import { Ionicons } from '@expo/vector-icons';
import type {
  NativeStackNavigationProp,
  NativeStackScreenProps,
} from '@react-navigation/native-stack';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AppHeader, PrimaryButton, ScreenContainer } from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { SHADOWS } from '@/styles/shadows';
import type { AuthStackParamList, RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<AuthStackParamList, 'VerificationComplete'>;

/**
 * Login / Signup completion screen matching Figma `c-lgoin` (`125:443`) and `c-verfication complete` (`250:362`).
 */
export function VerificationCompleteScreen({ navigation, route }: Props) {
  const isLogin = route.params?.mode === 'login';
  const heading = isLogin ? 'Account Logged In' : 'Verification Complete';
  const subtitle = isLogin
    ? 'Welcome back! Your journey continues.'
    : 'Your account is verified and ready for your first ride.';

  const handleContinue = () => {
    const rootNavigation =
      navigation.getParent<NativeStackNavigationProp<RootStackParamList>>();
    rootNavigation?.reset({
      index: 0,
      routes: [{ name: 'MainTabs', params: { screen: 'HomeTab' } }],
    });
  };

  return (
    <ScreenContainer backgroundColor={COLORS.white}>
      <View style={styles.container}>
        <AppHeader
          variant="title"
          title="Ultra Rapido"
          backgroundColor={COLORS.white}
        />

        <View style={styles.main}>
          <View style={styles.successCard}>
            <View style={styles.successCircle}>
              <Ionicons
                name="checkmark"
                size={52}
                color={COLORS.successGreen}
              />
            </View>
            <View style={styles.textContent}>
              <Text style={styles.heading}>{heading}</Text>
              <Text style={styles.subtitle}>{subtitle}</Text>
            </View>
          </View>
        </View>

        <View style={styles.footer}>
          <PrimaryButton
            label="Continue"
            onPress={handleContinue}
            style={styles.continueButton}
            textStyle={styles.continueText}
          />
        </View>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: SPACING.lg,
    justifyContent: 'space-between',
  },
  main: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: SPACING.lg,
  },
  successCard: {
    backgroundColor: COLORS.canvasLight,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.md,
    padding: SPACING.xxl,
    alignItems: 'center',
    gap: SPACING.xxl,
    ...SHADOWS.cardSoft,
  },
  successCircle: {
    width: 120,
    height: 120,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOWS.buttonYellow,
  },
  textContent: {
    alignItems: 'center',
    gap: SPACING.md,
  },
  heading: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 26,
    lineHeight: 32,
    letterSpacing: -0.6,
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 16,
    lineHeight: 24,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  footer: {
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.xxxl,
  },
  continueButton: {
    minHeight: 54,
  },
  continueText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 14,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: COLORS.textPrimary,
  },
});
