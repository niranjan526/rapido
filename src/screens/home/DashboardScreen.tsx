import { Ionicons } from '@expo/vector-icons';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useState } from 'react';
import {
  Alert,
  Image,
  ImageBackground,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { StatusBadge } from '@/components';
import {
  DASHBOARD_MAP_LANDMARKS,
  EXPLORE_CATEGORIES,
  POPULAR_PLACES,
  RECENT_LOCATIONS,
} from '@/constants/rideCatalog';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useBookingState } from '@/hooks/BookingContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { SHADOWS } from '@/styles/shadows';
import type { MainTabParamList, RootStackParamList } from '@/types';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'HomeTab'>,
  NativeStackScreenProps<RootStackParamList>
>;

const MAP_BG = require('../../../assets/images/dashboard-map.png');
const BRAND_BANNER = require('../../../assets/images/dashboard-brand-banner.png');

/**
 * Customer Home Dashboard matching Figma `Dashboard` (`841:4`).
 */
export function DashboardScreen({ navigation }: Props) {
  const { width, isVeryCompact, isShortScreen, isTightHeight, horizontalPadding } =
    useResponsiveLayout();
  const {
    pickupAddress,
    favoriteIds,
    toggleFavorite,
    scheduledTime,
    scheduledActive,
    cancelScheduledRide,
    promoApplied,
    setPromoApplied,
  } = useBookingState();

  const [scheduleExpanded, setScheduleExpanded] = useState(true);
  const [promoDismissed, setPromoDismissed] = useState(false);

  const openDestinationSearch = (focusField: 'pickup' | 'drop') => {
    navigation.navigate('LocationSearch', {
      focusField,
      pickupAddress,
    });
  };

  const openVehiclesForDestination = (
    dropAddress: string,
    preselectedVehicleId?: (typeof EXPLORE_CATEGORIES)[number]['vehicleId']
  ) => {
    navigation.navigate('VehicleSelection', {
      pickupAddress,
      dropAddress,
      preselectedVehicleId,
    });
  };

  const handleCancelScheduled = () => {
    Alert.alert(
      'Cancel Scheduled Ride',
      'Are you sure you want to cancel your Ultra Pass scheduled ride?',
      [
        { text: 'Keep Ride', style: 'cancel' },
        {
          text: 'Cancel Ride',
          style: 'destructive',
          onPress: cancelScheduledRide,
        },
      ]
    );
  };

  const mapHeight = isTightHeight ? 186 : isShortScreen ? 202 : 226;
  const addressCommaIndex = pickupAddress.indexOf(',');
  const addressPrefix =
    addressCommaIndex > 0 ? pickupAddress.slice(0, addressCommaIndex) : pickupAddress;
  const addressRest =
    addressCommaIndex > 0 ? pickupAddress.slice(addressCommaIndex) : '';

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Top Map Header */}
        <View style={[styles.mapContainer, { height: mapHeight }]}>
          <ImageBackground
            source={MAP_BG}
            style={styles.mapBg}
            imageStyle={styles.fullSizeImage}
            resizeMode="cover"
          >
            <View pointerEvents="none" style={styles.mapWash} />

            {/* Scattered Map Landmarks matching Figma 841:11-841:16 */}
            <View pointerEvents="none" style={[styles.landmarkBadge, styles.landmarkLeft]}>
              <Text style={styles.landmarkText}>{DASHBOARD_MAP_LANDMARKS[0]}</Text>
            </View>
            <View pointerEvents="none" style={[styles.landmarkBadge, styles.landmarkRight]}>
              <Text style={styles.landmarkText}>{DASHBOARD_MAP_LANDMARKS[1]}</Text>
            </View>
            <View pointerEvents="none" style={[styles.landmarkBadge, styles.landmarkLower]}>
              <Text style={styles.landmarkText}>{DASHBOARD_MAP_LANDMARKS[2]}</Text>
            </View>

            <View style={styles.mapTopRow}>
              <Pressable
                onPress={() => openDestinationSearch('pickup')}
                style={({ pressed }) => [
                  styles.pickupPill,
                  pressed && styles.pressed,
                ]}
              >
                <View style={styles.greenDot} />
                <Text style={styles.pickupText} numberOfLines={1}>
                  <Text style={styles.pickupTextBold}>{addressPrefix}</Text>
                  {addressRest}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => navigation.navigate('Notifications')}
                accessibilityLabel="Notifications"
                style={({ pressed }) => [
                  styles.bellButton,
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons
                  name="notifications-outline"
                  size={22}
                  color={COLORS.textInk}
                />
              </Pressable>
            </View>

            <View style={styles.pickupPinWrap}>
              <View style={styles.pinStem} />
              <View style={styles.pinCircle} />
            </View>
          </ImageBackground>
        </View>

        {/* Rounded Sheet Body */}
        <View style={[styles.sheetBody, { paddingHorizontal: horizontalPadding }]}>
          <View style={styles.dragHandleWrap}>
            <View style={styles.dragHandle} />
          </View>

          {/* Search Bar */}
          <Pressable
            onPress={() => openDestinationSearch('drop')}
            style={({ pressed }) => [
              styles.searchBar,
              isVeryCompact && styles.searchBarCompact,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons
              name="search"
              size={isVeryCompact ? 18 : 20}
              color={COLORS.textInk}
              style={styles.searchIcon}
            />
            <Text
              style={[
                styles.searchPlaceholder,
                isVeryCompact && styles.searchPlaceholderCompact,
              ]}
              numberOfLines={1}
            >
              Where do you want to go?
            </Text>
            <LinearGradient
              colors={['rgba(253,203,45,0)', COLORS.brandYellow, 'rgba(253,203,45,0)']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.searchAccent}
            />
          </Pressable>

          {/* Recent Addresses */}
          <View style={styles.recentList}>
            {RECENT_LOCATIONS.map((item) => {
              const isFav = favoriteIds.includes(item.id);
              return (
                <Pressable
                  key={item.id}
                  onPress={() => openVehiclesForDestination(item.address)}
                  style={({ pressed }) => [
                    styles.recentRow,
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons
                    name="time-outline"
                    size={19}
                    color={COLORS.textMuted}
                  />
                  <View style={styles.recentTextBlock}>
                    {item.id === 'rec-2' ? (
                      <View style={styles.transitBadge}>
                        <Ionicons name="bus" size={14} color={COLORS.successGreen} />
                        <Text style={styles.recentTitle}>{item.title}</Text>
                      </View>
                    ) : (
                      <Text style={styles.recentTitle}>{item.title}</Text>
                    )}
                    <Text style={styles.recentSubtitle} numberOfLines={1}>
                      {item.address}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => toggleFavorite(item.id)}
                    hitSlop={10}
                    accessibilityLabel={`Favorite ${item.title}`}
                  >
                    <Ionicons
                      name={isFav ? 'heart' : 'heart-outline'}
                      size={20}
                      color={isFav ? COLORS.dangerRed : COLORS.textMuted}
                    />
                  </Pressable>
                </Pressable>
              );
            })}
          </View>

          {/* Pass Exclusive Scheduled Ride Card */}
          {scheduledActive ? (
            <View style={styles.passCard}>
              <View style={styles.passTopBadges}>
                <StatusBadge label="PASS EXCLUSIVE" variant="passExclusive" />
                <Text style={styles.passBenefitLabel}>Active Pass Benefit</Text>
              </View>

              <View style={styles.passContentRow}>
                <View style={styles.passClockBadge}>
                  <Ionicons name="time-outline" size={20} color="#17233C" />
                </View>
                <View style={styles.passTextWrap}>
                  <View style={styles.passTitleRow}>
                    <Text style={styles.passTitle}>
                      {`Scheduled with Ultra Pass (${scheduledTime})`}
                    </Text>
                    <Pressable
                      onPress={() => setScheduleExpanded((prev) => !prev)}
                      hitSlop={8}
                    >
                      <Ionicons
                        name={scheduleExpanded ? 'chevron-up' : 'chevron-down'}
                        size={18}
                        color={COLORS.textMuted}
                      />
                    </Pressable>
                  </View>
                  {scheduleExpanded ? (
                    <Text style={styles.passDescription}>
                      This scheduled ride feature is available exclusively for pass
                      holders. Need to cancel or change the time? You can do it
                      before 12 hours of the ride time.
                    </Text>
                  ) : null}
                </View>
              </View>

              <View style={styles.passActionsBar}>
                <Pressable
                  onPress={() =>
                    navigation.navigate('RideScheduleOptions', {
                      initialTime: scheduledTime,
                    })
                  }
                  style={styles.passActionBtn}
                >
                  <Ionicons name="time-outline" size={14} color="#17233C" />
                  <Text style={styles.passActionBold}>Change Time</Text>
                </Pressable>
                <View style={styles.passVerticalDivider} />
                <Pressable
                  onPress={handleCancelScheduled}
                  style={styles.passActionBtn}
                >
                  <Ionicons name="close-circle-outline" size={14} color="#374151" />
                  <Text style={styles.passActionMuted}>Cancel Ride</Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          {/* Popular Places */}
          <View style={styles.sectionBlock}>
            <Text
              style={[
                styles.sectionHeading,
                isVeryCompact && styles.sectionHeadingCompact,
              ]}
            >
              Popular Places
            </Text>
            <View style={styles.popularRow}>
              {POPULAR_PLACES.map((place) => (
                <Pressable
                  key={place.id}
                  onPress={() => openVehiclesForDestination(place.address)}
                  style={({ pressed }) => [
                    styles.popularCard,
                    isVeryCompact && styles.popularCardCompact,
                    pressed && styles.pressed,
                  ]}
                >
                  <View style={styles.popularHeader}>
                    <Text
                      style={[
                        styles.popularTitle,
                        isVeryCompact && styles.popularTitleCompact,
                      ]}
                      numberOfLines={2}
                    >
                      {place.title}
                    </Text>
                    <View style={styles.popularArrow}>
                      <Ionicons
                        name="chevron-forward"
                        size={16}
                        color={COLORS.textInk}
                      />
                    </View>
                  </View>
                  <Image
                    source={place.image}
                    style={[
                      styles.popularImage,
                      isVeryCompact && styles.popularImageCompact,
                    ]}
                    resizeMode="cover"
                  />
                </Pressable>
              ))}
            </View>
          </View>

          {/* Explore Vehicles */}
          <View style={styles.sectionBlock}>
            <Text
              style={[
                styles.sectionHeading,
                isVeryCompact && styles.sectionHeadingCompact,
              ]}
            >
              Explore
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.exploreRow}
            >
              {EXPLORE_CATEGORIES.map((item) => (
                <Pressable
                  key={item.id}
                  onPress={() =>
                    openVehiclesForDestination(
                      RECENT_LOCATIONS[0].address,
                      item.vehicleId
                    )
                  }
                  style={({ pressed }) => [
                    styles.exploreItem,
                    pressed && styles.pressed,
                  ]}
                >
                  <View
                    style={[
                      styles.exploreThumbWrap,
                      item.tintedBg && styles.exploreTintedBg,
                    ]}
                  >
                    <Image
                      source={item.image}
                      style={styles.exploreThumb}
                      resizeMode="contain"
                    />
                  </View>
                  <Text style={styles.exploreLabel}>{item.label}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>

          {/* First Ride Free Promo Card */}
          {!promoDismissed ? (
            <View style={styles.promoCard}>
              <Pressable
                onPress={() => setPromoDismissed(true)}
                hitSlop={10}
                style={styles.promoClose}
                accessibilityLabel="Dismiss offer"
              >
                <Ionicons name="close" size={18} color={COLORS.white} />
              </Pressable>
              <Text
                style={[
                  styles.promoTitle,
                  isVeryCompact && styles.promoTitleCompact,
                ]}
              >
                FIRST RIDE FREE
              </Text>
              <Text
                style={[
                  styles.promoSubtitle,
                  isVeryCompact && styles.promoSubtitleCompact,
                ]}
              >
                {promoApplied
                  ? 'Offer FREERIDE applied to your next booking.'
                  : 'Offer has been detected.'}
              </Text>
              <Pressable
                onPress={() => setPromoApplied(!promoApplied)}
                style={styles.promoCta}
              >
                <Text style={styles.promoCtaText}>
                  {promoApplied ? 'Applied ✓' : 'Tap here to apply'}
                </Text>
              </Pressable>
            </View>
          ) : null}

          {/* Bottom Brand Banner */}
          <View
            style={[
              styles.brandBannerWrap,
              { marginHorizontal: -horizontalPadding },
            ]}
          >
            <Image
              source={BRAND_BANNER}
              style={[styles.brandBanner, { width }]}
              resizeMode="cover"
            />
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.sheetSurface,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  mapContainer: {
    height: 215,
    backgroundColor: '#E5E3DF',
  },
  mapBg: {
    flex: 1,
    width: '100%',
    height: '100%',
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.md,
    justifyContent: 'space-between',
  },
  fullSizeImage: {
    width: '100%',
    height: '100%',
  },
  mapWash: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  mapTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    zIndex: 2,
  },
  pickupPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    backgroundColor: COLORS.white,
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 11,
    ...SHADOWS.card,
  },
  greenDot: {
    width: 8,
    height: 8,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.successGreen,
  },
  pickupText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 15,
    color: COLORS.textInk,
  },
  pickupTextBold: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
  },
  bellButton: {
    width: 40,
    height: 40,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOWS.cardSoft,
  },
  landmarkBadge: {
    position: 'absolute',
    backgroundColor: 'rgba(255,255,255,0.82)',
    borderRadius: RADII.xs,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
    ...SHADOWS.cardSoft,
  },
  landmarkLeft: {
    left: '18%',
    top: '44%',
  },
  landmarkRight: {
    right: '10%',
    top: '56%',
  },
  landmarkLower: {
    left: '14%',
    bottom: '22%',
  },
  landmarkText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 10.5,
    color: COLORS.textInk,
  },
  pickupPinWrap: {
    alignItems: 'center',
    paddingBottom: 28,
    zIndex: 2,
  },
  pinStem: {
    width: 4,
    height: 22,
    backgroundColor: COLORS.successGreen,
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
  },
  pinCircle: {
    width: 16,
    height: 16,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.white,
    borderWidth: 3,
    borderColor: COLORS.successGreen,
    marginTop: -2,
  },
  sheetBody: {
    flex: 1,
    marginTop: -22,
    backgroundColor: COLORS.sheetSurface,
    borderTopLeftRadius: RADII.sheet,
    borderTopRightRadius: RADII.sheet,
    paddingHorizontal: SPACING.lg,
    ...SHADOWS.sheet,
  },
  dragHandleWrap: {
    alignItems: 'center',
    paddingTop: 18,
    paddingBottom: 10,
  },
  dragHandle: {
    width: 48,
    height: 6,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(210, 197, 172, 0.45)',
  },
  searchBar: {
    height: 60,
    backgroundColor: COLORS.white,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: 'rgba(210, 197, 172, 0.3)',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 17,
    overflow: 'hidden',
    ...SHADOWS.cardSoft,
  },
  searchBarCompact: {
    height: 52,
    paddingHorizontal: SPACING.md,
  },
  searchIcon: {
    marginRight: SPACING.md,
  },
  searchPlaceholder: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 16,
    color: COLORS.textInk,
  },
  searchPlaceholderCompact: {
    fontSize: 14,
  },
  searchAccent: {
    position: 'absolute',
    left: '20%',
    right: '20%',
    bottom: 0,
    height: 3,
    opacity: 0.75,
  },
  recentList: {
    marginTop: SPACING.sm,
  },
  recentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.lg,
    paddingVertical: SPACING.lg,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderDashed,
    borderStyle: 'dashed',
  },
  recentTextBlock: {
    flex: 1,
    gap: 2,
  },
  transitBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  recentTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 17,
    lineHeight: 24,
    color: COLORS.textInk,
  },
  recentSubtitle: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 15,
    lineHeight: 21,
    color: COLORS.textMuted,
  },
  passCard: {
    marginTop: SPACING.lg,
    backgroundColor: COLORS.creamBanner,
    borderWidth: 1,
    borderColor: COLORS.borderYellowSoft,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    gap: SPACING.md,
    ...SHADOWS.cardSoft,
  },
  passTopBadges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.xs,
  },
  passBenefitLabel: {
    fontFamily: FONT_FAMILIES.interMedium,
    fontSize: 11,
    color: COLORS.textPlaceholder,
  },
  passContentRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.md,
  },
  passClockBadge: {
    width: 36,
    height: 36,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  passTextWrap: {
    flex: 1,
    gap: 4,
  },
  passTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  passTitle: {
    flex: 1,
    fontFamily: FONT_FAMILIES.interBold,
    fontSize: 13.5,
    lineHeight: 19,
    color: '#17233C',
  },
  passDescription: {
    fontFamily: FONT_FAMILIES.interRegular,
    fontSize: 11.5,
    lineHeight: 17,
    color: '#4B5563',
  },
  passActionsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: 'rgba(254, 240, 138, 0.85)',
    paddingTop: SPACING.md,
  },
  passActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 4,
  },
  passVerticalDivider: {
    width: 1,
    height: 18,
    backgroundColor: 'rgba(254, 240, 138, 0.9)',
  },
  passActionBold: {
    fontFamily: FONT_FAMILIES.interBold,
    fontSize: 12,
    color: '#17233C',
  },
  passActionMuted: {
    fontFamily: FONT_FAMILIES.interSemiBold,
    fontSize: 12,
    color: '#374151',
  },
  sectionBlock: {
    marginTop: SPACING.xxl,
    gap: SPACING.md,
  },
  sectionHeading: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 32,
    lineHeight: 44,
    color: COLORS.textInk,
  },
  sectionHeadingCompact: {
    fontSize: 24,
    lineHeight: 32,
  },
  popularRow: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  popularCard: {
    flex: 1,
    height: 215,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: 'rgba(210, 197, 172, 0.3)',
    borderRadius: RADII.md,
    padding: 10,
    justifyContent: 'space-between',
    ...SHADOWS.cardSoft,
  },
  popularCardCompact: {
    height: 182,
    padding: SPACING.sm,
  },
  popularHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: SPACING.xs,
    paddingHorizontal: 2,
    paddingTop: 2,
  },
  popularTitle: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 15,
    lineHeight: 19,
    color: COLORS.textInk,
  },
  popularTitleCompact: {
    fontSize: 13.5,
    lineHeight: 17,
  },
  popularArrow: {
    width: 32,
    height: 32,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  popularImage: {
    width: '100%',
    height: 128,
    borderRadius: RADII.sm,
    backgroundColor: COLORS.borderInput,
  },
  popularImageCompact: {
    height: 106,
  },
  exploreRow: {
    gap: SPACING.md,
    paddingVertical: SPACING.xs,
  },
  exploreItem: {
    width: 68,
    alignItems: 'center',
    gap: 5,
  },
  exploreThumbWrap: {
    width: 64,
    height: 64,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  exploreTintedBg: {
    backgroundColor: '#E6EEFF',
    borderRadius: RADII.md,
    padding: 4,
  },
  exploreThumb: {
    width: '100%',
    height: '100%',
  },
  exploreLabel: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 11,
    lineHeight: 14,
    color: COLORS.textInk,
    textAlign: 'center',
  },
  promoCard: {
    marginTop: SPACING.xxl,
    backgroundColor: COLORS.textInk,
    borderRadius: RADII.xl,
    padding: SPACING.lg,
    alignItems: 'center',
    gap: 6,
  },
  promoClose: {
    position: 'absolute',
    right: SPACING.md,
    top: SPACING.md,
    padding: 4,
  },
  promoTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 24,
    lineHeight: 30,
    color: COLORS.brandYellow,
    marginTop: 4,
  },
  promoTitleCompact: {
    fontSize: 21,
    lineHeight: 26,
  },
  promoSubtitle: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 16,
    lineHeight: 24,
    color: COLORS.white,
    textAlign: 'center',
    marginBottom: 8,
  },
  promoSubtitleCompact: {
    fontSize: 14,
    lineHeight: 20,
  },
  promoCta: {
    backgroundColor: COLORS.brandYellow,
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.xxl,
    paddingVertical: SPACING.sm,
  },
  promoCtaText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 14,
    color: COLORS.textInk,
  },
  brandBannerWrap: {
    marginTop: SPACING.xl,
    alignItems: 'center',
  },
  brandBanner: {
    aspectRatio: 1,
  },
  pressed: {
    opacity: 0.85,
  },
});
