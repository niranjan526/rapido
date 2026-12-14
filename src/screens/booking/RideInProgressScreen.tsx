import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import {
  ImageBackground,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  PrimaryButton,
  ScreenContainer,
  SectionCard,
  SelectableChip,
  StatusBadge,
} from '@/components';
import { LIVE_RIDE_ISSUE_CHIPS, VEHICLE_CATALOG } from '@/constants/rideCatalog';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'RideInProgress'>;

const MAP_BG = require('../../../assets/images/dashboard-map.png');

/**
 * Live ride / reaching drop screen matching Figma `reaching drop location` (`1469:541`).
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
  const [selectedIssue, setSelectedIssue] = useState<string | null>(null);

  const vehicle = VEHICLE_CATALOG.find((v) => v.id === vehicleId);
  const mapHeight = isTightHeight ? 120 : isShortScreen ? 136 : 155;

  return (
    <ScreenContainer scrollable backgroundColor={COLORS.canvasLight} edges={['bottom']}>
      <ImageBackground
        source={MAP_BG}
        style={[styles.mapBackdrop, { height: mapHeight }]}
        imageStyle={styles.fullSizeImage}
        resizeMode="cover"
      >
        <SafeAreaView style={styles.topHeader} edges={['top']}>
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
        </SafeAreaView>
      </ImageBackground>

      <View style={styles.content}>
        {/* Arrival Status Card */}
        <SectionCard style={styles.arrivalCard}>
          <View style={styles.arrivalIcon}>
            <Ionicons name="navigate" size={20} color={COLORS.brandDarkGoldText} />
          </View>
          <View style={styles.arrivalTextWrap}>
            <Text style={styles.arrivalTitle}>Reaching drop location</Text>
            <Text style={styles.arrivalSub}>Arriving in ~4 mins</Text>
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
            <Text style={styles.driverName}>Rajesh Kumar</Text>
            <View style={styles.driverChips}>
              <View style={styles.plateTag}>
                <Text style={styles.plateText}>AP 30 UR 4829</Text>
              </View>
              <View style={styles.ratingBadge}>
                <Text style={styles.ratingText}>4.9 ★</Text>
              </View>
            </View>
            <Text style={styles.vehicleSub}>{vehicle?.name ?? 'Auto'}</Text>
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
          label="Complete Ride (Preview)"
          onPress={() =>
            navigation.replace('RideCompleted', {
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
        />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  mapBackdrop: {
    height: 155,
    backgroundColor: '#E5E3DF',
  },
  fullSizeImage: {
    width: '100%',
    height: '100%',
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
