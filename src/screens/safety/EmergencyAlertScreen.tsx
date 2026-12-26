import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import {
  BottomSheetModal,
  FigmaIcon,
  PrimaryButton,
  ScreenContainer,
} from '@/components';
import { COLORS, FONT_FAMILIES } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'EmergencyAlert'>;

/**
 * Emergency Help screen matching Figma Prototype node `1738:2446`.
 */
export function EmergencyAlertScreen({ navigation }: Props) {
  const { triggerEmergencySos, trips } = useAppState();
  const [confirmSosVisible, setConfirmSosVisible] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const activeTrip =
    trips.find((t) => t.status === 'upcoming' || t.status === 'pending') ?? trips[0];

  return (
    <ScreenContainer scrollable backgroundColor="#FCF9F8" edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable
          onPress={() => navigation.goBack()}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}>
          <FigmaIcon name="emg-back" width={16} height={16} />
        </Pressable>
        <Text style={styles.headerTitle}>Emergency help</Text>
      </View>

      <View style={styles.main}>
        <View style={styles.heroSection}>
          <View style={styles.heroCircle}>
            <FigmaIcon name="emg-shield" width={32} height={40} />
          </View>
          <Text style={styles.heroTitle}>{'Are you in an\nemergency?'}</Text>
          <Text style={styles.heroSubtitle}>
            If you are in immediate danger, get help right away.
          </Text>
        </View>

        <View style={styles.emergCard}>
          <View style={styles.cardTopRow}>
            <View style={styles.warnCircle}>
              <FigmaIcon name="emg-warn" width={22} height={19} />
            </View>
            <Text style={styles.cardHeading}>Emergency Assistance</Text>
          </View>
          <Text style={styles.cardBody}>
            Contact emergency services for immediate help.
          </Text>
          <Pressable
            onPress={() => setConfirmSosVisible(true)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.alertBtn, pressed && styles.pressed]}>
            <FigmaIcon name="emg-call" width={18} height={18} />
            <Text style={styles.alertBtnText}>Alert Emergency Services</Text>
          </Pressable>
        </View>

        {statusNotice ? (
          <View style={styles.noticeBox}>
            <Text style={styles.noticeText}>{statusNotice}</Text>
          </View>
        ) : null}

        <View style={styles.secondarySection}>
          <Text style={styles.secHeading}>Need help but not an emergency?</Text>
          <Text style={styles.secBody}>
            You can contact support for safety concerns, ride issues, or other assistance.
          </Text>
          <Pressable
            onPress={() => navigation.navigate('ContactSupport')}
            accessibilityRole="button"
            style={({ pressed }) => [styles.supportBtn, pressed && styles.pressed]}>
            <Text style={styles.supportBtnText}>Contact Support</Text>
          </Pressable>
        </View>

        <Text style={styles.footerNote}>
          Your safety comes first. If you are in immediate danger, contact local emergency services.
        </Text>
      </View>

      <BottomSheetModal
        visible={confirmSosVisible}
        onClose={() => setConfirmSosVisible(false)}
        title="Confirm Emergency Help">
        <View style={styles.modalBody}>
          <Text style={styles.modalText}>
            Confirming records an urgent SOS alert with our safety team, notifies your trusted contacts, and opens your 112 emergency dialer.
          </Text>
          <PrimaryButton
            label="Open 112 Dialer"
            variant="danger"
            onPress={() => {
              setConfirmSosVisible(false);
              void triggerEmergencySos({
                rideId: activeTrip?.id?.startsWith('RID-')
                  ? activeTrip.id
                  : undefined,
                locationLabel:
                  activeTrip?.pickupAddress || 'Live Trip Location',
              }).then((res) => {
                if (res.ok) {
                  setStatusNotice(
                    `Live SOS alert recorded. Safety team and ${res.notifiedCount} trusted contact(s) notified.`
                  );
                } else {
                  setStatusNotice(
                    'Opening device dialer for 112 emergency services.'
                  );
                }
              });
              void Linking.openURL('tel:112').catch(() => {});
            }}
          />
          <PrimaryButton
            label="Cancel"
            variant="secondary"
            onPress={() => setConfirmSosVisible(false)}
          />
        </View>
      </BottomSheetModal>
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
    paddingTop: 24,
    paddingBottom: 32,
    gap: 24,
  },
  heroSection: {
    alignItems: 'center',
    paddingTop: 12,
    gap: 12,
  },
  heroCircle: {
    width: 96,
    height: 96,
    borderRadius: 9999,
    backgroundColor: '#FFDAD6',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  heroTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.56,
    color: '#1C1B1B',
    textAlign: 'center',
  },
  heroSubtitle: {
    maxWidth: 280,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    lineHeight: 20,
    color: '#4E4633',
    textAlign: 'center',
  },
  emergCard: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#DCD9D9',
    borderRadius: 12,
    padding: 21,
    gap: 16,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  warnCircle: {
    width: 40,
    height: 40,
    borderRadius: 9999,
    backgroundColor: '#FFDAD6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardHeading: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.22,
    color: '#BA1A1A',
  },
  cardBody: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    lineHeight: 20,
    color: '#1C1B1B',
  },
  alertBtn: {
    height: 56,
    borderRadius: 12,
    backgroundColor: '#BA1A1A',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: '#BA1A1A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 3,
  },
  alertBtnText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 16,
    lineHeight: 24,
    color: COLORS.white,
  },
  noticeBox: {
    backgroundColor: '#FFF9E6',
    borderWidth: 1,
    borderColor: '#FDEBB3',
    borderRadius: 12,
    padding: 14,
  },
  noticeText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 13,
    lineHeight: 19,
    color: '#755B00',
  },
  secondarySection: {
    paddingTop: 12,
    alignItems: 'center',
    gap: 12,
  },
  secHeading: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 16,
    lineHeight: 24,
    color: '#1C1B1B',
    textAlign: 'center',
  },
  secBody: {
    maxWidth: 300,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    lineHeight: 20,
    color: '#4E4633',
    textAlign: 'center',
  },
  supportBtn: {
    width: '100%',
    height: 56,
    marginTop: 8,
    borderRadius: 12,
    backgroundColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  supportBtnText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 16,
    lineHeight: 24,
    color: '#6F5600',
  },
  footerNote: {
    opacity: 0.7,
    paddingTop: 12,
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.6,
    color: '#4E4633',
    textAlign: 'center',
  },
  modalBody: {
    gap: 12,
  },
  modalText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    lineHeight: 20,
    color: '#4E4633',
  },
  pressed: {
    opacity: 0.85,
  },
});
