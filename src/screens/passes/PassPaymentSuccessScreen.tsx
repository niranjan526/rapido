import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { FigmaIcon, ScreenContainer } from '@/components';
import { PASS_PLANS_CATALOG, PASS_VEHICLE_CATEGORIES } from '@/constants/appCatalog';
import { VEHICLE_CATALOG } from '@/constants/rideCatalog';
import { COLORS, FONT_FAMILIES } from '@/constants/theme';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import type { RootStackParamList, VehicleId } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'PassPaymentSuccess'>;

/**
 * Pass activation confirmation pixel-aligned with Figma `Pass Activated` (`1483:531`).
 */
export function PassPaymentSuccessScreen({ navigation, route }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const { planId, tier, passType, kmLimit } = route.params;

  const plan =
    PASS_PLANS_CATALOG.find((item) => item.id === planId) ?? PASS_PLANS_CATALOG[0];
  const resolvedVehicleId: VehicleId = plan.vehicleId ?? 'bike';
  const vehicle = PASS_VEHICLE_CATEGORIES.find((v) => v.id === resolvedVehicleId);
  const catalogVehicle = VEHICLE_CATALOG.find((v) => v.id === resolvedVehicleId);
  const tierLabel = tier.charAt(0).toUpperCase() + tier.slice(1);
  const vehicleLabel =
    catalogVehicle?.name ?? vehicle?.name ?? resolvedVehicleId.replace('_', ' ');

  return (
    <ScreenContainer scrollable backgroundColor="#F9F9F9" edges={['top', 'bottom']}>
      <View style={[styles.topBar, { paddingHorizontal: horizontalPadding }]}>
        <Pressable
          onPress={() => navigation.goBack()}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
        >
          <FigmaIcon name="rdet-back" width={16} height={16} />
        </Pressable>
      </View>

      <View
        style={[styles.centerWrap, { paddingHorizontal: horizontalPadding }]}
      >
        <View style={styles.innerColumn}>
          <View style={styles.haloOuter}>
            <View style={styles.haloInner}>
              <Ionicons name="checkmark" size={28} color="#FFFFFF" />
            </View>
          </View>

          <Text style={styles.title}>Payment Successful</Text>
          <Text style={styles.subtitle}>
            {passType === 'distance' && kmLimit
              ? `${vehicleLabel} Distance Pass (${kmLimit} KM) is active`
              : `${vehicleLabel} ${tierLabel} Pass preview is active`}
          </Text>

          <View style={styles.summaryCard}>
            <View style={[styles.summaryRow, styles.summaryRowBorder]}>
              <Text style={styles.rowLabel}>Pass Type</Text>
              <Text style={styles.rowValue}>
                {passType === 'distance' && kmLimit
                  ? `Distance Pass (${kmLimit} KM)`
                  : `${vehicleLabel} ${tierLabel}`}
              </Text>
            </View>
            <View style={[styles.summaryRow, styles.summaryRowBorder]}>
              <Text style={styles.rowLabel}>Price</Text>
              <Text style={styles.rowValue}>{`₹${plan.priceInr}`}</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.rowLabel}>Validity</Text>
              <Text style={styles.rowValue}>
                {plan.durationDays === 1
                  ? '24 Hours'
                  : `${plan.durationDays} ${plan.durationDays === 1 ? 'day' : 'Days'}`}
              </Text>
            </View>
          </View>

          <Pressable
            onPress={() => navigation.navigate('MainTabs', { screen: 'HomeTab' })}
            accessibilityRole="button"
            style={({ pressed }) => [styles.yellowBtn, pressed && styles.pressed]}
          >
            <Text style={styles.yellowBtnText}>Go to Dashboard</Text>
          </Pressable>

          <Pressable
            onPress={() => navigation.navigate('PassUsage')}
            hitSlop={8}
            style={({ pressed }) => [styles.usageLinkBtn, pressed && styles.pressed]}
          >
            <Text style={styles.usageLinkText}>View Pass Usage →</Text>
          </Pressable>

          <Text style={styles.stageNotice}>
            UI Preview • Backend activation sync pending Stage 6
          </Text>
        </View>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  topBar: {
    paddingTop: 14,
    paddingBottom: 8,
    alignItems: 'flex-start',
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#EDEDED',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.82,
  },
  centerWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
  },
  innerColumn: {
    width: '100%',
    maxWidth: 340,
    alignItems: 'center',
  },
  haloOuter: {
    width: 74,
    height: 74,
    borderRadius: 37,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  haloInner: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#16A34A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    marginTop: 18,
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 24,
    lineHeight: 32,
    color: '#1A1C1C',
    textAlign: 'center',
  },
  subtitle: {
    marginTop: 6,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14.5,
    lineHeight: 22,
    color: '#4E4633',
    textAlign: 'center',
  },
  summaryCard: {
    marginTop: 28,
    width: '100%',
    backgroundColor: '#F5F5F5',
    borderWidth: 1,
    borderColor: '#D2C5AC',
    borderRadius: 12,
    overflow: 'hidden',
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 15,
    gap: 10,
  },
  summaryRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: '#DADADA',
  },
  rowLabel: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 15,
    color: '#4E4633',
  },
  rowValue: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 15,
    color: '#1A1C1C',
  },
  yellowBtn: {
    marginTop: 28,
    width: '100%',
    height: 48,
    borderRadius: 12,
    backgroundColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  yellowBtnText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 16,
    color: '#1A1C1C',
  },
  usageLinkBtn: {
    marginTop: 14,
    paddingVertical: 6,
  },
  usageLinkText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13.5,
    color: '#755B00',
  },
  stageNotice: {
    marginTop: 6,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11,
    color: '#7A7A7A',
    textAlign: 'center',
  },
});
