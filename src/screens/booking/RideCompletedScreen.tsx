import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useState } from 'react';
import { ImageBackground, Pressable, StyleSheet, Text, View } from 'react-native';

import {
  AppHeader,
  PrimaryButton,
  ScreenContainer,
  SectionCard,
} from '@/components';
import { VEHICLE_CATALOG } from '@/constants/rideCatalog';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'RideCompleted'>;

const MAP_BG = require('../../../assets/images/vehicle-map.png');

/**
 * Ride completed summary screen matching Figma `Ride completed` (`564:6`).
 */
export function RideCompletedScreen({ navigation, route }: Props) {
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
  const { trips, activeDistancePass, completeBookedRide, rateBookedRide } =
    useAppState();
  const [rating, setRating] = useState(5);
  const [completionMessage, setCompletionMessage] = useState<string | null>(null);

  const vehicle = VEHICLE_CATALOG.find((v) => v.id === vehicleId);
  const tripRecord = trips.find((item) => item.id === tripId);
  const resolvedCoverage = tripRecord?.passCoverage ?? passCoverage;
  const displayFareInr =
    typeof tripRecord?.fareInr === 'number' && tripRecord.fareInr >= 0
      ? tripRecord.fareInr
      : fareInr;

  useEffect(() => {
    let active = true;
    void completeBookedRide({
      tripId,
      actualDistanceKm: routeDistanceKm,
    }).then((result) => {
      if (!active) return;
      if (result.error) {
        setCompletionMessage(result.error);
      } else if (result.deductedDistanceKm > 0) {
        setCompletionMessage(
          `${result.deductedDistanceKm} KM deducted from your Distance Pass.`
        );
      }
    });
    return () => {
      active = false;
    };
  }, [completeBookedRide, routeDistanceKm, tripId]);

  const finishRide = () => {
    if (rating >= 1 && rating <= 5) {
      void rateBookedRide(tripId, rating);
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
        title="Ride Completed"
        onBackPress={finishRide}
      />

      <View style={styles.content}>
        <SectionCard variant="cream" style={styles.headerCard}>
          <View style={styles.headerTopRow}>
            <View style={styles.checkCircle}>
              <Ionicons
                name="checkmark-circle"
                size={26}
                color={COLORS.successGreen}
              />
            </View>
            <View style={styles.headerTexts}>
              <Text style={styles.completeTitle}>Ride Completed</Text>
              <Text style={styles.completeSub}>Thanks for riding with us</Text>
            </View>
          </View>
          <View style={styles.cardDivider} />
          <Text style={styles.routeSentence}>
            {`Your ride from ${pickupAddress} to ${dropAddress} has been completed.`}
          </Text>
        </SectionCard>

        {/* Bento Trip Details Card */}
        <SectionCard style={styles.routeCard}>
          <Text style={styles.bentoLabel}>ROUTE DETAILS</Text>
          <View style={styles.timelineWrap}>
            <View style={styles.timelineLine} />
            <View style={styles.stopBlock}>
              <View style={styles.pickupDot} />
              <View style={styles.stopTextWrap}>
                <Text style={styles.stopCaption}>Pickup</Text>
                <Text style={styles.stopAddress}>{pickupAddress}</Text>
              </View>
            </View>
            <View style={styles.stopBlock}>
              <View style={styles.dropDot} />
              <View style={styles.stopTextWrap}>
                <Text style={styles.stopCaption}>Destination</Text>
                <Text style={styles.stopAddress}>{dropAddress}</Text>
              </View>
            </View>
          </View>
        </SectionCard>

        <View style={styles.metricsRow}>
          <SectionCard style={styles.metricTile}>
            <Text style={styles.metricLabel}>Total Fare</Text>
            <Text style={styles.metricValue}>{`₹${displayFareInr}`}</Text>
          </SectionCard>
          <SectionCard style={styles.metricTile}>
            <Ionicons
              name="wallet-outline"
              size={20}
              color={COLORS.brandGoldText}
            />
            <Text style={styles.metricSubTitle}>{paymentLabel}</Text>
            <Text style={styles.metricLabel}>{vehicle?.name ?? 'Ride'}</Text>
          </SectionCard>
        </View>

        {resolvedCoverage?.coveredByDistancePass ? (
          <SectionCard variant="cream" style={styles.passSummaryBox}>
            <Text style={styles.passSummaryHeading}>
              {resolvedCoverage.coverageStatus === 'partially_covered'
                ? 'Partially Covered by Distance Pass'
                : 'Covered by Distance Pass'}
            </Text>
            <Text style={styles.passSummaryDetail}>
              {`${resolvedCoverage.passName} • Deducted: ${resolvedCoverage.deductedDistanceKm} KM${
                activeDistancePass
                  ? ` • Remaining: ${activeDistancePass.remainingKm} KM`
                  : ''
              }`}
            </Text>
            {completionMessage ? (
              <Text style={styles.passNoticeText}>{completionMessage}</Text>
            ) : null}
          </SectionCard>
        ) : completionMessage ? (
          <SectionCard style={styles.passSummaryBox}>
            <Text style={styles.passNoticeText}>{completionMessage}</Text>
          </SectionCard>
        ) : null}

        {/* Map Snapshot Visual */}
        <View style={styles.mapPreviewCard}>
          <ImageBackground
            source={MAP_BG}
            style={styles.mapPreviewBg}
            imageStyle={styles.fullSizeImage}
            resizeMode="cover"
          >
            <View style={styles.mapChip}>
              <Ionicons name="navigate" size={12} color={COLORS.textInk} />
              <Text style={styles.mapChipText}>Route</Text>
            </View>
          </ImageBackground>
        </View>

        {/* Rating Prompt */}
        <SectionCard style={styles.ratingCard}>
          <Text style={styles.ratingTitle}>Rate your captain</Text>
          <View style={styles.starsRow}>
            {[1, 2, 3, 4, 5].map((star) => (
              <Pressable key={star} onPress={() => setRating(star)} hitSlop={6}>
                <Ionicons
                  name={star <= rating ? 'star' : 'star-outline'}
                  size={30}
                  color={COLORS.brandYellow}
                />
              </Pressable>
            ))}
          </View>
        </SectionCard>
      </View>

      <View style={styles.footer}>
        <PrimaryButton label="Done" onPress={finishRide} />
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
  headerCard: {
    gap: SPACING.md,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  checkCircle: {
    width: 48,
    height: 48,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTexts: {
    flex: 1,
  },
  completeTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 18,
    color: COLORS.textPrimary,
  },
  completeSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  cardDivider: {
    height: 1,
    backgroundColor: COLORS.borderYellowSoft,
  },
  routeSentence: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    lineHeight: 21,
    color: COLORS.textPrimary,
  },
  routeCard: {
    gap: SPACING.md,
  },
  passSummaryBox: {
    gap: 4,
  },
  passSummaryHeading: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 13.5,
    color: '#166534',
  },
  passSummaryDetail: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 12.5,
    color: COLORS.textPrimary,
  },
  passNoticeText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    color: COLORS.textSecondary,
    lineHeight: 16,
  },
  bentoLabel: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 12,
    letterSpacing: 0.6,
    color: COLORS.textMuted,
  },
  timelineWrap: {
    position: 'relative',
    gap: SPACING.lg,
  },
  timelineLine: {
    position: 'absolute',
    left: 4,
    top: 10,
    bottom: 10,
    width: 2,
    backgroundColor: COLORS.routeLine,
  },
  stopBlock: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.md,
  },
  pickupDot: {
    width: 10,
    height: 10,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.brandYellow,
    marginTop: 5,
  },
  dropDot: {
    width: 10,
    height: 10,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.textInk,
    marginTop: 5,
  },
  stopTextWrap: {
    flex: 1,
  },
  stopCaption: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: COLORS.textMuted,
  },
  stopAddress: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  metricsRow: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  metricTile: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  metricLabel: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: COLORS.textMuted,
  },
  metricValue: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 26,
    color: COLORS.textPrimary,
  },
  metricSubTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  mapPreviewCard: {
    height: 130,
    borderRadius: RADII.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  mapPreviewBg: {
    flex: 1,
    width: '100%',
    height: '100%',
    justifyContent: 'flex-end',
    alignItems: 'flex-end',
    padding: SPACING.md,
  },
  fullSizeImage: {
    width: '100%',
    height: '100%',
  },
  mapChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.white,
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.md,
    paddingVertical: 4,
  },
  mapChipText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 11,
    color: COLORS.textInk,
  },
  ratingCard: {
    alignItems: 'center',
    gap: SPACING.sm,
  },
  ratingTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
  starsRow: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  footer: {
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.lg,
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
  },
});
