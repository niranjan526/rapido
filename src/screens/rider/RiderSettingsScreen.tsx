import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import {
  AppHeader,
  BottomSheetModal,
  PrimaryButton,
  ScreenContainer,
  StatusBadge,
  showMobileToast,
} from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import { useRiderProfile } from '@/hooks/RiderProfileContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { SHADOWS } from '@/styles/shadows';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'RiderSettings'>;

export function RiderSettingsScreen({ navigation }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const { signOutCustomer } = useAppState();
  const { profile, isSyncing, updateProfile, appLanguage } = useRiderProfile();
  const [signOutOpen, setSignOutOpen] = useState(false);

  const renderRow = (
    icon: keyof typeof Ionicons.glyphMap,
    title: string,
    subtitle: string,
    onPress: () => void
  ) => (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <View style={styles.rowIcon}>
        <Ionicons name={icon} size={18} color={COLORS.textPrimary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={styles.rowSub}>{subtitle}</Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={COLORS.textMuted} />
    </Pressable>
  );

  return (
    <ScreenContainer scrollable backgroundColor="#F7F7F5" edges={['top', 'bottom']}>
      <AppHeader
        title="Account Settings"
        onBackPress={() => navigation.goBack()}
        backgroundColor={COLORS.white}
        showBottomBorder
      />

      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        <View style={styles.captainCard}>
          <View style={styles.avatarCircle}>
            <Ionicons name="person" size={22} color={COLORS.brandGoldText} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.captainName}>{profile.fullName || 'Rider Account'}</Text>
            <Text style={styles.captainId}>
              {profile.captainId ? `Captain ID • ${profile.captainId}` : profile.accountStatus}
            </Text>
          </View>
          <StatusBadge
            label={profile.rating !== null ? `★ ${profile.rating.toFixed(2)}` : '★ —'}
            variant="upcoming"
          />
        </View>

        <Text style={styles.sectionTitle}>Preferences</Text>
        <View style={styles.cardGroup}>
          <View style={styles.row}>
            <View style={styles.rowIcon}>
              <Ionicons name="flash-outline" size={18} color={COLORS.textPrimary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>Auto Accept Matching Rides</Text>
              <Text style={styles.rowSub}>Automatically accept nearby standard requests</Text>
            </View>
            <Switch
              value={profile.autoAcceptRides}
              disabled={isSyncing}
              onValueChange={(v) => {
                void updateProfile({ autoAcceptRides: v }).then((res) => {
                  if (!res.ok) {
                    showMobileToast({
                      title: 'Sync Failed',
                      message: res.error ?? 'Backend unavailable.',
                      tone: 'warning',
                    });
                  }
                });
              }}
              trackColor={{ false: '#CBD5E1', true: COLORS.brandYellow }}
              thumbColor={COLORS.textPrimary}
            />
          </View>
          <View style={styles.divider} />
          {renderRow(
            'notifications-outline',
            'Notification Preferences',
            'Ride updates, earnings alerts & channels',
            () => navigation.navigate('NotificationSettings')
          )}
          <View style={styles.divider} />
          {renderRow(
            'language-outline',
            'Language Settings',
            `App language: ${appLanguage}`,
            () => navigation.navigate('RiderLanguageSettings')
          )}
        </View>

        <Text style={styles.sectionTitle}>Safety & Verification</Text>
        <View style={styles.cardGroup}>
          {renderRow(
            'shield-checkmark-outline',
            'Safety Center & SOS',
            'Emergency contacts and safety toolkit',
            () => navigation.navigate('SafetyCenter')
          )}
          <View style={styles.divider} />
          {renderRow(
            'document-text-outline',
            'Documents & KYC',
            'Driving licence, RC, Aadhaar & PAN status',
            () => navigation.navigate('RiderDocuments')
          )}
        </View>

        <Text style={styles.sectionTitle}>Policies & Help</Text>
        <View style={styles.cardGroup}>
          {renderRow(
            'headset-outline',
            'Help & Support Hub',
            'FAQs, payout issues & Captain hotline',
            () => navigation.navigate('RiderSupportHub')
          )}
          <View style={styles.divider} />
          {renderRow(
            'document-outline',
            'Terms & Conditions',
            'Ultra Rapido Captain Partner Agreement',
            () => navigation.navigate('TermsAndConditions')
          )}
          <View style={styles.divider} />
          {renderRow(
            'information-circle-outline',
            'About Ultra Rapido',
            'App info and release version',
            () => navigation.navigate('About')
          )}
        </View>

        <PrimaryButton
          label="Sign Out"
          variant="danger"
          onPress={() => setSignOutOpen(true)}
        />
      </View>

      <BottomSheetModal
        visible={signOutOpen}
        onClose={() => setSignOutOpen(false)}
        title="Sign Out"
      >
        <Text style={styles.modalText}>
          Are you sure you want to sign out of your Ultra Rapido Captain account?
        </Text>
        <View style={styles.modalActions}>
          <PrimaryButton
            label="Cancel"
            variant="secondary"
            onPress={() => setSignOutOpen(false)}
            style={{ flex: 1 }}
          />
          <PrimaryButton
            label="Sign Out"
            variant="danger"
            onPress={() => {
              setSignOutOpen(false);
              void signOutCustomer();
            }}
            style={{ flex: 1 }}
          />
        </View>
      </BottomSheetModal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: SPACING.lg, paddingBottom: SPACING.xxl, gap: SPACING.md },
  captainCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.white,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.lg,
    ...SHADOWS.cardSoft,
  },
  avatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.creamTag,
    alignItems: 'center',
    justifyContent: 'center',
  },
  captainName: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 15, color: COLORS.textPrimary },
  captainId: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 12, color: COLORS.textMuted },
  sectionTitle: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 14, color: COLORS.textPrimary, marginTop: 4 },
  cardGroup: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    overflow: 'hidden',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: SPACING.md },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: COLORS.creamTag,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 13.5, color: COLORS.textPrimary },
  rowSub: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 11.5, color: COLORS.textMuted },
  divider: { height: 1, backgroundColor: COLORS.borderSubtle, marginLeft: 60 },
  modalText: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 13, color: COLORS.textMuted, marginBottom: SPACING.lg },
  modalActions: { flexDirection: 'row', gap: 10 },
  pressed: { opacity: 0.85 },
});
