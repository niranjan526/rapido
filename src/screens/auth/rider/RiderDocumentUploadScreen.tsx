import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton, ScreenContainer } from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { SHADOWS } from '@/styles/shadows';
import type { AuthStackParamList } from '@/types';
import {
  formatFileSize,
  type RiderDocKey,
  useRiderSignup,
} from './RiderSignupContext';
import { RiderStepHeader } from './RiderStepHeader';

type Props = NativeStackScreenProps<AuthStackParamList, 'RiderDocumentUpload'>;

interface DocumentCardSpec {
  key: RiderDocKey;
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
  acceptedHint: string;
}

const REQUIRED_DOCUMENTS: DocumentCardSpec[] = [
  {
    key: 'drivingLicence',
    title: 'Driving Licence',
    subtitle: 'Valid commercial or LMV / 2-wheeler licence',
    icon: 'card-outline',
    acceptedHint: 'PDF, JPG or PNG • Max 10 MB',
  },
  {
    key: 'vehicleRc',
    title: 'Vehicle RC',
    subtitle: 'Registration Certificate matching your vehicle',
    icon: 'document-text-outline',
    acceptedHint: 'PDF, JPG or PNG • Max 10 MB',
  },
  {
    key: 'aadhaarCard',
    title: 'Aadhaar Card',
    subtitle: 'Government identity proof (front & back)',
    icon: 'id-card-outline',
    acceptedHint: 'PDF, JPG or PNG • Max 10 MB',
  },
  {
    key: 'panCard',
    title: 'PAN Card',
    subtitle: 'Required for captain payout & tax compliance',
    icon: 'wallet-outline',
    acceptedHint: 'PDF, JPG or PNG • Max 10 MB',
  },
  {
    key: 'profilePhoto',
    title: 'Profile Photo',
    subtitle: 'Clear front-facing portrait for rider verification',
    icon: 'person-circle-outline',
    acceptedHint: 'JPG or PNG image • Max 10 MB',
  },
];

const MAX_FILE_BYTES = 10 * 1024 * 1024;

/**
 * Masks file names that might contain personal numbers while keeping file type legible.
 */
function sanitizeDocDisplayName(name: string): string {
  const dotIdx = name.lastIndexOf('.');
  const ext = dotIdx > 0 ? name.slice(dotIdx) : '';
  const stem = dotIdx > 0 ? name.slice(0, dotIdx) : name;
  if (stem.length <= 8) return `${stem}${ext}`;
  return `${stem.slice(0, 6)}••••${ext}`;
}

/**
 * Step 2 of 3: Rider Document Upload for Driving Licence, Vehicle RC, Aadhaar, PAN, and Profile Photo.
 */
