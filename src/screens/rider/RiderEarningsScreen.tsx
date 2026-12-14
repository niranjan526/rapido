import { Ionicons } from '@expo/vector-icons';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import {
  BottomSheetModal,
  PrimaryButton,
  ScreenContainer,
  SegmentedToggle,
  StatusBadge,
} from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useRiderProfile } from '@/hooks/RiderProfileContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { SHADOWS } from '@/styles/shadows';
import type { MainTabParamList, RootStackParamList } from '@/types';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'EarningsTab'>,
  NativeStackScreenProps<RootStackParamList>
>;

type HubTab = 'earnings' | 'wallet';
type PeriodKey = 'Today' | 'Week' | 'Month' | 'Total';
type TxFilter = 'All' | 'Credits' | 'Transfers' | 'Pending';

const HUB_OPTIONS = [
  { key: 'earnings', label: 'My Earnings' },
  { key: 'wallet', label: 'Wallet' },
] as const;

const PERIODS: PeriodKey[] = ['Today', 'Week', 'Month', 'Total'];

const WEEK_CHART = [
  { day: 'M', height: 26, active: false },
  { day: 'T', height: 36, active: false },
  { day: 'W', height: 42, active: false },
  { day: 'T', height: 52, active: true },
  { day: 'F', height: 44, active: false },
  { day: 'S', height: 60, active: false },
  { day: 'S', height: 28, active: false },
];

