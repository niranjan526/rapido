import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  AppHeader,
  BottomSheetModal,
  PrimaryButton,
  ScreenContainer,
  SegmentedToggle,
  StatusBadge,
  showMobileToast,
} from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useRiderProfile } from '@/hooks/RiderProfileContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { SHADOWS } from '@/styles/shadows';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'RiderEarnings'>;

type HubTab = 'earnings' | 'wallet';
type PeriodKey = 'Today' | 'Week' | 'Month' | 'Total';
type TxSubTab = 'All Transactions' | 'Pending';
type TxKindFilter = 'All' | 'Credits' | 'Debits';

const HUB_OPTIONS = [
  { key: 'earnings', label: 'My Earnings' },
  { key: 'wallet', label: 'Wallet' },
] as const;

const PERIODS: PeriodKey[] = ['Today', 'Week', 'Month', 'Total'];

function fmtInr(val: number | null | undefined): string {
  if (val === null || val === undefined) return '—';
  return `₹${val.toLocaleString('en-IN')}`;
}

export function RiderEarningsScreen({ navigation, route }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const {
    isLoading,
    isSyncing,
    backendError,
    reloadProfile,
    todayEarningsInr,
    weeklyEarningsInr,
    monthlyEarningsInr,
    totalEarningsInr,
    completedRidesToday,
    completedRidesTotal,
    incentivesEarnedInr,
    commissionTotalInr,
    walletBalanceInr,
    transfersRemaining,
    payoutAccountLabel,
    payoutAccounts,
    orders,
    earningsHistory,
    walletTransactions,
    withdrawFromWallet,
    addPayoutAccount,
    syncPayoutStatus,
  } = useRiderProfile();

  const [hubTab, setHubTab] = useState<HubTab>(
    route.params?.initialTab ?? 'earnings'
  );
  const [period, setPeriod] = useState<PeriodKey>('Today');
  const [txSubTab, setTxSubTab] = useState<TxSubTab>('All Transactions');
  const [txFilter, setTxFilter] = useState<TxKindFilter>('All');
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState('500');
  const [withdrawDest, setWithdrawDest] = useState(payoutAccountLabel);
  const [selectedPayoutAccId, setSelectedPayoutAccId] = useState<string | undefined>(
    undefined
  );
  const [withdrawError, setWithdrawError] = useState<string | null>(null);

  const [linkAccountOpen, setLinkAccountOpen] = useState(false);
  const [linkType, setLinkType] = useState<'upi' | 'bank'>('upi');
  const [linkUpiId, setLinkUpiId] = useState('');
  const [linkHolderName, setLinkHolderName] = useState('');
  const [linkAccNumber, setLinkAccNumber] = useState('');
  const [linkIfsc, setLinkIfsc] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);

  const periodAmount = useMemo(() => {
    switch (period) {
      case 'Today':
        return todayEarningsInr;
      case 'Week':
        return weeklyEarningsInr;
      case 'Month':
        return monthlyEarningsInr;
      case 'Total':
        return totalEarningsInr;
    }
  }, [period, todayEarningsInr, weeklyEarningsInr, monthlyEarningsInr, totalEarningsInr]);

  const periodTrips = useMemo(() => {
    if (period === 'Today') return completedRidesToday;
    if (period === 'Total') return completedRidesTotal;
    return null;
  }, [period, completedRidesToday, completedRidesTotal]);

  const filteredTx = useMemo(() => {
    return walletTransactions.filter((tx) => {
      if (txSubTab === 'Pending' && tx.status !== 'Pending') return false;
      if (txFilter === 'Credits') return tx.type === 'credit';
      if (txFilter === 'Debits') return tx.type === 'debit';
      return true;
    });
  }, [txSubTab, txFilter, walletTransactions]);

  const handleConfirmWithdraw = async () => {
    const amt = Number(withdrawAmount);
    if (!withdrawDest.trim()) {
      setWithdrawError('Destination bank / UPI account is required.');
      return;
    }
    const res = await withdrawFromWallet(amt, withdrawDest.trim(), selectedPayoutAccId);
    if (!res.ok) {
      setWithdrawError(res.error ?? 'Unable to withdraw.');
      return;
    }
    setWithdrawError(null);
    setWithdrawOpen(false);
    showMobileToast({
      title: 'Withdrawal Submitted',
      message: `₹${amt.toLocaleString('en-IN')} transfer initiated.`,
      tone: 'success',
    });
  };

  const handleSavePayoutAccount = async () => {
    setLinkError(null);
    if (linkType === 'upi') {
      const cleanUpi = linkUpiId.trim();
      if (!cleanUpi.includes('@') || cleanUpi.length < 5) {
        setLinkError('Enter a valid UPI ID (e.g. captain@okicici).');
        return;
      }
      const res = await addPayoutAccount({
        accountType: 'upi',
        upiId: cleanUpi,
        holderName: linkHolderName.trim() || undefined,
        isPrimary: true,
      });
      if (!res.ok) {
        setLinkError(res.error ?? 'Unable to link UPI account.');
        return;
      }
      setWithdrawDest(res.data?.accountLabel ?? cleanUpi);
      setSelectedPayoutAccId(res.data?.id);
    } else {
      const cleanAcc = linkAccNumber.replace(/\s+/g, '');
      const cleanIfsc = linkIfsc.trim().toUpperCase();
      if (cleanAcc.length < 6 || cleanIfsc.length < 6) {
        setLinkError('Enter valid bank account number and 11-char IFSC code.');
        return;
      }
      const res = await addPayoutAccount({
        accountType: 'bank',
        accountNumber: cleanAcc,
        ifscCode: cleanIfsc,
        holderName: linkHolderName.trim() || undefined,
        isPrimary: true,
      });
      if (!res.ok) {
        setLinkError(res.error ?? 'Unable to link bank account.');
        return;
      }
      setWithdrawDest(res.data?.accountLabel ?? `Bank •••• ${cleanAcc.slice(-4)}`);
      setSelectedPayoutAccId(res.data?.id);
    }

    setLinkAccountOpen(false);
    showMobileToast({
      title: 'Payout Account Linked',
      message: 'Your bank / UPI payout destination is ready.',
      tone: 'success',
    });
  };

  return (
    <ScreenContainer scrollable backgroundColor="#F7F7F5" edges={['top', 'bottom']}>
      <AppHeader
        title={hubTab === 'wallet' ? 'Wallet' : 'My Earnings'}
        onBackPress={() => navigation.goBack()}
        backgroundColor={COLORS.white}
        showBottomBorder
        rightElement={
          <Pressable
            onPress={() => navigation.navigate('RiderAllOrders')}
            style={styles.ordersPill}
          >
            <Ionicons name="receipt-outline" size={14} color={COLORS.brandGoldText} />
            <Text style={styles.ordersPillText}>History</Text>
          </Pressable>
        }
      />

      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        <SegmentedToggle
          options={HUB_OPTIONS}
          selectedKey={hubTab}
          onSelect={setHubTab}
        />

        {isLoading ? (
          <View style={styles.loadingCard}>
            <ActivityIndicator size="small" color={COLORS.brandGoldText} />
            <Text style={styles.loadingText}>Loading live earnings & wallet...</Text>
          </View>
        ) : backendError ? (
          <View style={styles.backendNoticeCard}>
            <Ionicons name="cloud-offline-outline" size={18} color={COLORS.brandGoldText} />
            <Text style={styles.backendNoticeText}>
              Live earnings & wallet data is not connected yet.
            </Text>
            <Pressable onPress={() => void reloadProfile()} style={styles.retryChip}>
              <Text style={styles.retryChipText}>Refresh</Text>
            </Pressable>
          </View>
        ) : null}

        {hubTab === 'earnings' ? (
          <>
            <View style={styles.periodRow}>
              {PERIODS.map((item) => {
                const active = period === item;
                return (
                  <Pressable
                    key={item}
                    onPress={() => setPeriod(item)}
                    style={[styles.periodBtn, active && styles.periodBtnActive]}
                  >
                    <Text style={[styles.periodText, active && styles.periodTextActive]}>
                      {item}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.heroCard}>
              <View style={styles.heroTop}>
                <View>
                  <Text style={styles.heroLabel}>{`${period} Net Earnings`}</Text>
                  <Text style={styles.heroAmount}>{fmtInr(periodAmount)}</Text>
                </View>
                <View style={styles.settlementPill}>
                  <Text style={styles.settlementText}>
                    {backendError ? 'Sync Pending' : 'Backend Synced'}
                  </Text>
                </View>
              </View>

              <View style={styles.heroStats}>
                <View style={styles.heroStat}>
                  <Text style={styles.heroStatVal}>
                    {periodTrips === null ? '—' : periodTrips}
                  </Text>
                  <Text style={styles.heroStatLbl}>Completed Rides</Text>
                </View>
                <View style={styles.heroDivider} />
                <View style={styles.heroStat}>
                  <Text style={styles.heroStatVal}>{fmtInr(incentivesEarnedInr)}</Text>
                  <Text style={styles.heroStatLbl}>Incentives</Text>
                </View>
                <View style={styles.heroDivider} />
                <View style={styles.heroStat}>
                  <Text style={styles.heroStatVal}>{fmtInr(commissionTotalInr)}</Text>
                  <Text style={styles.heroStatLbl}>Deductions</Text>
                </View>
              </View>
            </View>

            {/* Earnings Breakdown */}
            <View style={styles.card}>
              <View style={styles.cardHead}>
                <Text style={styles.cardTitle}>Earnings Breakdown</Text>
                <StatusBadge label={period} variant="pending" />
              </View>
              <View style={styles.breakRow}>
                <Text style={styles.breakKey}>Net Payout Earnings</Text>
                <Text style={styles.breakVal}>{fmtInr(periodAmount)}</Text>
              </View>
              <View style={styles.breakRow}>
                <Text style={styles.breakKey}>Incentives & Pass Bonuses</Text>
                <Text style={[styles.breakVal, { color: COLORS.successGreen }]}>
                  {incentivesEarnedInr === null ? '—' : `+${fmtInr(incentivesEarnedInr)}`}
                </Text>
              </View>
              <View style={styles.breakRow}>
                <Text style={styles.breakKey}>Commission / Adjustments</Text>
                <Text style={[styles.breakVal, { color: COLORS.dangerRed }]}>
                  {commissionTotalInr === null ? '—' : `-${fmtInr(commissionTotalInr)}`}
                </Text>
              </View>
            </View>

            {/* Ride-wise Earnings */}
            <View style={styles.sectionHead}>
              <Text style={styles.sectionTitle}>Ride-wise Earnings</Text>
              <Pressable onPress={() => navigation.navigate('RiderAllOrders')}>
                <Text style={styles.viewAll}>View all</Text>
              </Pressable>
            </View>

            {orders.length > 0 ? (
              orders.slice(0, 4).map((order) => (
                <Pressable
                  key={order.id}
                  onPress={() => navigation.navigate('RiderAllOrders')}
                  style={({ pressed }) => [styles.tripCard, pressed && styles.pressed]}
                >
                  <View style={styles.tripIcon}>
                    <Ionicons name="bicycle" size={18} color={COLORS.textPrimary} />
                  </View>
                  <View style={styles.tripCopy}>
                    <Text style={styles.tripRoute} numberOfLines={1}>
                      {`${order.pickup} → ${order.drop}`}
                    </Text>
                    <Text style={styles.tripMeta}>
                      {`${order.dateTime} • ${order.orderCode} • Fee -₹${order.platformFeeInr}`}
                    </Text>
                  </View>
                  <View style={styles.tripRight}>
                    <Text style={styles.tripAmt}>{`₹${order.netEarningInr}`}</Text>
                    <Text style={styles.tripStatus}>{order.status}</Text>
                  </View>
                </Pressable>
              ))
            ) : (
              <View style={styles.emptyCard}>
                <Ionicons name="receipt-outline" size={28} color={COLORS.textMuted} />
                <Text style={styles.emptyTitle}>No ride-wise earnings synced</Text>
                <Text style={styles.emptySub}>
                  Individual ride fares, commissions, and net payouts appear once synced with the backend.
                </Text>
              </View>
            )}

            {/* Earnings History */}
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Earnings History</Text>
              {earningsHistory.length > 0 ? (
                earningsHistory.map((item) => (
                  <View key={item.id} style={styles.historyRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.historyTitle}>{item.title}</Text>
                      <Text style={styles.historySub}>{item.subtitle}</Text>
                    </View>
                    <Text
                      style={[
                        styles.historyAmt,
                        { color: item.isDeduction ? COLORS.dangerRed : COLORS.successGreen },
                      ]}
                    >
                      {`${item.isDeduction ? '-' : '+'}₹${Math.abs(item.amountInr).toLocaleString('en-IN')}`}
                    </Text>
                  </View>
                ))
              ) : (
                <Text style={styles.emptyHistoryText}>No earnings ledger entries yet.</Text>
              )}
            </View>
          </>
        ) : (
          <>
            {/* Video 2 Wallet View */}
            <View style={styles.walletCard}>
              <Text style={styles.walletBalanceBig}>
                {walletBalanceInr === null
                  ? '—'
                  : `₹ ${walletBalanceInr.toLocaleString('en-IN', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}`}
              </Text>
              <Text style={styles.walletSubLbl}>Your wallet balance</Text>

              <View style={styles.walletActionGrid}>
                <Pressable
                  onPress={() => {
                    const primary =
                      payoutAccounts.find((a) => a.isPrimary) ?? payoutAccounts[0];
                    if (primary) {
                      setSelectedPayoutAccId(primary.id);
                      setWithdrawDest(primary.accountLabel);
                    } else if (!withdrawDest && payoutAccountLabel) {
                      setWithdrawDest(payoutAccountLabel);
                    }
                    setWithdrawError(null);
                    setWithdrawOpen(true);
                  }}
                  style={styles.walletActionCol}
                >
                  <Ionicons name="business-outline" size={20} color={COLORS.textPrimary} />
                  <Text style={styles.walletActionTitle}>Money Transfer</Text>
                </Pressable>
                <View style={styles.walletGridDivider} />
                <View style={styles.walletActionCol}>
                  <Ionicons name="speedometer-outline" size={20} color={COLORS.textPrimary} />
                  <Text style={styles.walletActionTitle}>
                    {`Transfer Left: ${transfersRemaining === null ? '—' : transfersRemaining}`}
                  </Text>
                </View>
              </View>

              <Text style={styles.walletMeta}>
                {payoutAccountLabel
                  ? `Linked Payout Account: ${payoutAccountLabel} • Min withdrawal ₹100`
                  : 'Link a UPI ID or Bank Account for RazorpayX withdrawals'}
              </Text>
              <Pressable
                onPress={() => {
                  setLinkError(null);
                  setLinkAccountOpen(true);
                }}
                style={styles.linkAccBtn}
              >
                <Ionicons name="add-circle-outline" size={15} color={COLORS.textPrimary} />
                <Text style={styles.linkAccBtnText}>
                  {payoutAccounts.length > 0
                    ? 'Manage / Link Bank or UPI'
                    : 'Link Bank Account or UPI ID'}
                </Text>
              </Pressable>
            </View>

            {/* Transaction History Header & Video 2 Sub-tabs */}
            <View style={styles.sectionHead}>
              <Text style={styles.sectionTitle}>Transaction History</Text>
              <Pressable onPress={() => navigation.navigate('RiderRaiseIssue')}>
                <Text style={styles.viewAll}>Report issue</Text>
              </Pressable>
            </View>

            <View style={styles.subTabBar}>
              {(['All Transactions', 'Pending'] as const).map((tab) => {
                const active = txSubTab === tab;
                return (
                  <Pressable
                    key={tab}
                    onPress={() => setTxSubTab(tab)}
                    style={[styles.subTabBtn, active && styles.subTabBtnActive]}
                  >
                    <Text style={[styles.subTabText, active && styles.subTabTextActive]}>
                      {tab}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.filterChipRow}>
              {(['All', 'Credits', 'Debits'] as const).map((kind) => {
                const active = txFilter === kind;
                return (
                  <Pressable
                    key={kind}
                    onPress={() => setTxFilter(kind)}
                    style={[styles.filterChip, active && styles.filterChipActive]}
                  >
                    <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                      {kind}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {filteredTx.length > 0 ? (
              filteredTx.map((tx) => (
                <View key={tx.id} style={styles.txCard}>
                  <View
                    style={[
                      styles.txIcon,
                      { backgroundColor: tx.type === 'credit' ? '#DCFCE7' : '#FEE2E2' },
                    ]}
                  >
                    <Ionicons
                      name={tx.type === 'credit' ? 'arrow-down' : 'arrow-up'}
                      size={16}
                      color={tx.type === 'credit' ? COLORS.successGreen : COLORS.dangerRed}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.txTitle}>{tx.title}</Text>
                    <Text style={styles.txSub}>{`${tx.dateGroup} • ${tx.subtitle}`}</Text>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    <Text
                      style={[
                        styles.txAmt,
                        { color: tx.type === 'credit' ? COLORS.successGreen : COLORS.textPrimary },
                      ]}
                    >
                      {`${tx.type === 'credit' ? '+' : '-'} ₹${tx.amountInr.toLocaleString('en-IN')}`}
                    </Text>
                    <Text style={styles.txStatus}>{tx.status}</Text>
                    {tx.status === 'Pending' && tx.type === 'debit' && tx.referenceId ? (
                      <Pressable
                        onPress={() => void syncPayoutStatus(tx.referenceId!)}
                        style={styles.syncStatusPill}
                      >
                        <Text style={styles.syncStatusPillText}>Check Status</Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              ))
            ) : (
              <View style={styles.emptyCard}>
                <Ionicons name="wallet-outline" size={28} color={COLORS.textMuted} />
                <Text style={styles.emptyTitle}>No wallet transactions</Text>
                <Text style={styles.emptySub}>
                  Credits, bank payouts, and pending transfers will sync automatically from the backend.
                </Text>
              </View>
            )}
          </>
        )}
      </View>

      {/* Withdrawal Bottom Sheet inside MobileFrame */}
      <BottomSheetModal
        visible={withdrawOpen}
        onClose={() => setWithdrawOpen(false)}
        title="Money Transfer / Withdrawal"
      >
        <View style={styles.modalBody}>
          {payoutAccounts.length > 0 ? (
            <View style={styles.filterChipRow}>
              {payoutAccounts.slice(0, 3).map((acc) => {
                const selected = selectedPayoutAccId === acc.id;
                return (
                  <Pressable
                    key={acc.id}
                    onPress={() => {
                      setSelectedPayoutAccId(acc.id);
                      setWithdrawDest(acc.accountLabel);
                    }}
                    style={[styles.filterChip, selected && styles.filterChipActive]}
                  >
                    <Text
                      style={[
                        styles.filterChipText,
                        selected && styles.filterChipTextActive,
                      ]}
                    >
                      {acc.accountLabel}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
          <Text style={styles.modalLabel}>Amount (₹)</Text>
          <TextInput
            value={withdrawAmount}
            onChangeText={setWithdrawAmount}
            keyboardType="numeric"
            placeholder="500"
            style={styles.modalInput}
          />
          <Text style={styles.modalLabel}>Bank Account or UPI ID</Text>
          <TextInput
            value={withdrawDest}
            onChangeText={(val) => {
              setWithdrawDest(val);
              setSelectedPayoutAccId(undefined);
            }}
            placeholder="Enter verified UPI ID (e.g. name@okicici)"
            style={styles.modalInput}
          />
          {withdrawError ? <Text style={styles.modalErr}>{withdrawError}</Text> : null}
          <PrimaryButton
            label="Confirm Withdrawal"
            loading={isSyncing}
            onPress={() => void handleConfirmWithdraw()}
          />
        </View>
      </BottomSheetModal>

      {/* Link Bank / UPI Payout Account Modal */}
      <BottomSheetModal
        visible={linkAccountOpen}
        onClose={() => setLinkAccountOpen(false)}
        title="Link Bank or UPI Payout Account"
      >
        <View style={styles.modalBody}>
          <View style={styles.filterChipRow}>
            {(['upi', 'bank'] as const).map((kind) => {
              const active = linkType === kind;
              return (
                <Pressable
                  key={kind}
                  onPress={() => {
                    setLinkType(kind);
                    setLinkError(null);
                  }}
                  style={[styles.filterChip, active && styles.filterChipActive]}
                >
                  <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                    {kind === 'upi' ? 'UPI ID (Instant)' : 'Bank Account (IMPS)'}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.modalLabel}>Account Holder Name (Optional)</Text>
          <TextInput
            value={linkHolderName}
            onChangeText={setLinkHolderName}
            placeholder="Full legal name"
            style={styles.modalInput}
          />

          {linkType === 'upi' ? (
            <>
              <Text style={styles.modalLabel}>UPI VPA ID</Text>
              <TextInput
                value={linkUpiId}
                onChangeText={setLinkUpiId}
                autoCapitalize="none"
                placeholder="captain@okicici"
                style={styles.modalInput}
              />
            </>
          ) : (
            <>
              <Text style={styles.modalLabel}>Bank Account Number</Text>
              <TextInput
                value={linkAccNumber}
                onChangeText={setLinkAccNumber}
                keyboardType="numeric"
                placeholder="123456789012"
                style={styles.modalInput}
              />
              <Text style={styles.modalLabel}>IFSC Code</Text>
              <TextInput
                value={linkIfsc}
                onChangeText={setLinkIfsc}
                autoCapitalize="characters"
                placeholder="HDFC0001234"
                style={styles.modalInput}
              />
            </>
          )}

          {linkError ? <Text style={styles.modalErr}>{linkError}</Text> : null}
          <PrimaryButton
            label="Save Payout Account"
            loading={isSyncing}
            onPress={() => void handleSavePayoutAccount()}
          />
        </View>
      </BottomSheetModal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 70,
    paddingVertical: SPACING.md,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  title: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 22, color: COLORS.textPrimary },
  subtitle: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 11, color: COLORS.textMuted },
  ordersPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.creamTag,
    borderRadius: RADII.pill,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  ordersPillText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 11.5,
    color: COLORS.brandGoldText,
  },
  content: { paddingTop: SPACING.md, paddingBottom: SPACING.xxl, gap: SPACING.md },
  loadingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.md,
    padding: 12,
  },
  loadingText: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 12, color: COLORS.textSecondary },
  backendNoticeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: COLORS.brandYellow,
    borderRadius: RADII.md,
    padding: 12,
  },
  backendNoticeText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  retryChip: {
    backgroundColor: COLORS.brandYellow,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  retryChipText: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 11, color: COLORS.textPrimary },
  periodRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.white,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: 4,
  },
  periodBtn: {
    flex: 1,
    height: 36,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  periodBtnActive: { backgroundColor: COLORS.brandYellow },
  periodText: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 12, color: COLORS.textSecondary },
  periodTextActive: { color: COLORS.textPrimary },
  heroCard: {
    backgroundColor: COLORS.textPrimary,
    borderRadius: RADII.lg,
    padding: 18,
    gap: 14,
    ...SHADOWS.card,
  },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heroLabel: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 12, color: '#D1D5DB' },
  heroAmount: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 30, color: COLORS.brandYellow },
  settlementPill: {
    backgroundColor: '#2B2B2B',
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  settlementText: { fontFamily: FONT_FAMILIES.poppinsMedium, fontSize: 10.5, color: COLORS.white },
  heroStats: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.14)',
    paddingTop: 12,
  },
  heroStat: { flex: 1, alignItems: 'center' },
  heroDivider: { width: 1, backgroundColor: 'rgba(255,255,255,0.16)' },
  heroStatVal: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 15, color: COLORS.white },
  heroStatLbl: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 10.5, color: '#9CA3AF' },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.md,
    gap: 10,
  },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 15, color: COLORS.textPrimary },
  breakRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  breakKey: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 12.5, color: COLORS.textSecondary },
  breakVal: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 13.5, color: COLORS.textPrimary },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 16, color: COLORS.textPrimary },
  viewAll: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 12.5, color: COLORS.brandGoldText },
  tripCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.white,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: 14,
  },
  tripIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.creamTag,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tripCopy: { flex: 1 },
  tripRoute: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 13, color: COLORS.textPrimary },
  tripMeta: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 11, color: COLORS.textMuted },
  tripRight: { alignItems: 'flex-end' },
  tripAmt: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 14.5, color: COLORS.successGreen },
  tripStatus: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 10.5, color: COLORS.textMuted },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
    paddingTop: 8,
  },
  historyTitle: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 12.5, color: COLORS.textPrimary },
  historySub: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 10.5, color: COLORS.textMuted },
  historyAmt: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 13.5 },
  emptyHistoryText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: COLORS.textMuted,
    textAlign: 'center',
    paddingVertical: 8,
  },
  walletCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.lg,
    alignItems: 'center',
    gap: 10,
    ...SHADOWS.card,
  },
  walletBalanceBig: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 30, color: COLORS.successGreen },
  walletSubLbl: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 12, color: COLORS.textSecondary },
  walletActionGrid: {
    flexDirection: 'row',
    width: '100%',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: COLORS.borderSubtle,
    paddingVertical: 12,
  },
  walletActionCol: { flex: 1, alignItems: 'center', gap: 4 },
  walletGridDivider: { width: 1, backgroundColor: COLORS.borderSubtle },
  walletActionTitle: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 12, color: COLORS.textPrimary },
  walletMeta: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 11, color: COLORS.textMuted, textAlign: 'center' },
  subTabBar: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  subTabBtn: { flex: 1, paddingVertical: 10, alignItems: 'center' },
  subTabBtnActive: { borderBottomWidth: 2.5, borderBottomColor: COLORS.textPrimary },
  subTabText: { fontFamily: FONT_FAMILIES.poppinsMedium, fontSize: 13, color: COLORS.textMuted },
  subTabTextActive: { fontFamily: FONT_FAMILIES.poppinsBold, color: COLORS.textPrimary },
  filterChipRow: { flexDirection: 'row', gap: 8 },
  filterChip: {
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    backgroundColor: COLORS.white,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  filterChipActive: { backgroundColor: COLORS.brandYellow, borderColor: COLORS.brandYellow },
  filterChipText: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 11.5, color: COLORS.textSecondary },
  filterChipTextActive: { color: COLORS.textPrimary },
  txCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.white,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: 13,
  },
  txIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  txTitle: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 12.5, color: COLORS.textPrimary },
  txSub: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 10.5, color: COLORS.textMuted },
  txAmt: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 13.5 },
  txStatus: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 10, color: COLORS.textMuted },
  emptyCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.lg,
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 14, color: COLORS.textPrimary },
  emptySub: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 11.5, color: COLORS.textSecondary, textAlign: 'center' },
  modalBody: { gap: 10 },
  modalLabel: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 12.5, color: COLORS.textPrimary },
  modalInput: {
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.sm,
    paddingHorizontal: 12,
    height: 44,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13.5,
    color: COLORS.textPrimary,
    backgroundColor: COLORS.white,
  },
  modalErr: { fontFamily: FONT_FAMILIES.poppinsMedium, fontSize: 12, color: COLORS.dangerRed },
  linkAccBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.creamTag,
  },
  linkAccBtnText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 11.5,
    color: COLORS.textPrimary,
  },
  syncStatusPill: {
    borderRadius: RADII.pill,
    backgroundColor: COLORS.creamTag,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  syncStatusPillText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 10,
    color: COLORS.brandGoldText,
  },
  pressed: { opacity: 0.88 },
});
