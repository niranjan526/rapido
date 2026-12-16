import { Ionicons } from '@expo/vector-icons';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BottomSheetModal, PrimaryButton, ScreenContainer } from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import { useRiderState } from '@/hooks/RiderContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import type { MainTabParamList, RootStackParamList } from '@/types';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'ProfileTab'>,
  NativeStackScreenProps<RootStackParamList>
>;

/**
 * Simple list-based Profile summary screen on `rider/dashboard`.
 * Full Profile, Wallet, Vehicle, KYC, and Settings live in `rider/profile`.
 */
export function RiderProfileScreen({ navigation }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const { user, signOutCustomer } = useAppState();
  const { riderRating } = useRiderState();
  const [signOutModalVisible, setSignOutModalVisible] = useState(false);

  const menuRows = [
    {
      icon: 'wallet-outline' as const,
      label: 'My Earnings',
      onPress: () => navigation.navigate('RiderEarnings', { initialTab: 'earnings' }),
    },
    {
      icon: 'ticket-outline' as const,
      label: 'Pass Rides',
      onPress: () => navigation.navigate('RiderPasses'),
    },
    {
      icon: 'notifications-outline' as const,
      label: 'Notifications',
      onPress: () => navigation.navigate('RiderNotifications'),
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
        <Text style={styles.title}>Profile</Text>

        <View style={styles.profileCard}>
          <View style={styles.avatar}>
            <Ionicons name="person" size={30} color={COLORS.brandGoldText} />
          </View>
          <View style={styles.profileCopy}>
            <Text style={styles.profileName}>{user.fullName || 'Rider'}</Text>
            <Text style={styles.profilePhone}>
              {user.phone || user.email || 'Signed in'}
            </Text>
            {riderRating !== null ? (
              <View style={styles.ratingRow}>
                <Ionicons name="star" size={13} color="#F59E0B" />
                <Text style={styles.ratingText}>{riderRating.toFixed(1)}</Text>
              </View>
            ) : null}
          </View>
        </View>

        <View style={styles.menuCard}>
          {menuRows.map((item, idx) => (
            <Pressable
              key={item.label}
              onPress={item.onPress}
              style={({ pressed }) => [
                styles.menuRow,
                idx < menuRows.length - 1 && styles.menuDivider,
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
  title: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 22, color: COLORS.textPrimary },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.lg,
    padding: 16,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: COLORS.creamTag,
    borderWidth: 2,
    borderColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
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
    fontSize: 12,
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
  pressed: { opacity: 0.85 },
});
