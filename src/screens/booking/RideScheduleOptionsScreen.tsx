import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  AppHeader,
  PrimaryButton,
  ScreenContainer,
  SectionCard,
  SegmentedToggle,
  SelectableChip,
} from '@/components';
import { COLORS, FONT_FAMILIES, SPACING } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import { useBookingState } from '@/hooks/BookingContext';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'RideScheduleOptions'>;

const RIDE_MODES = [
  { key: 'one_way', label: 'One Way' },
  { key: 'round_trip', label: 'Round Trip' },
  { key: 'shared', label: 'Shared' },
] as const;

const TIME_SLOTS = [
  '08:30 AM',
  '10:30 AM',
  '12:00 PM',
  '05:30 PM',
  '07:00 PM',
] as const;

const RIDE_COUNTS = ['1 Ride', '2 Rides'] as const;

/**
 * Schedule, round-trip, and shared ride selector matching Figma `time select` / `round trip` / `shared ride`.
 */
export function RideScheduleOptionsScreen({ navigation, route }: Props) {
  const { scheduledTime, setScheduledTime } = useBookingState();
  const { scheduleRoutePassDailyRides } = useAppState();
  const [rideMode, setRideMode] =
    useState<(typeof RIDE_MODES)[number]['key']>('one_way');
  const [selectedTime, setSelectedTime] = useState(
    route.params?.initialTime ?? scheduledTime
  );
  const [selectedCount, setSelectedCount] = useState<string>(RIDE_COUNTS[1]);

  const handleApply = () => {
    setScheduledTime(selectedTime);
    scheduleRoutePassDailyRides({
      pickupTime: selectedTime,
      returnTime: selectedTime === '05:30 PM' ? '08:30 AM' : '05:30 PM',
      rideCount: selectedCount === '2 Rides' || rideMode === 'round_trip' ? 2 : 1,
    });
    navigation.goBack();
  };

  return (
    <ScreenContainer scrollable backgroundColor={COLORS.canvasLight}>
      <AppHeader
        variant="back"
        title="Schedule Ride"
        onBackPress={() => navigation.goBack()}
      />

      <View style={styles.content}>
        <SectionCard style={styles.card}>
          <Text style={styles.cardTitle}>Trip Type</Text>
          <SegmentedToggle
            options={RIDE_MODES}
            selectedKey={rideMode}
            onSelect={setRideMode}
          />
        </SectionCard>

        <SectionCard style={styles.card}>
          <Text style={styles.cardTitle}>Select Pickup Time</Text>
          <Text style={styles.cardSubtitle}>
            Available exclusively for Ultra Pass holders up to 12 hours ahead.
          </Text>
          <View style={styles.chipsWrap}>
            {TIME_SLOTS.map((slot) => (
              <SelectableChip
                key={slot}
                label={slot}
                selected={selectedTime === slot}
                onPress={() => setSelectedTime(slot)}
              />
            ))}
          </View>
        </SectionCard>

        <SectionCard style={styles.card}>
          <Text style={styles.cardTitle}>Number of Rides</Text>
          <View style={styles.rideCountsRow}>
            {RIDE_COUNTS.map((count) => (
              <SelectableChip
                key={count}
                label={count}
                selected={selectedCount === count}
                onPress={() => setSelectedCount(count)}
                style={styles.rideCountChip}
              />
            ))}
          </View>
        </SectionCard>
      </View>

      <View style={styles.footer}>
        <PrimaryButton label="Save Schedule" onPress={handleApply} />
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
  card: {
    gap: SPACING.md,
  },
  cardTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 17,
    color: COLORS.textPrimary,
  },
  cardSubtitle: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textSecondary,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  rideCountsRow: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  rideCountChip: {
    flex: 1,
  },
  footer: {
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.lg,
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
  },
});