export function RiderEarningsScreen({ navigation }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const {
    todayEarningsInr,
    weeklyEarningsInr,
    monthlyEarningsInr,
    totalEarningsInr,
    incentivesEarnedInr,
    walletBalanceInr,
    payoutAccountLabel,
    orders,
    earningsHistory,
    walletTransactions,
    withdrawFromWallet,
  } = useRiderProfile();

  const [hubTab, setHubTab] = useState<HubTab>('earnings');
  const [period, setPeriod] = useState<PeriodKey>('Today');
  const [txFilter, setTxFilter] = useState<TxFilter>('All');
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState('500');
  const [withdrawDest, setWithdrawDest] = useState(payoutAccountLabel);
  const [withdrawError, setWithdrawError] = useState<string | null>(null);
  const [withdrawSuccess, setWithdrawSuccess] = useState<string | null>(null);

  const periodStats = useMemo(() => {
    switch (period) {
      case 'Today':
        return { amount: todayEarningsInr, trips: 12, distance: '42 km', avg: 104 };
      case 'Week':
        return { amount: weeklyEarningsInr, trips: 86, distance: '298 km', avg: 101 };
      case 'Month':
        return { amount: monthlyEarningsInr, trips: 342, distance: '1,184 km', avg: 96 };
      case 'Total':
        return { amount: totalEarningsInr, trips: 1520, distance: '5,410 km', avg: 98 };
    }
  }, [period, todayEarningsInr, weeklyEarningsInr, monthlyEarningsInr, totalEarningsInr]);

  const breakdown = useMemo(() => {
    const base = Math.round(periodStats.amount * 0.88);
    const incentives = period === 'Today' ? 120 : period === 'Week' ? 680 : incentivesEarnedInr;
    const fee = Math.max(0, Math.round(periodStats.amount * 0.08));
    return { base, incentives, fee };
  }, [period, periodStats.amount, incentivesEarnedInr]);

  const filteredTx = useMemo(() => {
    return walletTransactions.filter((tx) => {
      if (txFilter === 'Credits') return tx.type === 'credit';
      if (txFilter === 'Transfers') return tx.type === 'debit';
      if (txFilter === 'Pending') return tx.status === 'Pending';
      return true;
    });
  }, [txFilter, walletTransactions]);

  const handleConfirmWithdraw = () => {
    const amt = Number(withdrawAmount);
    const res = withdrawFromWallet(amt, withdrawDest);
    if (!res.ok) {
      setWithdrawError(res.error ?? 'Unable to withdraw.');
      return;
    }
    setWithdrawError(null);
    setWithdrawOpen(false);
    setWithdrawSuccess(`₹${amt.toLocaleString('en-IN')} withdrawal initiated to ${withdrawDest}.`);
  };

  return (
    <ScreenContainer scrollable backgroundColor="#F7F7F5" edges={['top']}>
      <View style={[styles.header, { paddingHorizontal: horizontalPadding }]}>
        <View>
          <Text style={styles.title}>My Earnings</Text>
          <Text style={styles.subtitle}>Sample earnings & wallet ledger • Sync pending</Text>
        </View>
        <Pressable
          onPress={() => navigation.navigate('RiderAllOrders')}
          style={styles.ordersPill}
        >
          <Ionicons name="receipt-outline" size={14} color={COLORS.brandGoldText} />
          <Text style={styles.ordersPillText}>All Orders</Text>
        </Pressable>
      </View>

      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        <SegmentedToggle
          options={HUB_OPTIONS}
          selectedKey={hubTab}
          onSelect={setHubTab}
        />

        {hubTab === 'earnings' ? (
          <>
            {/* Period Selector: Today | Week | Month | Total */}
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

            {/* Dark Hero Summary Card */}
            <View style={styles.heroCard}>
              <View style={styles.heroTop}>
                <View>
                  <Text style={styles.heroLabel}>{`${period} earnings`}</Text>
                  <Text style={styles.heroAmount}>
                    {`₹${periodStats.amount.toLocaleString('en-IN')}`}
                  </Text>
                </View>
                <View style={styles.settlementPill}>
                  <Text style={styles.settlementText}>Auto-settle 11:59 PM</Text>
                </View>
              </View>

              <View style={styles.heroStats}>
                <View style={styles.heroStat}>
                  <Text style={styles.heroStatVal}>{periodStats.trips}</Text>
                  <Text style={styles.heroStatLbl}>Trips</Text>
                </View>
                <View style={styles.heroDivider} />
                <View style={styles.heroStat}>
                  <Text style={styles.heroStatVal}>{`₹${periodStats.avg}`}</Text>
                  <Text style={styles.heroStatLbl}>Avg / trip</Text>
                </View>
                <View style={styles.heroDivider} />
                <View style={styles.heroStat}>
                  <Text style={styles.heroStatVal}>{periodStats.distance}</Text>
                  <Text style={styles.heroStatLbl}>Distance</Text>
                </View>
              </View>
            </View>

            {/* Earnings Breakdown + 7-Day Overview */}
            <View style={styles.card}>
              <View style={styles.cardHead}>
                <Text style={styles.cardTitle}>Earnings Breakdown</Text>
                <StatusBadge label={period} variant="pending" />
              </View>
              <View style={styles.breakRow}>
                <Text style={styles.breakKey}>Trip Fares</Text>
                <Text style={styles.breakVal}>{`₹${breakdown.base.toLocaleString('en-IN')}`}</Text>
              </View>
              <View style={styles.breakRow}>
                <Text style={styles.breakKey}>Incentives & Pass Bonuses</Text>
                <Text style={[styles.breakVal, { color: COLORS.successGreen }]}>
                  {`+₹${breakdown.incentives.toLocaleString('en-IN')}`}
                </Text>
              </View>
              <View style={styles.breakRow}>
                <Text style={styles.breakKey}>Platform / Access Adjustments</Text>
                <Text style={[styles.breakVal, { color: COLORS.dangerRed }]}>
                  {`-₹${breakdown.fee.toLocaleString('en-IN')}`}
                </Text>
              </View>

              <View style={styles.chartRow}>
                {WEEK_CHART.map((bar, idx) => (
                  <View key={`${bar.day}-${idx}`} style={styles.barCol}>
                    <View
                      style={[
                        styles.barFill,
                        {
                          height: bar.height,
                          backgroundColor: bar.active ? COLORS.brandYellow : COLORS.borderLight,
                        },
                      ]}
                    />
                    <Text style={[styles.barLbl, bar.active && styles.barLblActive]}>
                      {bar.day}
                    </Text>
                  </View>
                ))}
              </View>
            </View>

            {/* Incentives Banner */}
            <Pressable
              onPress={() => navigation.navigate('RiderIncentives')}
              style={({ pressed }) => [styles.incentiveCard, pressed && styles.pressed]}
            >
              <View style={styles.incentiveIcon}>
                <Ionicons name="gift-outline" size={20} color={COLORS.brandGoldText} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.incentiveTitle}>Daily & Weekly Incentives</Text>
                <Text style={styles.incentiveSub}>
                  {`₹${incentivesEarnedInr.toLocaleString('en-IN')} earned • 3 rides left for ₹300 bonus`}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={COLORS.brandGoldText} />
            </Pressable>

            {/* Quick Links: Rate Card & Earnings Guide */}
            <View style={styles.quickRow}>
              <Pressable
                onPress={() => navigation.navigate('RiderRateCard')}
                style={({ pressed }) => [styles.quickTile, pressed && styles.pressed]}
              >
                <Ionicons name="calculator-outline" size={20} color={COLORS.textPrimary} />
                <Text style={styles.quickTileTitle}>Rate Card</Text>
                <Text style={styles.quickTileSub}>Fare split & estimator</Text>
              </Pressable>
              <Pressable
                onPress={() => navigation.navigate('RiderEarningsGuide')}
                style={({ pressed }) => [styles.quickTile, pressed && styles.pressed]}
              >
                <Ionicons name="book-outline" size={20} color={COLORS.textPrimary} />
                <Text style={styles.quickTileTitle}>Earnings Guide</Text>
                <Text style={styles.quickTileSub}>Payout rules & FAQs</Text>
              </Pressable>
            </View>

            {/* Ride-wise Earnings */}
            <View style={styles.sectionHead}>
              <Text style={styles.sectionTitle}>Ride-wise Earnings</Text>
              <Pressable onPress={() => navigation.navigate('RiderAllOrders')}>
                <Text style={styles.viewAll}>View all</Text>
              </Pressable>
            </View>

            {orders.slice(0, 3).map((order) => (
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
                    {`${order.dateTime} • ${order.orderCode} • ${order.paymentMode}`}
                  </Text>
                </View>
                <View style={styles.tripRight}>
                  <Text style={styles.tripAmt}>{`₹${order.netEarningInr}`}</Text>
                  <Text style={styles.tripStatus}>{order.status}</Text>
                </View>
              </Pressable>
            ))}

            {/* Earnings History */}
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Earnings History</Text>
              {earningsHistory.map((item) => (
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
                    {`${item.isDeduction ? '-' : '+'}₹${item.amountInr.toLocaleString('en-IN')}`}
                  </Text>
                </View>
              ))}
            </View>
          </>
        ) : (
          <>
            {/* Wallet Balance Card */}
            <View style={styles.walletCard}>
              <View style={styles.cardHead}>
                <Text style={styles.walletLbl}>Available Wallet Balance</Text>
                <StatusBadge label="KYC Verified" variant="promo" />
              </View>
              <Text style={styles.walletAmount}>
                {`₹${walletBalanceInr.toLocaleString('en-IN')}.00`}
              </Text>
              <Text style={styles.walletMeta}>
                {`Linked Payout Account: ${payoutAccountLabel} • Min withdrawal ₹100`}
              </Text>

              {withdrawSuccess ? (
                <View style={styles.successBanner}>
                  <Ionicons name="checkmark-circle" size={16} color={COLORS.successGreen} />
                  <Text style={styles.successBannerText}>{withdrawSuccess}</Text>
                </View>
              ) : null}

              <PrimaryButton
                label="Withdraw to Bank / UPI"
                onPress={() => {
                  setWithdrawError(null);
                  setWithdrawOpen(true);
                }}
                leftIcon={<Ionicons name="business-outline" size={18} color={COLORS.textPrimary} />}
              />
            </View>

            {/* Transaction History */}
            <View style={styles.sectionHead}>
              <Text style={styles.sectionTitle}>Transaction History</Text>
              <Pressable onPress={() => navigation.navigate('RiderRaiseIssue')}>
                <Text style={styles.viewAll}>Report issue</Text>
              </Pressable>
            </View>

            <View style={styles.txFilterRow}>
              {(['All', 'Credits', 'Transfers', 'Pending'] as const).map((filter) => {
                const active = txFilter === filter;
                return (
                  <Pressable
                    key={filter}
                    onPress={() => setTxFilter(filter)}
                    style={[styles.txChip, active && styles.txChipActive]}
                  >
                    <Text style={[styles.txChipText, active && styles.txChipTextActive]}>
                      {filter}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {filteredTx.map((tx) => (
              <View key={tx.id} style={styles.txCard}>
                <View
                  style={[
                    styles.txIcon,
                    { backgroundColor: tx.type === 'credit' ? '#ECFDF5' : COLORS.surfaceMuted },
                  ]}
                >
                  <Ionicons
                    name={tx.type === 'credit' ? 'arrow-down-outline' : 'arrow-up-outline'}
                    size={18}
                    color={tx.type === 'credit' ? COLORS.successGreen : COLORS.textPrimary}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.txTitle}>{tx.title}</Text>
                  <Text style={styles.txSub}>{tx.subtitle}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text
                    style={[
                      styles.txAmt,
                      { color: tx.type === 'credit' ? COLORS.successGreen : COLORS.textPrimary },
                    ]}
                  >
                    {`${tx.type === 'credit' ? '+' : '-'}₹${tx.amountInr}`}
                  </Text>
                  <Text style={styles.txStatus}>{tx.status}</Text>
                </View>
              </View>
            ))}
          </>
        )}
      </View>

      <BottomSheetModal
        visible={withdrawOpen}
        onClose={() => setWithdrawOpen(false)}
        title="Withdraw Wallet Balance"
      >
        <View style={styles.modalBody}>
          <Text style={styles.modalSub}>
            {`Available balance: ₹${walletBalanceInr.toLocaleString('en-IN')}.00`}
          </Text>
          <View style={styles.destRow}>
            {[payoutAccountLabel, 'captain@upi'].map((dest) => {
              const active = withdrawDest === dest;
              return (
                <Pressable
                  key={dest}
                  onPress={() => setWithdrawDest(dest)}
                  style={[styles.destChip, active && styles.destChipActive]}
                >
                  <Text style={[styles.destText, active && styles.destTextActive]}>{dest}</Text>
                </Pressable>
              );
            })}
          </View>
          <TextInput
            value={withdrawAmount}
            onChangeText={(v) => {
              setWithdrawAmount(v);
              setWithdrawError(null);
            }}
            keyboardType="numeric"
            placeholder="Enter amount (min ₹100)"
            placeholderTextColor={COLORS.textPlaceholder}
            style={styles.amountInput}
          />
          <View style={styles.presetRow}>
            {['200', '500', '1000'].map((amt) => (
              <Pressable
                key={amt}
                onPress={() => setWithdrawAmount(amt)}
                style={styles.presetBtn}
              >
                <Text style={styles.presetBtnText}>{`₹${amt}`}</Text>
              </Pressable>
            ))}
          </View>
          {withdrawError ? <Text style={styles.errorText}>{withdrawError}</Text> : null}
          <PrimaryButton label="Confirm Withdrawal" onPress={handleConfirmWithdraw} />
        </View>
      </BottomSheetModal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 18,
    paddingBottom: 10,
  },
  title: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 24, color: COLORS.textPrimary },
  subtitle: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 11, color: COLORS.textMuted },
  ordersPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.creamTag,
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  ordersPillText: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 11.5, color: COLORS.brandGoldText },
  content: { paddingTop: 6, paddingBottom: 28, gap: 14 },
  periodRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.white,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: 4,
  },
  periodBtn: { flex: 1, height: 36, borderRadius: RADII.pill, alignItems: 'center', justifyContent: 'center' },
  periodBtnActive: { backgroundColor: COLORS.brandYellow },
  periodText: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 11.5, color: COLORS.textMuted },
  periodTextActive: { color: COLORS.textPrimary },
  heroCard: { backgroundColor: COLORS.textPrimary, borderRadius: 18, padding: 18 },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  heroLabel: { fontFamily: FONT_FAMILIES.poppinsMedium, fontSize: 13, color: '#D1D5DB' },
  heroAmount: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 34, color: COLORS.brandYellow, marginTop: 2 },
  settlementPill: { backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: RADII.pill, paddingHorizontal: 10, paddingVertical: 5 },
  settlementText: { fontFamily: FONT_FAMILIES.poppinsMedium, fontSize: 10, color: COLORS.white },
  heroStats: { flexDirection: 'row', marginTop: 14, borderTopWidth: 1, borderTopColor: '#454545', paddingTop: 14 },
  heroStat: { flex: 1, alignItems: 'center' },
  heroStatVal: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 15, color: COLORS.white },
  heroStatLbl: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 10, color: '#C7C7C7' },
  heroDivider: { width: 1, height: 30, backgroundColor: '#454545' },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.lg,
    gap: 10,
    ...SHADOWS.cardSoft,
  },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 15, color: COLORS.textPrimary },
  breakRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  breakKey: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 12.5, color: COLORS.textSecondary },
  breakVal: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 13, color: COLORS.textPrimary },
  chartRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: 76, paddingTop: 10 },
  barCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 5 },
  barFill: { width: 14, borderRadius: 7 },
  barLbl: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 10.5, color: COLORS.textMuted },
  barLblActive: { fontFamily: FONT_FAMILIES.poppinsBold, color: COLORS.textPrimary },
  incentiveCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.creamTag,
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 16,
    padding: 14,
  },
  incentiveIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  incentiveTitle: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 13.5, color: COLORS.textPrimary },
  incentiveSub: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 11, color: COLORS.textMuted, marginTop: 1 },
  quickRow: { flexDirection: 'row', gap: 10 },
  quickTile: {
    flex: 1,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: 3,
    ...SHADOWS.cardSoft,
  },
  quickTileTitle: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 13, color: COLORS.textPrimary, marginTop: 4 },
  quickTileSub: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 11, color: COLORS.textMuted },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  sectionTitle: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 17, color: COLORS.textPrimary },
  viewAll: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 12, color: COLORS.brandGoldText },
  tripCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: 14,
    padding: 12,
  },
  tripIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.creamTag,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tripCopy: { flex: 1, marginHorizontal: 10 },
  tripRoute: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 12, color: COLORS.textPrimary },
  tripMeta: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 10, color: COLORS.textMuted, marginTop: 2 },
  tripRight: { alignItems: 'flex-end' },
  tripAmt: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 13.5, color: COLORS.textPrimary },
  tripStatus: { fontFamily: FONT_FAMILIES.poppinsMedium, fontSize: 9.5, color: COLORS.successGreen },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  historyTitle: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 12.5, color: COLORS.textPrimary },
  historySub: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 11, color: COLORS.textMuted },
  historyAmt: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 13.5 },
  walletCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.lg,
    gap: 10,
    ...SHADOWS.card,
  },
  walletLbl: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 13, color: COLORS.textMuted },
  walletAmount: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 32, color: COLORS.textPrimary },
  walletMeta: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 11.5, color: COLORS.textSecondary },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#ECFDF5',
    borderRadius: RADII.sm,
    padding: SPACING.sm,
  },
  successBannerText: { flex: 1, fontFamily: FONT_FAMILIES.poppinsMedium, fontSize: 11.5, color: '#065F46' },
  txFilterRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  txChip: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  txChipActive: { backgroundColor: COLORS.textPrimary, borderColor: COLORS.textPrimary },
  txChipText: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 11.5, color: COLORS.textMuted },
  txChipTextActive: { color: COLORS.white },
  txCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  txIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  txTitle: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 12.5, color: COLORS.textPrimary },
  txSub: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 10.5, color: COLORS.textMuted },
  txAmt: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 13.5 },
  txStatus: { fontFamily: FONT_FAMILIES.poppinsMedium, fontSize: 10, color: COLORS.textMuted },
  modalBody: { gap: SPACING.md },
  modalSub: { fontFamily: FONT_FAMILIES.poppinsMedium, fontSize: 12.5, color: COLORS.textMuted },
  destRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  destChip: {
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  destChipActive: { backgroundColor: COLORS.creamTag, borderColor: COLORS.brandYellow },
  destText: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 11.5, color: COLORS.textMuted },
  destTextActive: { color: COLORS.textPrimary },
  amountInput: {
    height: 48,
    borderWidth: 1,
    borderColor: COLORS.borderInput,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 18,
    color: COLORS.textPrimary,
  },
  presetRow: { flexDirection: 'row', gap: 8 },
  presetBtn: {
    flex: 1,
    height: 36,
    borderRadius: RADII.sm,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetBtnText: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 12, color: COLORS.textPrimary },
  errorText: { fontFamily: FONT_FAMILIES.poppinsMedium, fontSize: 12, color: COLORS.dangerRed },
  pressed: { opacity: 0.85 },
});
