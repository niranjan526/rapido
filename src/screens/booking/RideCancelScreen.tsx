import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  AppHeader,
  PrimaryButton,
  RadioOptionRow,
  ScreenContainer,
  SectionCard,
  StatusBadge,
} from '@/components';
import { CANCEL_REASONS } from '@/constants/rideCatalog';
import { COLORS, FONT_FAMILIES, SPACING } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'RideCancel'>;

/**
 * Ride cancellation screen matching Figma `cancel ride` (`1516:229`).
 */
export function RideCancelScreen({ navigation, route }: Props) {
  const { tripId, pickupAddress, dropAddress, fareInr, vehicleName } =
    route.params;
  const { cancelBookedRide } = useAppState();
  const [selectedReason, setSelectedReason] = useState<string>(
    CANCEL_REASONS[0]
  );

  const handleConfirmCancel = () => {
    if (tripId && tripId !== 'PENDING') {
      void cancelBookedRide(tripId, selectedReason);
    }
    navigation.reset({
      index: 0,
      routes: [{ name: 'MainTabs', params: { screen: 'HomeTab' } }],
    });
  };

  return (
    <ScreenContainer scrollable backgroundColor={COLORS.canvasLight}>
      <AppHeader
        variant="back"
        title="Cancel Ride"
        onBackPress={() => navigation.goBack()}
      />

      <View style={styles.content}>
        <View style={styles.statusBlock}>
          <StatusBadge label="Free Cancel" variant="cancelled" />
          <Text style={styles.rideIdText}>{`Ride ID: ${tripId}`}</Text>
        </View>

        <SectionCard style={styles.fareCard}>
          <View style={styles.fareRow}>
            <Text style={styles.fareLabel}>Estimated Fare</Text>
            <Text style={styles.fareAmount}>{`₹${fareInr}`}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.feeNoteRow}>
            <Ionicons
              name="information-circle-outline"
              size={16}
              color={COLORS.successGreen}
            />
            <Text style={styles.feeNoteText}>
              No cancellation fee applies right now.
            </Text>
          </View>
        </SectionCard>

        <SectionCard style={styles.routeCard}>
          <Text style={styles.sectionTitle}>Trip Details</Text>
          <View style={styles.stopBlock}>
            <Text style={styles.stopLabel}>PICKUP</Text>
            <Text style={styles.stopText}>{pickupAddress}</Text>
          </View>
          <View style={styles.stopBlock}>
            <Text style={styles.stopLabel}>DROP-OFF</Text>
            <Text style={styles.stopText}>{dropAddress}</Text>
          </View>
          <View style={styles.vehicleRow}>
            <Ionicons name="car-outline" size={16} color={COLORS.textSecondary} />
            <Text style={styles.vehicleText}>{vehicleName}</Text>
          </View>
        </SectionCard>

        <View style={styles.reasonBlock}>
          <Text style={styles.sectionTitle}>Reason for Cancellation</Text>
          <View style={styles.reasonList}>
            {CANCEL_REASONS.map((reason) => (
              <RadioOptionRow
                key={reason}
                title={reason}
                iconName="chatbox-ellipses-outline"
                selected={selectedReason === reason}
                onPress={() => setSelectedReason(reason)}
              />
            ))}
          </View>
        </View>
      </View>

      <View style={styles.footer}>
        <PrimaryButton
          label="Confirm Cancellation"
          variant="danger"
          onPress={handleConfirmCancel}
        />
        <PrimaryButton
          label="Keep Ride"
          variant="secondary"
          onPress={() => navigation.goBack()}
        />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    flex: 1,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.xl,
    gap: SPACING.lg,
  },
  statusBlock: {
    alignItems: 'center',
    gap: 6,
  },
  rideIdText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13,
    color: COLORS.textMuted,
  },
  fareCard: {
    gap: SPACING.md,
  },
  fareRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  fareLabel: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 15,
    color: COLORS.textSecondary,
  },
  fareAmount: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 24,
    color: COLORS.textPrimary,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.borderSubtle,
  },
  feeNoteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  feeNoteText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13,
    color: COLORS.successGreen,
  },
  routeCard: {
    gap: SPACING.md,
  },
  sectionTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 16,
    color: COLORS.textPrimary,
  },
  stopBlock: {
    gap: 2,
  },
  stopLabel: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 11,
    letterSpacing: 0.5,
    color: COLORS.textMuted,
  },
  stopText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  vehicleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    paddingTop: 4,
  },
  vehicleText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  reasonBlock: {
    gap: SPACING.sm,
  },
  reasonList: {
    gap: SPACING.sm,
  },
  footer: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.lg,
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
    gap: SPACING.sm,
  },
});
