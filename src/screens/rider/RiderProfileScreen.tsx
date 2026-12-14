import { Ionicons } from '@expo/vector-icons';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { BottomSheetModal, PrimaryButton, ScreenContainer } from '@/components';
import { COLORS, FONT_FAMILIES, RADII } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import { useRiderProfile } from '@/hooks/RiderProfileContext';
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
  const { profile, vehicle, documents, walletBalanceInr, updateProfile } =
    useRiderProfile();
  const [signOutModalVisible, setSignOutModalVisible] = useState(false);

  const verifiedCount = documents.filter((d) => d.status === 'verified').length;

  const menuItems = [
    {
      icon: 'person-outline' as const,
      label: 'Personal Information & Edit Profile',
      value: profile.languagesSpoken.split(',')[0],
      onPress: () => navigation.navigate('RiderEditProfile'),
    },
    {
      icon: 'bicycle-outline' as const,
      label: 'Vehicle Information',
      value: `${vehicle.vehicleLabel} • ${vehicle.vehicleNumber}`,
      onPress: () => navigation.navigate('RiderVehicleInfo'),
    },
    {
      icon: 'document-text-outline' as const,
      label: 'Documents & Verification Status',
      value: `${verifiedCount}/${documents.length} Verified`,
      onPress: () => navigation.navigate('RiderDocuments'),
    },
    {
      icon: 'card-outline' as const,
      label: 'Captain ID Card',
      value: profile.captainId,
      onPress: () => navigation.navigate('RiderIdCard'),
    },
    {
      icon: 'wallet-outline' as const,
      label: 'My Earnings & Wallet',
      value: `₹${walletBalanceInr.toLocaleString('en-IN')}`,
      onPress: () => navigation.navigate('EarningsTab'),
    },
    {
      icon: 'gift-outline' as const,
      label: 'Incentives & Captain Perks',
      value: 'Tier 1',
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
      value: '24/7 Desk',
      onPress: () => navigation.navigate('RiderSupportHub'),
    },
  ];

  return (
    <ScreenContainer scrollable backgroundColor="#F7F7F5" edges={['top']}>
      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        <Text style={styles.title}>Profile</Text>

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
            <View style={styles.verifiedBadge}>
              <Ionicons name="checkmark" size={11} color={COLORS.white} />
            </View>
          </Pressable>
          <View style={styles.profileCopy}>
            <Text style={styles.profileName}>{profile.fullName}</Text>
            <Text style={styles.profilePhone}>{profile.phone}</Text>
            <Text style={styles.profileEmail} numberOfLines={1}>{profile.email}</Text>
            <View style={styles.ratingRow}>
              <Ionicons name="star" size={13} color="#F59E0B" />
              <Text style={styles.ratingText}>{profile.rating.toFixed(2)}</Text>
              <Text style={styles.ratingTrips}>{`• ${profile.ordersCount} trips • ${profile.yearsActive} yrs`}</Text>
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
          <View>
            <Text style={styles.statusLabel}>Rider status</Text>
            <Text style={styles.statusValue}>{`Verified Captain • ${profile.captainId}`}</Text>
          </View>
          <View style={styles.statusPill}>
            <View style={styles.statusDot} />
            <Text style={styles.statusPillText}>Active</Text>
          </View>
        </View>

        <View style={styles.prefCard}>
          <View style={{ flex: 1 }}>
            <Text style={styles.prefTitle}>Auto Accept Matching Rides</Text>
            <Text style={styles.prefSub}>Receive instant auto-dispatch when online</Text>
          </View>
          <Switch
            value={profile.autoAcceptRides}
            onValueChange={(value) => updateProfile({ autoAcceptRides: value })}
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
              {item.value ? <Text style={styles.menuValue}>{item.value}</Text> : null}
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
        <Text style={styles.modalText}>Are you sure you want to sign out of your rider account?</Text>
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
  title: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 24, color: COLORS.textPrimary },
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
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: COLORS.creamTag,
    borderWidth: 2,
    borderColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  avatarImage: { width: '100%', height: '100%', borderRadius: 32 },
  verifiedBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: COLORS.successGreen,
    borderWidth: 2,
    borderColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileCopy: { flex: 1, marginHorizontal: 12 },
  profileName: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 16, color: COLORS.textPrimary },
  profilePhone: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 12, color: COLORS.textMuted },
  profileEmail: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 11, color: COLORS.textMuted },
  ratingRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  ratingText: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 11, color: COLORS.textPrimary, marginLeft: 3 },
  ratingTrips: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 10, color: COLORS.textMuted, marginLeft: 3 },
  editButton: { backgroundColor: COLORS.creamTag, borderRadius: RADII.pill, paddingHorizontal: 12, paddingVertical: 7 },
  editText: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 11, color: COLORS.brandGoldText },
  statusCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.textPrimary,
    borderRadius: 16,
    padding: 16,
  },
  statusLabel: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 11, color: '#C7C7C7' },
  statusValue: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 14, color: COLORS.white },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#EAF8EF',
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  statusDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: COLORS.successGreen },
  statusPillText: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 10, color: '#166534' },
  prefCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  prefTitle: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 13.5, color: COLORS.textPrimary },
  prefSub: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 11, color: COLORS.textMuted },
  menuCard: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: 18,
    overflow: 'hidden',
  },
  menuRow: { minHeight: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14 },
  menuDivider: { borderBottomWidth: 1, borderBottomColor: COLORS.borderSubtle },
  menuIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.creamTag,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  menuLabel: { flex: 1, fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 12.5, color: COLORS.textPrimary },
  menuValue: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 10, color: COLORS.textMuted, marginRight: 8 },
  signOutButton: { minHeight: 52, borderRadius: 14, marginTop: 4 },
  modalText: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 13, color: COLORS.textMuted, marginBottom: 16 },
  modalActions: { flexDirection: 'row', gap: 10 },
  modalButton: { flex: 1, minHeight: 48, borderRadius: 12 },
  pressed: { opacity: 0.84 },
});
