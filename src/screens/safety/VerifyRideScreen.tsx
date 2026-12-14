import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { type ExtraFigmaIconName, FigmaIcon, ScreenContainer } from '@/components';
import { COLORS, FONT_FAMILIES } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'VerifyRide'>;

const STEPS: {
  num: string;
  title: string;
  body: string;
  icon: ExtraFigmaIconName;
  w: number;
  h: number;
}[] = [
  {
    num: '01',
    title: 'Check the Vehicle Number',
    body: 'Make sure the vehicle registration number matches the details shown in the app.',
    icon: 'ver-01',
    w: 18,
    h: 16,
  },
  {
    num: '02',
    title: 'Check the Vehicle Type',
    body: 'Confirm that the vehicle type and model match your booking.',
    icon: 'ver-02',
    w: 16,
    h: 19,
  },
  {
    num: '03',
    title: 'Check the Driver Details',
    body: 'Compare the driver’s name and profile information with the details in your ride.',
    icon: 'ver-03',
    w: 16,
    h: 16,
  },
  {
    num: '04',
    title: 'Confirm Before You Ride',
    body: 'Only enter the vehicle after everything matches your booking.',
    icon: 'ver-04',
    w: 20,
    h: 20,
  },
];

/**
 * Verify Your Ride screen matching Figma Prototype node `1708:4`.
 */
export function VerifyRideScreen({ navigation, route }: Props) {
  const { trips } = useAppState();
  const trip =
    trips.find((t) => t.id === route.params?.tripId) ??
    trips.find((t) => t.status === 'upcoming') ??
    trips[0];

  return (
    <ScreenContainer scrollable backgroundColor={COLORS.white} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable
          onPress={() => navigation.goBack()}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}>
          <FigmaIcon name="ver-back" width={16} height={16} />
        </Pressable>
        <Text style={styles.headerTitle}>verify your ride</Text>
      </View>

      <View style={styles.main}>
        <View style={styles.introCard}>
          <View style={styles.heroCircle}>
            <FigmaIcon name="ver-shield" width={21} height={27} />
          </View>
          <Text style={styles.introTitle}>Verify Your Ride</Text>
          <Text style={styles.introBody}>
            Before getting into the vehicle, make sure the ride details match what is shown in the app.
          </Text>
          {trip.pinCode || trip.vehiclePlate ? (
            <View style={styles.liveSummaryPill}>
              <Text style={styles.liveSummaryText}>
                {`${trip.vehicleName} · ${trip.vehiclePlate ?? 'AP 30 UR 4829'}${trip.pinCode ? ` · OTP ${trip.pinCode}` : ''}`}
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.stepsList}>
          {STEPS.map((step) => (
            <View key={step.num} style={styles.stepCard}>
              <View style={styles.stepLeftCol}>
                <Text style={styles.stepNum}>{step.num}</Text>
                <View style={styles.stepIconCircle}>
                  <FigmaIcon name={step.icon} width={step.w} height={step.h} />
                </View>
              </View>
              <View style={styles.stepTextCol}>
                <Text style={styles.stepTitle}>{step.title}</Text>
                <Text style={styles.stepDesc}>{step.body}</Text>
              </View>
            </View>
          ))}
        </View>

        <View style={styles.noticeCard}>
          <View style={styles.noticeTopRow}>
            <FigmaIcon name="ver-warn" width={22} height={19} />
            <Text style={styles.noticeTitle}>{"Something doesn't match?"}</Text>
          </View>
          <Text style={styles.noticeBody}>
            Do not get into the vehicle. Contact support or use Emergency Help if you feel unsafe.
          </Text>
          <View style={styles.noticeActions}>
            <Pressable
              onPress={() => navigation.navigate('ContactSupport')}
              accessibilityRole="button"
              style={({ pressed }) => [styles.supportBtn, pressed && styles.pressed]}>
              <FigmaIcon name="ver-sup" width={20} height={18} />
              <Text style={styles.supportBtnText}>Contact Support</Text>
            </Pressable>
            <Pressable
              onPress={() => navigation.navigate('EmergencyAlert', { mode: 'standard' })}
              accessibilityRole="button"
              style={({ pressed }) => [styles.emergBtn, pressed && styles.pressed]}>
              <FigmaIcon name="ver-emg" width={17} height={18} />
              <Text style={styles.emergBtnText}>Emergency Help</Text>
            </Pressable>
          </View>
        </View>

        <Text style={styles.footerNotice}>
          Take a moment to verify before every ride.
        </Text>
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
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.02,
    shadowRadius: 4,
    elevation: 1,
  },
  backBtn: {
    width: 32,
    height: 40,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  headerTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.22,
    color: '#1C1B1B',
    paddingLeft: 8,
  },
  main: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 32,
    gap: 24,
  },
  introCard: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 20,
    alignItems: 'center',
    gap: 8,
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
    backgroundColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  introTitle: {
    paddingTop: 8,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 16,
    lineHeight: 24,
    color: '#1C1B1B',
    textAlign: 'center',
  },
  introBody: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    lineHeight: 20,
    color: '#4E4633',
    textAlign: 'center',
  },
  liveSummaryPill: {
    marginTop: 6,
    backgroundColor: '#FCF6DF',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 9999,
  },
  liveSummaryText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12,
    color: '#755B00',
  },
  stepsList: {
    gap: 12,
  },
  stepCard: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 16,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  stepLeftCol: {
    alignItems: 'center',
    gap: 4,
  },
  stepNum: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.6,
    color: '#755B00',
  },
  stepIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 9999,
    backgroundColor: '#E5E2E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepTextCol: {
    flex: 1,
    gap: 4,
  },
  stepTitle: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 16,
    lineHeight: 24,
    color: '#1C1B1B',
  },
  stepDesc: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    lineHeight: 20,
    color: '#4E4633',
  },
  noticeCard: {
    backgroundColor: '#FFDAD6',
    borderRadius: 12,
    padding: 20,
    gap: 12,
  },
  noticeTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  noticeTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 16,
    lineHeight: 24,
    color: '#93000A',
  },
  noticeBody: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    lineHeight: 20,
    color: '#93000A',
  },
  noticeActions: {
    paddingTop: 8,
    gap: 12,
  },
  supportBtn: {
    height: 56,
    borderRadius: 9999,
    backgroundColor: COLORS.brandYellow,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  supportBtnText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 16,
    lineHeight: 24,
    color: '#6F5600',
  },
  emergBtn: {
    height: 56,
    borderRadius: 9999,
    backgroundColor: '#BA1A1A',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: '#BA1A1A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 3,
  },
  emergBtnText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 16,
    lineHeight: 24,
    color: COLORS.white,
  },
  footerNotice: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    lineHeight: 20,
    color: '#4E4633',
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.85,
  },
});
