import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import {
  AppHeader,
  BottomSheetModal,
  PrimaryButton,
  ScreenContainer,
  StatusBadge,
} from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { type RiderOrderEarning, useRiderProfile } from '@/hooks/RiderProfileContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { SHADOWS } from '@/styles/shadows';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'RiderAllOrders'>;

type VehicleFilter = 'All' | 'Bike' | 'Auto' | 'Cab';
type StatusFilter = 'All' | 'Done' | 'Cancelled';

export function RiderAllOrdersScreen({ navigation, route }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const { orders } = useRiderProfile();
  const [vehicleFilter, setVehicleFilter] = useState<VehicleFilter>(
    route.params?.initialVehicle ?? 'All'
  );
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [search, setSearch] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<RiderOrderEarning | null>(null);

  const filtered = useMemo(() => {
    return orders.filter((order) => {
      if (vehicleFilter !== 'All' && order.vehicle !== vehicleFilter) return false;
      if (statusFilter !== 'All' && order.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          order.orderCode.toLowerCase().includes(q) ||
          order.pickup.toLowerCase().includes(q) ||
          order.drop.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [orders, vehicleFilter, statusFilter, search]);

  const totalNet = useMemo(
    () => filtered.reduce((sum, item) => sum + item.netEarningInr, 0),
    [filtered]
  );

  return (
    <ScreenContainer scrollable backgroundColor="#F7F7F5" edges={['top', 'bottom']}>
      <AppHeader
        title="Ride-wise Earnings"
        onBackPress={() => navigation.goBack()}
        backgroundColor={COLORS.white}
        showBottomBorder
      />

      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        {/* Summary Card */}
        <View style={styles.summaryCard}>
          <View style={styles.summaryCol}>
            <Text style={styles.summaryKey}>NET EARNED</Text>
            <Text style={styles.summaryVal}>{`₹${totalNet.toLocaleString('en-IN')}`}</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryCol}>
            <Text style={styles.summaryKey}>ORDERS</Text>
            <Text style={styles.summaryVal}>{filtered.length}</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryCol}>
            <Text style={styles.summaryKey}>DISTANCE</Text>
            <Text style={styles.summaryVal}>
              {`${filtered.reduce((s, o) => s + o.distanceKm, 0).toFixed(1)} km`}
            </Text>
          </View>
        </View>

        {/* Vehicle Filters */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {(['All', 'Bike', 'Auto', 'Cab'] as const).map((v) => {
            const active = vehicleFilter === v;
            return (
              <Pressable
                key={v}
                onPress={() => setVehicleFilter(v)}
                style={[styles.filterPill, active && styles.filterPillActive]}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                  {v === 'All' ? 'All Vehicles' : v}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Search + Status Row */}
        <View style={styles.searchRow}>
          <View style={styles.searchBox}>
            <Ionicons name="search" size={16} color={COLORS.textMuted} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search ride ID or area"
              placeholderTextColor={COLORS.textPlaceholder}
              style={styles.searchInput}
            />
          </View>
          {(['All', 'Done', 'Cancelled'] as const).map((status) => {
            const active = statusFilter === status;
            return (
              <Pressable
                key={status}
                onPress={() => setStatusFilter(status)}
                style={[styles.statusChip, active && styles.statusChipActive]}
              >
                <Text style={[styles.statusChipText, active && styles.statusChipTextActive]}>
                  {status}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Order List */}
        {filtered.length > 0 ? (
          filtered.map((order) => (
            <Pressable
              key={order.id}
              onPress={() => setSelectedOrder(order)}
              style={({ pressed }) => [styles.orderCard, pressed && styles.pressed]}
            >
              <View style={styles.orderTop}>
                <View style={styles.orderIdRow}>
                  <Text style={styles.orderCode}>{order.orderCode}</Text>
                  <StatusBadge label={order.vehicle} variant="active" />
                </View>
                <View style={styles.orderRight}>
                  <Text style={styles.orderNet}>{`₹${order.netEarningInr}`}</Text>
                  <StatusBadge
                    label={order.status}
                    variant={order.status === 'Done' ? 'completed' : 'cancelled'}
                  />
                </View>
              </View>

              <Text style={styles.orderDate}>{`${order.dateTime} • ${order.paymentMode}`}</Text>

              <View style={styles.routeBlock}>
                <View style={styles.routeRow}>
                  <View style={styles.pickupDot} />
                  <Text style={styles.routeText} numberOfLines={1}>{order.pickup}</Text>
                </View>
                <View style={styles.routeRow}>
                  <View style={styles.dropDot} />
                  <Text style={styles.routeText} numberOfLines={1}>{order.drop}</Text>
                </View>
              </View>

              {order.cancelNote ? (
                <Text style={styles.cancelNote}>{order.cancelNote}</Text>
              ) : null}

              <View style={styles.orderFooter}>
                <Text style={styles.orderMeta}>
                  {`${order.distanceKm} km • ${order.durationMins} mins`}
                </Text>
                <Text style={styles.breakdownLink}>View breakdown ›</Text>
              </View>
            </Pressable>
          ))
        ) : (
          <View style={styles.emptyCard}>
            <Ionicons name="receipt-outline" size={30} color={COLORS.textMuted} />
            <Text style={styles.emptyTitle}>No matching orders</Text>
            <Text style={styles.emptySub}>Try clearing your search or switching vehicle filters.</Text>
          </View>
        )}
      </View>

      <BottomSheetModal
        visible={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
        title={selectedOrder ? `Breakdown • ${selectedOrder.orderCode}` : 'Earnings Breakdown'}
      >
        {selectedOrder ? (
          <View style={styles.modalBody}>
            <Text style={styles.modalRoute}>
              {`${selectedOrder.pickup} → ${selectedOrder.drop}`}
            </Text>
            <Text style={styles.modalMeta}>
              {`${selectedOrder.dateTime} • ${selectedOrder.distanceKm} km • ${selectedOrder.paymentMode}`}
            </Text>

            <View style={styles.breakdownCard}>
              <View style={styles.breakRow}>
                <Text style={styles.breakKey}>Base Trip Fare</Text>
                <Text style={styles.breakVal}>{`₹${selectedOrder.baseFareInr}`}</Text>
              </View>
              <View style={styles.breakRow}>
                <Text style={styles.breakKey}>Surge / Pass Incentive</Text>
                <Text style={[styles.breakVal, { color: COLORS.successGreen }]}>
                  {`+₹${selectedOrder.bonusInr}`}
                </Text>
              </View>
              <View style={styles.breakRow}>
                <Text style={styles.breakKey}>Platform Fee</Text>
                <Text style={[styles.breakVal, { color: COLORS.dangerRed }]}>
                  {`-₹${selectedOrder.platformFeeInr}`}
                </Text>
              </View>
              <View style={styles.breakDivider} />
              <View style={styles.breakRow}>
                <Text style={styles.breakTotalKey}>Net Rider Earnings</Text>
                <Text style={styles.breakTotalVal}>{`₹${selectedOrder.netEarningInr}`}</Text>
              </View>
            </View>

            <PrimaryButton label="Close" onPress={() => setSelectedOrder(null)} />
          </View>
        ) : null}
      </BottomSheetModal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: SPACING.lg, paddingBottom: SPACING.xxl, gap: SPACING.md },
  summaryCard: {
    flexDirection: 'row',
    backgroundColor: COLORS.textPrimary,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    alignItems: 'center',
  },
  summaryCol: { flex: 1, alignItems: 'center' },
  summaryKey: { fontFamily: FONT_FAMILIES.poppinsMedium, fontSize: 10, color: '#D1D5DB' },
  summaryVal: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 18, color: COLORS.brandYellow, marginTop: 2 },
  summaryDivider: { width: 1, height: 32, backgroundColor: '#454545' },
  filterRow: { gap: SPACING.sm },
  filterPill: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  filterPillActive: { backgroundColor: COLORS.brandYellow, borderColor: COLORS.brandYellow },
  filterText: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 12, color: COLORS.textMuted },
  filterTextActive: { color: COLORS.textPrimary },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  searchBox: {
    flex: 1,
    minWidth: 150,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.md,
    paddingHorizontal: 10,
    height: 40,
  },
  searchInput: { flex: 1, fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 12, color: COLORS.textPrimary },
  statusChip: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.sm,
    paddingHorizontal: 10,
    height: 40,
    justifyContent: 'center',
  },
  statusChipActive: { backgroundColor: COLORS.textPrimary, borderColor: COLORS.textPrimary },
  statusChipText: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 11, color: COLORS.textMuted },
  statusChipTextActive: { color: COLORS.white },
  orderCard: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.md,
    padding: SPACING.lg,
    gap: SPACING.sm,
    ...SHADOWS.cardSoft,
  },
  orderTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderIdRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  orderCode: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 13, color: COLORS.brandGoldText },
  orderRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  orderNet: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 16, color: COLORS.textPrimary },
  orderDate: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 11, color: COLORS.textMuted },
  routeBlock: { gap: 6, marginTop: 2 },
  routeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pickupDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.successGreen },
  dropDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.brandYellow },
  routeText: { flex: 1, fontFamily: FONT_FAMILIES.poppinsMedium, fontSize: 12.5, color: COLORS.textPrimary },
  cancelNote: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 11, color: COLORS.brandGoldText },
  orderFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
    paddingTop: SPACING.sm,
  },
  orderMeta: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 11, color: COLORS.textMuted },
  breakdownLink: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 11.5, color: COLORS.brandGoldText },
  emptyCard: {
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.xxl,
    gap: 6,
  },
  emptyTitle: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 15, color: COLORS.textPrimary },
  emptySub: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 12, color: COLORS.textMuted, textAlign: 'center' },
  modalBody: { gap: SPACING.md },
  modalRoute: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 14, color: COLORS.textPrimary },
  modalMeta: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 12, color: COLORS.textMuted },
  breakdownCard: { backgroundColor: COLORS.canvasSoft, borderRadius: RADII.md, padding: SPACING.md, gap: 8 },
  breakRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  breakKey: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 12.5, color: COLORS.textSecondary },
  breakVal: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 13, color: COLORS.textPrimary },
  breakDivider: { height: 1, backgroundColor: COLORS.borderLight, marginVertical: 4 },
  breakTotalKey: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 14, color: COLORS.textPrimary },
  breakTotalVal: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 17, color: COLORS.successGreen },
  pressed: { opacity: 0.85 },
});
