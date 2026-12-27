import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  AppHeader,
  PrimaryButton,
  RadioOptionRow,
  ScreenContainer,
  SectionCard,
} from '@/components';
import { RIDE_PAYMENT_METHODS, VEHICLE_CATALOG } from '@/constants/rideCatalog';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import {
  customerBackendConfig,
  razorpayPaymentService,
} from '@/services/backendContract';
import { startRazorpayCheckout } from '@/services/razorpayCheckout';
import type { PaymentMethodType, RootStackParamList } from '@/types';
import { evaluateRidePassCoverage } from '@/utils/distancePass';

type Props = NativeStackScreenProps<RootStackParamList, 'RidePaymentSelection'>;

const ICON_BY_TYPE: Record<PaymentMethodType, keyof typeof Ionicons.glyphMap> = {
  cash: 'cash-outline',
  wallet: 'wallet-outline',
  card: 'card-outline',
  upi: 'phone-portrait-outline',
  pass: 'ticket-outline',
};

/**
 * Ride payment picker matching Figma `choose ride payment option` (`665:110`).
 */
export function RidePaymentSelectionScreen({ navigation, route }: Props) {
  const {
    vehicleId,
    fareInr,
    pickupAddress,
    dropAddress,
    routeDistanceKm,
    passCoverage: initialCoverage,
  } = route.params;
  const { accessToken, getEligibleDistancePassForVehicle } = useAppState();
  const [selectedMethodId, setSelectedMethodId] = useState(
    RIDE_PAYMENT_METHODS[0].id
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [isPaying, setIsPaying] = useState(false);

  const selectedMethod =
    RIDE_PAYMENT_METHODS.find((m) => m.id === selectedMethodId) ??
    RIDE_PAYMENT_METHODS[0];
  const vehicle = VEHICLE_CATALOG.find((v) => v.id === vehicleId);
  const eligiblePass = getEligibleDistancePassForVehicle(vehicleId);
  const passCoverage =
    initialCoverage ??
    evaluateRidePassCoverage(eligiblePass, {
      vehicleId,
      baseFareInr: fareInr,
      rideDistanceKm: routeDistanceKm,
    });
  const isPassCovered = Boolean(passCoverage?.coveredByDistancePass);
  const effectiveFare =
    isPassCovered && typeof passCoverage?.uncoveredFareInr === 'number'
      ? passCoverage.uncoveredFareInr
      : fareInr;

  const handleConfirmAndBook = async () => {
    if (isPaying) return;
    setNotice(null);

    const requiresOnlineGateway =
      effectiveFare > 0 &&
      customerBackendConfig.isConfigured &&
      Boolean(accessToken) &&
      (selectedMethod.type === 'upi' || selectedMethod.type === 'card');

    if (requiresOnlineGateway) {
      setIsPaying(true);
      try {
        const gwConfig = await razorpayPaymentService
          .fetchPaymentConfig()
          .catch(() => null);
        if (gwConfig?.enabled) {
          const outcome = await startRazorpayCheckout({
            purpose: 'ride_payment',
            amountInr: effectiveFare,
            paymentMethod: selectedMethod.label,
          });
          if (!outcome.ok) {
            setNotice(
              outcome.error ??
                'Payment was cancelled. Complete Razorpay payment to book.'
            );
            return;
          }
          navigation.navigate('RideSearching', {
            vehicleId,
            fareInr: effectiveFare,
            pickupAddress,
            dropAddress,
            paymentLabel: isPassCovered
              ? 'Distance Pass'
              : `${selectedMethod.label} (Paid)`,
            routeDistanceKm,
            passCoverage: passCoverage ?? undefined,
          });
          return;
        }
      } finally {
        setIsPaying(false);
      }
    }

    navigation.navigate('RideSearching', {
      vehicleId,
      fareInr: effectiveFare,
      pickupAddress,
      dropAddress,
      paymentLabel: isPassCovered ? 'Distance Pass' : selectedMethod.label,
      routeDistanceKm,
      passCoverage: passCoverage ?? undefined,
    });
  };

  return (
    <ScreenContainer scrollable backgroundColor={COLORS.canvasLight}>
      <AppHeader
        variant="back"
        title="Payment Method"
        onBackPress={() => navigation.goBack()}
      />

      <View style={styles.content}>
        <SectionCard variant="cream" style={styles.summaryCard}>
          <Text style={styles.summaryTitle}>
            {`${vehicle?.name ?? 'Ride'} • ${isPassCovered ? `Covered by Distance Pass` : `₹${effectiveFare}`}`}
          </Text>
          <Text style={styles.summaryRoute} numberOfLines={2}>
            {`${pickupAddress} → ${dropAddress}`}
          </Text>
        </SectionCard>

        {isPassCovered && passCoverage && eligiblePass ? (
          <View style={styles.passAutoBanner}>
            <Ionicons name="checkmark-circle" size={18} color="#166534" />
            <View style={styles.passAutoCopy}>
              <Text style={styles.passAutoTitle}>
                {passCoverage.coverageStatus === 'partially_covered'
                  ? 'Partially Covered by Distance Pass'
                  : 'Covered by Distance Pass (Auto-Applied)'}
              </Text>
              <Text style={styles.passAutoSub}>
                {`${eligiblePass.passName} • ${eligiblePass.remainingKm} KM available. ${
                  passCoverage.coverageStatus === 'partially_covered'
                    ? `Pay ₹${effectiveFare} via ${selectedMethod.label} for uncovered distance.`
                    : 'No extra ride fare charged.'
                }`}
              </Text>
            </View>
          </View>
        ) : null}

        <Text style={styles.sectionHeading}>
          {isPassCovered && effectiveFare === 0
            ? 'FALLBACK PAYMENT METHOD'
            : 'SELECT PAYMENT METHOD'}
        </Text>

        <View style={styles.optionsList}>
          {RIDE_PAYMENT_METHODS.map((method) => (
            <RadioOptionRow
              key={method.id}
              title={method.label}
              subtitle={method.subtitle}
              iconName={ICON_BY_TYPE[method.type]}
              selected={method.id === selectedMethodId}
              onPress={() => {
                setSelectedMethodId(method.id);
                setNotice(null);
              }}
            />
          ))}
        </View>

        <Pressable
          onPress={() => navigation.navigate('MainTabs', { screen: 'WalletTab' })}
          style={styles.addMethodBtn}
        >
          <Ionicons name="add" size={18} color={COLORS.textPrimary} />
          <Text style={styles.addMethodText}>Add New Payment Method</Text>
        </Pressable>

        {notice ? <Text style={styles.noticeText}>{notice}</Text> : null}
      </View>

      <View style={styles.footer}>
        <PrimaryButton
          label={
            isPaying
              ? 'Opening Razorpay...'
              : isPassCovered && effectiveFare === 0
                ? 'Confirm & Book • Covered by Distance Pass'
                : `Confirm & Book • ₹${effectiveFare}`
          }
          loading={isPaying}
          onPress={() => void handleConfirmAndBook()}
        />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    flex: 1,
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.md,
    gap: SPACING.lg,
  },
  summaryCard: {
    gap: 4,
  },
  passAutoBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#86EFAC',
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  passAutoCopy: {
    flex: 1,
    gap: 2,
  },
  passAutoTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 13,
    color: '#166534',
  },
  passAutoSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    color: '#14532D',
    lineHeight: 16,
  },
  summaryTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 17,
    color: COLORS.textPrimary,
  },
  summaryRoute: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textSecondary,
  },
  sectionHeading: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 13,
    letterSpacing: 0.6,
    color: COLORS.textSecondary,
  },
  optionsList: {
    gap: SPACING.md,
  },
  addMethodBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    height: 52,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.borderWarm,
    backgroundColor: COLORS.white,
  },
  addMethodText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  noticeText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: COLORS.brandGoldText,
    textAlign: 'center',
  },
  footer: {
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.lg,
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
  },
});
