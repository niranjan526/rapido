import { Ionicons } from '@expo/vector-icons';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { FigmaIcon, ScreenContainer } from '@/components';
import { COLORS, FONT_FAMILIES, SPACING } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import type { MainTabParamList, RootStackParamList } from '@/types';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'PassesTab'>,
  NativeStackScreenProps<RootStackParamList>
>;

type PassTypeChoice = 'route' | 'distance';
type RidePrefChoice = 'self' | 'shared';

/**
 * Passes tab root matching Figma Prototype `Create Your Pass` (`1994-8`).
 */
export function PassesScreen({ navigation }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const { activePasses } = useAppState();
  const activePass = activePasses[0];

  const [passType, setPassType] = useState<PassTypeChoice>('route');
  const [ridePref, setRidePref] = useState<RidePrefChoice>('self');

  return (
    <ScreenContainer scrollable backgroundColor="#FFFFFF" edges={['top']}>
      {/* Top Bar matching Figma 1994-8 */}
      <View style={[styles.topBar, { paddingHorizontal: horizontalPadding }]}>
        <Pressable
          onPress={() => navigation.navigate('HomeTab')}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Back to home"
          style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
        >
          <Ionicons name="arrow-back" size={20} color="#1A1C1C" />
        </Pressable>

        <Text style={styles.brandHeader}>Ultra Rapido</Text>

        <Pressable
          onPress={() => navigation.navigate('Notifications')}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Notifications"
          style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
        >
          <FigmaIcon name="prof-bell" width={18} height={22} color="#1A1C1C" />
          <View style={styles.notifDot} />
        </Pressable>
      </View>

      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        <View style={styles.titleBlock}>
          <Text style={styles.screenHeading}>Create Your Pass</Text>
          <Text style={styles.screenSubheading}>
            Choose your pass type and ride preference
          </Text>
        </View>

        {/* 1. Select Pass Type */}
        <View style={styles.sectionBlock}>
          <Text style={styles.sectionLabel}>1. Select Pass Type</Text>
          <View style={styles.cardsRow}>
            <Pressable
              onPress={() => setPassType('route')}
              accessibilityRole="radio"
              accessibilityState={{ selected: passType === 'route' }}
              style={({ pressed }) => [
                styles.choiceCard,
                passType === 'route'
                  ? styles.choiceCardYellowActive
                  : styles.choiceCardIdle,
                pressed && styles.pressed,
              ]}
            >
              <View
                style={[
                  styles.checkBadge,
                  passType === 'route'
                    ? styles.checkBadgeYellow
                    : styles.checkBadgeIdle,
                ]}
              >
                {passType === 'route' ? (
                  <Ionicons name="checkmark" size={12} color="#1A1C1C" />
                ) : null}
              </View>

              <View style={[styles.illusBox, styles.illusCream]}>
                <Image
                  source={require('../../../assets/images/pass-route.png')}
                  style={styles.illusImg}
                  resizeMode="cover"
                />
              </View>

              <Text style={styles.choiceTitle}>Route Pass</Text>
              <Text style={styles.choiceDesc}>
                Perfect for regular travel between two locations
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setPassType('distance')}
              accessibilityRole="radio"
              accessibilityState={{ selected: passType === 'distance' }}
              style={({ pressed }) => [
                styles.choiceCard,
                passType === 'distance'
                  ? styles.choiceCardYellowActive
                  : styles.choiceCardIdle,
                pressed && styles.pressed,
              ]}
            >
              <View
                style={[
                  styles.checkBadge,
                  passType === 'distance'
                    ? styles.checkBadgeYellow
                    : styles.checkBadgeIdle,
                ]}
              >
                {passType === 'distance' ? (
                  <Ionicons name="checkmark" size={12} color="#1A1C1C" />
                ) : null}
              </View>

              <View style={[styles.illusBox, styles.illusSlate]}>
                <Image
                  source={require('../../../assets/images/pass-distance.png')}
                  style={styles.illusImg}
                  resizeMode="cover"
                />
              </View>

              <Text style={styles.choiceTitle}>Distance Pass</Text>
              <Text style={styles.choiceDesc}>
                Choose a distance and ride anywhere
              </Text>
            </Pressable>
          </View>
        </View>

        {/* 2. Select Ride Preference */}
        <View style={styles.sectionBlock}>
          <Text style={styles.sectionLabel}>2. Select Ride Preference</Text>
          <View style={styles.cardsRow}>
            <Pressable
              onPress={() => setRidePref('self')}
              accessibilityRole="radio"
              accessibilityState={{ selected: ridePref === 'self' }}
              style={({ pressed }) => [
                styles.choiceCard,
                ridePref === 'self'
                  ? styles.choiceCardGreenActive
                  : styles.choiceCardIdle,
                pressed && styles.pressed,
              ]}
            >
              <View
                style={[
                  styles.checkBadge,
                  ridePref === 'self'
                    ? styles.checkBadgeGreen
                    : styles.checkBadgeIdle,
                ]}
              >
                {ridePref === 'self' ? (
                  <Ionicons name="checkmark" size={12} color="#FFFFFF" />
                ) : null}
              </View>

              <View style={[styles.illusBox, styles.illusMint]}>
                <Image
                  source={require('../../../assets/images/pass-self-ride.png')}
                  style={styles.illusImg}
                  resizeMode="cover"
                />
              </View>

              <Text style={styles.choiceTitle}>Self Ride</Text>
              <Text style={styles.choiceDesc}>
                Ride on your own, direct and comfortable
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setRidePref('shared')}
              accessibilityRole="radio"
              accessibilityState={{ selected: ridePref === 'shared' }}
              style={({ pressed }) => [
                styles.choiceCard,
                ridePref === 'shared'
                  ? styles.choiceCardGreenActive
                  : styles.choiceCardIdle,
                pressed && styles.pressed,
              ]}
            >
              <View
                style={[
                  styles.checkBadge,
                  ridePref === 'shared'
                    ? styles.checkBadgeGreen
                    : styles.checkBadgeIdle,
                ]}
              >
                {ridePref === 'shared' ? (
                  <Ionicons name="checkmark" size={12} color="#FFFFFF" />
                ) : null}
              </View>

              <View style={[styles.illusBox, styles.illusCream]}>
                <Image
                  source={require('../../../assets/images/pass-shared-ride.png')}
                  style={styles.illusImg}
                  resizeMode="cover"
                />
              </View>

              <Text style={styles.choiceTitle}>Shared Ride</Text>
              <Text style={styles.choiceDesc}>
                Share your ride and save more
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Promo Card matching Figma 1994-8 */}
        <View style={styles.promoBox}>
          <View style={styles.percentSquare}>
            <Text style={styles.percentText}>%</Text>
          </View>
          <View style={styles.promoBody}>
            <Text style={styles.promoTitle}>Save More with Passes</Text>
            <Text style={styles.promoSub}>
              Enjoy exclusive benefits and hassle-free travel.
            </Text>
          </View>
          <Image
            source={require('../../../assets/images/pass-gift-reward.png')}
            style={styles.promoGiftImg}
            resizeMode="contain"
          />
        </View>

        {/* Continue Button matching Figma */}
        <Pressable
          onPress={() =>
            navigation.navigate('PassConfig', {
              tier: 'daily',
              vehicleId: 'bike',
              passType,
              ridePref,
            })
          }
          accessibilityRole="button"
          style={({ pressed }) => [styles.continueBtn, pressed && styles.pressed]}
        >
          <Text style={styles.continueText}>Continue</Text>
          <Ionicons name="arrow-forward" size={18} color="#1A1C1C" />
        </Pressable>

        {activePass ? (
          <View style={styles.activeQuickCard}>
            <View style={styles.activeQuickHeader}>
              <Text style={styles.activeQuickLabel}>ACTIVE PASS</Text>
              <Text style={styles.activeQuickSaved}>
                {`₹${activePass.savingsInr} saved`}
              </Text>
            </View>
            <View style={styles.quickLinksRow}>
              <Pressable
                onPress={() => navigation.navigate('PassUsage')}
                style={({ pressed }) => [
                  styles.quickLinkBtn,
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons name="analytics-outline" size={15} color="#755B00" />
                <Text style={styles.quickLinkText}>Pass Usage</Text>
              </Pressable>
              <View style={styles.quickDivider} />
              <Pressable
                onPress={() => navigation.navigate('PassBenefitsUsed')}
                style={({ pressed }) => [
                  styles.quickLinkBtn,
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons name="ribbon-outline" size={15} color="#755B00" />
                <Text style={styles.quickLinkText}>Benefits Used</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandHeader: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 17,
    color: '#1A1C1C',
  },
  notifDot: {
    position: 'absolute',
    top: 7,
    right: 8,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.brandYellow,
  },
  pressed: {
    opacity: 0.82,
  },
  content: {
    paddingTop: 6,
    paddingBottom: SPACING.lg,
    gap: 12,
  },
  titleBlock: {
    gap: 2,
  },
  screenHeading: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 22,
    lineHeight: 28,
    color: '#1A1C1C',
  },
  screenSubheading: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13,
    color: '#5F5E5E',
  },
  sectionBlock: {
    gap: 8,
  },
  sectionLabel: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13.5,
    color: '#1A1C1C',
  },
  cardsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  choiceCard: {
    flex: 1,
    borderRadius: 14,
    padding: 10,
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
  },
  choiceCardYellowActive: {
    borderWidth: 1.5,
    borderColor: COLORS.brandYellow,
    backgroundColor: '#FFFDF5',
  },
  choiceCardGreenActive: {
    borderWidth: 1.5,
    borderColor: '#16A34A',
    backgroundColor: '#F4FDF7',
  },
  choiceCardIdle: {
    borderWidth: 1,
    borderColor: '#E5E5E5',
  },
  checkBadge: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkBadgeYellow: {
    backgroundColor: COLORS.brandYellow,
  },
  checkBadgeGreen: {
    backgroundColor: '#16A34A',
  },
  checkBadgeIdle: {
    borderWidth: 1.5,
    borderColor: '#D1D5DB',
    backgroundColor: '#FFFFFF',
  },
  illusBox: {
    width: 74,
    height: 74,
    borderRadius: 12,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  illusImg: {
    width: '100%',
    height: '100%',
  },
  promoGiftImg: {
    width: 36,
    height: 36,
  },
  illusCream: {
    backgroundColor: '#F7EFE2',
  },
  illusSlate: {
    backgroundColor: '#EEF2FF',
  },
  illusMint: {
    backgroundColor: '#ECFDF5',
  },
  choiceTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 14.5,
    color: '#1A1C1C',
    textAlign: 'center',
  },
  choiceDesc: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11,
    lineHeight: 15,
    color: '#5F5E5E',
    textAlign: 'center',
  },
  promoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#F1F5FF',
    borderRadius: 14,
    padding: 14,
  },
  percentSquare: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  percentText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 16,
    color: '#FFFFFF',
  },
  promoBody: {
    flex: 1,
    gap: 1,
  },
  promoTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 13.5,
    color: '#1A1C1C',
  },
  promoSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    lineHeight: 16,
    color: '#4B5563',
  },
  continueBtn: {
    height: 50,
    borderRadius: 25,
    backgroundColor: COLORS.brandYellow,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  continueText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 15.5,
    color: '#1A1C1C',
  },
  activeQuickCard: {
    backgroundColor: '#F9F9F9',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#EBE8E5',
    padding: 12,
    gap: 8,
  },
  activeQuickHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  activeQuickLabel: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 11,
    letterSpacing: 0.6,
    color: '#755B00',
  },
  activeQuickSaved: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12,
    color: '#16A34A',
  },
  quickLinksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#EFECE6',
    paddingVertical: 8,
  },
  quickLinkBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  quickLinkText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12.5,
    color: '#755B00',
  },
  quickDivider: {
    width: 1,
    height: 16,
    backgroundColor: '#E5DEC9',
  },
});
