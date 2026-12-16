import { Ionicons } from '@expo/vector-icons';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { BottomSheetModal, PrimaryButton, ScreenContainer } from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import { useRiderProfile } from '@/hooks/RiderProfileContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import type { MainTabParamList, RootStackParamList } from '@/types';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'ProfileTab'>,
  NativeStackScreenProps<RootStackParamList>
>;

const DEFAULT_AVATAR = require('../../../assets/images/captain-lalith.png');

/**
 * Clean, beginner-friendly list-based Rider Profile screen:
 * 7 simple menu items (My Profile, My Earnings, Wallet, Vehicle Details, KYC & Documents, Settings, Logout).
 */
export function RiderProfileScreen({ navigation }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const { signOutCustomer } = useAppState();
  const { profile, isLoading, reloadProfile } = useRiderProfile();
  const [signOutModalVisible, setSignOutModalVisible] = useState(false);

  const menuItems = [
    {
      icon: 'person-outline' as const,
      label: 'My Profile',
      onPress: () => navigation.navigate('RiderEditProfile'),
    },
    {
      icon: 'cash-outline' as const,
      label: 'My Earnings',
      onPress: () =>
        navigation.navigate('RiderEarnings', { initialTab: 'earnings' }),
    },
    {
      icon: 'wallet-outline' as const,
      label: 'Wallet',
      onPress: () => navigation.navigate('RiderEarnings', { initialTab: 'wallet' }),
    },
    {
      icon: 'bicycle-outline' as const,
      label: 'Vehicle Details',
      onPress: () => navigation.navigate('RiderVehicleInfo'),
    },
    {
      icon: 'document-text-outline' as const,
      label: 'KYC & Documents',
      onPress: () => navigation.navigate('RiderDocuments'),
    },
    {
      icon: 'settings-outline' as const,
      label: 'Settings',
      onPress: () => navigation.navigate('RiderSettings'),
    },
    {
      icon: 'log-out-outline' as const,
      label: 'Logout',
      danger: true,
      onPress: () => setSignOutModalVisible(true),
    },
  ];

  return (
    <ScreenContainer scrollable backgroundColor="#F7F7F5" edges={['top']}>
      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        <View style={styles.topRow}>
          <Text style={styles.title}>Profile</Text>
          <Pressable
            onPress={() => void reloadProfile()}
            style={styles.refreshBtn}
            accessibilityLabel="Refresh profile"
          >
            <Ionicons name="refresh" size={16} color={COLORS.textPrimary} />
          </Pressable>
        </View>

        <View style={styles.profileCard}>
          <Image
            source={profile.avatarUri ? { uri: profile.avatarUri } : DEFAULT_AVATAR}
            style={styles.avatarImage}
            resizeMode="cover"
          />
          <View style={styles.profileCopy}>
            <Text style={styles.profileName}>
              {profile.fullName || 'Rider'}
            </Text>
            <Text style={styles.profilePhone}>
              {profile.phone || profile.email || 'Signed in'}
            </Text>
            {profile.rating !== null ? (
              <View style={styles.ratingRow}>
                <Ionicons name="star" size={13} color="#F59E0B" />
                <Text style={styles.ratingText}>{profile.rating.toFixed(1)}</Text>
              </View>
            ) : null}
          </View>
          {isLoading ? (
            <ActivityIndicator size="small" color={COLORS.brandGoldText} />
          ) : null}
        </View>

        <View style={styles.menuCard}>
          {menuItems.map((item, index) => (
            <Pressable
              key={item.label}
              onPress={item.onPress}
              style={({ pressed }) => [
                styles.menuRow,
                index < menuItems.length - 1 && styles.menuDivider,
                pressed && styles.pressed,
              ]}
            >
              <View
                style={[
                  styles.menuIcon,
                  item.danger && { backgroundColor: '#FEE2E2' },
                ]}
              >
                <Ionicons
                  name={item.icon}
                  size={19}
                  color={item.danger ? COLORS.dangerRed : COLORS.textPrimary}
                />
              </View>
              <Text
                style={[
                  styles.menuLabel,
                  item.danger && { color: COLORS.dangerRed },
                ]}
              >
                {item.label}
              </Text>
              <Ionicons name="chevron-forward" size={17} color={COLORS.textMuted} />
            </Pressable>
          ))}
        </View>
      </View>

      <BottomSheetModal
        visible={signOutModalVisible}
        onClose={() => setSignOutModalVisible(false)}
        title="Logout"
      >
        <Text style={styles.modalText}>
          Are you sure you want to log out of your rider account?
        </Text>
        <View style={styles.modalActions}>
          <PrimaryButton
            label="Cancel"
            variant="secondary"
            onPress={() => setSignOutModalVisible(false)}
            style={styles.modalButton}
          />
          <PrimaryButton
            label="Logout"
            onPress={() => {
              setSignOutModalVisible(false);
              void signOutCustomer();
            }}
            style={styles.modalButton}
          />
        </View>
      </BottomSheetModal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { flex: 1, paddingTop: SPACING.md, paddingBottom: SPACING.xxl, gap: SPACING.md },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 22, color: COLORS.textPrimary },
  refreshBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.lg,
    padding: 16,
  },
  avatarImage: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: COLORS.creamTag,
    borderWidth: 2,
    borderColor: COLORS.brandYellow,
  },
  profileCopy: { flex: 1, marginLeft: 12 },
  profileName: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 16,
    color: COLORS.textPrimary,
  },
  profilePhone: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12.5,
    color: COLORS.textMuted,
  },
  ratingRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4, gap: 4 },
  ratingText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 12.5,
    color: COLORS.textPrimary,
  },
  menuCard: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.lg,
    overflow: 'hidden',
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 15,
    gap: 12,
  },
  menuDivider: { borderBottomWidth: 1, borderBottomColor: COLORS.borderSubtle },
  menuIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: COLORS.creamTag,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuLabel: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  modalText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13.5,
    color: COLORS.textSecondary,
    lineHeight: 20,
    marginBottom: 18,
  },
  modalActions: { flexDirection: 'row', gap: 10 },
  modalButton: { flex: 1 },
  pressed: { opacity: 0.86 },
});
