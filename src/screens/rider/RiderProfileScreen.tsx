import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { BottomSheetModal, PrimaryButton, ScreenContainer } from '@/components';
import { COLORS, FONT_FAMILIES, RADII } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import { useRiderState } from '@/hooks/RiderContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';

/**
 * Lightweight Rider Profile summary stub for `rider/dashboard`.
 * Hydrated strictly from authenticated session data (no hardcoded fake phone/vehicle/bank).
 */
export function RiderProfileScreen() {
  const { horizontalPadding } = useResponsiveLayout();
  const { user, signOutCustomer } = useAppState();
  const { riderRating, completedCount, backendError } = useRiderState();
  const [signOutModalVisible, setSignOutModalVisible] = useState(false);

  const infoItems = [
    {
      icon: 'person-outline' as const,
      label: 'Email',
      value: user.email || 'Not synced',
    },
    {
      icon: 'call-outline' as const,
      label: 'Phone',
      value: user.phone || 'Not synced',
    },
    {
      icon: 'document-text-outline' as const,
      label: 'KYC & Documents',
      value: backendError ? 'Sync pending' : 'Connected',
    },
    {
      icon: 'bicycle-outline' as const,
      label: 'Vehicle & Payouts',
      value: 'Managed in Rider Profile module',
    },
  ];

  return (
    <ScreenContainer scrollable backgroundColor="#F7F7F5" edges={['top']}>
      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        <Text style={styles.title}>Profile Summary</Text>

        <View style={styles.profileCard}>
          <View style={styles.avatar}>
            <Ionicons name="person" size={32} color={COLORS.brandGoldText} />
          </View>
          <View style={styles.profileCopy}>
            <Text style={styles.profileName}>{user.fullName || 'Rider Account'}</Text>
            <Text style={styles.profilePhone}>{user.phone || user.email || 'Authenticated session'}</Text>
            <View style={styles.ratingRow}>
              <Ionicons name="star" size={13} color="#F59E0B" />
              <Text style={styles.ratingText}>
                {riderRating !== null ? riderRating.toFixed(1) : '—'}
              </Text>
              <Text style={styles.ratingTrips}>
                {completedCount !== null ? `• ${completedCount} trips today` : '• Backend sync pending'}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.menuCard}>
          {infoItems.map((item, index) => (
            <View
              key={item.label}
              style={[styles.menuRow, index < infoItems.length - 1 && styles.menuDivider]}
            >
              <View style={styles.menuIcon}>
                <Ionicons name={item.icon} size={18} color={COLORS.textPrimary} />
              </View>
              <Text style={styles.menuLabel}>{item.label}</Text>
              <Text style={styles.menuValue} numberOfLines={1}>
                {item.value}
              </Text>
            </View>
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
    width: 64,
    height: 64,
    borderRadius: 32,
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
    fontSize: 12,
    color: COLORS.textMuted,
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
    paddingVertical: 14,
    gap: 10,
  },
  menuDivider: { borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  menuIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.creamTag,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuLabel: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  menuValue: {
    flex: 1,
    textAlign: 'right',
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    color: COLORS.textMuted,
  },
  signOutButton: { marginTop: 4 },
  modalText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13.5,
    color: COLORS.textSecondary,
    lineHeight: 20,
    marginBottom: 18,
  },
  modalActions: { flexDirection: 'row', gap: 10 },
  modalButton: { flex: 1 },
});