export function RiderDocumentUploadScreen({ navigation }: Props) {
  const { authMaxWidth, horizontalPadding } = useResponsiveLayout();
  const { draft, setDocument } = useRiderSignup();
  const [missingHighlighted, setMissingHighlighted] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const uploadedCount = REQUIRED_DOCUMENTS.filter(
    (doc) => Boolean(draft.documents[doc.key])
  ).length;
  const allUploaded = uploadedCount === REQUIRED_DOCUMENTS.length;

  const handleUploadDoc = async (doc: DocumentCardSpec) => {
    setUploadError(null);
    try {
      if (doc.key === 'profilePhoto') {
        const res = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          allowsEditing: true,
          aspect: [1, 1],
          quality: 0.85,
        });
        if (!res.canceled && res.assets[0]) {
          const a = res.assets[0];
          if (a.fileSize && a.fileSize > MAX_FILE_BYTES) {
            setUploadError('Profile photo must be 10 MB or smaller.');
            return;
          }
          setDocument('profilePhoto', {
            uri: a.uri,
            name: a.fileName || 'profile-photo.jpg',
            sizeBytes: a.fileSize,
            mimeType: a.mimeType,
            webFile: (a as { file?: Blob }).file ?? null,
            uploadedAt: new Date().toLocaleTimeString(),
          });
        }
        return;
      }

      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/*'],
        multiple: false,
        copyToCacheDirectory: true,
      });

      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0];
        if (asset.size && asset.size > MAX_FILE_BYTES) {
          setUploadError(`${doc.title} must be 10 MB or smaller.`);
          return;
        }
        setDocument(doc.key, {
          uri: asset.uri,
          name: asset.name || `${doc.key}.pdf`,
          sizeBytes: asset.size,
          mimeType: asset.mimeType,
          webFile: (asset as { file?: Blob }).file ?? null,
          uploadedAt: new Date().toLocaleTimeString(),
        });
      }
    } catch {
      setUploadError(
        `Could not open file selector for ${doc.title}. Please verify storage permissions and retry.`
      );
    }
  };

  const handleNext = () => {
    if (!allUploaded) {
      setMissingHighlighted(true);
      setUploadError(
        `Please upload all ${REQUIRED_DOCUMENTS.length} required documents (${REQUIRED_DOCUMENTS.length - uploadedCount} remaining).`
      );
      return;
    }
    setUploadError(null);
    navigation.navigate('RiderVehicleDetails');
  };

  return (
    <ScreenContainer
      scrollable
      maxWidth={authMaxWidth}
      backgroundColor="#F9F9FC"
    >
      <RiderStepHeader
        title="Document Upload"
        step={2}
        onBackPress={() => navigation.goBack()}
      />

      <View style={[styles.body, { paddingHorizontal: horizontalPadding }]}>
        <View style={styles.introBlock}>
          <Text style={styles.sectionTitle}>Upload Required Documents</Text>
          <Text style={styles.sectionSub}>
            Upload clear photos or PDFs so our verification team can approve your rider profile quickly.
          </Text>
        </View>

        {/* Live Progress Banner */}
        <View
          style={[
            styles.progressBanner,
            allUploaded ? styles.progressBannerDone : styles.progressBannerPending,
          ]}
        >
          <Ionicons
            name={allUploaded ? 'checkmark-circle' : 'document-attach-outline'}
            size={18}
            color={allUploaded ? COLORS.successGreen : COLORS.brandGoldText}
          />
          <Text
            style={[
              styles.progressBannerText,
              allUploaded && styles.progressBannerTextDone,
            ]}
          >
            {allUploaded
              ? 'All 5 documents uploaded cleanly'
              : `${uploadedCount} of ${REQUIRED_DOCUMENTS.length} documents uploaded`}
          </Text>
        </View>

        {uploadError ? (
          <View style={styles.errorBanner}>
            <Ionicons name="alert-circle" size={16} color={COLORS.dangerRed} />
            <Text style={styles.errorBannerText}>{uploadError}</Text>
          </View>
        ) : null}

        {/* 5 Individual Upload Cards */}
        <View style={styles.cardsStack}>
          {REQUIRED_DOCUMENTS.map((doc) => {
            const uploaded = draft.documents[doc.key];
            const isMissing = missingHighlighted && !uploaded;
            return (
              <View
                key={doc.key}
                style={[
                  styles.docCard,
                  uploaded && styles.docCardUploaded,
                  isMissing && styles.docCardMissing,
                ]}
              >
                <View style={styles.docTopRow}>
                  <View
                    style={[
                      styles.docIconCircle,
                      uploaded && styles.docIconCircleDone,
                      isMissing && styles.docIconCircleMissing,
                    ]}
                  >
                    <Ionicons
                      name={doc.icon}
                      size={20}
                      color={
                        uploaded
                          ? COLORS.successGreen
                          : isMissing
                            ? COLORS.dangerRed
                            : COLORS.brandGoldText
                      }
                    />
                  </View>

                  <View style={styles.docMetaCol}>
                    <View style={styles.docTitleRow}>
                      <Text style={styles.docTitle}>{doc.title}</Text>
                      <View
                        style={[
                          styles.statusPill,
                          uploaded
                            ? styles.statusPillDone
                            : isMissing
                              ? styles.statusPillMissing
                              : styles.statusPillRequired,
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusPillText,
                            uploaded
                              ? styles.statusTextDone
                              : isMissing
                                ? styles.statusTextMissing
                                : styles.statusTextRequired,
                          ]}
                        >
                          {uploaded ? 'Uploaded' : isMissing ? 'Missing' : 'Required'}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.docSub}>{doc.subtitle}</Text>
                  </View>
                </View>

                <View style={styles.docBottomRow}>
                  {uploaded ? (
                    <View style={styles.uploadedFileInfo}>
                      <Ionicons
                        name="checkmark-done-circle"
                        size={15}
                        color={COLORS.successGreen}
                      />
                      <Text style={styles.uploadedFileText} numberOfLines={1}>
                        {`${sanitizeDocDisplayName(uploaded.name)} • ${formatFileSize(uploaded.sizeBytes)}`}
                      </Text>
                    </View>
                  ) : (
                    <Text style={styles.hintText}>{doc.acceptedHint}</Text>
                  )}

                  <Pressable
                    onPress={() => handleUploadDoc(doc)}
                    accessibilityRole="button"
                    accessibilityLabel={
                      uploaded ? `Replace ${doc.title}` : `Upload ${doc.title}`
                    }
                    style={({ pressed }) => [
                      styles.uploadBtn,
                      uploaded && styles.replaceBtn,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Ionicons
                      name={uploaded ? 'refresh-outline' : 'cloud-upload-outline'}
                      size={15}
                      color={COLORS.textPrimary}
                    />
                    <Text style={styles.uploadBtnText}>
                      {uploaded ? 'Replace' : 'Upload'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            );
          })}
        </View>

        <View style={styles.privacyNoteRow}>
          <Ionicons name="lock-closed-outline" size={14} color={COLORS.textMuted} />
          <Text style={styles.privacyNoteText}>
            Uploaded identity & vehicle documents are stored securely and masked in all summaries.
          </Text>
        </View>
      </View>

      {/* Bottom Action Bar */}
      <View style={[styles.footer, { paddingHorizontal: horizontalPadding }]}>
        <PrimaryButton
          label="Back"
          variant="secondary"
          onPress={() => navigation.goBack()}
          style={styles.backActionBtn}
        />
        <PrimaryButton
          label="Next"
          onPress={handleNext}
          rightIcon={
            <Ionicons name="arrow-forward" size={17} color={COLORS.textPrimary} />
          }
          style={styles.nextActionBtn}
          textStyle={styles.nextActionText}
        />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  body: {
    flex: 1,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.xl,
    gap: SPACING.md,
  },
  introBlock: {
    gap: 2,
  },
  sectionTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 20,
    color: COLORS.textPrimary,
  },
  sectionSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13.5,
    lineHeight: 20,
    color: COLORS.textMuted,
  },
  progressBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
  },
  progressBannerPending: {
    backgroundColor: COLORS.creamTag,
    borderColor: '#FDE68A',
  },
  progressBannerDone: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
  },
  progressBannerText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13,
    color: COLORS.brandGoldText,
  },
  progressBannerTextDone: {
    color: '#166534',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
  },
  errorBannerText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 12.5,
    color: COLORS.dangerRed,
  },
  cardsStack: {
    gap: SPACING.md,
  },
  docCard: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#ECEBE6',
    borderRadius: 16,
    padding: SPACING.md,
    gap: 10,
    ...SHADOWS.cardSoft,
  },
  docCardUploaded: {
    borderColor: '#BBF7D0',
    backgroundColor: '#FFFFFF',
  },
  docCardMissing: {
    borderColor: '#FCA5A5',
    backgroundColor: '#FFFDFD',
  },
  docTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.md,
  },
  docIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: COLORS.creamTag,
    alignItems: 'center',
    justifyContent: 'center',
  },
  docIconCircleDone: {
    backgroundColor: '#E8F7EE',
  },
  docIconCircleMissing: {
    backgroundColor: '#FEE2E2',
  },
  docMetaCol: {
    flex: 1,
    gap: 2,
  },
  docTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  docTitle: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 14.5,
    color: COLORS.textPrimary,
  },
  statusPill: {
    borderRadius: RADII.pill,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  statusPillDone: {
    backgroundColor: '#E8F7EE',
  },
  statusPillRequired: {
    backgroundColor: '#F3F4F6',
  },
  statusPillMissing: {
    backgroundColor: '#FEE2E2',
  },
  statusPillText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 10.5,
  },
  statusTextDone: {
    color: '#157347',
  },
  statusTextRequired: {
    color: COLORS.textSecondary,
  },
  statusTextMissing: {
    color: COLORS.dangerRed,
  },
  docSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.textMuted,
  },
  docBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    paddingTop: 10,
  },
  uploadedFileInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  uploadedFileText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 12,
    color: '#166534',
  },
  hintText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    color: COLORS.textPlaceholder,
  },
  uploadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.brandYellow,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  replaceBtn: {
    backgroundColor: '#FFF8E1',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  uploadBtnText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12.5,
    color: COLORS.textPrimary,
  },
  privacyNoteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingTop: SPACING.xs,
  },
  privacyNoteText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    lineHeight: 16,
    color: COLORS.textMuted,
  },
  footer: {
    flexDirection: 'row',
    gap: SPACING.md,
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderTopColor: '#ECEBE6',
    paddingTop: SPACING.md,
    paddingBottom: SPACING.xl,
  },
  backActionBtn: {
    flex: 1,
    minHeight: 52,
    borderRadius: 14,
  },
  nextActionBtn: {
    flex: 2,
    minHeight: 52,
    borderRadius: 14,
  },
  nextActionText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
  pressed: {
    opacity: 0.8,
  },
});
