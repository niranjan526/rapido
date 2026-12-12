import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AppHeader, FigmaIcon, ScreenContainer } from '@/components';
import type { FigmaIconName } from '@/constants/figmaIcons';
import { COLORS, FONT_FAMILIES, SPACING } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'SafetyCenter'>;

/**
 * Safety Center hub pixel-aligned with Figma `safety center` (`1530:1306`).
 */
export function SafetyCenterScreen({ navigation }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const { trips } = useAppState();
  const activeTrip = trips.find((t) => t.status === 'upcoming') ?? trips[0];

  const safetyRows: {
    title: string;
    subtitle: string;
    icon: FigmaIconName;
    iconW: number;
    iconH: number;
    onPress: () => void;
  }[] = [
    {
      title: 'Share Ride Details',
      subtitle: 'Share your current ride details with a trusted contact.',
      icon: 'safety-share',
      iconW: 16,
      iconH: 17,
      onPress: () =>
        navigation.navigate('ShareRideDetails', { tripId: activeTrip?.id }),
    },
    {
      title: 'Trusted Contacts',
      subtitle: 'Manage people you can contact during your ride.',
      icon: 'safety-contacts',
      iconW: 18,
      iconH: 14,
      onPress: () => navigation.navigate('TrustedContacts'),
    },
    {
      title: 'Report a Safety Issue',
      subtitle: 'Tell us about a safety concern or incident.',
      icon: 'safety-report',
      iconW: 15,
      iconH: 15,
      onPress: () =>
        navigation.navigate('SupportIssueDetail', {
          topic: 'safety_concern',
        }),
    },
    {
      title: 'Safety Tips',
      subtitle: 'Learn simple tips for a safer ride.',
      icon: 'safety-tips',
      iconW: 13,
      iconH: 17,
      onPress: () => navigation.navigate('SafetyTips'),
    },
  ];

  return (
    <ScreenContainer scrollable backgroundColor="#F9F9F9" edges={['top', 'bottom']}>
      <AppHeader
        variant="back"
        title="Safety Center"
        backgroundColor="#F9F9F9"
        onBackPress={() => navigation.goBack()}
      />

      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        {/* Intro Section matching Figma 1530:1316 */}
        <View style={styles.introSection}>
          <View style={styles.introHeadingRow}>
            <FigmaIcon name="safety-shield" width={19} height={24} />
            <Text style={styles.introTitle}>Your safety matters</Text>
          </View>
          <Text style={styles.introSub}>
            Access important safety tools and support whenever you need them.
          </Text>
        </View>

        {/* Grouped White Card matching Figma 1530:1339 */}
        <View style={styles.listCard}>
          {safetyRows.map((row, idx) => (
            <Pressable
              key={row.title}
              onPress={row.onPress}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.rowItem,
                idx < safetyRows.length - 1 && styles.rowDivider,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.rowIconCircle}>
                <FigmaIcon name={row.icon} width={row.iconW} height={row.iconH} />
              </View>
              <View style={styles.rowBody}>
                <Text style={styles.rowTitle}>{row.title}</Text>
                <Text style={styles.rowSubtitle}>{row.subtitle}</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color="#5F5E5E" />
            </Pressable>
          ))}
        </View>

        {/* Need Help? Support Section matching Figma 1530:1384 */}
        <View style={styles.supportCard}>
          <Text style={styles.supportHeading}>Need Help?</Text>
          <Text style={styles.supportSub}>
            Contact our support team for assistance with your ride or safety concerns.
          </Text>
          <Pressable
            onPress={() => navigation.navigate('ContactSupport')}
            accessibilityRole="button"
            style={({ pressed }) => [styles.supportBtn, pressed && styles.pressed]}
          >
            <FigmaIcon name="safety-support" width={16} height={14} />
            <Text style={styles.supportBtnText}>Contact Support</Text>
          </Pressable>
        </View>

        {/* Quick safety tools preserving VerifyRide & SOS flows */}
        <View style={styles.quickSafetyRow}>
          <Pressable
            onPress={() =>
              navigation.navigate('VerifyRide', { tripId: activeTrip?.id })
            }
            style={({ pressed }) => [styles.quickPillBtn, pressed && styles.pressed]}
          >
            <Ionicons name="key-outline" size={15} color="#755B00" />
            <Text style={styles.quickPillText}>Verify Ride</Text>
          </Pressable>
          <Pressable
            onPress={() =>
              navigation.navigate('EmergencyAlert', { mode: 'standard' })
            }
            style={({ pressed }) => [styles.quickSosBtn, pressed && styles.pressed]}
          >
            <Ionicons name="alert-circle-outline" size={15} color={COLORS.dangerRed} />
            <Text style={styles.quickSosText}>Emergency SOS</Text>
          </Pressable>
        </View>

        <Text style={styles.footerCaption}>
          Ride safely. We’re here when you need us.
        </Text>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingTop: SPACING.md,
    paddingBottom: SPACING.xxl,
    gap: 20,
  },
  introSection: {
    gap: 8,
  },
  introHeadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  introTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 28,
    lineHeight: 36,
    color: '#1A1C1C',
  },
  introSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 16,
    lineHeight: 26,
    color: '#4E4633',
  },
  listCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(226, 226, 226, 0.5)',
    overflow: 'hidden',
  },
  rowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(226, 226, 226, 0.5)',
  },
  rowIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#EEEEEE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBody: {
    flex: 1,
    gap: 3,
  },
  rowTitle: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 16,
    lineHeight: 22,
    color: '#1A1C1C',
  },
  rowSubtitle: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 13,
    lineHeight: 20,
    color: '#4E4633',
  },
  supportCard: {
    backgroundColor: '#F3F3F3',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(226, 226, 226, 0.3)',
    padding: 17,
    gap: 10,
  },
  supportHeading: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 24,
    lineHeight: 28,
    color: '#1A1C1C',
  },
  supportSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 16,
    lineHeight: 24,
    color: '#4E4633',
  },
  supportBtn: {
    alignSelf: 'flex-start',
    minHeight: 48,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D2C5AC',
    borderRadius: 8,
    paddingHorizontal: 25,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  supportBtnText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 13,
    color: '#1A1C1C',
  },
  quickSafetyRow: {
    flexDirection: 'row',
    gap: 10,
  },
  quickPillBtn: {
    flex: 1,
    height: 40,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D2C5AC',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  quickPillText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12.5,
    color: '#1A1C1C',
  },
  quickSosBtn: {
    flex: 1,
    height: 40,
    borderRadius: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  quickSosText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12.5,
    color: COLORS.dangerRed,
  },
  footerCaption: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 11,
    letterSpacing: 0.44,
    color: '#4E4633',
    textAlign: 'center',
    opacity: 0.7,
    paddingTop: 4,
  },
  pressed: {
    opacity: 0.82,
  },
});
