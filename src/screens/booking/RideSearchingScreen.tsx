import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import {
  AppHeader,
  PrimaryButton,
  ScreenContainer,
  SectionCard,
  StatusBadge,
} from '@/components';
import { VEHICLE_CATALOG } from '@/constants/rideCatalog';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import { useBookingState } from '@/hooks/BookingContext';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'RideSearching'>;

const NEXT_STEPS = [
  {
    title: 'Request Broadcasted',
    badge: 'Live',
    body: 'Nearby online captains can now see and accept your ride request.',
    active: true,
  },
  {
    title: 'Captain Acceptance',
    badge: 'Live match',
    body: 'Once a captain accepts, their live details and 4-digit PIN appear automatically.',
    active: false,
  },
  {
    title: 'Ride Confirmation',
    badge: 'PIN & Track',
    body: 'Verify your 4-digit PIN and track your captain live on the map.',
    active: false,
  },
] as const;

/**
 * Live Captain search & dispatch screen.
 */
export function RideSearchingScreen({ navigation, route }: Props) {
  const {
    vehicleId,
    fareInr,
    pickupAddress,
    dropAddress,
    paymentLabel,
    paymentMethodId,
    gatewayPaymentId,
    routeDistanceKm,
    routeDurationMinutes,
    passCoverage,
  } = route.params;
  const { trips, registerBookedRide, syncTripFromBackend } = useAppState();
  const { pickupLocation, dropLocation } = useBookingState();
  const bookingStartedRef = useRef(false);
  const navigatedRef = useRef(false);
  const [bookedTripId, setBookedTripId] = useState<string | null>(null);
  const [isCreatingBooking, setIsCreatingBooking] = useState(true);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const vehicle = VEHICLE_CATALOG.find((v) => v.id === vehicleId);

  const startLiveBooking = useCallback(async () => {
    setIsCreatingBooking(true);
    setBookingError(null);
    const res = await registerBookedRide({
      id: `DRAFT-${Date.now()}`,
      vehicleName: vehicle?.name ?? 'Ride',
      vehicleId,
      fareInr,
      pickupAddress,
      dropAddress,
      pickupLocation: pickupLocation ?? undefined,
      dropLocation: dropLocation ?? undefined,
      paymentLabel,
      paymentMethodId,
      gatewayPaymentId,
      distanceKm: routeDistanceKm,
      passCoverage,
    });
    setIsCreatingBooking(false);

    if (!res.syncedWithBackend || !res.trip) {
      setBookingError(
        res.error || 'Unable to reach live dispatch server. Please try again.'
      );
      return;
    }
    setBookedTripId(res.trip.id);
  }, [
    dropAddress,
    dropLocation,
    fareInr,
    gatewayPaymentId,
    passCoverage,
    paymentLabel,
    paymentMethodId,
    pickupAddress,
    pickupLocation,
    registerBookedRide,
    routeDistanceKm,
    vehicle?.name,
    vehicleId,
  ]);

  useEffect(() => {
    if (bookingStartedRef.current) return;
    bookingStartedRef.current = true;
    void startLiveBooking();
  }, [startLiveBooking]);

  const bookedTrip = bookedTripId
    ? trips.find((item) => item.id === bookedTripId)
    : undefined;

  useEffect(() => {
    if (!bookedTripId || navigatedRef.current) return;
    const isMatched =
      bookedTrip &&
      (bookedTrip.backendStatus === 'accepted' ||
        bookedTrip.backendStatus === 'arrived' ||
        bookedTrip.backendStatus === 'in_progress' ||
        Boolean(bookedTrip.assignedRiderId) ||
        Boolean(bookedTrip.driverName));

    if (isMatched) {
      navigatedRef.current = true;
      navigation.replace('RideAccepted', {
        tripId: bookedTripId,
        vehicleId,
        fareInr,
        pickupAddress,
        dropAddress,
        paymentLabel,
        routeDistanceKm,
        passCoverage,
      });
    }
  }, [
    bookedTrip,
    bookedTripId,
    dropAddress,
    fareInr,
    navigation,
    passCoverage,
    paymentLabel,
    pickupAddress,
    routeDistanceKm,
    vehicleId,
  ]);

  useEffect(() => {
    if (!bookedTripId) return;
    let active = true;
    const poll = () => {
      if (!active || navigatedRef.current) return;
      void syncTripFromBackend(bookedTripId);
    };
    const timer = setInterval(poll, 2500);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [bookedTripId, syncTripFromBackend]);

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
            {[
              { id: '1', label: vehicle?.name ?? 'Captain', meta: bookedTripId ? 'Notified' : 'Preparing' },
              {
                id: '2',
                label: routeDistanceKm ? `${routeDistanceKm} km` : 'Route',
                meta: routeDurationMinutes ? `${routeDurationMinutes} min` : 'Live',
              },
              { id: '3', label: `₹${fareInr}`, meta: paymentLabel },
            ].map((node) => (
              <View key={node.id} style={styles.captainNode}>
                <View style={styles.captainCircle}>
                  <Ionicons name="navigate" size={18} color={COLORS.textPrimary} />
                </View>
                <View style={styles.captainPill}>
                  <Text style={styles.captainName}>{`${node.label} • ${node.meta}`}</Text>
                </View>
              </View>
            ))}
          </View>

          <View style={styles.phoneBadge}>
            {isCreatingBooking ? (
              <ActivityIndicator size="small" color={COLORS.brandDarkOnYellow} />
            ) : (
              <Ionicons name="radio" size={24} color={COLORS.brandDarkGoldText} />
            )}
            <Text style={styles.phoneBadgeText}>
              {bookingError
                ? 'Dispatch Offline'
                : bookedTrip?.status === 'cancelled'
                  ? 'Request Cancelled'
                  : bookedTripId
                    ? `Live Request • ${bookedTripId}`
                    : 'Sending Request'}
            </Text>
          </View>
        </SectionCard>

        <View style={styles.headlineBlock}>
          <Text style={styles.headline}>
            {bookingError
              ? 'Could not reach live dispatch'
              : 'Searching for nearby captains'}
          </Text>
          <Text style={styles.subheadline}>
            {bookingError
              ? bookingError
              : `Waiting for an online ${vehicle?.name ?? 'ride'} captain to accept near ${pickupAddress}`}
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
        {bookingError ? (
          <PrimaryButton
            label="Retry Finding Captain"
            onPress={() => void startLiveBooking()}
          />
        ) : null}
        <PrimaryButton
          label="Cancel Request"
          variant="secondary"
          onPress={() =>
            navigation.navigate('RideCancel', {
              tripId: bookedTripId ?? 'PENDING',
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
