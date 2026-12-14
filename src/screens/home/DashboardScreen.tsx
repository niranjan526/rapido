import { Ionicons } from '@expo/vector-icons';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useState } from 'react';
import {
  Image,
  ImageBackground,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  DistancePassBanner,
  FigmaIcon,
  RideOtpCard,
  showMobileAlert,
  StatusBadge,
} from '@/components';
import {
  EXPLORE_CATEGORIES,
  POPULAR_PLACES,
  RECENT_LOCATIONS,
} from '@/constants/rideCatalog';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import { useBookingState } from '@/hooks/BookingContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { SHADOWS } from '@/styles/shadows';
import type { MainTabParamList, RootStackParamList } from '@/types';
import { getLocalDateIso } from '@/utils/dailyOtp';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'HomeTab'>,
  NativeStackScreenProps<RootStackParamList>
>;

const MAP_BG = require('../../../assets/images/dashboard-map.png');
const BRAND_BANNER = require('../../../assets/images/dashboard-brand-banner.png');
const BRAND_BANNER_ASPECT_RATIO = 720 / 751;

/**
 * Customer Home Dashboard matching Figma `Dashboard` (`841:4`).
 */
export function DashboardScreen({ navigation }: Props) {
  const {
    width,
    showMobileFrame,
    isVeryCompact,
    isShortScreen,
    isTightHeight,
    horizontalPadding,
  } = useResponsiveLayout();
  const {
    activeDistancePass,
    distancePassSyncError,
    routePassDailyRides,
    refreshRoutePassRideOtp,
    cancelRoutePassDailyRide,
  } = useAppState();
  const [refreshingDailyOtpId, setRefreshingDailyOtpId] = useState<string | null>(
    null
  );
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

  const todayIso = getLocalDateIso();
  const todayRoutePassRides = routePassDailyRides.filter(
    (ride) => ride.scheduledDateIso === todayIso && ride.status !== 'cancelled'
  );

  const handleCancelScheduled = () => {
    showMobileAlert(
      'Cancel Scheduled Ride',
      'Are you sure you want to cancel your Ultra Pass scheduled ride?',
      [
        { text: 'Keep Ride', style: 'cancel' },
        {
          text: 'Cancel Ride',
          style: 'destructive',
          onPress: () => {
            cancelScheduledRide();
            todayRoutePassRides.forEach((r) => cancelRoutePassDailyRide(r.id));
          },
        },
      ]
    );
  };

  const mapHeight = isTightHeight ? 168 : isShortScreen ? 182 : 194;
  const brandBannerWidth = showMobileFrame
    ? Math.min(width - 32, 390)
    : Math.min(width - horizontalPadding * 2, 390);
  const brandBannerHeight = Math.round(
    brandBannerWidth / BRAND_BANNER_ASPECT_RATIO
  );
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
        {/* Top Map Header matching Figma 841:6-841:41 */}
        <View style={[styles.mapContainer, { height: mapHeight }]}>
          <ImageBackground
            source={MAP_BG}
            style={styles.mapBg}
            imageStyle={styles.fullSizeImage}
            resizeMode="cover"
          >
            <View pointerEvents="none" style={styles.mapWash} />

            <Pressable
              onPress={() => navigation.navigate('Notifications')}
              accessibilityLabel="Notifications"
              hitSlop={8}
              style={({ pressed }) => [
                styles.bellButton,
                pressed && styles.pressed,
              ]}
            >
              <FigmaIcon
                name="prof-bell"
                width={18}
                height={22}
                color={COLORS.textInk}
              />
            </Pressable>

            <Pressable
              onPress={() => openDestinationSearch('pickup')}
              style={({ pressed }) => [
                styles.pickupPill,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.greenDot} />
              <Text style={styles.pickupText} numberOfLines={2}>
                <Text style={styles.pickupTextBold}>{addressPrefix}</Text>
                {addressRest}
              </Text>
            </Pressable>

            <View pointerEvents="none" style={styles.pickupPinWrap}>
              <View style={styles.pinStem} />
              <View style={styles.pinCircle} />
            </View>
          </ImageBackground>
        </View>

        {/* Rounded Sheet Body */}
        <View style={styles.sheetBody}>
          <View style={[styles.sheetInner, { paddingHorizontal: horizontalPadding }]}>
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
            <View style={styles.searchIcon}>
              <FigmaIcon name="dash-search" width={20} height={20} />
            </View>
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
                  <FigmaIcon
                    name={item.id === 'rec-2' ? 'dash-transit' : 'dash-clock'}
                    width={19}
                    height={19}
                    color={item.id === 'rec-2' ? undefined : COLORS.textMuted}
                  />
                  <View style={styles.recentTextBlock}>
                    <Text style={styles.recentTitle}>{item.title}</Text>
                    <Text style={styles.recentSubtitle} numberOfLines={1}>
                      {item.address}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => toggleFavorite(item.id)}
                    hitSlop={10}
                    accessibilityLabel={`Favorite ${item.title}`}
                  >
                    <FigmaIcon
                      name={isFav ? 'dash-heart-filled' : 'dash-heart'}
                      width={20}
                      height={19}
                    />
                  </Pressable>
                </Pressable>
              );
            })}
          </View>

          {/* Distance Pass Coverage Summary */}
          <DistancePassBanner
            pass={activeDistancePass}
            syncError={distancePassSyncError}
            onBuyPassPress={() =>
              navigation.navigate('MainTabs', { screen: 'PassesTab' })
            }
            onViewUsagePress={() => navigation.navigate('PassUsage')}
          />

          {/* Pass Exclusive Scheduled Ride Card */}
          {scheduledActive ? (
            <View style={styles.passCard}>
              <View style={styles.passTopBadges}>
                <StatusBadge label="PASS EXCLUSIVE" variant="passExclusive" />
                <Text style={styles.passBenefitLabel}>Active Pass Benefit</Text>
              </View>

              <View style={styles.passContentRow}>
                <View style={styles.passClockBadge}>
                  <FigmaIcon name="dash-clock" width={20} height={20} color="#17233C" />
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
                      holders. Each daily ride receives a unique OTP valid only
                      for its scheduled date and trip.
                    </Text>
                  ) : null}
                </View>
              </View>

              {todayRoutePassRides.length > 0 ? (
                <View style={styles.dailyOtpStack}>
                  {todayRoutePassRides.map((dailyRide) => (
                    <RideOtpCard
                      key={dailyRide.id}
                      trip={dailyRide}
                      isRefreshing={refreshingDailyOtpId === dailyRide.id}
                      onRefreshOtp={() => {
                        setRefreshingDailyOtpId(dailyRide.id);
                        void refreshRoutePassRideOtp(dailyRide.id).finally(() =>
                          setRefreshingDailyOtpId(null)
                        );
                      }}
                    />
                  ))}
                </View>
              ) : null}

              <View style={styles.passActionsBar}>
                <Pressable
                  onPress={() =>
                    navigation.navigate('RideScheduleOptions', {
                      initialTime: scheduledTime,
                    })
                  }
                  style={styles.passActionBtn}
                >
                  <FigmaIcon name="dash-clock" width={14} height={14} color="#17233C" />
                  <Text style={styles.passActionBold}>Change Time</Text>
                </Pressable>
                <View style={styles.passVerticalDivider} />
                <Pressable
                  onPress={handleCancelScheduled}
                  style={styles.passActionBtn}
                >
                  <FigmaIcon name="dash-cancel" width={14} height={14} />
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
                  <View style={styles.exploreThumbWrap}>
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
          </View>

          {/* Bottom Brand Banner */}
          <View
            style={[
              styles.brandBannerWrap,
              { maxWidth: brandBannerWidth },
            ]}
          >
            <Image
              source={BRAND_BANNER}
              style={[
                styles.brandBanner,
                {
                  width: brandBannerWidth,
                  height: brandBannerHeight,
                  aspectRatio: BRAND_BANNER_ASPECT_RATIO,
                },
              ]}
              resizeMode="contain"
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
    paddingTop: SPACING.sm,
    paddingBottom: 24,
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
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
  },
  bellButton: {
    alignSelf: 'flex-end',
    padding: 4,
    zIndex: 2,
  },
  pickupPill: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    backgroundColor: COLORS.white,
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 10,
    zIndex: 2,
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
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.textInk,
  },
  pickupTextBold: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
  },
  pickupPinWrap: {
    alignItems: 'center',
    marginTop: 2,
    zIndex: 2,
  },
  pinStem: {
    width: 4,
    height: 16,
    backgroundColor: COLORS.successGreen,
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
  },
  pinCircle: {
    width: 14,
    height: 14,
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
    overflow: 'hidden',
    ...SHADOWS.sheet,
  },
  sheetInner: {
    width: '100%',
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
    alignSelf: 'flex-start',
    borderWidth: 1.5,
    borderColor: COLORS.successGreen,
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 1,
    marginBottom: 2,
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
  dailyOtpStack: {
    gap: SPACING.sm,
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
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 2,
    overflow: 'hidden',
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
    marginTop: SPACING.xl,
    backgroundColor: COLORS.textInk,
    borderRadius: 20,
    paddingVertical: SPACING.lg,
    paddingHorizontal: SPACING.lg,
    alignItems: 'center',
    gap: 4,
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
    marginTop: 2,
  },
  promoTitleCompact: {
    fontSize: 20,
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
    fontSize: 13,
    lineHeight: 18,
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
    width: '100%',
    marginTop: SPACING.xl,
    paddingBottom: SPACING.xxl,
    alignItems: 'center',
    alignSelf: 'center',
  },
  brandBanner: {
    width: '100%',
  },
  pressed: {
    opacity: 0.85,
  },
});
