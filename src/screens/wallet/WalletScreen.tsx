import { Ionicons } from '@expo/vector-icons';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import {
  BottomSheetModal,
  FigmaIcon,
  PrimaryButton,
  ScreenContainer,
  TextField,
} from '@/components';
import type { FigmaIconName } from '@/constants/figmaIcons';
import { COLORS, FONT_FAMILIES, SPACING } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { backendConfig } from '@/services/backendContract';
import type { MainTabParamList, PaymentMethodType, RootStackParamList } from '@/types';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'WalletTab'>,
  NativeStackScreenProps<RootStackParamList>
>;

const QUICK_PILLS = [100, 500, 1000] as const;

const ICON_BY_TYPE: Record<PaymentMethodType, FigmaIconName> = {
  cash: 'wallet-upi',
  wallet: 'wallet-tx-topup',
  card: 'wallet-card',
  upi: 'wallet-upi',
  pass: 'wallet-tx-pass',
};

/**
 * Customer Wallet screen pixel-aligned with Figma Prototype (`532-867`).
 */
export function WalletScreen({ navigation }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const {
    walletBalanceInr,
    walletTransactions,
    paymentMethods,
    refreshWallet,
    topUpWallet,
    addWalletPaymentMethod,
  } = useAppState();

  const savedMethods = paymentMethods.filter(
    (m) => m.type === 'card' || m.type === 'upi'
  );
  const activeMethodPool = savedMethods.length > 0 ? savedMethods : paymentMethods;
  const [selectedMethodId, setSelectedMethodId] = useState(
    activeMethodPool[0]?.id ?? ''
  );
  const effectiveSelectedMethodId = activeMethodPool.some(
    (m) => m.id === selectedMethodId
  )
    ? selectedMethodId
    : (activeMethodPool[0]?.id ?? '');
  const [selectedQuickAmount, setSelectedQuickAmount] = useState<number | 'custom'>(500);
  const [showTopUpPanel, setShowTopUpPanel] = useState(false);
  const [customAmount, setCustomAmount] = useState('500');
  const [amountError, setAmountError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isToppingUp, setIsToppingUp] = useState(false);
  const [addMethodOpen, setAddMethodOpen] = useState(false);
  const [newMethodLabel, setNewMethodLabel] = useState('');
  const [newMethodType, setNewMethodType] = useState<'upi' | 'card'>('upi');

  useEffect(() => {
    void refreshWallet();
  }, [refreshWallet]);

  const handleQuickSelect = (val: number | 'custom') => {
    setSelectedQuickAmount(val);
    setAmountError(null);
    setNotice(null);
    if (val === 'custom') {
      setShowTopUpPanel(true);
    } else {
      setCustomAmount(String(val));
    }
  };

  const handleAddMoneyPress = async () => {
    if (isToppingUp) return;
    const parsed = Number(customAmount.replace(/[^\d.]/g, ''));
    if (!Number.isFinite(parsed) || parsed < 50 || parsed > 10000) {
      setShowTopUpPanel(true);
      setAmountError('Enter an amount between ₹50 and ₹10,000.');
      return;
    }
    setAmountError(null);
    if (!backendConfig.isConfigured) {
      setNotice(
        `Top-up of ₹${parsed.toFixed(0)} requires backend configuration. Balance remains ₹${walletBalanceInr.toFixed(2)}.`
      );
      return;
    }
    setIsToppingUp(true);
    const chosenMethod = activeMethodPool.find(
      (m) => m.id === effectiveSelectedMethodId
    );
    try {
      const res = await topUpWallet({
        amountInr: parsed,
        paymentMethodId: chosenMethod?.id,
        paymentMethod: chosenMethod?.label ?? 'UPI',
      });
      if (!res.ok) {
        setNotice(res.error ?? 'Could not complete wallet top-up.');
        return;
      }
      setShowTopUpPanel(false);
      setNotice(
        `₹${parsed.toLocaleString('en-IN')} added via ${chosenMethod?.label ?? 'UPI'}. New balance: ₹${(res.balanceInr ?? walletBalanceInr).toFixed(2)}.`
      );
    } finally {
      setIsToppingUp(false);
    }
  };

  const handleSavePaymentMethod = async () => {
    const clean = newMethodLabel.trim();
    if (clean.length < 3) {
      return;
    }
    const res = await addWalletPaymentMethod({
      methodType: newMethodType,
      label: clean,
      subtitle: newMethodType === 'upi' ? 'Verified UPI ID' : 'Saved Card',
      isDefault: false,
    });
    if (res.ok && res.method) {
      setSelectedMethodId(res.method.id);
      setNewMethodLabel('');
      setAddMethodOpen(false);
      setNotice(`${res.method.label} added to your payment methods.`);
    } else if (res.error) {
      setNotice(res.error);
    }
  };

  return (
    <ScreenContainer
      scrollable
      keyboardAvoiding
      backgroundColor="#FFFFFF"
      edges={['top']}
    >
      {/* Top Brand Header matching Figma 532-867 */}
      <View style={[styles.topHeader, { paddingHorizontal: horizontalPadding }]}>
        <View style={styles.avatarMini}>
          <Image
            source={require('../../../assets/images/header-avatar.png')}
            style={styles.avatarMiniImg}
            resizeMode="cover"
          />
        </View>
        <Text style={styles.brandWordmark}>Ultra Rapido</Text>
      </View>

      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        <Text style={styles.pageTitle}>Wallet</Text>

        {/* Dark Wallet Balance Card matching Figma 532-867 */}
        <View style={styles.balanceCard}>
          <Text style={styles.balanceLabel}>Available Balance</Text>
          <Text style={styles.balanceValue}>
            {`₹${walletBalanceInr.toLocaleString('en-IN', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}`}
          </Text>

          <View style={styles.cardActionsRow}>
            <Pressable
              onPress={() => void handleAddMoneyPress()}
              disabled={isToppingUp}
              accessibilityRole="button"
              style={({ pressed }) => [styles.addMoneyBtn, pressed && styles.pressed]}
            >
              <FigmaIcon name="wallet-plus" width={12} height={12} />
              <Text style={styles.addMoneyText}>
                {isToppingUp ? 'Adding...' : 'Add Money'}
              </Text>
            </Pressable>

            <Pressable
              onPress={() =>
                setNotice(
                  'Select a quick amount pill or tap Add Money to credit your Ultra Rapido wallet.'
                )
              }
              accessibilityLabel="Scan QR code"
              style={({ pressed }) => [styles.qrBtn, pressed && styles.pressed]}
            >
              <FigmaIcon name="wallet-qr" width={17} height={17} />
            </Pressable>
          </View>
        </View>

        {/* Quick Add Pills Row */}
        <View style={styles.quickRow}>
          {QUICK_PILLS.map((amt) => {
            const active = selectedQuickAmount === amt;
            return (
              <Pressable
                key={amt}
                onPress={() => handleQuickSelect(amt)}
                style={[styles.quickPill, active && styles.quickPillActive]}
              >
                <Text
                  style={[
                    styles.quickPillText,
                    active && styles.quickPillTextActive,
                  ]}
                >
                  {`+₹${amt.toLocaleString('en-IN')}`}
                </Text>
              </Pressable>
            );
          })}
          <Pressable
            onPress={() => handleQuickSelect('custom')}
            style={[
              styles.quickPill,
              selectedQuickAmount === 'custom' && styles.quickPillActive,
            ]}
          >
            <Text
              style={[
                styles.quickPillText,
                selectedQuickAmount === 'custom' && styles.quickPillTextActive,
              ]}
            >
              Custom
            </Text>
          </Pressable>
        </View>

        {showTopUpPanel ? (
          <View style={styles.customBox}>
            <TextField
              label="Custom Amount (INR)"
              keyboardType="numeric"
              value={customAmount}
              onChangeText={(val) => {
                setCustomAmount(val);
                setAmountError(null);
              }}
              error={amountError}
              placeholder="Enter ₹50 – ₹10,000"
            />
            <PrimaryButton
              label={isToppingUp ? 'Adding Money...' : 'Proceed to Add Money'}
              loading={isToppingUp}
              onPress={() => void handleAddMoneyPress()}
            />
          </View>
        ) : null}

        {notice ? (
          <View style={styles.noticeBanner}>
            <Ionicons name="information-circle-outline" size={18} color="#755B00" />
            <Text style={styles.noticeText}>{notice}</Text>
          </View>
        ) : null}

        {/* Payment Methods Section */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionHeading}>Payment Methods</Text>
            <Pressable
              onPress={() => setAddMethodOpen(true)}
              hitSlop={8}
            >
              <Ionicons name="add" size={20} color="#755B00" />
            </Pressable>
          </View>

          <View style={styles.methodsStack}>
            {activeMethodPool.map((method) => {
              const selected = effectiveSelectedMethodId === method.id;
              return (
                <Pressable
                  key={method.id}
                  onPress={() => setSelectedMethodId(method.id)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  style={({ pressed }) => [
                    styles.methodCard,
                    selected && styles.methodCardActive,
                    pressed && styles.pressed,
                  ]}
                >
                  <View style={styles.methodIconBox}>
                    <FigmaIcon name={ICON_BY_TYPE[method.type]} width={20} height={16} />
                  </View>
                  <View style={styles.methodTextCol}>
                    <Text style={styles.methodTitle}>{method.label}</Text>
                    <Text style={styles.methodSub}>{method.subtitle}</Text>
                  </View>
                  <View
                    style={[
                      styles.radioOuter,
                      selected ? styles.radioActive : styles.radioIdle,
                    ]}
                  >
                    {selected ? <View style={styles.radioInner} /> : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Recent Transactions */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionHeading}>Recent Transactions</Text>
            <Pressable
              onPress={() => navigation.navigate('MainTabs', { screen: 'TripsTab' })}
              hitSlop={8}
            >
              <Text style={styles.seeAllText}>See All</Text>
            </Pressable>
          </View>

          <View style={styles.txList}>
            {walletTransactions.map((tx) => {
              const isCredit = tx.direction === 'credit';
              const txIconName: FigmaIconName =
                tx.category === 'pass'
                  ? 'wallet-tx-pass'
                  : tx.category === 'topup'
                    ? 'wallet-tx-topup'
                    : 'wallet-tx-car';
              return (
                <View key={tx.id} style={styles.txRow}>
                  <View style={styles.txCircleIcon}>
                    <FigmaIcon name={txIconName} width={19} height={17} />
                  </View>
                  <View style={styles.txTextCol}>
                    <Text style={styles.txTitle}>{tx.title}</Text>
                    <Text style={styles.txTime}>{tx.timestampLabel}</Text>
                  </View>
                  <Text style={[styles.txAmt, isCredit && styles.creditAmt]}>
                    {`${isCredit ? '+' : '-'}₹${tx.amountInr.toFixed(2)}`}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>
      </View>

      <BottomSheetModal
        visible={addMethodOpen}
        onClose={() => setAddMethodOpen(false)}
        title="Add Payment Method"
      >
        <View style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {(['upi', 'card'] as const).map((kind) => (
              <Pressable
                key={kind}
                onPress={() => setNewMethodType(kind)}
                style={[
                  styles.quickPill,
                  newMethodType === kind && styles.quickPillActive,
                ]}
              >
                <Text
                  style={[
                    styles.quickPillText,
                    newMethodType === kind && styles.quickPillTextActive,
                  ]}
                >
                  {kind === 'upi' ? 'UPI ID' : 'Card'}
                </Text>
              </Pressable>
            ))}
          </View>
          <TextField
            label={newMethodType === 'upi' ? 'UPI Handle' : 'Card Label'}
            placeholder={
              newMethodType === 'upi' ? 'name@okaxis' : 'HDFC Visa •••• 4242'
            }
            value={newMethodLabel}
            onChangeText={setNewMethodLabel}
          />
          <PrimaryButton
            label="Save Method"
            onPress={() => void handleSavePaymentMethod()}
          />
        </View>
      </BottomSheetModal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    height: 64,
    backgroundColor: '#F9F9F9',
  },
  avatarMini: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: '#EEEEEE',
    backgroundColor: '#374151',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarMiniImg: {
    width: 40,
    height: 40,
  },
  brandWordmark: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 28,
    lineHeight: 36,
    letterSpacing: -0.7,
    color: '#1A1C1C',
  },
  content: {
    paddingTop: 12,
    paddingBottom: SPACING.xxl,
    gap: 16,
  },
  pageTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 24,
    lineHeight: 32,
    letterSpacing: -0.24,
    color: '#1A1C1C',
  },
  balanceCard: {
    backgroundColor: '#2F3131',
    borderRadius: 12,
    padding: 16,
    gap: 6,
  },
  balanceLabel: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 16,
    lineHeight: 24,
    color: 'rgba(241, 241, 241, 0.8)',
  },
  balanceValue: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 28,
    lineHeight: 36,
    color: '#F1F1F1',
    marginBottom: 8,
  },
  cardActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  addMoneyBtn: {
    flex: 1,
    height: 44,
    borderRadius: 8,
    backgroundColor: COLORS.brandYellow,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  addMoneyText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 14,
    letterSpacing: 0.14,
    color: '#6F5600',
  },
  qrBtn: {
    width: 48,
    height: 44,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.82 },
  quickRow: {
    flexDirection: 'row',
    gap: 8,
  },
  quickPill: {
    flex: 1,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5DEC9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickPillActive: {
    borderColor: '#755B00',
    backgroundColor: '#FFFDF5',
  },
  quickPillText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 12,
    color: '#4E4633',
  },
  quickPillTextActive: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    color: '#1A1C1C',
  },
  customBox: {
    backgroundColor: '#F9F9F9',
    borderRadius: 14,
    padding: 14,
    gap: 10,
    borderWidth: 1,
    borderColor: '#EAEAEA',
  },
  noticeBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#FFF8E1',
    borderWidth: 1,
    borderColor: '#E5DEC9',
    borderRadius: 12,
    padding: 12,
  },
  noticeText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    lineHeight: 17,
    color: '#4E4633',
  },
  sectionBlock: {
    gap: 10,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionHeading: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 15.5,
    color: '#1A1C1C',
  },
  seeAllText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 12,
    color: '#5F5E5E',
  },
  methodsStack: {
    gap: 10,
  },
  methodCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#ECECEC',
    borderRadius: 14,
    padding: 14,
  },
  methodCardActive: {
    borderColor: '#E5DEC9',
  },
  methodIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#F3F1EC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  methodTextCol: {
    flex: 1,
    gap: 1,
  },
  methodTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 14,
    color: '#1A1C1C',
  },
  methodSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    color: '#6B7280',
  },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioActive: {
    borderWidth: 2,
    borderColor: '#755B00',
  },
  radioIdle: {
    borderWidth: 1.5,
    borderColor: '#D1D5DB',
  },
  radioInner: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: '#755B00',
  },
  txList: {
    gap: 14,
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  txCircleIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#F3F2EE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  txTextCol: {
    flex: 1,
    gap: 1,
  },
  txTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13.5,
    color: '#1A1C1C',
  },
  txTime: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    color: '#6B7280',
  },
  txAmt: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 13.5,
    color: '#1A1C1C',
  },
  creditAmt: {
    color: '#755B00',
  },
});
