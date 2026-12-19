import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Image, Pressable, Share, StyleSheet, Text, View } from 'react-native';

import {
  AppHeader,
  BottomSheetModal,
  PrimaryButton,
  ScreenContainer,
  StatusBadge,
} from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useRiderProfile } from '@/hooks/RiderProfileContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { SHADOWS } from '@/styles/shadows';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'RiderIdCard'>;

const DEFAULT_AVATAR = require('../../../assets/images/captain-lalith.png');

const QR_MATRIX = [
  [1, 1, 1, 0, 1, 0, 1, 1, 1],
  [1, 0, 1, 0, 0, 1, 1, 0, 1],
  [1, 1, 1, 0, 1, 0, 1, 1, 1],
  [0, 0, 0, 1, 0, 1, 0, 0, 0],
  [1, 0, 1, 1, 2, 1, 0, 1, 1],
  [0, 1, 0, 0, 1, 0, 1, 0, 0],
  [1, 1, 1, 0, 1, 1, 0, 1, 0],
  [1, 0, 1, 0, 0, 1, 1, 0, 1],
  [1, 1, 1, 0, 1, 0, 1, 1, 1],
];

export function RiderIdCardScreen({ navigation }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const { profile, vehicle } = useRiderProfile();
  const [qrOpen, setQrOpen] = useState(false);

  const handleShare = async () => {
    await Share.share({
      message: `Ultra Rapido Captain ID: ${profile.fullName || 'Rider'} (${profile.captainId || 'Pending'}) • Vehicle: ${vehicle ? `${vehicle.vehicleNumber} (${vehicle.vehicleMake} ${vehicle.vehicleModel})` : 'Sync pending'}`,
    });
  };

  return (
    <ScreenContainer scrollable backgroundColor="#F7F7F5" edges={['top', 'bottom']}>
      <AppHeader
        title="Captain ID Card"
        onBackPress={() => navigation.goBack()}
        backgroundColor={COLORS.white}
        showBottomBorder
      />

      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        <View style={styles.idCard}>
          <View style={styles.topBar}>
            <View style={styles.brandRow}>
              <View style={styles.brandIcon}>
                <Ionicons name="bicycle" size={18} color={COLORS.textPrimary} />
              </View>
              <View>
                <Text style={styles.brandMain}>ULTRA RAPIDO</Text>
                <Text style={styles.brandSub}>VERIFIED CAPTAIN ID</Text>
              </View>
            </View>
            <StatusBadge label={profile.accountStatus || 'Pending'} variant="promo" />
          </View>

          <View style={styles.identityRow}>
            <Image
              source={profile.avatarUri ? { uri: profile.avatarUri } : DEFAULT_AVATAR}
              style={styles.avatar}
              resizeMode="cover"
            />
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={styles.name}>{profile.fullName || 'Rider Account'}</Text>
              <Text style={styles.idLine}>{`ID: ${profile.captainId || 'Sync pending'}`}</Text>
              <Text style={styles.phone}>{profile.phone || 'Phone not synced'}</Text>
              <Text style={styles.rating}>
                {`★ ${profile.rating !== null ? profile.rating.toFixed(2) : '—'} • ${profile.ordersCount !== null ? `${profile.ordersCount} rides` : 'Rides sync pending'}`}
              </Text>
            </View>
          </View>

          <View style={styles.plateBox}>
            <View>
              <Text style={styles.microLabel}>VEHICLE REGISTRATION</Text>
              <Text style={styles.plateNum}>{vehicle?.vehicleNumber || 'Sync pending'}</Text>
            </View>
            <StatusBadge label={vehicle?.vehicleLabel || '—'} variant="upcoming" />
          </View>

          <View style={styles.metaGrid}>
            <View style={styles.metaCell}>
              <Text style={styles.microLabel}>MODEL</Text>
              <Text style={styles.metaVal}>
                {vehicle ? `${vehicle.vehicleMake} ${vehicle.vehicleModel}` : '—'}
              </Text>
            </View>
            <View style={styles.metaCell}>
              <Text style={styles.microLabel}>ZONE</Text>
              <Text style={styles.metaVal} numberOfLines={1}>
                {vehicle?.operatingZone || '—'}
              </Text>
            </View>
            <View style={styles.metaCell}>
              <Text style={styles.microLabel}>BLOOD GROUP</Text>
              <Text style={styles.metaVal}>{profile.bloodGroup || '—'}</Text>
            </View>
            <View style={styles.metaCell}>
              <Text style={styles.microLabel}>VALID UPTO</Text>
              <Text style={styles.metaVal}>{profile.validUpto || '—'}</Text>
            </View>
          </View>

          <Pressable onPress={() => setQrOpen(true)} style={styles.qrPreviewBar}>
            <Ionicons name="qr-code-outline" size={20} color={COLORS.textPrimary} />
            <Text style={styles.qrPreviewText}>Tap to expand verification QR</Text>
            <Ionicons name="chevron-forward" size={16} color={COLORS.textMuted} />
          </Pressable>
        </View>

        <PrimaryButton
          label="Share Captain ID"
          onPress={() => void handleShare()}
          leftIcon={<Ionicons name="share-outline" size={18} color={COLORS.textPrimary} />}
        />
      </View>

      <BottomSheetModal
        visible={qrOpen}
        onClose={() => setQrOpen(false)}
        title="Captain Verification QR"
      >
        <View style={styles.qrModalBody}>
          <View style={styles.qrBox}>
            {QR_MATRIX.map((row, rIdx) => (
              <View key={rIdx} style={styles.qrRow}>
                {row.map((cell, cIdx) => (
                  <View
                    key={cIdx}
                    style={[
                      styles.qrCell,
                      cell === 1 && styles.qrFilled,
                      cell === 2 && styles.qrAccent,
                    ]}
                  />
                ))}
              </View>
            ))}
          </View>
          <Text style={styles.qrCaption}>{`${profile.fullName} • ${profile.captainId}`}</Text>
          <PrimaryButton label="Close" onPress={() => setQrOpen(false)} style={{ width: '100%' }} />
        </View>
      </BottomSheetModal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: SPACING.lg, paddingBottom: SPACING.xxl, gap: SPACING.md },
  idCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.xl,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.lg,
    gap: SPACING.md,
    ...SHADOWS.card,
  },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandMain: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 15, color: COLORS.textPrimary },
  brandSub: { fontFamily: FONT_FAMILIES.poppinsMedium, fontSize: 10, color: COLORS.textMuted },
  identityRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: {
    width: 70,
    height: 70,
    borderRadius: 35,
    borderWidth: 2,
    borderColor: COLORS.brandYellow,
  },
  name: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 17, color: COLORS.textPrimary },
  idLine: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 12, color: COLORS.brandGoldText },
  phone: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 12, color: COLORS.textMuted },
  rating: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 11.5, color: COLORS.textPrimary },
  plateBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COLORS.textPrimary,
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  microLabel: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 9.5, color: '#9CA3AF' },
  plateNum: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 17, color: COLORS.brandYellow, marginTop: 2 },
  metaGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  metaCell: {
    width: '48%',
    backgroundColor: COLORS.canvasSoft,
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  metaVal: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 12.5, color: COLORS.textPrimary, marginTop: 2 },
  qrPreviewBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.creamTag,
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  qrPreviewText: { flex: 1, fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 12.5, color: COLORS.textPrimary },
  qrModalBody: { alignItems: 'center', gap: SPACING.md },
  qrBox: { padding: 14, backgroundColor: COLORS.white, borderRadius: RADII.md, borderWidth: 1, borderColor: COLORS.borderLight, gap: 4 },
  qrRow: { flexDirection: 'row', gap: 4 },
  qrCell: { width: 18, height: 18, borderRadius: 3, backgroundColor: COLORS.surfaceMuted },
  qrFilled: { backgroundColor: COLORS.textPrimary },
  qrAccent: { backgroundColor: COLORS.brandYellow },
  qrCaption: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 13, color: COLORS.textPrimary },
});
