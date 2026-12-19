import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AppHeader, PrimaryButton, ScreenContainer, StatusBadge } from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useRiderProfile } from '@/hooks/RiderProfileContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { SHADOWS } from '@/styles/shadows';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'RiderVehicleInfo'>;

export function RiderVehicleInfoScreen({ navigation }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const { vehicle, backendError, reloadProfile } = useRiderProfile();

  return (
    <ScreenContainer scrollable backgroundColor="#F7F7F5" edges={['top', 'bottom']}>
      <AppHeader
        title="Vehicle Details"
        onBackPress={() => navigation.goBack()}
        backgroundColor={COLORS.white}
        showBottomBorder
      />

      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        {vehicle ? (
          <>
            <View style={styles.summaryCard}>
              <View style={styles.iconCircle}>
                <Ionicons name="bicycle" size={26} color={COLORS.textPrimary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.vehTitle}>
                  {`${vehicle.vehicleMake} ${vehicle.vehicleModel}`}
                </Text>
                <Text style={styles.vehSub}>
                  {`${vehicle.vehicleNumber} • ${vehicle.vehicleColor}`}
                </Text>
              </View>
              <StatusBadge
                label={`RC ${vehicle.rcStatus}`}
                variant={vehicle.rcStatus === 'Verified' ? 'promo' : 'pending'}
              />
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Verified Vehicle Specifications</Text>
              {[
                { key: 'Vehicle Type', val: vehicle.vehicleLabel },
                { key: 'Make & Model', val: `${vehicle.vehicleMake} ${vehicle.vehicleModel}` },
                { key: 'Registration Plate', val: vehicle.vehicleNumber },
                { key: 'Manufacturing Year', val: vehicle.vehicleYear },
                { key: 'Operating Zone', val: vehicle.operatingZone },
                { key: 'RC Verification', val: vehicle.rcStatus },
                { key: 'Insurance Policy', val: vehicle.insurancePolicy },
                { key: 'Insurance Valid Until', val: vehicle.insuranceValidUntil },
              ].map((row) => (
                <View key={row.key} style={styles.specRow}>
                  <Text style={styles.specKey}>{row.key}</Text>
                  <Text style={styles.specVal}>{row.val || '—'}</Text>
                </View>
              ))}
            </View>

            <PrimaryButton
              label="Manage Vehicle Documents (RC / Insurance)"
              variant="secondary"
              onPress={() => navigation.navigate('RiderDocuments')}
            />
          </>
        ) : (
          <View style={styles.emptyCard}>
            <Ionicons name="bicycle-outline" size={34} color={COLORS.textMuted} />
            <Text style={styles.emptyTitle}>Vehicle details awaiting backend sync</Text>
            <Text style={styles.emptySub}>
              {backendError ||
                'Vehicle type, model, registration number, RC, and insurance details load directly from your verified KYC profile.'}
            </Text>
            <PrimaryButton
              label="Retry Sync"
              onPress={() => void reloadProfile()}
              style={{ width: '100%' }}
            />
            <PrimaryButton
              label="View KYC & Vehicle Documents"
              variant="secondary"
              onPress={() => navigation.navigate('RiderDocuments')}
              style={{ width: '100%' }}
            />
          </View>
        )}
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: SPACING.lg, paddingBottom: SPACING.xxl, gap: SPACING.md },
  summaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.white,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.md,
    ...SHADOWS.card,
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vehTitle: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 15.5, color: COLORS.textPrimary },
  vehSub: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 12, color: COLORS.textMuted },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.md,
    gap: 10,
  },
  sectionTitle: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 14.5, color: COLORS.textPrimary },
  specRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
    paddingTop: 8,
    gap: 8,
  },
  specKey: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 12.5, color: COLORS.textMuted },
  specVal: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 12.5, color: COLORS.textPrimary, flexShrink: 1, textAlign: 'right' },
  emptyCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.xl,
    alignItems: 'center',
    gap: SPACING.sm,
  },
  emptyTitle: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 15, color: COLORS.textPrimary, textAlign: 'center' },
  emptySub: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 12, color: COLORS.textSecondary, textAlign: 'center', lineHeight: 18 },
});
