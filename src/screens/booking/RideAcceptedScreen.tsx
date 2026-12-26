import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import {
  AppHeader,
  PrimaryButton,
  RideOtpCard,
  ScreenContainer,
  SectionCard,
  StatusBadge,
  showMobileToast,
} from '@/components';
import { VEHICLE_CATALOG } from '@/constants/rideCatalog';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import type { RootStackParamList, TripRecord } from '@/types';
import { getLocalDateIso } from '@/utils/dailyOtp';

type Props = NativeStackScreenProps<RootStackParamList, 'RideAccepted'>;

const CAPTAIN_IMG = require('../../../assets/images/captain-lalith.png');

/**
 * Captain accepted screen matching Figma `request accept model` (`3065:4`).
 */
export function RideAcceptedScreen({ navigation, route }: Props) {
  const {
    tripId,
    vehicleId,
    fareInr,
    pickupAddress,
    dropAddress,
    paymentLabel,
    routeDistanceKm,
    passCoverage,
  } = route.params;
  const { trips, refreshRideOtp, syncTripFromBackend } = useAppState();
  const [refreshingOtp, setRefreshingOtp] = useState(false);
  const autoNavigatedRef = useRef(false);

  const vehicle =
    VEHICLE_CATALOG.find((v) => v.id === vehicleId) ?? VEHICLE_CATALOG[2];

  const activeTrip: TripRecord = trips.find((t) => t.id === tripId) ?? {
    id: tripId,
    dateLabel: 'Today',
    pickupAddress,
    dropAddress,
    vehicleName: vehicle.name,
    vehicleId,
    fareInr,
    status: 'upcoming',
    bookingType: passCoverage?.coveredByDistancePass
      ? 'distance_pass'
      : 'standard',
    passId: passCoverage?.passId,
    scheduledDateIso: getLocalDateIso(),
    driverName: 'Assigned Captain',
    vehiclePlate: 'Pending',
    otpStatus: 'unavailable',
    coveredByDistancePass: Boolean(passCoverage?.coveredByDistancePass),
    passCoverage,
  };

  useEffect(() => {
    let active = true;
    void (async () => {
      await Promise.resolve();
      if (!active) return;
      setRefreshingOtp(true);
      try {
        await Promise.all([
          syncTripFromBackend(tripId),
          refreshRideOtp(tripId),
        ]);
      } finally {
        if (active) setRefreshingOtp(false);
      }
    })();

    const poll = setInterval(() => {
      if (active && !autoNavigatedRef.current) {
        void syncTripFromBackend(tripId);
      }
    }, 2500);

    return () => {
      active = false;
      clearInterval(poll);
    };
  }, [refreshRideOtp, syncTripFromBackend, tripId]);

  useEffect(() => {
    if (autoNavigatedRef.current) return;
    if (activeTrip.backendStatus === 'in_progress') {
      autoNavigatedRef.current = true;
      navigation.replace('RideInProgress', {
        tripId,
        vehicleId,
        fareInr,
        pickupAddress,
        dropAddress,
        paymentLabel,
        routeDistanceKm,
        passCoverage,
      });
      return;
    }
    if (
      activeTrip.backendStatus === 'completed' ||
      activeTrip.status === 'completed'
    ) {
      autoNavigatedRef.current = true;
      navigation.replace('RideCompleted', {
        tripId,
        vehicleId,
        fareInr,
        pickupAddress,
        dropAddress,
        paymentLabel,
        routeDistanceKm,
        passCoverage,
      });
      return;
    }
    if (
      activeTrip.backendStatus === 'cancelled' ||
      activeTrip.status === 'cancelled'
    ) {
      autoNavigatedRef.current = true;
      showMobileToast({
        title: 'Ride Cancelled',
        message: 'This ride request was cancelled.',
        tone: 'danger',
      });
      navigation.reset({
        index: 0,
        routes: [{ name: 'MainTabs', params: { screen: 'HomeTab' } }],
      });
    }
  }, [
    activeTrip.backendStatus,
    activeTrip.status,
    dropAddress,
    fareInr,
    navigation,
    passCoverage,
    paymentLabel,
    pickupAddress,
    routeDistanceKm,
    tripId,
    vehicleId,
  ]);

  const handleRefreshOtp = () => {
    setRefreshingOtp(true);
    void refreshRideOtp(tripId).finally(() => setRefreshingOtp(false));
  };

  const infoItems = [
    { label: 'Pickup', value: pickupAddress, icon: 'radio-button-on' as const },
    { label: 'Drop', value: dropAddress, icon: 'location' as const },
    { label: 'Vehicle', value: vehicle.name, icon: 'car-outline' as const },
    {
      label: 'Fare',
      value: passCoverage?.coveredByDistancePass
        ? `₹${fareInr} (Covered by Distance Pass)`
        : `₹${fareInr}`,
      icon: 'cash-outline' as const,
    },
    { label: 'Payment', value: paymentLabel, icon: 'wallet-outline' as const },
  ];

  return (
    <ScreenContainer scrollable backgroundColor={COLORS.canvasLight}>
      <AppHeader
        variant="back"
        title="Ride Confirmed"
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
        {/* Highlighted Ride Start OTP Card right at top of booking confirmation */}
        <RideOtpCard
          trip={activeTrip}
          isRefreshing={refreshingOtp}
          onRefreshOtp={handleRefreshOtp}
        />

        {/* Status Visual Graphic */}
        <SectionCard variant="cream" style={styles.heroCard}>
          <View style={styles.visualRow}>
            <View style={styles.avatarWrap}>
              <Image source={CAPTAIN_IMG} style={styles.avatarImg} resizeMode="cover" />
              <View style={styles.verifiedBadge}>
                <Ionicons name="checkmark" size={12} color={COLORS.white} />
              </View>
            </View>

            <View style={styles.dottedPath}>
              <StatusBadge
                label={
                  activeTrip.backendStatus === 'arrived'
                    ? 'Captain Arrived'
                    : 'Rider Accepted'
                }
                variant="upcoming"
              />
            </View>

            <Image
              source={vehicle.image}
              style={styles.vehicleHeroImg}
              resizeMode="contain"
            />
          </View>

          <Text style={styles.headline}>
            {activeTrip.backendStatus === 'arrived'
              ? 'Captain has arrived at pickup'
              : 'Captain is on the way'}
          </Text>
          <Text style={styles.subheadline}>
            {activeTrip.backendStatus === 'arrived'
              ? 'Share your 4-digit ride start OTP above with your captain to begin.'
              : `Verify the rider and vehicle details when your ${vehicle.name} arrives.`}
          </Text>
        </SectionCard>

        {passCoverage?.coveredByDistancePass ? (
          <View style={styles.passCoveredCard}>
            <View style={styles.passCoveredTopRow}>
              <StatusBadge label="PASS COVERED" variant="passExclusive" />
              <Text style={styles.passCoveredTitle}>
                {passCoverage.coverageStatus === 'partially_covered'
                  ? 'Partially Covered by Distance Pass'
                  : 'Covered by Distance Pass'}
              </Text>
            </View>
            <Text style={styles.passCoveredMeta}>
              {`${passCoverage.passName}${
                typeof passCoverage.coveredDistanceKm === 'number'
                  ? ` • ${passCoverage.coveredDistanceKm} KM covered`
                  : ''
              }`}
            </Text>
          </View>
        ) : null}

        {/* Rider Captain Details Card */}
        <SectionCard padded={false}>
          <View style={styles.captainBanner}>
            <Text style={styles.captainBannerText}>Rider Captain Details</Text>
          </View>
          <View style={styles.captainBody}>
            <View style={styles.captainLeft}>
              <View style={styles.captainSmallAvatar}>
                <Image source={CAPTAIN_IMG} style={styles.captainSmallImg} resizeMode="cover" />
              </View>
              <View style={styles.captainInfo}>
                <Text style={styles.captainName}>
                  {activeTrip.driverName || 'Assigned Captain'}
                </Text>
                <View style={styles.ratingChip}>
                  <Ionicons name="star" size={12} color={COLORS.brandYellow} />
                  <Text style={styles.ratingText}>
                    {`${(activeTrip.driverRating ?? 4.9).toFixed(1)} • ${
                      activeTrip.driverTotalTrips
                        ? `${activeTrip.driverTotalTrips.toLocaleString('en-IN')} rides`
                        : 'Verified Captain'
                    }`}
                  </Text>
                </View>
                <View style={styles.verifiedRow}>
                  <Ionicons
                    name="shield-checkmark"
                    size={13}
                    color={COLORS.successGreen}
                  />
                  <Text style={styles.verifiedText}>Verified Captain</Text>
                </View>
              </View>
            </View>

            <View style={styles.plateCol}>
              <Text style={styles.plateText}>
                {activeTrip.vehiclePlate || 'Plate Pending'}
              </Text>
              <Text style={styles.modelText}>
                {activeTrip.vehicleModel || vehicle.name}
              </Text>
            </View>
          </View>
        </SectionCard>

        {/* Ride Information Summary */}
        <SectionCard style={styles.infoCard}>
          <Text style={styles.infoHeading}>Ride Information</Text>
          <View style={styles.infoList}>
            {infoItems.map((item) => (
              <View key={item.label} style={styles.infoRow}>
                <View style={styles.infoIconCircle}>
                  <Ionicons
                    name={item.icon}
                    size={15}
                    color={COLORS.brandGoldText}
                  />
                </View>
                <View style={styles.infoTextWrap}>
                  <Text style={styles.infoLabel}>{item.label}</Text>
                  <Text style={styles.infoValue} numberOfLines={1}>
                    {item.value}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </SectionCard>
      </View>

      <View style={styles.footer}>
        <PrimaryButton
          label="Track Live Ride"
          onPress={() =>
            navigation.navigate('RideInProgress', {
              tripId,
              vehicleId,
              fareInr,
              pickupAddress,
              dropAddress,
              paymentLabel,
              routeDistanceKm,
              passCoverage,
            })
          }
          rightIcon={
            <Ionicons name="arrow-forward" size={18} color={COLORS.textInk} />
          }
        />

        <Pressable
          onPress={() =>
            navigation.navigate('RideCancel', {
              tripId,
              pickupAddress,
              dropAddress,
              fareInr,
              vehicleName: vehicle.name,
            })
          }
          style={styles.cancelLink}
        >
          <Text style={styles.cancelLinkText}>Cancel Request</Text>
        </Pressable>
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
  heroCard: {
    alignItems: 'center',
    gap: SPACING.sm,
  },
  visualRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    paddingVertical: SPACING.sm,
  },
  avatarWrap: {
    width: 68,
    height: 68,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.white,
    borderWidth: 2,
    borderColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  verifiedBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 22,
    height: 22,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.successGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dottedPath: {
    flex: 1,
    alignItems: 'center',
  },
  vehicleHeroImg: {
    width: 72,
    height: 54,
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
  passCoveredCard: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1.5,
    borderColor: COLORS.brandYellow,
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: 4,
  },
  passCoveredTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  passCoveredTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 13,
    color: '#166534',
  },
  passCoveredMeta: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    color: COLORS.textSecondary,
  },
  captainBanner: {
    backgroundColor: COLORS.creamSurface,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    borderTopLeftRadius: RADII.md,
    borderTopRightRadius: RADII.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  captainBannerText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  captainBody: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  captainLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  captainSmallAvatar: {
    width: 48,
    height: 48,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surfaceChip,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImg: {
    width: 64,
    height: 64,
    borderRadius: 32,
  },
  captainSmallImg: {
    width: 48,
    height: 48,
  },
  captainInfo: {
    flex: 1,
    gap: 2,
  },
  captainName: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
  ratingChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  ratingText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  verifiedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  verifiedText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 11,
    color: COLORS.successGreen,
  },
  plateCol: {
    alignItems: 'flex-end',
  },
  plateText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  modelText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: COLORS.textMuted,
  },
  infoCard: {
    gap: SPACING.md,
  },
  infoHeading: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 16,
    color: COLORS.textPrimary,
  },
  infoList: {
    gap: SPACING.sm,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  infoIconCircle: {
    width: 30,
    height: 30,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.creamIconBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoTextWrap: {
    flex: 1,
  },
  infoLabel: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 11,
    color: COLORS.textMuted,
  },
  infoValue: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  footer: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.lg,
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
    gap: SPACING.md,
  },
  cancelLink: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  cancelLinkText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 14,
    color: COLORS.dangerRed,
  },
});
