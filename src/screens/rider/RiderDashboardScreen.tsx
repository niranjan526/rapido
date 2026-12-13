import { Ionicons } from '@expo/vector-icons';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { PrimaryButton, ScreenContainer } from '@/components';
import { COLORS, FONT_FAMILIES, RADII } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import type { MainTabParamList } from '@/types';

type Props = BottomTabScreenProps<MainTabParamList, 'HomeTab'>;

export function RiderDashboardScreen({ navigation }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const { user } = useAppState();
  const [isOnline, setIsOnline] = useState(true);

  return (
    <ScreenContainer scrollable backgroundColor="#F7F7F5" edges={['top']}>
      <View style={[styles.header, { paddingHorizontal: horizontalPadding }]}>
        <View>
          <Text style={styles.greeting}>Good morning</Text>
          <Text style={styles.name}>{user.fullName || 'Rider Captain'}</Text>
        </View>
        <Pressable
          onPress={() => setIsOnline((value) => !value)}
          style={[styles.statusPill, isOnline ? styles.statusOnline : styles.statusOffline]}
        >
          <View style={[styles.statusDot, isOnline && styles.statusDotOnline]} />
          <Text style={[styles.statusText, isOnline && styles.statusTextOnline]}>
            {isOnline ? 'ONLINE' : 'OFFLINE'}
          </Text>
        </Pressable>
      </View>

      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        <View style={styles.earningsCard}>
          <View style={styles.earningsTop}>
            <View>
              <Text style={styles.earningsLabel}>Today&apos;s earnings</Text>
              <Text style={styles.earningsAmount}>₹1,248</Text>
            </View>
            <View style={styles.earnedBadge}>
              <Ionicons name="trending-up" size={14} color="#166534" />
              <Text style={styles.earnedBadgeText}>+18%</Text>
            </View>
          </View>
          <View style={styles.metricRow}>
            <View style={styles.metric}>
              <Text style={styles.metricValue}>12</Text>
              <Text style={styles.metricLabel}>Trips</Text>
            </View>
            <View style={styles.metricDivider} />
            <View style={styles.metric}>
              <Text style={styles.metricValue}>42 km</Text>
              <Text style={styles.metricLabel}>Distance</Text>
            </View>
            <View style={styles.metricDivider} />
            <View style={styles.metric}>
              <Text style={styles.metricValue}>₹104</Text>
              <Text style={styles.metricLabel}>Avg / trip</Text>
            </View>
          </View>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Next ride</Text>
          <Pressable onPress={() => navigation.navigate('EarningsTab')}>
            <Text style={styles.viewAll}>View earnings</Text>
          </Pressable>
        </View>

        {isOnline ? (
          <View style={styles.requestCard}>
            <View style={styles.requestTop}>
              <View style={styles.vehicleIcon}>
                <Ionicons name="bicycle" size={22} color={COLORS.textPrimary} />
              </View>
              <View style={styles.requestInfo}>
                <Text style={styles.requestDistance}>2.4 km away</Text>
                <Text style={styles.requestAmount}>₹248</Text>
              </View>
              <View style={styles.cashBadge}>
                <Text style={styles.cashBadgeText}>Cash</Text>
              </View>
            </View>
            <View style={styles.routeRow}>
              <View style={styles.routeMarkerColumn}>
                <View style={styles.pickupDot} />
                <View style={styles.routeLine} />
                <View style={styles.dropDot} />
              </View>
              <View style={styles.routeTextColumn}>
                <Text style={styles.routeLabel}>PICKUP</Text>
                <Text style={styles.routeAddress}>Hitech City Metro Station</Text>
                <Text style={[styles.routeLabel, { marginTop: 10 }]}>DROP</Text>
                <Text style={styles.routeAddress}>Inorbit Mall Road</Text>
              </View>
            </View>
            <View style={styles.requestActions}>
              <Pressable style={styles.declineButton}>
                <Text style={styles.declineText}>Decline</Text>
              </Pressable>
              <PrimaryButton
                label="Accept ride"
                onPress={() => undefined}
                style={styles.acceptButton}
              />
            </View>
          </View>
        ) : (
          <View style={styles.offlineCard}>
            <Ionicons name="moon-outline" size={28} color={COLORS.textMuted} />
            <Text style={styles.offlineTitle}>You are offline</Text>
            <Text style={styles.offlineText}>Go online to receive ride requests.</Text>
            <PrimaryButton
              label="Go online"
              onPress={() => setIsOnline(true)}
              style={styles.goOnlineButton}
            />
          </View>
        )}

        <Text style={styles.sectionTitle}>Quick actions</Text>
        <View style={styles.quickGrid}>
          {[
            { icon: 'wallet-outline' as const, label: 'Wallet', tab: 'EarningsTab' as const },
            { icon: 'map-outline' as const, label: 'Trip history', tab: 'EarningsTab' as const },
            { icon: 'gift-outline' as const, label: 'Rewards', tab: 'EarningsTab' as const },
            { icon: 'person-outline' as const, label: 'Profile', tab: 'ProfileTab' as const },
          ].map((item) => (
            <Pressable
              key={item.label}
              style={styles.quickAction}
              onPress={() => navigation.navigate(item.tab)}
            >
              <View style={styles.quickIcon}>
                <Ionicons name={item.icon} size={20} color={COLORS.textPrimary} />
              </View>
              <Text style={styles.quickLabel}>{item.label}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 18, paddingBottom: 14 },
  greeting: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 13, color: COLORS.textMuted },
  name: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 20, color: COLORS.textPrimary },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 7, borderRadius: RADII.pill, borderWidth: 1, paddingHorizontal: 12, height: 38 },
  statusOnline: { backgroundColor: '#EAF8EF', borderColor: '#B9E7C8' },
  statusOffline: { backgroundColor: COLORS.surfaceMuted, borderColor: COLORS.borderLight },
  statusDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.textPlaceholder },
  statusDotOnline: { backgroundColor: COLORS.successGreen },
  statusText: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 11, color: COLORS.textMuted },
  statusTextOnline: { color: '#166534' },
  content: { gap: 14, paddingBottom: 28 },
  earningsCard: { backgroundColor: COLORS.textPrimary, borderRadius: 18, padding: 18 },
  earningsTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  earningsLabel: { fontFamily: FONT_FAMILIES.poppinsMedium, fontSize: 13, color: '#D1D5DB' },
  earningsAmount: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 34, color: COLORS.brandYellow, marginTop: 2 },
  earnedBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#DCFCE7', borderRadius: RADII.pill, paddingHorizontal: 9, paddingVertical: 5 },
  earnedBadgeText: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 11, color: '#166534' },
  metricRow: { flexDirection: 'row', alignItems: 'center', marginTop: 16, borderTopWidth: 1, borderTopColor: '#454545', paddingTop: 14 },
  metric: { flex: 1, alignItems: 'center' },
  metricValue: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 16, color: COLORS.white },
  metricLabel: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 11, color: '#C7C7C7' },
  metricDivider: { width: 1, height: 34, backgroundColor: '#454545' },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  sectionTitle: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 17, color: COLORS.textPrimary },
  viewAll: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 12, color: COLORS.brandGoldText },
  requestCard: { backgroundColor: COLORS.white, borderRadius: 18, borderWidth: 1, borderColor: COLORS.borderLight, padding: 16 },
  requestTop: { flexDirection: 'row', alignItems: 'center' },
  vehicleIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.brandYellow, alignItems: 'center', justifyContent: 'center' },
  requestInfo: { flex: 1, marginLeft: 10 },
  requestDistance: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 12, color: COLORS.textMuted },
  requestAmount: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 20, color: COLORS.textPrimary },
  cashBadge: { backgroundColor: COLORS.creamTag, borderRadius: RADII.pill, paddingHorizontal: 10, paddingVertical: 5 },
  cashBadgeText: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 11, color: COLORS.brandGoldText },
  routeRow: { flexDirection: 'row', marginTop: 14 },
  routeMarkerColumn: { width: 20, alignItems: 'center' },
  pickupDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: COLORS.successGreen },
  routeLine: { width: 2, flex: 1, minHeight: 32, backgroundColor: COLORS.borderLight, marginVertical: 3 },
  dropDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: COLORS.brandYellow },
  routeTextColumn: { flex: 1, paddingLeft: 8 },
  routeLabel: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 9, letterSpacing: 0.5, color: COLORS.textPlaceholder },
  routeAddress: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 13, color: COLORS.textPrimary, marginTop: 2 },
  requestActions: { flexDirection: 'row', gap: 10, marginTop: 16 },
  declineButton: { flex: 1, height: 48, borderRadius: 12, borderWidth: 1, borderColor: COLORS.borderLight, alignItems: 'center', justifyContent: 'center' },
  declineText: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 13, color: COLORS.textMuted },
  acceptButton: { flex: 1.5, minHeight: 48, borderRadius: 12 },
  offlineCard: { alignItems: 'center', backgroundColor: COLORS.white, borderRadius: 18, borderWidth: 1, borderColor: COLORS.borderLight, padding: 22 },
  offlineTitle: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 16, color: COLORS.textPrimary, marginTop: 8 },
  offlineText: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 12, color: COLORS.textMuted, marginBottom: 12 },
  goOnlineButton: { width: '100%', minHeight: 48, borderRadius: 12 },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  quickAction: { width: '23%', minWidth: 72, alignItems: 'center', backgroundColor: COLORS.white, borderRadius: 14, borderWidth: 1, borderColor: COLORS.borderLight, paddingVertical: 12 },
  quickIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: COLORS.creamTag, alignItems: 'center', justifyContent: 'center' },
  quickLabel: { fontFamily: FONT_FAMILIES.poppinsMedium, fontSize: 10, color: COLORS.textPrimary, marginTop: 6, textAlign: 'center' },
});
