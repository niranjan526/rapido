import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BottomSheetModal, PrimaryButton, ScreenContainer } from '@/components';
import { COLORS, FONT_FAMILIES, RADII } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';

export function RiderProfileScreen() {
  const { horizontalPadding } = useResponsiveLayout();
  const { user, signOutCustomer } = useAppState();
  const [signOutModalVisible, setSignOutModalVisible] = useState(false);

  const menuItems = [
    { icon: 'document-text-outline' as const, label: 'Documents', value: 'Verified' },
    { icon: 'bicycle-outline' as const, label: 'Vehicle', value: 'Bike • TS09 AB1234' },
    { icon: 'wallet-outline' as const, label: 'Payout account', value: 'HDFC •• 4821' },
    { icon: 'shield-checkmark-outline' as const, label: 'Safety', value: '' },
    { icon: 'settings-outline' as const, label: 'Settings', value: '' },
  ];

  return (
    <ScreenContainer scrollable backgroundColor="#F7F7F5" edges={['top']}>
      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        <Text style={styles.title}>Profile</Text>

        <View style={styles.profileCard}>
          <View style={styles.avatar}>
            <Ionicons name="person" size={34} color={COLORS.brandGoldText} />
            <View style={styles.verifiedBadge}>
              <Ionicons name="checkmark" size={11} color={COLORS.white} />
            </View>
          </View>
          <View style={styles.profileCopy}>
            <Text style={styles.profileName}>{user.fullName || 'Rider Captain'}</Text>
            <Text style={styles.profilePhone}>{user.phone || '+91 98765 43210'}</Text>
            <View style={styles.ratingRow}>
              <Ionicons name="star" size={13} color="#F59E0B" />
              <Text style={styles.ratingText}>4.92</Text>
              <Text style={styles.ratingTrips}>• 342 trips</Text>
            </View>
          </View>
          <Pressable style={styles.editButton}>
            <Text style={styles.editText}>Edit</Text>
          </Pressable>
        </View>

        <View style={styles.statusCard}>
          <View>
            <Text style={styles.statusLabel}>Rider status</Text>
            <Text style={styles.statusValue}>Verified Captain</Text>
          </View>
          <View style={styles.statusPill}>
            <View style={styles.statusDot} />
            <Text style={styles.statusPillText}>Active</Text>
          </View>
        </View>

        <View style={styles.menuCard}>
          {menuItems.map((item, index) => (
            <Pressable
              key={item.label}
              style={[styles.menuRow, index < menuItems.length - 1 && styles.menuDivider]}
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
  profileCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.borderLight, borderRadius: 18, padding: 16 },
  avatar: { width: 68, height: 68, borderRadius: 34, backgroundColor: COLORS.creamTag, borderWidth: 2, borderColor: COLORS.brandYellow, alignItems: 'center', justifyContent: 'center' },
  verifiedBadge: { position: 'absolute', right: -2, bottom: -2, width: 22, height: 22, borderRadius: 11, backgroundColor: COLORS.successGreen, borderWidth: 2, borderColor: COLORS.white, alignItems: 'center', justifyContent: 'center' },
  profileCopy: { flex: 1, marginHorizontal: 12 },
  profileName: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 16, color: COLORS.textPrimary },
  profilePhone: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 12, color: COLORS.textMuted },
  ratingRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  ratingText: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 11, color: COLORS.textPrimary, marginLeft: 3 },
  ratingTrips: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 10, color: COLORS.textMuted, marginLeft: 3 },
  editButton: { backgroundColor: COLORS.creamTag, borderRadius: RADII.pill, paddingHorizontal: 12, paddingVertical: 7 },
  editText: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 11, color: COLORS.brandGoldText },
  statusCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: COLORS.textPrimary, borderRadius: 16, padding: 16 },
  statusLabel: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 11, color: '#C7C7C7' },
  statusValue: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 14, color: COLORS.white },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#EAF8EF', borderRadius: RADII.pill, paddingHorizontal: 10, paddingVertical: 6 },
  statusDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: COLORS.successGreen },
  statusPillText: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 10, color: '#166534' },
  menuCard: { backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.borderLight, borderRadius: 18, overflow: 'hidden' },
  menuRow: { minHeight: 58, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14 },
  menuDivider: { borderBottomWidth: 1, borderBottomColor: COLORS.borderSubtle },
  menuIcon: { width: 34, height: 34, borderRadius: 17, backgroundColor: COLORS.creamTag, alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  menuLabel: { flex: 1, fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 13, color: COLORS.textPrimary },
  menuValue: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 10, color: COLORS.textMuted, marginRight: 8 },
  signOutButton: { minHeight: 52, borderRadius: 14, marginTop: 4 },
  modalText: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 13, color: COLORS.textMuted, marginBottom: 16 },
  modalActions: { flexDirection: 'row', gap: 10 },
  modalButton: { flex: 1, minHeight: 48, borderRadius: 12 },
});
