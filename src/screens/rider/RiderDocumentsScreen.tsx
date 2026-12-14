import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AppHeader, PrimaryButton, ScreenContainer, StatusBadge } from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { type RiderDocumentRecord, useRiderProfile } from '@/hooks/RiderProfileContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { SHADOWS } from '@/styles/shadows';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'RiderDocuments'>;

export function RiderDocumentsScreen({ navigation }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const { documents, uploadDocumentUpdate } = useRiderProfile();
  const [uploadMessage, setUploadMessage] = useState<string | null>(null);

  const verifiedCount = documents.filter((d) => d.status === 'verified').length;

  const handleUpdateDoc = async (doc: RiderDocumentRecord) => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/*'],
        copyToCacheDirectory: true,
      });
      if (!res.canceled && res.assets[0]) {
        uploadDocumentUpdate(doc.key, res.assets[0].name);
        setUploadMessage(`${doc.title} uploaded for verification review.`);
      }
    } catch {
      setUploadMessage('Unable to open document picker on this device.');
    }
  };

  return (
    <ScreenContainer scrollable backgroundColor="#F7F7F5" edges={['top', 'bottom']}>
      <AppHeader
        title="Documents & KYC"
        onBackPress={() => navigation.goBack()}
        backgroundColor={COLORS.white}
        showBottomBorder
      />

      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        <View style={styles.bannerCard}>
          <View style={styles.bannerIcon}>
            <Ionicons name="checkmark-done" size={22} color={COLORS.white} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.bannerTitle}>
              {verifiedCount === documents.length
                ? 'All Documents Verified'
                : `${verifiedCount} of ${documents.length} Documents Verified`}
            </Text>
            <Text style={styles.bannerSub}>
              Your Captain credentials are active for rides and Ultra Pass bookings.
            </Text>
          </View>
        </View>

        {uploadMessage ? (
          <View style={styles.noticeBox}>
            <Ionicons name="information-circle" size={16} color={COLORS.brandGoldText} />
            <Text style={styles.noticeText}>{uploadMessage}</Text>
          </View>
        ) : null}

        {documents.map((doc) => (
          <View key={doc.key} style={styles.docCard}>
            <View style={styles.docTop}>
              <View style={styles.docIcon}>
                <Ionicons name="document-text-outline" size={20} color={COLORS.textPrimary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.docTitle}>{doc.title}</Text>
                <Text style={styles.docNum}>{doc.maskedNumber}</Text>
              </View>
              <StatusBadge
                label={doc.status === 'verified' ? 'Verified' : 'In Review'}
                variant={doc.status === 'verified' ? 'promo' : 'pending'}
              />
            </View>
            <Text style={styles.docSub}>{doc.subtitle}</Text>
            <View style={styles.docFooter}>
              <Text style={styles.docExpiry}>{doc.expiryLabel}</Text>
              <Pressable onPress={() => void handleUpdateDoc(doc)}>
                <Text style={styles.updateLink}>Update file ›</Text>
              </Pressable>
            </View>
          </View>
        ))}

        <PrimaryButton
          label="Need Verification Help?"
          variant="secondary"
          onPress={() => navigation.navigate('RiderSupportHub')}
        />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: SPACING.lg, paddingBottom: SPACING.xxl, gap: SPACING.md },
  bannerCard: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: RADII.lg,
    padding: SPACING.lg,
  },
  bannerIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.successGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerTitle: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 15, color: '#065F46' },
  bannerSub: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 12, color: '#047857', marginTop: 2 },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.creamTag,
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  noticeText: { flex: 1, fontFamily: FONT_FAMILIES.poppinsMedium, fontSize: 12, color: COLORS.brandGoldText },
  docCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.lg,
    gap: 6,
    ...SHADOWS.cardSoft,
  },
  docTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  docIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  docTitle: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 14, color: COLORS.textPrimary },
  docNum: { fontFamily: FONT_FAMILIES.poppinsMedium, fontSize: 11.5, color: COLORS.textMuted },
  docSub: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 12, color: COLORS.textSecondary },
  docFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
    paddingTop: SPACING.sm,
    marginTop: 2,
  },
  docExpiry: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 11, color: COLORS.textMuted },
  updateLink: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 12, color: COLORS.brandGoldText },
});
