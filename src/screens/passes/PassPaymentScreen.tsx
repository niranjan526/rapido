import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { type AnyFigmaIconName, FigmaIcon, ScreenContainer } from '@/components';
import { PASS_PLANS_CATALOG, PASS_VEHICLE_CATEGORIES } from '@/constants/appCatalog';
import { VEHICLE_CATALOG } from '@/constants/rideCatalog';
import { COLORS, FONT_FAMILIES } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { backendConfig } from '@/services/backendContract';
import type { RootStackParamList, VehicleId } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'PassPayment'>;

interface PrototypePaymentRow {
  id: string;
  title: string;
  subtitle: string;
  iconName: AnyFigmaIconName;
  iconW: number;
  iconH: number;
}

/**
 * Direct Pass Payment screen pixel-aligned with Figma Prototype `Payment Method` (`2372-1004`).
 */
export function PassPaymentScreen({ navigation, route }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const {
    planId,
    amountInr,
    passType = 'route',
    kmLimit,
    tier: routeTier,
    vehicleId: routeVehicleId,
  } = route.params;
  const {
    walletBalanceInr,
    purchaseDistancePass,
    purchaseRoutePass,
  } = useAppState();

  const plan =
    PASS_PLANS_CATALOG.find((item) => item.id === planId) ?? PASS_PLANS_CATALOG[0];
  const resolvedVehicleId: VehicleId = routeVehicleId ?? plan.vehicleId ?? 'bike';
  const vehicle = PASS_VEHICLE_CATEGORIES.find((v) => v.id === resolvedVehicleId);
  const catalogVehicle = VEHICLE_CATALOG.find((v) => v.id === resolvedVehicleId);
  const vehicleName =
    catalogVehicle?.name ?? vehicle?.name ?? resolvedVehicleId.replace('_', ' ');
  const resolvedTier = routeTier ?? plan.tier;
  const tierLabel = resolvedTier.charAt(0).toUpperCase() + resolvedTier.slice(1);

  const methodOptions: PrototypePaymentRow[] = [
    {
      id: 'wallet',
      title: 'Ultra Wallet',
      subtitle: `Balance: ₹${walletBalanceInr.toLocaleString('en-IN')}`,
      iconName: 'wallet-tx-topup',
      iconW: 19,
      iconH: 18,
    },
    {
      id: 'upi',
      title: 'UPI',
      subtitle: 'Google Pay, PhonePe, Paytm',
      iconName: 'wallet-upi',
      iconW: 22,
      iconH: 16,
    },
    {
      id: 'card',
      title: 'Credit / Debit Card',
      subtitle: 'Visa, Mastercard, RuPay',
      iconName: 'wallet-card',
      iconW: 20,
      iconH: 16,
    },
  ];

  const [selectedId, setSelectedId] = useState<string>('wallet');
  const [gatewayNotice, setGatewayNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handlePayPress = async () => {
    if (submitting) return;
    if (!backendConfig.isConfigured) {
      setGatewayNotice(
        passType === 'distance'
          ? 'Distance Pass purchase & KM ledger provisioning require backend configuration (EXPO_PUBLIC_API_BASE_URL). No pass balance was fabricated locally.'
          : 'Live payment gateway checkout is pending Stage 6 configuration. No real charge was made.'
      );
      return;
    }

    if (passType === 'distance' && kmLimit) {
      setSubmitting(true);
      try {
        const result = await purchaseDistancePass({
          planId: plan.id,
          tier: resolvedTier,
          vehicleId: resolvedVehicleId,
          kmLimit,
          paymentMethodId: selectedId,
        });
        if (!result.ok || !result.pass) {
          setGatewayNotice(
            result.error ?? 'Failed to purchase Distance Pass on backend.'
          );
          return;
        }
        navigation.navigate('PassPaymentSuccess', {
          planId: plan.id,
          tier: resolvedTier,
          passType: 'distance',
          kmLimit: result.pass.totalKm,
          activatedPassId: result.pass.id,
        });
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (passType === 'route') {
      setSubmitting(true);
      try {
        const result = await purchaseRoutePass({
          planId: plan.id,
          tier: resolvedTier,
          vehicleId: resolvedVehicleId,
          paymentMethodId: selectedId,
        });
        if (!result.ok || !result.pass) {
          setGatewayNotice(
            result.error ?? 'Failed to purchase Route Pass on backend.'
          );
          return;
        }
        navigation.navigate('PassPaymentSuccess', {
          planId: plan.id,
          tier: resolvedTier,
          passType: 'route',
          activatedPassId: result.pass.id,
        });
      } finally {
        setSubmitting(false);
      }
      return;
    }

    navigation.navigate('PassPaymentSuccess', {
      planId: plan.id,
      tier: resolvedTier,
      passType,
      kmLimit,
    });
  };

  return (
    <ScreenContainer backgroundColor="#FFFFFF" edges={['top', 'bottom']}>
      {/* Clean Header matching Figma 2372-1004 */}
      <View style={[styles.topBar, { paddingHorizontal: horizontalPadding }]}>
        <Pressable
          onPress={() => navigation.goBack()}
          hitSlop={8}
          accessibilityRole="button"
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
        >
          <FigmaIcon name="rdet-back" width={16} height={16} />
        </Pressable>
        <Text style={styles.headerTitle}>Payment Method</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        style={styles.scrollBody}
        contentContainerStyle={[
          styles.content,
          { paddingHorizontal: horizontalPadding },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* SELECTED PASS Card */}
        <View style={styles.selectedPassCard}>
          <View style={styles.passTextCol}>
            <Text style={styles.selectedCapLabel}>SELECTED PASS</Text>
            <Text style={styles.selectedPassTitle}>
              {passType === 'distance' && kmLimit
                ? `${vehicleName} Distance Pass (${kmLimit} KM)`
                : `${vehicleName} ${tierLabel} pass`}
            </Text>
          </View>
          <Text style={styles.selectedPassPrice}>{`₹${amountInr}`}</Text>
        </View>

        {/* Payment Method Options */}
        <View style={styles.methodsList}>
          {methodOptions.map((option) => {
            const selected = selectedId === option.id;
            return (
              <Pressable
                key={option.id}
                onPress={() => {
                  setSelectedId(option.id);
                  setGatewayNotice(null);
                }}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                style={({ pressed }) => [
                  styles.methodCard,
                  selected ? styles.methodCardActive : styles.methodCardIdle,
                  pressed && styles.pressed,
                ]}
              >
                <View style={styles.methodIconCircle}>
                  <FigmaIcon
                    name={option.iconName}
                    width={option.iconW}
                    height={option.iconH}
                  />
                </View>
                <View style={styles.methodBody}>
                  <Text style={styles.methodTitle}>{option.title}</Text>
                  <Text style={styles.methodSub}>{option.subtitle}</Text>
                </View>
                <View
                  style={[
                    styles.radioOuter,
                    selected ? styles.radioActive : styles.radioIdle,
                  ]}
                >
                  {selected ? <View style={styles.radioDot} /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>

        {gatewayNotice ? (
          <View style={styles.noticeCard}>
            <Ionicons
              name="information-circle-outline"
              size={18}
              color="#755B00"
            />
            <View style={styles.noticeBodyCol}>
              <Text style={styles.noticeText}>{gatewayNotice}</Text>
              {backendConfig.isConfigured ? (
                <Pressable
                  onPress={() =>
                    navigation.navigate('PassPaymentSuccess', {
                      planId: plan.id,
                      tier: resolvedTier,
                      passType,
                      kmLimit,
                    })
                  }
                  style={({ pressed }) => [
                    styles.previewLinkBtn,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.previewLinkText}>
                    Preview Payment Success →
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { paddingHorizontal: horizontalPadding }]}>
        <Pressable
          onPress={() => void handlePayPress()}
          disabled={submitting}
          accessibilityRole="button"
          style={({ pressed }) => [styles.payBtnYellow, pressed && styles.pressed]}
        >
          <Text style={styles.payBtnText}>
            {submitting ? 'Processing...' : `Pay ₹${amountInr}`}
          </Text>
        </Pressable>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 17,
    color: '#1A1C1C',
  },
  headerSpacer: { width: 34 },
  pressed: { opacity: 0.82 },
  scrollBody: { flex: 1 },
  content: {
    paddingTop: 16,
    paddingBottom: 24,
    gap: 14,
  },
  selectedPassCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 16,
    padding: 16,
    gap: 10,
  },
  passTextCol: {
    flex: 1,
    gap: 2,
  },
  selectedCapLabel: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 10.5,
    letterSpacing: 0.6,
    color: '#6B7280',
  },
  selectedPassTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 15.5,
    color: '#1A1C1C',
  },
  selectedPassPrice: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 19,
    color: '#1A1C1C',
  },
  methodsList: {
    gap: 12,
  },
  methodCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 16,
    padding: 14,
    backgroundColor: '#FFFFFF',
  },
  methodCardActive: {
    borderWidth: 1.5,
    borderColor: COLORS.brandYellow,
    backgroundColor: '#FFFDF5',
  },
  methodCardIdle: {
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  methodIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#F3F1EC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  methodBody: {
    flex: 1,
    gap: 2,
  },
  methodTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 14.5,
    color: '#1A1C1C',
  },
  methodSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: '#6B7280',
  },
  radioOuter: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioActive: {
    borderWidth: 2,
    borderColor: COLORS.brandYellow,
  },
  radioIdle: {
    borderWidth: 1.5,
    borderColor: '#D1D5DB',
  },
  radioDot: {
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: COLORS.brandYellow,
  },
  noticeCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#FFF8E1',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E5DEC9',
    padding: 14,
  },
  noticeBodyCol: {
    flex: 1,
    gap: 6,
  },
  noticeText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12.5,
    lineHeight: 18,
    color: '#4E4633',
  },
  previewLinkBtn: {
    alignSelf: 'flex-start',
  },
  previewLinkText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 13,
    color: '#755B00',
  },
  footer: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#EEEEEE',
    paddingTop: 12,
    paddingBottom: 18,
  },
  payBtnYellow: {
    height: 48,
    borderRadius: 14,
    backgroundColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  payBtnText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 16,
    color: '#1A1C1C',
  },
});
