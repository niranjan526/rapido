import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  GoogleMapView,
  PrimaryButton,
  ScreenContainer,
  SectionCard,
  SelectableChip,
  StatusBadge,
  showMobileToast,
} from '@/components';
import { LIVE_RIDE_ISSUE_CHIPS, VEHICLE_CATALOG } from '@/constants/rideCatalog';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import { useBookingState } from '@/hooks/BookingContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import {
  fetchRouteDirections,
  type LatLngPoint,
} from '@/services/googleMapsService';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'RideInProgress'>;

/**
 * Live ride / reaching drop screen with Mappls live tracking.
 */
export function RideInProgressScreen({ navigation, route }: Props) {
  const { isShortScreen, isTightHeight } = useResponsiveLayout();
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
  const { trips, syncTripFromBackend } = useAppState();
  const { pickupLocation, dropLocation, routeMetrics } = useBookingState();
  const [selectedIssue, setSelectedIssue] = useState<string | null>(null);
  const [fallbackRouteCoords, setFallbackRouteCoords] = useState<LatLngPoint[]>([]);
  const autoNavigatedRef = useRef(false);

  const vehicle = VEHICLE_CATALOG.find((v) => v.id === vehicleId);
  const activeTrip = trips.find((t) => t.id === tripId);
  const mapHeight = isTightHeight ? 185 : isShortScreen ? 215 : 245;

  const pickupCoord = useMemo<LatLngPoint>(
    () => ({
      latitude:
        activeTrip?.pickupLocation?.latitude ?? pickupLocation?.latitude ?? 17.4486,
      longitude:
        activeTrip?.pickupLocation?.longitude ?? pickupLocation?.longitude ?? 78.3908,
    }),
    [
      activeTrip?.pickupLocation?.latitude,
      activeTrip?.pickupLocation?.longitude,
      pickupLocation?.latitude,
      pickupLocation?.longitude,
    ]
  );

  const dropCoord = useMemo<LatLngPoint>(
    () => ({
      latitude:
        activeTrip?.dropLocation?.latitude ?? dropLocation?.latitude ?? 17.4326,
      longitude:
        activeTrip?.dropLocation?.longitude ?? dropLocation?.longitude ?? 78.4071,
    }),
    [
      activeTrip?.dropLocation?.latitude,
      activeTrip?.dropLocation?.longitude,
      dropLocation?.latitude,
      dropLocation?.longitude,
    ]
  );

  const routeCoordinates =
    routeMetrics?.polyline && routeMetrics.polyline.length > 1
      ? routeMetrics.polyline
      : fallbackRouteCoords;

  useEffect(() => {
    if (routeMetrics?.polyline && routeMetrics.polyline.length > 1) {
      return;
    }
    let active = true;
    void fetchRouteDirections(pickupCoord, dropCoord)
      .then((res) => {
        if (!active) return;
        if (res.polyline && res.polyline.length > 1) {
          setFallbackRouteCoords(res.polyline);
        }
      })
      .catch(() => {
        // Keep map rendered with markers even if polyline fetch fails.
      });
    return () => {
      active = false;
    };
  }, [dropCoord, pickupCoord, routeMetrics?.polyline]);

  useEffect(() => {
    let active = true;
    void syncTripFromBackend(tripId);
    const poll = setInterval(() => {
      if (active && !autoNavigatedRef.current) {
        void syncTripFromBackend(tripId);
      }
    }, 2500);
    return () => {
      active = false;
      clearInterval(poll);
    };
  }, [syncTripFromBackend, tripId]);

  useEffect(() => {
    if (autoNavigatedRef.current) return;
    if (
      activeTrip?.backendStatus === 'completed' ||
      activeTrip?.status === 'completed'
    ) {
      autoNavigatedRef.current = true;
      navigation.replace('RideCompleted', {
        tripId,
        vehicleId,
        fareInr: activeTrip.fareInr ?? fareInr,
        pickupAddress,
        dropAddress,
        paymentLabel,
        routeDistanceKm: activeTrip.distanceKm ?? routeDistanceKm,
        passCoverage,
      });
      return;
    }
    if (
      activeTrip?.backendStatus === 'cancelled' ||
      activeTrip?.status === 'cancelled'
    ) {
      autoNavigatedRef.current = true;
      showMobileToast({
        title: 'Ride Cancelled',
        message: 'This ride was cancelled.',
        tone: 'danger',
      });
      navigation.reset({
        index: 0,
        routes: [{ name: 'MainTabs', params: { screen: 'HomeTab' } }],
      });
    }
  }, [
    activeTrip?.backendStatus,
    activeTrip?.distanceKm,
    activeTrip?.fareInr,
    activeTrip?.status,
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

  const driverMarker = activeTrip?.driverLocation
    ? {
        latitude: activeTrip.driverLocation.latitude,
        longitude: activeTrip.driverLocation.longitude,
        title: activeTrip.driverName || 'Captain',
        variant: 'pickup' as const,
      }
    : null;
  const mapCenter = driverMarker
    ? { latitude: driverMarker.latitude, longitude: driverMarker.longitude }
    : pickupCoord;
  const statusTitle =
    activeTrip?.backendStatus === 'arrived'
      ? 'Captain arrived at pickup'
      : activeTrip?.backendStatus === 'accepted'
        ? 'Captain is arriving'
        : 'Heading to drop location';
  const statusSubtitle =
    activeTrip?.driverLocation
      ? 'Live GPS connected'
      : routeMetrics?.durationMinutes
        ? `Estimated trip ~${routeMetrics.durationMinutes} mins`
        : 'Tracking live ride status';

  return (
    <ScreenContainer scrollable backgroundColor={COLORS.canvasLight} edges={['bottom']}>
      <View style={[styles.mapBackdrop, { height: mapHeight }]}>
        <GoogleMapView
          center={mapCenter}
          zoom={14}
          pickupMarker={pickupCoord}
          dropMarker={dropCoord}
          selectedMarker={driverMarker}
          routeCoordinates={routeCoordinates}
          interactive
          showControls={false}
          style={styles.fullSizeMap}
        />
        <SafeAreaView
          style={styles.topHeaderOverlay}
          edges={['top']}
          pointerEvents="box-none"
        >
          <View style={styles.topHeader}>
            <Pressable
              onPress={() => navigation.goBack()}
              style={styles.headerRoundBtn}
            >
              <Ionicons name="chevron-down" size={20} color={COLORS.textInk} />
            </Pressable>

            <Pressable
              onPress={() => navigation.navigate('SafetyCenter')}
              style={styles.sosBtn}
            >
              <Ionicons name="shield-checkmark" size={15} color={COLORS.dangerRed} />
              <Text style={styles.sosText}>Safety</Text>
            </Pressable>
          </View>
        </SafeAreaView>
      </View>

      <View style={styles.content}>
        {/* Arrival Status Card */}
        <SectionCard style={styles.arrivalCard}>
          <View style={styles.arrivalIcon}>
            <Ionicons name="navigate" size={20} color={COLORS.brandDarkGoldText} />
          </View>
          <View style={styles.arrivalTextWrap}>
            <Text style={styles.arrivalTitle}>{statusTitle}</Text>
            <Text style={styles.arrivalSub}>{statusSubtitle}</Text>
          </View>
        </SectionCard>

        {/* Drop To Section */}
        <View style={styles.dropSection}>
          <Text style={styles.dropLabel}>DROP TO</Text>
          <View style={styles.dropRow}>
            <Text style={styles.dropValue} numberOfLines={2}>
              {dropAddress}
            </Text>
            <Pressable
              onPress={() =>
                navigation.navigate('LocationSearch', {
                  focusField: 'drop',
                  pickupAddress,
                  dropAddress,
                })
              }
              style={styles.changeDropBtn}
            >
              <Text style={styles.changeDropText}>Change</Text>
            </Pressable>
          </View>
        </View>

        {/* Issue Chips */}
        <SectionCard style={styles.issueCard}>
          <Text style={styles.issueTitle}>Any issues with your ride?</Text>
          <View style={styles.chipsWrap}>
            {LIVE_RIDE_ISSUE_CHIPS.map((issue) => (
              <SelectableChip
                key={issue}
                label={issue}
                selected={selectedIssue === issue}
                onPress={() => {
                  setSelectedIssue(issue);
                  if (issue === 'Other') {
                    navigation.navigate('ReportIssue', {
                      tripId,
                      vehicleId,
                    });
                  }
                }}
              />
            ))}
          </View>
        </SectionCard>

        {/* Driver Info */}
        <SectionCard style={styles.driverCard}>
          <View style={styles.driverInfoCol}>
            <Text style={styles.driverName}>
              {activeTrip?.driverName || 'Assigned Captain'}
            </Text>
            <View style={styles.driverChips}>
              <View style={styles.plateTag}>
                <Text style={styles.plateText}>
                  {activeTrip?.vehiclePlate || 'Plate Pending'}
                </Text>
              </View>
              <View style={styles.ratingBadge}>
                <Text style={styles.ratingText}>
                  {`${(activeTrip?.driverRating ?? 4.9).toFixed(1)} ★`}
                </Text>
              </View>
            </View>
            <Text style={styles.vehicleSub}>
              {activeTrip?.vehicleModel || vehicle?.name || 'Ride'}
            </Text>
          </View>
          <View style={styles.driverAvatar}>
            <Ionicons name="person" size={28} color={COLORS.textSecondary} />
          </View>
        </SectionCard>

        {/* Distance Pass Coverage Summary (only when ride is pass-covered) */}
        {passCoverage?.coveredByDistancePass ? (
          <SectionCard variant="cream" style={styles.passSummaryCard}>
            <View style={styles.passHeaderRow}>
              <Text style={styles.passSummaryTitle}>{passCoverage.passName}</Text>
              <StatusBadge label="PASS COVERED" variant="passExclusive" />
            </View>
            <Text style={styles.passCovered}>
              {passCoverage.coverageStatus === 'partially_covered'
                ? 'Partially Covered by Distance Pass'
                : 'Covered by Distance Pass'}
            </Text>
            <Text style={styles.passNote}>
              Eligible ride distance will be deducted automatically upon ride completion.
            </Text>
            <View style={styles.progressTrack}>
              <View style={styles.progressFill} />
            </View>
          </SectionCard>
        ) : null}

        <PrimaryButton
          label="Share Live Ride"
          onPress={() => navigation.navigate('ShareRideDetails', { tripId })}
        />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  mapBackdrop: {
    height: 220,
    backgroundColor: '#E5E3DF',
    position: 'relative',
  },
  fullSizeMap: {
    width: '100%',
    height: '100%',
  },
  topHeaderOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.sm,
  },
  headerRoundBtn: {
    width: 40,
    height: 40,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sosBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.white,
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  sosText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13,
    color: COLORS.dangerRed,
  },
  content: {
    paddingHorizontal: SPACING.xl,
    marginTop: -24,
    paddingBottom: SPACING.xxxl,
    gap: SPACING.lg,
  },
  arrivalCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  arrivalIcon: {
    width: 40,
    height: 40,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.creamTag,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrivalTextWrap: {
    flex: 1,
  },
  arrivalTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 16,
    color: COLORS.textPrimary,
  },
  arrivalSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13,
    color: COLORS.textMuted,
  },
  dropSection: {
    gap: 4,
  },
  dropLabel: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 11,
    letterSpacing: 0.6,
    color: COLORS.textMuted,
  },
  dropRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  dropValue: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 17,
    lineHeight: 23,
    color: COLORS.textPrimary,
  },
  changeDropBtn: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.md,
    paddingVertical: 6,
  },
  changeDropText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 12,
    color: COLORS.textPrimary,
  },
  issueCard: {
    gap: SPACING.md,
  },
  issueTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  driverCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  driverInfoCol: {
    flex: 1,
    gap: 6,
  },
  driverName: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 17,
    color: COLORS.textPrimary,
  },
  driverChips: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  plateTag: {
    backgroundColor: COLORS.surfaceChip,
    borderRadius: RADII.xs,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  plateText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12,
    color: COLORS.textPrimary,
  },
  ratingBadge: {
    backgroundColor: COLORS.creamTag,
    borderRadius: RADII.xs,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  ratingText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12,
    color: COLORS.brandGoldText,
  },
  vehicleSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13,
    color: COLORS.textMuted,
  },
  driverAvatar: {
    width: 58,
    height: 58,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surfaceChip,
    alignItems: 'center',
    justifyContent: 'center',
  },
  passSummaryCard: {
    gap: 6,
  },
  passHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  passSummaryTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
  passCovered: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 17,
    color: COLORS.successGreen,
  },
  passNote: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  progressTrack: {
    height: 6,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.borderLight,
    marginTop: 6,
    overflow: 'hidden',
  },
  progressFill: {
    width: '35%',
    height: '100%',
    backgroundColor: COLORS.brandYellow,
    borderRadius: RADII.pill,
  },
});
