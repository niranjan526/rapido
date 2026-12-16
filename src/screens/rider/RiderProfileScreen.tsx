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
  Switch,
  Text,
  View,
} from 'react-native';

import {
  BottomSheetModal,
  PrimaryButton,
  ScreenContainer,
  showMobileToast,
} from '@/components';
import { COLORS, FONT_FAMILIES, RADII } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import { REQUIRED_KYC_DOCUMENTS, useRiderProfile } from '@/hooks/RiderProfileContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import type { MainTabParamList, RootStackParamList } from '@/types';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'ProfileTab'>,
  NativeStackScreenProps<RootStackParamList>
>;

const DEFAULT_AVATAR = require('../../../assets/images/captain-lalith.png');

export function RiderProfileScreen({ navigation }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const { signOutCustomer } = useAppState();
  const {
    profile,
    vehicle,
    documents,
    walletBalanceInr,
    isLoading,
    isSyncing,
    backendError,
    reloadProfile,
    updateProfile,
  } = useRiderProfile();
  const [signOutModalVisible, setSignOutModalVisible] = useState(false);

  const verifiedCount = documents.filter((d) => d.status === 'verified').length;
  const totalDocs = REQUIRED_KYC_DOCUMENTS.length;

  const menuItems = [
    {
      icon: 'person-outline' as const,
      label: 'Personal Information & Edit Profile',
      value: profile.languagesSpoken
        ? profile.languagesSpoken.split(',')[0]
        : 'Manage',
      onPress: () => navigation.navigate('RiderEditProfile'),
    },
    {
      icon: 'bicycle-outline' as const,
      label: 'Vehicle Information',
      value: vehicle
        ? `${vehicle.vehicleLabel} • ${vehicle.vehicleNumber}`
        : 'Sync pending',
      onPress: () => navigation.navigate('RiderVehicleInfo'),
    },
    {
      icon: 'document-text-outline' as const,
      label: 'KYC & Document Verification',
      value: documents.length > 0 ? `${verifiedCount}/${totalDocs} Verified` : 'Sync pending',
      onPress: () => navigation.navigate('RiderDocuments'),
    },
    {
      icon: 'card-outline' as const,
      label: 'Captain ID Card',
      value: profile.captainId || 'Pending',
      onPress: () => navigation.navigate('RiderIdCard'),
    },
    {
      icon: 'wallet-outline' as const,
      label: 'My Earnings & Wallet',
      value:
        walletBalanceInr === null
          ? '—'
          : `₹${walletBalanceInr.toLocaleString('en-IN')}`,
      onPress: () => navigation.navigate('EarningsTab'),
    },
    {
      icon: 'gift-outline' as const,
      label: 'Incentives & Captain Perks',
      value: 'View',
      onPress: () => navigation.navigate('RiderIncentives'),
    },
    {
      icon: 'notifications-outline' as const,
      label: 'Notification Preferences',
      value: '',
      onPress: () => navigation.navigate('NotificationSettings'),
    },
    {
      icon: 'settings-outline' as const,
      label: 'Account Settings',
      value: '',
      onPress: () => navigation.navigate('RiderSettings'),
    },
    {
      icon: 'headset-outline' as const,
      label: 'Help & Support',
      value: 'Help Desk',
      onPress: () => navigation.navigate('RiderSupportHub'),
    },
  ];

  const handleToggleAutoAccept = async (next: boolean) => {
    const res = await updateProfile({ autoAcceptRides: next });
    if (!res.ok) {
      showMobileToast({
        title: 'Preference Sync Failed',
        message: res.error ?? 'Backend service is required to save preferences.',
        tone: 'warning',
      });
    }
  };

  return (
    <ScreenContainer scrollable backgroundColor="#F7F7F5" edges={['top']}>
      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        <View style={styles.topRow}>
          <Text style={styles.title}>Rider Profile</Text>
          <Pressable
            onPress={() => void reloadProfile()}
            style={styles.syncPill}
            accessibilityLabel="Refresh profile"
          >
            <Ionicons name="refresh" size={14} color={COLORS.textPrimary} />
            <Text style={styles.syncPillText}>Sync</Text>
          </Pressable>
        </View>

        {isLoading ? (
          <View style={styles.noticeRow}>
            <ActivityIndicator size="small" color={COLORS.brandGoldText} />
            <Text style={styles.noticeText}>Loading rider profile from backend...</Text>
          </View>
        ) : backendError ? (
          <View style={styles.backendCard}>
            <Ionicons name="cloud-offline-outline" size={18} color={COLORS.brandGoldText} />
            <Text style={styles.backendText}>{backendError}</Text>
          </View>
        ) : null}

        <View style={styles.profileCard}>
          <Pressable
            onPress={() => navigation.navigate('RiderEditProfile')}
            style={styles.avatar}
          >
            <Image
              source={profile.avatarUri ? { uri: profile.avatarUri } : DEFAULT_AVATAR}
              style={styles.avatarImage}
              resizeMode="cover"
            />
          </Pressable>
          <View style={styles.profileCopy}>
            <Text style={styles.profileName}>
              {profile.fullName || 'Rider Account'}
            </Text>
            <Text style={styles.profilePhone}>
              {profile.phone || 'Phone not synced'}
            </Text>
            <Text style={styles.profileEmail} numberOfLines={1}>
              {profile.email || 'Email not synced'}
            </Text>
            <View style={styles.ratingRow}>
              <Ionicons name="star" size={13} color="#F59E0B" />
              <Text style={styles.ratingText}>
                {profile.rating !== null ? profile.rating.toFixed(2) : '—'}
              </Text>
              <Text style={styles.ratingTrips}>
                {profile.ordersCount !== null
                  ? `• ${profile.ordersCount} trips`
                  : '• Trips sync pending'}
              </Text>
            </View>
          </View>
          <Pressable
            onPress={() => navigation.navigate('RiderEditProfile')}
            style={styles.editButton}
          >
            <Text style={styles.editText}>Edit</Text>
          </Pressable>
        </View>

        <View style={styles.statusCard}>
          <View style={{ flex: 1 }}>
            <Text style={styles.statusLabel}>Account Status</Text>
            <Text style={styles.statusValue}>
              {profile.captainId
                ? `${profile.accountStatus} • ${profile.captainId}`
                : profile.accountStatus}
            </Text>
          </View>
          <View style={styles.statusPill}>
            <View
              style={[
                styles.statusDot,
                backendError && { backgroundColor: COLORS.brandGoldText },
              ]}
            />
            <Text style={styles.statusPillText}>
              {backendError ? 'Pending' : profile.accountStatus}
            </Text>
          </View>
        </View>

        <View style={styles.prefCard}>
          <View style={{ flex: 1 }}>
            <Text style={styles.prefTitle}>Auto Accept Matching Rides</Text>
            <Text style={styles.prefSub}>
              Requires active backend dispatch preferences
            </Text>
          </View>
          <Switch
            value={profile.autoAcceptRides}
            disabled={isSyncing}
            onValueChange={(val) => void handleToggleAutoAccept(val)}
            trackColor={{ false: '#CBD5E1', true: COLORS.brandYellow }}
            thumbColor={COLORS.textPrimary}
          />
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
              <View style={styles.menuIcon}>
                <Ionicons name={item.icon} size={18} color={COLORS.textPrimary} />
              </View>
              <Text style={styles.menuLabel}>{item.label}</Text>
              {item.value ? (
                <Text style={styles.menuValue} numberOfLines={1}>
                  {item.value}
                </Text>
              ) : null}
              <Ionicons name="chevron-forward" size={16} color={COLORS.textPlaceholder} />
            </Pressable>
          ))}
        </View>

        <PrimaryButton
          label="Sign out"
          variant="secondary"
          onPress={() => setSignOutModalVisible(true)}
          style={styles.signOutButton}
        />
      </View>

      <BottomSheetModal
        visible={signOutModalVisible}
        onClose={() => setSignOutModalVisible(false)}
        title="Sign out"
      >
        <Text style={styles.modalText}>
          Are you sure you want to sign out of your rider account?
        </Text>
        <View style={styles.modalActions}>
          <PrimaryButton
            label="Cancel"
            variant="secondary"
            onPress={() => setSignOutModalVisible(false)}
            style={styles.modalButton}
          />
          <PrimaryButton
            label="Sign out"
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
  content: { flex: 1, paddingTop: 18, paddingBottom: 28, gap: 14 },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 23, color: COLORS.textPrimary },
  syncPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  syncPillText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 11.5,
    color: COLORS.textPrimary,
  },
  noticeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.white,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: 12,
  },
  noticeText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  backendCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: COLORS.brandYellow,
    borderRadius: RADII.md,
    padding: 12,
  },
  backendText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    color: COLORS.textSecondary,
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: 18,
    padding: 16,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: COLORS.creamTag,
    borderWidth: 2,
    borderColor: COLORS.brandYellow,
    overflow: 'hidden',
  },
  avatarImage: { width: '100%', height: '100%' },
  profileCopy: { flex: 1, marginHorizontal: 12 },
  profileName: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 16,
    color: COLORS.textPrimary,
  },
  profilePhone: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: COLORS.textMuted,
  },
  profileEmail: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  ratingRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  ratingText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 12,
    color: COLORS.textPrimary,
    marginLeft: 4,
  },
  ratingTrips: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    color: COLORS.textMuted,
    marginLeft: 4,
  },
  editButton: {
    backgroundColor: COLORS.brandYellow,
    borderRadius: RADII.pill,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  editText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12,
    color: COLORS.textPrimary,
  },
  statusCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  statusLabel: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    color: COLORS.textMuted,
  },
  statusValue: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13.5,
    color: COLORS.textPrimary,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFBEB',
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
    gap: 5,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.successGreen,
  },
  statusPillText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 11.5,
    color: COLORS.textPrimary,
  },
  prefCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  prefTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13.5,
    color: COLORS.textPrimary,
  },
  prefSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11,
    color: COLORS.textMuted,
  },
  menuCard: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: 16,
    overflow: 'hidden',
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  menuDivider: { borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  menuIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.creamTag,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  menuLabel: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 13.5,
    color: COLORS.textPrimary,
  },
  menuValue: {
    maxWidth: 125,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    color: COLORS.textMuted,
    marginRight: 6,
  },
  signOutButton: { marginTop: 4 },
  modalText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    color: COLORS.textSecondary,
    lineHeight: 20,
    marginBottom: 18,
  },
  modalActions: { flexDirection: 'row', gap: 10 },
  modalButton: { flex: 1 },
  pressed: { opacity: 0.86 },
});
