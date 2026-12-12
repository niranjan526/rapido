import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { FigmaIcon, ScreenContainer } from '@/components';
import type { FigmaIconName } from '@/constants/figmaIcons';
import { PASS_BENEFITS_USED_LOG, PASS_PLANS_CATALOG } from '@/constants/appCatalog';
import { COLORS, FONT_FAMILIES, SPACING } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import type { RootStackParamList, VehicleId } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'PassBenefitsUsed'>;

const FIGMA_BENEFIT_ITEMS: {
  title: string;
  subtitle: string;
  iconName: FigmaIconName;
  width: number;
  height: number;
}[] = [
  {
    title: 'Unlimited Rides',
    subtitle: 'Take as many rides as you need.',
    iconName: 'ben-infinity',
    width: 34,
    height: 28,
  },
  {
    title: 'Cost Savings',
    subtitle: 'Save money compared to daily tickets.',
    iconName: 'ben-piggy',
    width: 32,
    height: 34,
  },
  {
    title: 'Quick Ride Access',
    subtitle: 'Skip the queue, scan and go.',
    iconName: 'ben-flash',
    width: 28,
    height: 36,
  },
  {
    title: 'Eligible Vehicles',
    subtitle: 'Valid on all standard bikes and autos.',
    iconName: 'ben-bike',
    width: 34,
    height: 36,
  },
];

/**
 * Pass Benefits Used breakdown pixel-aligned with Figma `benefits used` (`1463:7`).
 */
