import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { AppHeader, PrimaryButton, ScreenContainer, StatusBadge, TextField } from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useRiderProfile } from '@/hooks/RiderProfileContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { SHADOWS } from '@/styles/shadows';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'RiderRaiseIssue'>;

const ISSUE_TYPES = [
  'UPI Paid but Unsettled',
  'Missing Surge / Pass Bonus',
  'Incorrect Deduction',
  'Cancelled Ride Fee Missing',
] as const;

export function RiderRaiseIssueScreen({ navigation }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const { submitSupportTicket, profile, isSyncing } = useRiderProfile();
  const [issueType, setIssueType] = useState<string>(ISSUE_TYPES[0]);
  const [txnId, setTxnId] = useState('');
  const [amountInr, setAmountInr] = useState('');
  const [description, setDescription] = useState('');
  const [attachmentName, setAttachmentName] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [submittedId, setSubmittedId] = useState<string | null>(null);

  const handleAttach = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['image/*', 'application/pdf'],
        copyToCacheDirectory: true,
      });
      if (!res.canceled && res.assets[0]) {
        setAttachmentName(res.assets[0].name);
      }
    } catch {
      setError('Unable to attach file on this device.');
    }
  };

  const handleSubmit = async () => {
    if (!txnId.trim() || !description.trim()) {
      setError('Please enter the Order/Transaction ID and describe your issue.');
      return;
    }
    setError(null);
    const res = await submitSupportTicket({
      issueType,
      txnId: txnId.trim(),
      amountInr: amountInr.trim() || '0',
      description: description.trim(),
      attachmentName,
    });
    if (!res.ok || !res.data) {
      setError(
        res.error ?? 'Unable to submit support ticket without backend connectivity.'
      );
      return;
    }
    setSubmittedId(res.data.id);
  };

  return (
    <ScreenContainer
      scrollable
      keyboardAvoiding
      backgroundColor="#F7F7F5"
      edges={['top', 'bottom']}
    >
      <AppHeader
        title="Raise Payment Issue"
        onBackPress={() => navigation.goBack()}
        backgroundColor={COLORS.white}
        showBottomBorder
      />

      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        {submittedId ? (
          <View style={styles.successCard}>
            <View style={styles.successIcon}>
              <Ionicons name="checkmark-circle" size={42} color={COLORS.successGreen} />
            </View>
            <Text style={styles.successTitle}>{`Ticket ${submittedId} Submitted`}</Text>
            <Text style={styles.successSub}>
              Our Captain settlement desk has logged your request locally. Live backend audit sync will follow in Stage 6.
            </Text>
            <PrimaryButton
              label="Back to Support Hub"
              onPress={() => navigation.goBack()}
              style={{ width: '100%' }}
            />
          </View>
        ) : (
          <>
            <View style={styles.walletStrip}>
              <StatusBadge label="PAYMENT & WALLET SUPPORT" variant="promo" />
              <Text style={styles.capText}>
              {`Captain ID: ${profile.captainId || 'Pending'}`}
            </Text>
            </View>

            <Text style={styles.label}>Select Issue Type</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {ISSUE_TYPES.map((type) => {
                const active = issueType === type;
                return (
                  <Pressable
                    key={type}
                    onPress={() => setIssueType(type)}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{type}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <View style={styles.formCard}>
              <TextField
                label="Order / Transaction ID"
                value={txnId}
                onChangeText={setTxnId}
                placeholder="Enter order or transaction reference"
              />
              <TextField
                label="Disputed Amount (₹)"
                value={amountInr}
                onChangeText={setAmountInr}
                keyboardType="numeric"
                placeholder="Enter amount"
              />
              <View style={styles.textAreaWrap}>
                <Text style={styles.label}>Issue Details</Text>
                <TextInput
                  value={description}
                  onChangeText={setDescription}
                  multiline
                  textAlignVertical="top"
                  placeholder="Describe what happened with this fare or payout..."
                  placeholderTextColor={COLORS.textPlaceholder}
                  style={styles.textArea}
                />
              </View>

              <Pressable onPress={() => void handleAttach()} style={styles.attachBtn}>
                <Ionicons name="attach-outline" size={18} color={COLORS.brandGoldText} />
                <Text style={styles.attachText}>
                  {attachmentName ? `Attached: ${attachmentName}` : 'Attach screenshot or receipt (optional)'}
                </Text>
              </Pressable>
            </View>

            {error ? <Text style={styles.errorText}>{error}</Text> : null}

            <PrimaryButton
              label="Submit Issue Ticket"
              loading={isSyncing}
              onPress={() => void handleSubmit()}
            />
          </>
        )}
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: SPACING.lg, paddingBottom: SPACING.xxl, gap: SPACING.md },
  walletStrip: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  capText: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 11.5, color: COLORS.textMuted },
  label: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 12.5, color: COLORS.textPrimary },
  chipRow: { gap: SPACING.sm },
  chip: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  chipActive: { backgroundColor: COLORS.brandYellow, borderColor: COLORS.brandYellow },
  chipText: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 12, color: COLORS.textMuted },
  chipTextActive: { color: COLORS.textPrimary },
  formCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.lg,
    gap: SPACING.md,
    ...SHADOWS.cardSoft,
  },
  textAreaWrap: { gap: 6 },
  textArea: {
    minHeight: 100,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderInput,
    padding: SPACING.md,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13,
    color: COLORS.textPrimary,
    backgroundColor: COLORS.canvasLight,
  },
  attachBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.creamTag,
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  attachText: { flex: 1, fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 12, color: COLORS.brandGoldText },
  errorText: { fontFamily: FONT_FAMILIES.poppinsMedium, fontSize: 12.5, color: COLORS.dangerRed },
  successCard: {
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.xxl,
    gap: SPACING.md,
    ...SHADOWS.card,
  },
  successIcon: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  successTitle: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 18, color: COLORS.textPrimary },
  successSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12.5,
    color: COLORS.textMuted,
    textAlign: 'center',
    lineHeight: 18,
  },
});
