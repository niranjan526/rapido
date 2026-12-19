import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  AppHeader,
  PrimaryButton,
  ScreenContainer,
  SectionCard,
  StatusBadge,
} from '@/components';
import { NEARBY_CAPTAINS, VEHICLE_CATALOG } from '@/constants/rideCatalog';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import { useBookingState } from '@/hooks/BookingContext';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'RideSearching'>;

const NEXT_STEPS = [
  {
    title: 'Request Broadcasted',
    badge: 'Live',
    body: 'Captains along your route are reviewing your ride request.',
    active: true,
  },
  {
    title: 'Captain Acceptance',
    badge: '~1–2 min',
    body: 'Once accepted, your dedicated captain profile is assigned.',
    active: false,
  },
  {
    title: 'Ride Confirmation',
    badge: 'PIN & Track',
    body: 'Verify your 4-digit PIN and track your captain live.',
    active: false,
  },
] as const;

/**
 * Captain search & broadcast screen matching Figma `rider request copy` (`3065:190`).
 */
export function RideSearchingScreen({ navigation, route }: Props) {
  const {
    vehicleId,
    fareInr,
    pickupAddress,
    dropAddress,
    paymentLabel,
    routeDistanceKm,
    passCoverage,
  } = route.params;
  const { registerBookedRide } = useAppState();
  const { pickupLocation, dropLocation } = useBookingState();
  const dispatchedRef = useRef(false);
  const vehicle = VEHICLE_CATALOG.find((v) => v.id === vehicleId);

  const navigateToAccepted = useCallback(() => {
    if (dispatchedRef.current) return;
    dispatchedRef.current = true;
    const tripId = `TRIP-${Date.now().toString().slice(-5)}`;
    const assignedCaptain = NEARBY_CAPTAINS[0];
    void registerBookedRide({
      id: tripId,
      vehicleName: vehicle?.name ?? 'Ride',
      driverName: assignedCaptain?.name ?? 'Rajesh Kumar',
      assignedRiderId: assignedCaptain?.id ?? 'cap-1',
      vehiclePlate: 'AP 30 UR 4829',
      vehicleId,
      fareInr,
      pickupAddress,
      dropAddress,
      pickupLocation: pickupLocation ?? undefined,
      dropLocation: dropLocation ?? undefined,
      paymentLabel,
      distanceKm: routeDistanceKm,
      passCoverage,
    });
    navigation.replace('RideAccepted', {
      tripId,
      vehicleId,
      fareInr,
      pickupAddress,
      dropAddress,
      paymentLabel,
      routeDistanceKm,
      passCoverage,
    });
  }, [
    dropAddress,
    dropLocation,
    fareInr,
    navigation,
    passCoverage,
    paymentLabel,
    pickupAddress,
    pickupLocation,
    registerBookedRide,
    routeDistanceKm,
    vehicle?.name,
    vehicleId,
  ]);

  useEffect(() => {
    const timer = setTimeout(navigateToAccepted, 3500);
    return () => clearTimeout(timer);
  }, [navigateToAccepted]);

  return (
    <ScreenContainer scrollable backgroundColor={COLORS.canvasLight}>
      <AppHeader
        variant="back"
        title="Finding Captain"
        onBackPress={() => navigation.goBack()}
        rightElement={
          <Pressable
            onPress={() => navigation.navigate('SafetyCenter')}
            hitSlop={8}
          >
            <Ionicons
              name="shield-checkmark-outline"
              size={22}
              color={COLORS.textPrimary}
            />
          </Pressable>
        }
      />

      <View style={styles.content}>
        {/* Broadcast Visual Card */}
        <SectionCard variant="cream" style={styles.broadcastCard}>
          <View style={styles.captainsRow}>
            {NEARBY_CAPTAINS.map((cap) => (
              <View key={cap.id} style={styles.captainNode}>
                <View style={styles.captainCircle}>
                  <Ionicons name="person" size={18} color={COLORS.textPrimary} />
                </View>
                <View style={styles.captainPill}>
                  <Text style={styles.captainName}>{`${cap.name} • ${cap.eta}`}</Text>
                </View>
              </View>
            ))}
          </View>

          <View style={styles.phoneBadge}>
            <Ionicons name="radio" size={24} color={COLORS.brandDarkGoldText} />
            <Text style={styles.phoneBadgeText}>Broadcasting</Text>
          </View>
        </SectionCard>

        <View style={styles.headlineBlock}>
          <Text style={styles.headline}>Searching for nearby captains</Text>
          <Text style={styles.subheadline}>
            {`Looking for the closest ${vehicle?.name ?? 'ride'} near ${pickupAddress}`}
          </Text>
        </View>

        {/* What Happens Next Timeline */}
        <SectionCard style={styles.timelineCard}>
          <View style={styles.timelineHeader}>
            <Text style={styles.timelineTitle}>What Happens Next</Text>
            <StatusBadge label="Auto-matching" variant="passExclusive" />
          </View>

          <View style={styles.stepsStack}>
            {NEXT_STEPS.map((step, idx) => (
              <View key={step.title} style={styles.stepRow}>
                <View style={styles.stepIconCol}>
                  <View
                    style={[
                      styles.stepDot,
                      step.active && styles.stepDotActive,
                    ]}
                  >
                    <Ionicons
                      name={step.active ? 'checkmark' : 'ellipse'}
                      size={step.active ? 14 : 8}
                      color={
                        step.active ? COLORS.brandDarkOnYellow : COLORS.textMuted
                      }
                    />
                  </View>
                  {idx < NEXT_STEPS.length - 1 ? (
                    <View style={styles.stepLine} />
                  ) : null}
                </View>

                <View style={styles.stepBodyCol}>
                  <View style={styles.stepTitleRow}>
                    <Text style={styles.stepTitle}>{step.title}</Text>
                    <Text style={styles.stepBadge}>{step.badge}</Text>
                  </View>
                  <Text style={styles.stepBody}>{step.body}</Text>
                </View>
              </View>
            ))}
          </View>
        </SectionCard>

        <View style={styles.reassuranceBanner}>
          <Ionicons name="chatbubble-ellipses-outline" size={18} color={COLORS.successGreen} />
          <Text style={styles.reassuranceText}>
            Instant SMS & in-app alert will notify you as soon as a captain accepts.
          </Text>
        </View>
      </View>

      <View style={styles.footer}>
        <PrimaryButton
          label="Simulate Captain Accepted"
          onPress={navigateToAccepted}
        />
        <PrimaryButton
          label="Cancel Request"
          variant="secondary"
          onPress={() =>
            navigation.navigate('RideCancel', {
              tripId: 'PENDING',
              pickupAddress,
              dropAddress,
              fareInr,
              vehicleName: vehicle?.name ?? 'Ride',
            })
          }
        />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    flex: 1,
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.xl,
    gap: SPACING.lg,
  },
  broadcastCard: {
    alignItems: 'center',
    gap: SPACING.lg,
  },
  captainsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    width: '100%',
  },
  captainNode: {
    alignItems: 'center',
    gap: 6,
  },
  captainCircle: {
    width: 42,
    height: 42,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.white,
    borderWidth: 1.5,
    borderColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  captainPill: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  captainName: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 10,
    color: COLORS.textPrimary,
  },
  phoneBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.brandYellow,
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
  },
  phoneBadgeText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13,
    color: COLORS.brandDarkOnYellow,
  },
  headlineBlock: {
    alignItems: 'center',
    gap: 4,
  },
  headline: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 20,
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
  subheadline: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  timelineCard: {
    gap: SPACING.lg,
  },
  timelineHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  timelineTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 16,
    color: COLORS.textPrimary,
  },
  stepsStack: {
    gap: SPACING.md,
  },
  stepRow: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  stepIconCol: {
    alignItems: 'center',
    width: 28,
  },
  stepDot: {
    width: 28,
    height: 28,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surfaceChip,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDotActive: {
    backgroundColor: COLORS.brandYellow,
  },
  stepLine: {
    width: 2,
    flex: 1,
    minHeight: 18,
    backgroundColor: COLORS.borderLight,
    marginTop: 4,
  },
  stepBodyCol: {
    flex: 1,
    paddingBottom: SPACING.xs,
    gap: 2,
  },
  stepTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stepTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  stepBadge: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 11,
    color: COLORS.brandGoldText,
  },
  stepBody: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.textSecondary,
  },
  reassuranceBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  reassuranceText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.textSecondary,
  },
  footer: {
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.lg,
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
    gap: SPACING.sm,
  },
});
