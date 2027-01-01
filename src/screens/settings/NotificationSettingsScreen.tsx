import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { FigmaIcon, ScreenContainer } from '@/components';
import { COLORS, FONT_FAMILIES } from '@/constants/theme';
import { type NotificationPrefs, useAppState } from '@/hooks/AppStateContext';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'NotificationSettings'>;

interface SettingRowSpec {
  key: keyof NotificationPrefs;
  title: string;
  subtitle: string;
  helperText?: string;
  disabled?: boolean;
}

const SETTING_SECTIONS: { heading: string; rows: SettingRowSpec[] }[] = [
  {
    heading: 'General',
    rows: [
      {
        key: 'pushNotifications',
        title: 'Push Notifications',
        subtitle: 'Receive notifications from Ultra rapido on your device.',
      },
    ],
  },
  {
    heading: 'Ride Notifications',
    rows: [
      {
        key: 'rideUpdates',
        title: 'Ride Updates',
        subtitle: 'Receive notifications from Ultra rapido on your device.',
      },
      {
        key: 'upcomingReminders',
        title: 'Upcoming Ride Reminders',
        subtitle: 'Receive notifications from Ultra rapido on your device.',
      },
      {
        key: 'driverUpdates',
        title: 'Driver Updates',
        subtitle: 'Receive notifications from Ultra rapido on your device.',
      },
    ],
  },
  {
    heading: 'Payment & Wallet',
    rows: [
      {
        key: 'paymentUpdates',
        title: 'Payment Updates',
        subtitle: 'Receive notifications from Ultra rapido on your device.',
      },
      {
        key: 'walletUpdates',
        title: 'Wallet Updates',
        subtitle: 'Receive notifications from Ultra rapido on your device.',
      },
    ],
  },
  {
    heading: 'Offers & Promotions',
    rows: [
      {
        key: 'promoOffers',
        title: 'Special Offers',
        subtitle: 'Receive notifications from Ultra rapido on your device.',
      },
    ],
  },
  {
    heading: 'Security Notifications',
    rows: [
      {
        key: 'safetyAlerts',
        title: 'Security Alerts',
        subtitle: 'Receive notifications from Ultra rapido on your device.',
        helperText: 'Security alerts cannot be disabled.',
        disabled: true,
      },
    ],
  },
  {
    heading: 'Notification Channels',
    rows: [
      {
        key: 'channelPush',
        title: 'Push Notifications',
        subtitle: 'Receive notifications from Ultra rapido on your device.',
      },
      {
        key: 'emailNotifications',
        title: 'Email Notifications',
        subtitle: 'Receive notifications from Ultra rapido on your device.',
      },
      {
        key: 'smsNotifications',
        title: 'SMS Notifications',
        subtitle: 'Receive notifications from Ultra rapido on your device.',
      },
    ],
  },
];

function FigmaToggle({
  value,
  disabled,
  onPress,
}: {
  value: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      style={[
        styles.toggleTrack,
        value ? styles.toggleTrackOn : styles.toggleTrackOff,
        disabled && styles.toggleDisabled,
      ]}>
      <View
        style={[
          styles.toggleThumb,
          value ? styles.toggleThumbOn : styles.toggleThumbOff,
        ]}
      />
    </Pressable>
  );
}

/**
 * Notification Settings screen matching Figma Prototype node `1747:5`.
 */