export function PassBenefitsUsedScreen({ navigation }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const { activePasses } = useAppState();
  const pass = activePasses[0];

  const totalSaved =
    pass?.savingsInr ??
    PASS_BENEFITS_USED_LOG.reduce((sum, item) => sum + item.savedInr, 0);
  const usedRides = pass ? Math.max(0, pass.totalRides - pass.ridesRemaining) : 18;
  const fallbackPlan =
    PASS_PLANS_CATALOG.find((p) => p.tier === (pass?.tier ?? 'monthly')) ??
    PASS_PLANS_CATALOG[0];
  const resolvedVehicleId: VehicleId =
    pass?.vehicleId ?? fallbackPlan.vehicleId ?? 'bike';
  const tierLabel = pass
    ? `${pass.tier.charAt(0).toUpperCase() + pass.tier.slice(1)} Pass`
    : 'Monthly Pass';

  return (
    <ScreenContainer scrollable backgroundColor="#F9F9F9" edges={['top', 'bottom']}>
      {/* Two-line header matching Figma 1463:7 */}
      <View style={[styles.headerBar, { paddingHorizontal: horizontalPadding }]}>
        <Pressable
          onPress={() => navigation.goBack()}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
        >
          <Ionicons name="arrow-back" size={20} color="#755B00" />
        </Pressable>
        <View style={styles.headerTitles}>
          <Text style={styles.headerTitle}>Benefits Used</Text>
          <Text style={styles.headerSub}>{tierLabel}</Text>
        </View>
      </View>

      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        {/* Yellow Hero Card matching Figma 1463:7 */}
        <View style={styles.heroCard}>
          <Ionicons
            name="infinite"
            size={84}
            color="rgba(117, 91, 0, 0.16)"
            style={styles.heroWatermark}
          />
          <View style={styles.heroTopRow}>
            <View style={styles.heroTitleRow}>
              <FigmaIcon name="ben-hero-inf" width={36} height={17} />
              <Text style={styles.heroTitle}>UNLIMITED RIDES</Text>
            </View>
            <View style={styles.activePill}>
              <Text style={styles.activePillText}>Active</Text>
            </View>
          </View>

          <Text style={styles.heroSubtitle}>
            Ride throughout your pass validity without limits.
          </Text>
        </View>

        {/* 3-Column Stat Row matching Figma 1463:7 (gold numbers top, caps label bottom) */}
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statValueGold}>{usedRides}</Text>
            <Text style={styles.statLabel}>RIDES TAKEN</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValueGold}>{`₹${totalSaved}`}</Text>
            <Text style={styles.statLabel}>AMOUNT SAVED</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValueDate} numberOfLines={2}>
              {pass?.validUntilIso ?? '31 Aug'}
            </Text>
            <Text style={styles.statLabel}>VALIDITY</Text>
          </View>
        </View>

        {/* INCLUDED BENEFITS Section matching Figma 1463:7 */}
        <View style={styles.sectionBlock}>
          <Text style={styles.sectionCapLabel}>INCLUDED BENEFITS</Text>
          <View style={styles.benefitsList}>
            {FIGMA_BENEFIT_ITEMS.map((item) => (
              <View key={item.title} style={styles.benefitCard}>
                <View style={styles.benefitIconBox}>
                  <FigmaIcon name={item.iconName} width={item.width} height={item.height} />
                </View>
                <View style={styles.benefitBody}>
                  <Text style={styles.benefitTitle}>{item.title}</Text>
                  <Text style={styles.benefitMeta}>{item.subtitle}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>

        {/* PASS INFORMATION 2x2 Card matching Figma 1463:7 */}
        <View style={styles.infoGridCard}>
          <Text style={styles.sectionCapLabel}>PASS INFORMATION</Text>

          <View style={styles.gridRow}>
            <View style={styles.gridCell}>
              <Text style={styles.gridLabel}>Status</Text>
              <Text style={styles.gridValGold}>Active</Text>
            </View>
            <View style={styles.gridCell}>
              <Text style={styles.gridLabel}>Payment</Text>
              <Text style={styles.gridVal}>Paid</Text>
            </View>
          </View>

          <View style={styles.gridRow}>
            <View style={styles.gridCell}>
              <Text style={styles.gridLabel}>Validity</Text>
              <Text style={styles.gridVal} numberOfLines={1}>
                {pass?.validUntilIso ?? '01 Aug – 31 Aug'}
              </Text>
            </View>
            <View style={styles.gridCell}>
              <Text style={styles.gridLabel}>Plan</Text>
              <Text style={styles.gridVal}>{tierLabel}</Text>
            </View>
          </View>
        </View>

        {/* Bottom Outlined CTA matching Figma 1463:7 */}
        <Pressable
          onPress={() =>
            navigation.navigate('PassDetails', {
              tier: pass?.tier ?? fallbackPlan.tier,
              vehicleId: resolvedVehicleId,
              planId: fallbackPlan.id,
            })
          }
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.outlinedDetailsBtn,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.outlinedDetailsText}>View Pass Details</Text>
          <Ionicons name="chevron-forward" size={16} color="#1A1C1C" />
        </Pressable>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    backgroundColor: '#F9F9F9',
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.78,
  },
  headerTitles: {
    flex: 1,
  },
  headerTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 22,
    lineHeight: 26,
    color: '#1A1C1C',
  },
  headerSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12.5,
    color: '#5F5E5E',
  },
  content: {
    flex: 1,
    paddingTop: 6,
    paddingBottom: SPACING.xxl,
    gap: 16,
  },
  heroCard: {
    backgroundColor: COLORS.brandYellow,
    borderRadius: 18,
    padding: 18,
    minHeight: 128,
    gap: 10,
    overflow: 'hidden',
  },
  heroWatermark: {
    position: 'absolute',
    right: -10,
    bottom: -22,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  heroTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  heroTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 17,
    color: '#5F4700',
  },
  activePill: {
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    borderRadius: 9999,
    paddingHorizontal: 11,
    paddingVertical: 3,
  },
  activePillText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 11,
    color: '#1A1C1C',
  },
  heroSubtitle: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    lineHeight: 20,
    color: '#4E3C00',
    paddingRight: 28,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#EDEDED',
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  statValueGold: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 20,
    color: '#755B00',
  },
  statValueDate: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13.5,
    lineHeight: 18,
    color: '#1A1C1C',
    textAlign: 'center',
  },
  statLabel: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 10,
    letterSpacing: 0.4,
    color: '#5F5E5E',
    textAlign: 'center',
  },
  sectionBlock: {
    gap: 10,
  },
  sectionCapLabel: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 11.5,
    letterSpacing: 0.7,
    color: '#4E4633',
  },
  benefitsList: {
    gap: 10,
  },
  benefitCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#EDEDED',
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  benefitIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#FFFDF5',
    borderWidth: 1,
    borderColor: '#F3EBDD',
    alignItems: 'center',
    justifyContent: 'center',
  },
  benefitBody: {
    flex: 1,
    gap: 2,
  },
  benefitTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 14.5,
    color: '#1A1C1C',
  },
  benefitMeta: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12.5,
    color: '#5F5E5E',
  },
  infoGridCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#EDEDED',
    padding: 16,
    gap: 12,
  },
  gridRow: {
    flexDirection: 'row',
    gap: 12,
  },
  gridCell: {
    flex: 1,
    gap: 2,
  },
  gridLabel: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    color: '#5F5E5E',
  },
  gridVal: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 14,
    color: '#1A1C1C',
  },
  gridValGold: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 14,
    color: '#755B00',
  },
  outlinedDetailsBtn: {
    height: 48,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#807661',
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  outlinedDetailsText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 15,
    color: '#1A1C1C',
  },
});
