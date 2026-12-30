import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  AppHeader,
  PrimaryButton,
  ScreenContainer,
  StatusBadge,
  showMobileToast,
} from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import {
  REQUIRED_KYC_DOCUMENTS,
  type RiderDocumentRecord,
  useRiderProfile,
} from '@/hooks/RiderProfileContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { SHADOWS } from '@/styles/shadows';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'RiderDocuments'>;

const STATUS_BADGE: Record<
  RiderDocumentRecord['status'],
  { label: string; variant: 'promo' | 'pending' | 'cancelled' }
> = {
  verified: { label: 'Verified', variant: 'promo' },
  pending_review: { label: 'Pending', variant: 'pending' },
  action_required: { label: 'Rejected', variant: 'cancelled' },
  not_submitted: { label: 'Pending', variant: 'pending' },
};

export function RiderDocumentsScreen({ navigation }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const {
    documents,
    isSyncing,
    backendError,
    uploadDocumentUpdate,
    reloadProfile,
  } = useRiderProfile();

  const resolvedDocs: RiderDocumentRecord[] = REQUIRED_KYC_DOCUMENTS.map((req) => {
    const found = documents.find((d) => d.key === req.key);
    return (
      found ?? {
        key: req.key,
        title: req.title,
        maskedNumber: backendError ? 'Waiting for live verification' : 'Not uploaded yet',
        subtitle: req.subtitle,
        expiryLabel: 'Pending',
        status: 'not_submitted',
      }
    );
  });

  const verifiedCount = resolvedDocs.filter((d) => d.status === 'verified').length;

  const handleUpdateDoc = async (doc: RiderDocumentRecord) => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/*'],
        copyToCacheDirectory: true,
      });
      if (!res.canceled && res.assets[0]) {
        const asset = res.assets[0];
        const uploadRes = await uploadDocumentUpdate(
          doc.key,
          asset.name,
          asset.uri,
          asset.mimeType ?? undefined,
          (asset as { file?: Blob }).file ?? undefined
        );
        showMobileToast({
          title: uploadRes.ok ? 'Document Uploaded' : 'Upload Sync Failed',
          message: uploadRes.ok
            ? `${doc.title} submitted for verification.`
            : uploadRes.error ?? 'KYC backend is required to upload files.',
          tone: uploadRes.ok ? 'success' : 'warning',
        });
      }
    } catch {
      showMobileToast({
        title: 'Picker Unavailable',
        message: 'Unable to open document picker on this device.',
        tone: 'danger',
      });
    }
  };

  return (
    <ScreenContainer scrollable backgroundColor="#F7F7F5" edges={['top', 'bottom']}>
      <AppHeader
        title="KYC & Documents"
        onBackPress={() => navigation.goBack()}
        backgroundColor={COLORS.white}
        showBottomBorder
      />

      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        <View
          style={[
            styles.bannerCard,
            verifiedCount < resolvedDocs.length && styles.bannerCardPending,
          ]}
        >
          <View
            style={[
              styles.bannerIcon,
              verifiedCount < resolvedDocs.length && { backgroundColor: COLORS.brandGoldText },
            ]}
          >
            <Ionicons
              name={verifiedCount === resolvedDocs.length ? 'checkmark-done' : 'shield-outline'}
              size={22}
              color={COLORS.white}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.bannerTitle}>
              {`${verifiedCount} of ${resolvedDocs.length} KYC Checks Verified`}
            </Text>
            <Text style={styles.bannerSub}>
              {backendError
                ? 'Live KYC verification status is not connected yet.'
                : 'Aadhaar, Driving Licence, Selfie/ID, RC, and Insurance statuses come directly from the verification server.'}
            </Text>
          </View>
        </View>

        {resolvedDocs.map((doc) => {
          const badge = STATUS_BADGE[doc.status];
          return (
            <View key={doc.key} style={styles.docCard}>
              <View style={styles.docTop}>
                <View style={styles.docIcon}>
                  <Ionicons name="document-text-outline" size={20} color={COLORS.textPrimary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.docTitle}>{doc.title}</Text>
                  <Text style={styles.docNum}>{doc.maskedNumber}</Text>
                </View>
                <StatusBadge label={badge.label} variant={badge.variant} />
              </View>
              <Text style={styles.docSub}>{doc.subtitle}</Text>
              <View style={styles.docFooter}>
                <Text style={styles.docExpiry}>{doc.expiryLabel}</Text>
                <Pressable disabled={isSyncing} onPress={() => void handleUpdateDoc(doc)}>
                  <Text style={styles.updateLink}>Upload / Update ›</Text>
                </Pressable>
              </View>
            </View>
          );
        })}

        <PrimaryButton
          label="Refresh KYC Status"
          variant="secondary"
          onPress={() => void reloadProfile()}
        />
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
  bannerCardPending: {
    backgroundColor: '#FFFBEB',
    borderColor: COLORS.brandYellow,
  },
  bannerIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.successGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerTitle: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 14.5, color: COLORS.textPrimary },
  bannerSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  docCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.md,
    gap: 6,
    ...SHADOWS.card,
  },
  docTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  docIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: COLORS.creamTag,
    alignItems: 'center',
    justifyContent: 'center',
  },
  docTitle: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 13.5, color: COLORS.textPrimary },
  docNum: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 11.5, color: COLORS.textMuted },
  docSub: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 11.5, color: COLORS.textSecondary },
  docFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
    paddingTop: 8,
  },
  docExpiry: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 11, color: COLORS.textMuted },
  updateLink: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 12, color: COLORS.brandGoldText },
});