export function NotificationSettingsScreen({ navigation }: Props) {
  const {
    notificationPrefs,
    toggleNotificationPref,
    pushRegistrationStatus,
    pushStatusMessage,
    sendTestPushNotification,
  } = useAppState();
  const [savedToast, setSavedToast] = useState(false);
  const [testingPush, setTestingPush] = useState(false);
  const [testPushResult, setTestPushResult] = useState<string | null>(null);

  const handleSendTestPush = async () => {
    if (testingPush) return;
    setTestingPush(true);
    try {
      const res = await sendTestPushNotification();
      setTestPushResult(res.message);
    } finally {
      setTestingPush(false);
    }
  };

  const handleSave = () => {
    setSavedToast(true);
    setTimeout(() => {
      setSavedToast(false);
      navigation.goBack();
    }, 350);
  };

  return (
    <ScreenContainer backgroundColor={COLORS.white} edges={['top', 'bottom']}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}>
        <View style={styles.headerArea}>
          <View style={styles.headerTopRow}>
            <Pressable
              onPress={() => navigation.goBack()}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}>
              <FigmaIcon name="nset-back" width={36} height={44} />
            </Pressable>
            <Text style={styles.title}>Notification Settings</Text>
          </View>
          <Text style={styles.subtitle}>
            Choose which notifications you want to receive.
          </Text>
        </View>

        <View style={styles.sectionsWrap}>
          <View style={styles.sectionBlock}>
            <Text style={styles.sectionHeading}>Device Push Delivery</Text>
            <View style={styles.sectionCard}>
              <View style={styles.rowCard}>
                <View style={styles.rowTextWrap}>
                  <Text style={styles.rowTitle}>
                    {pushRegistrationStatus === 'registered'
                      ? 'Push Notifications Active'
                      : pushRegistrationStatus === 'web_realtime'
                        ? 'Web Live Alerts Active'
                        : pushRegistrationStatus === 'permission_denied'
                          ? 'Permission Required'
                          : 'Push Registration Status'}
                  </Text>
                  <Text style={styles.rowSub}>
                    {pushStatusMessage ||
                      'Device push tokens register automatically on Android and iOS builds.'}
                  </Text>
                  {testPushResult ? (
                    <Text style={styles.savedNote}>{testPushResult}</Text>
                  ) : null}
                </View>
                <Pressable
                  onPress={() => void handleSendTestPush()}
                  disabled={testingPush}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.testPushBtn,
                    pressed && styles.pressed,
                    testingPush && styles.toggleDisabled,
                  ]}>
                  <Text style={styles.testPushBtnText}>
                    {testingPush ? 'Sending...' : 'Send Test Notification'}
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>

          {SETTING_SECTIONS.map((section) => (
            <View key={section.heading} style={styles.sectionBlock}>
              <Text style={styles.sectionHeading}>{section.heading}</Text>
              <View style={styles.sectionCard}>
                {section.rows.map((row, index) => {
                  const enabled = notificationPrefs[row.key];
                  return (
                    <View
                      key={row.key}
                      style={[
                        styles.rowCard,
                        index < section.rows.length - 1 && styles.rowDivider,
                      ]}>
                      <View style={styles.rowTextWrap}>
                        <Text style={styles.rowTitle}>{row.title}</Text>
                        <Text style={styles.rowSub}>{row.subtitle}</Text>
                        {row.helperText ? (
                          <Text style={styles.rowHelper}>{row.helperText}</Text>
                        ) : null}
                      </View>
                      <FigmaToggle
                        value={enabled}
                        disabled={row.disabled}
                        onPress={() => toggleNotificationPref(row.key)}
                      />
                    </View>
                  );
                })}
              </View>
            </View>
          ))}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        {savedToast ? (
          <Text style={styles.savedNote}>Preferences saved locally.</Text>
        ) : null}
        <Pressable
          onPress={handleSave}
          accessibilityRole="button"
          style={({ pressed }) => [styles.saveBtn, pressed && styles.pressed]}>
          <Text style={styles.saveBtnText}>Save Preferences</Text>
        </Pressable>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingBottom: 112,
  },
  headerArea: {
    backgroundColor: COLORS.white,
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 24,
    gap: 8,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  backBtn: {
    width: 36,
    height: 44,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  title: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 24,
    lineHeight: 30,
    color: '#1A1A1A',
  },
  subtitle: {
    paddingLeft: 36,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 16,
    lineHeight: 24,
    color: '#4B5563',
  },
  sectionsWrap: {
    paddingHorizontal: 16,
    gap: 32,
  },
  sectionBlock: {
    gap: 16,
  },
  sectionHeading: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 24,
    lineHeight: 36,
    color: '#000000',
  },
  sectionCard: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#EAEAEA',
    borderRadius: 16,
    overflow: 'hidden',
  },
  rowCard: {
    padding: 16,
    gap: 8,
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
  },
  rowTextWrap: {
    gap: 4,
    paddingRight: 24,
  },
  rowTitle: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 16,
    lineHeight: 24,
    color: '#000000',
  },
  rowSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 16,
    lineHeight: 24,
    color: '#6B7280',
  },
  rowHelper: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 12,
    lineHeight: 18,
    color: '#9CA3AF',
    paddingTop: 4,
  },
  toggleTrack: {
    width: 48,
    height: 24,
    borderRadius: 9999,
    padding: 2,
    justifyContent: 'center',
  },
  toggleTrackOn: {
    backgroundColor: COLORS.brandYellow,
  },
  toggleTrackOff: {
    backgroundColor: '#D1D5DB',
  },
  toggleDisabled: {
    opacity: 0.5,
  },
  toggleThumb: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: COLORS.white,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  toggleThumbOn: {
    alignSelf: 'flex-end',
  },
  toggleThumbOff: {
    alignSelf: 'flex-start',
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    paddingHorizontal: 16,
    paddingTop: 17,
    paddingBottom: 24,
    gap: 8,
  },
  savedNote: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 12,
    color: '#15803D',
    textAlign: 'center',
  },
  testPushBtn: {
    marginTop: 8,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  testPushBtnText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 14,
    color: '#78350F',
  },
  saveBtn: {
    height: 56,
    borderRadius: 16,
    backgroundColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 1,
    elevation: 1,
  },
  saveBtnText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 14,
    lineHeight: 21,
    color: '#1A1A1A',
  },
  pressed: {
    opacity: 0.85,
  },
});
