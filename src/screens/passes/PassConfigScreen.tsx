import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { type ComponentRef, useRef, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { FigmaIcon, GoogleMapView, ScreenContainer } from '@/components';
import { hasGoogleMapsApiKey } from '@/config/api';
import { VEHICLE_IMAGES } from '@/constants/rideCatalog';
import { COLORS, FONT_FAMILIES } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import { useBookingState } from '@/hooks/BookingContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'PassConfig'>;

const KM_SUGGESTIONS = [25, 50, 75, 100] as const;
const MIN_KM = 1;
const MAX_KM = 200;
const TIME_SLOTS = ['08:30 AM', '09:00 AM', '10:30 AM', '05:30 PM'] as const;

function formatCoverageEstimate(km: number): string {
  if (km === 50) {
    return 'Covers daily commute for ~5–7 days (~10–12 rides)';
  }
  const minRides = Math.max(1, Math.round(km / 5));
  const maxRides = Math.max(minRides, Math.floor(km / 4));
  const minDays = Math.max(1, Math.round(km / 10));
  const maxDays = Math.max(minDays, Math.round(km / 7.5));
  const ridesLabel =
    minRides === maxRides
      ? `~${minRides} ${minRides === 1 ? 'ride' : 'rides'}`
      : `~${minRides}–${maxRides} rides`;
  const daysLabel =
    minDays === maxDays
      ? `~${minDays} ${minDays === 1 ? 'day' : 'days'}`
      : `~${minDays}–${maxDays} days`;
  return `Covers daily commute for ${daysLabel} (${ridesLabel})`;
}

/**
 * Pass configuration covering both Prototype branches:
 * - Route Pass (`2896-483` How many rides -> `2898-754`/`2959-406` Schedule)
 * - Distance Pass (`2143-236` Choose Kilometers)
 */
export function PassConfigScreen({ navigation, route }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const { tier, passType = 'route', ridePref = 'self' } = route.params;
  const {
    pickupAddress,
    dropAddress,
    pickupLocation,
    dropLocation,
    routeMetrics,
    routeLoading,
    routeError: bookingRouteError,
    setPickupAddress,
    setDropAddress,
  } = useBookingState();
  const { scheduleRoutePassDailyRides } = useAppState();

  // Route Pass state
  const [routeStep, setRouteStep] = useState<'rides' | 'schedule'>('rides');
  const [rideCount, setRideCount] = useState<1 | 2>(1);
  const [pickupTime, setPickupTime] = useState('09:00 AM');
  const [returnTime, setReturnTime] = useState('05:30 PM');
  const [editingTime, setEditingTime] = useState<'out' | 'ret' | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);

  const pickupTitle =
    pickupLocation?.locationName ||
    (pickupAddress.trim()
      ? pickupAddress.split(',')[0]?.trim() || pickupAddress.trim()
      : 'Select pickup location');
  const pickupSubLabel =
    pickupLocation?.address ||
    pickupAddress.trim() ||
    'Tap to search area, landmark, or PIN on map';

  const dropTitle =
    dropLocation?.locationName ||
    (dropAddress.trim()
      ? dropAddress.split(',')[0]?.trim() || dropAddress.trim()
      : 'Select drop location');
  const dropSubLabel =
    dropLocation?.address ||
    dropAddress.trim() ||
    'Tap to search destination or pin on map';

  // Distance Pass state
  const kmInputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [{ text: kmInput, lastValid: lastValidKm }, setKmState] = useState({
    text: '50',
    lastValid: 50,
  });

  const trimmedKm = kmInput.trim();
  const isDigitsOnly = /^\d+$/.test(trimmedKm);
  const parsedKm = isDigitsOnly ? parseInt(trimmedKm, 10) : NaN;
  const isKmValid =
    isDigitsOnly && parsedKm >= MIN_KM && parsedKm <= MAX_KM;

  // Branch A & B: Distance Pass (`Choose Kilometers` 2143-236)
  if (passType === 'distance') {
    const adjustKm = (delta: number) => {
      setKmState((prev) => {
        const prevTrim = prev.text.trim();
        const prevParsed = /^\d+$/.test(prevTrim) ? parseInt(prevTrim, 10) : NaN;
        const base =
          prevParsed >= MIN_KM && prevParsed <= MAX_KM ? prevParsed : prev.lastValid;
        const next = Math.max(MIN_KM, Math.min(MAX_KM, base + delta));
        return { text: String(next), lastValid: next };
      });
    };

    const handleKmChange = (raw: string) => {
      const cleaned = raw.replace(/[^0-9]/g, '');
      setKmState((prev) => {
        const nextVal = cleaned.length > 0 ? parseInt(cleaned, 10) : NaN;
        const valid = nextVal >= MIN_KM && nextVal <= MAX_KM;
        return { text: cleaned, lastValid: valid ? nextVal : prev.lastValid };
      });
    };

    const selectSuggestionKm = (val: number) => {
      setKmState({ text: String(val), lastValid: val });
      kmInputRef.current?.blur();
    };

    const activeKmForEstimate = isKmValid ? parsedKm : lastValidKm;
    const isAtMin = isKmValid && parsedKm <= MIN_KM;
    const isAtMax = isKmValid && parsedKm >= MAX_KM;
    const kmValidationError = !isKmValid
      ? trimmedKm.length === 0
        ? `Enter a positive whole number (${MIN_KM}–${MAX_KM} KM).`
        : parsedKm < MIN_KM
          ? `Distance must be at least ${MIN_KM} KM.`
          : `Maximum distance is ${MAX_KM} KM.`
      : null;

    return (
      <ScreenContainer backgroundColor="#F9F9F9" edges={['top', 'bottom']}>
        <View style={[styles.kmTopBar, { paddingHorizontal: horizontalPadding }]}>
          <Pressable
            onPress={() => navigation.goBack()}
            hitSlop={8}
            accessibilityRole="button"
            style={({ pressed }) => [styles.plainBackBtn, pressed && styles.pressed]}
          >
            <Ionicons name="arrow-back" size={20} color="#1A1C1C" />
          </Pressable>
          <Text style={styles.kmHeaderTitle}>Choose Kilometers</Text>
          <Pressable
            onPress={() => navigation.navigate('Notifications')}
            hitSlop={8}
            style={({ pressed }) => [styles.plainBackBtn, pressed && styles.pressed]}
          >
            <Ionicons name="notifications-outline" size={20} color="#1A1C1C" />
          </Pressable>
        </View>

        <ScrollView
          style={styles.scrollBody}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingHorizontal: horizontalPadding },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Yellow Hero Package Card */}
          <View style={styles.kmHeroCard}>
            <View style={styles.kmBadgesRow}>
              <View style={styles.kmTagYellow}>
                <Ionicons name="star" size={11} color="#1A1C1C" />
                <Text style={styles.kmTagYellowText}>Distance Pass</Text>
              </View>
              <View style={styles.kmTagGreen}>
                <Text style={styles.kmTagGreenText}>Route-Free Freedom</Text>
              </View>
            </View>

            <View style={styles.kmHeroMainRow}>
              <View style={styles.kmHeroTextCol}>
                <Text style={styles.kmHeroTitle}>
                  Select your distance package
                </Text>
                <Text style={styles.kmHeroSub}>
                  Ride anywhere within your purchased kilometers. Valid across all city routes with zero surge pricing.
                </Text>
              </View>
              <View style={styles.kmCarBadge}>
                <Image
                  source={VEHICLE_IMAGES.car}
                  style={styles.kmCarImage}
                  resizeMode="contain"
                />
              </View>
            </View>
          </View>

          {/* Adjust Kilometers Card */}
          <View style={styles.whiteCard}>
            <Text style={styles.capEyebrow}>ENTER OR ADJUST KILOMETERS</Text>

            <View style={styles.stepperRow}>
              <Pressable
                onPress={() => adjustKm(-1)}
                disabled={isAtMin}
                accessibilityRole="button"
                accessibilityLabel="Decrease kilometers by 1"
                style={({ pressed }) => [
                  styles.kmStepBtn,
                  isAtMin && styles.stepBtnDisabled,
                  pressed && !isAtMin && styles.pressed,
                ]}
              >
                <Ionicons name="remove" size={20} color="#1A1C1C" />
              </Pressable>

              <Pressable
                onPress={() => kmInputRef.current?.focus()}
                accessibilityRole="button"
                accessibilityLabel="Edit kilometer distance"
                style={[
                  styles.kmValueBox,
                  !isKmValid && styles.kmValueBoxError,
                ]}
              >
                <TextInput
                  ref={kmInputRef}
                  value={kmInput}
                  onChangeText={handleKmChange}
                  keyboardType="number-pad"
                  returnKeyType="done"
                  maxLength={3}
                  selectTextOnFocus
                  selectionColor="#755B00"
                  placeholder="0"
                  placeholderTextColor="#9CA3AF"
                  accessibilityLabel="Kilometers input"
                  style={[
                    styles.kmValueInput,
                    { width: Math.max(24, (kmInput.length || 1) * 15 + 6) },
                  ]}
                />
                <Text style={styles.kmValueUnit}>KM</Text>
                <View style={styles.kmEditIconWrap}>
                  <Ionicons name="pencil" size={14} color="#6B7280" />
                </View>
              </Pressable>

              <Pressable
                onPress={() => adjustKm(1)}
                disabled={isAtMax}
                accessibilityRole="button"
                accessibilityLabel="Increase kilometers by 1"
                style={({ pressed }) => [
                  styles.kmStepBtnGold,
                  isAtMax && styles.stepBtnDisabled,
                  pressed && !isAtMax && styles.pressed,
                ]}
              >
                <Ionicons name="add" size={20} color="#1A1C1C" />
              </Pressable>
            </View>

            {kmValidationError ? (
              <Text style={styles.kmErrorText}>{kmValidationError}</Text>
            ) : null}

            <View style={styles.coverPill}>
              <View style={styles.greenDotSmall} />
              <Text style={styles.coverPillText}>
                {formatCoverageEstimate(activeKmForEstimate)}
              </Text>
            </View>

            <Text style={styles.capEyebrow}>QUICK SUGGESTIONS</Text>
            <View style={styles.kmChipsRow}>
              {KM_SUGGESTIONS.map((val) => {
                const active = isKmValid && parsedKm === val;
                return (
                  <Pressable
                    key={val}
                    onPress={() => selectSuggestionKm(val)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    style={({ pressed }) => [
                      styles.kmChip,
                      active ? styles.kmChipActive : styles.kmChipIdle,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text
                      style={[
                        styles.kmChipText,
                        active && styles.kmChipTextActive,
                      ]}
                    >
                      {`${val} KM`}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* PASS BENEFITS INCLUDED */}
          <View style={styles.whiteCard}>
            <Text style={styles.capEyebrow}>PASS BENEFITS INCLUDED</Text>
            <View style={styles.benefitsSplitRow}>
              <View style={styles.benefitMiniBox}>
                <Ionicons name="cash-outline" size={18} color="#16A34A" />
                <Text style={styles.benefitMiniTitle}>No Surge Pricing</Text>
                <Text style={styles.benefitMiniSub}>Guaranteed flat rates</Text>
              </View>
              <View style={styles.benefitMiniBox}>
                <Ionicons name="swap-horizontal" size={18} color="#16A34A" />
                <Text style={styles.benefitMiniTitle}>All City Routes</Text>
                <Text style={styles.benefitMiniSub}>Full travel freedom</Text>
              </View>
            </View>
          </View>
        </ScrollView>

        <View style={[styles.footer, { paddingHorizontal: horizontalPadding }]}>
          <View style={styles.selectedDistRow}>
            <Text style={styles.selectedDistLabel}>Selected Distance:</Text>
            <View style={styles.distRightPills}>
              <Text style={styles.distTagText}>Distance Pass</Text>
              <View style={styles.distKmPill}>
                <Text style={styles.distKmPillText}>
                  {isKmValid ? `${parsedKm} KM` : '-- KM'}
                </Text>
              </View>
            </View>
          </View>

          <Pressable
            onPress={() => {
              if (!isKmValid) return;
              navigation.navigate('PassVehicleSelection', {
                tier,
                passType: 'distance',
                ridePref,
                kmLimit: parsedKm,
              });
            }}
            disabled={!isKmValid}
            accessibilityRole="button"
            accessibilityState={{ disabled: !isKmValid }}
            style={({ pressed }) => [
              styles.yellowBtn,
              !isKmValid && styles.yellowBtnDisabled,
              pressed && isKmValid && styles.pressed,
            ]}
          >
            <Text style={styles.yellowBtnText}>Confirm Distance</Text>
            <Ionicons name="arrow-forward" size={17} color="#1A1C1C" />
          </Pressable>
        </View>
      </ScreenContainer>
    );
  }

  // Branch C & D: Route Pass Step 1 (`How many rides do you need?` 2896-483)
  if (routeStep === 'rides') {
    return (
      <ScreenContainer backgroundColor="#FFFFFF" edges={['top', 'bottom']}>
        <View
          style={[styles.yellowHeader, { paddingHorizontal: horizontalPadding }]}
        >
          <Pressable
            onPress={() => navigation.goBack()}
            hitSlop={8}
            accessibilityRole="button"
            style={({ pressed }) => [styles.whiteCircleBack, pressed && styles.pressed]}
          >
            <FigmaIcon name="pc-back" width={16.5} height={16} />
          </Pressable>
          <Text style={styles.yellowHeaderTitle}>Ultra Rapido</Text>
          <View style={styles.headerSpacer} />
        </View>

        <ScrollView
          style={styles.scrollBody}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingHorizontal: horizontalPadding },
          ]}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.topHeroRow}>
            <View style={styles.topHeroCol}>
              <View style={styles.quickBookingPill}>
                <Ionicons name="flash" size={12} color="#755B00" />
                <Text style={styles.quickBookingText}>QUICK BOOKING</Text>
              </View>
              <Text style={styles.heroQuestion}>
                How many rides do you need?
              </Text>
              <Text style={styles.heroHint}>
                Select your trip requirement for the chosen pickup destination.
              </Text>
            </View>
            <View style={styles.cornerCarBox}>
              <FigmaIcon name="pc-car" width={24} height={24} />
              <View style={styles.cornerCarPinBadge}>
                <FigmaIcon name="pc-car-badge" width={9} height={11} />
              </View>
            </View>
          </View>

          {/* Only 1 Ride */}
          <Pressable
            onPress={() => {
              setRideCount(1);
              if (pickupTime === '08:30 AM') setPickupTime('09:00 AM');
            }}
            accessibilityRole="radio"
            accessibilityState={{ selected: rideCount === 1 }}
            style={({ pressed }) => [
              styles.rideOptionCard,
              rideCount === 1 ? styles.rideOptionSelected : styles.rideOptionIdle,
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.rideIconBadge}>
              <Ionicons name="car-outline" size={20} color="#755B00" />
            </View>
            <View style={styles.rideOptionBody}>
              <View style={styles.rideTitleRow}>
                <Text style={styles.rideOptionTitle}>Only 1 Ride</Text>
                <View style={styles.popularPill}>
                  <Text style={styles.popularPillText}>POPULAR</Text>
                </View>
              </View>
              <Text style={styles.rideOptionSub}>
                Book a single ride to your chosen location.
              </Text>
              <Text style={styles.rideOptionMeta}>
                Direct pickup • Instant match
              </Text>
            </View>
            <View
              style={[
                styles.radioOuter,
                rideCount === 1 ? styles.radioActive : styles.radioIdle,
              ]}
            >
              {rideCount === 1 ? <View style={styles.radioDot} /> : null}
            </View>
          </Pressable>

          {/* Two Rides (Round Trip) */}
          <Pressable
            onPress={() => {
              setRideCount(2);
              if (pickupTime === '09:00 AM') setPickupTime('08:30 AM');
            }}
            accessibilityRole="radio"
            accessibilityState={{ selected: rideCount === 2 }}
            style={({ pressed }) => [
              styles.rideOptionCard,
              rideCount === 2 ? styles.rideOptionSelected : styles.rideOptionIdle,
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.rideIconBadge}>
              <Ionicons name="repeat" size={20} color="#755B00" />
            </View>
            <View style={styles.rideOptionBody}>
              <View style={styles.rideTitleRow}>
                <Text style={styles.rideOptionTitle}>Two Rides</Text>
                <View style={styles.roundTripPill}>
                  <Text style={styles.roundTripPillText}>ROUND TRIP</Text>
                </View>
              </View>
              <Text style={styles.rideOptionSub}>
                Book two rides to your chosen destination.
              </Text>
              <View style={styles.savingsTagBox}>
                <Text style={styles.savingsTagText}>
                  Extra savings • Ideal for commute
                </Text>
              </View>
            </View>
            <View
              style={[
                styles.radioOuter,
                rideCount === 2 ? styles.radioActive : styles.radioIdle,
              ]}
            >
              {rideCount === 2 ? <View style={styles.radioDot} /> : null}
            </View>
          </Pressable>

          {/* Safety Guarantee */}
          <View style={styles.guaranteeCard}>
            <View style={styles.guaranteeIcon}>
              <Ionicons name="shield-checkmark" size={17} color="#755B00" />
            </View>
            <View style={styles.guaranteeBody}>
              <Text style={styles.guaranteeTitle}>Rapido Safety Guarantee</Text>
              <Text style={styles.guaranteeSub}>
                Instant confirmation with certified nearby captains & zero surge spikes.
              </Text>
            </View>
          </View>
        </ScrollView>

        <View style={[styles.footer, { paddingHorizontal: horizontalPadding }]}>
          <Pressable
            onPress={() => setRouteStep('schedule')}
            accessibilityRole="button"
            style={({ pressed }) => [styles.yellowBtn, pressed && styles.pressed]}
          >
            <Text style={styles.yellowBtnText}>Continue</Text>
            <Ionicons name="arrow-forward" size={17} color="#1A1C1C" />
          </Pressable>
          <Text style={styles.cancelCaption}>
            Free cancellation within 2 minutes of captain arrival
          </Text>
        </View>
      </ScreenContainer>
    );
  }

  // Branch C & D: Route Pass Step 2 (`When would you like your ride?` 2898-754 / 2959-406)
  const openMapLocationPicker = (field: 'pickup' | 'drop') => {
    setRouteError(null);
    const existing = field === 'pickup' ? pickupLocation : dropLocation;
    const rawAddress = field === 'pickup' ? pickupAddress : dropAddress;
    navigation.navigate('SelectOnMap', {
      field,
      initialAddress: existing?.address || rawAddress,
      initialLatitude: existing?.latitude,
      initialLongitude: existing?.longitude,
      initialPlaceId: existing?.placeId,
      initialTitle: existing?.locationName,
      returnTo: 'PassConfig',
    });
  };

  const handleScheduleContinue = () => {
    const resolvedPickup = (pickupLocation?.address || pickupAddress).trim();
    const resolvedDrop = (dropLocation?.address || dropAddress).trim();

    if (!resolvedPickup || !resolvedDrop) {
      setRouteError('Please select both pickup and drop locations on the map.');
      return;
    }
    if (resolvedPickup.toLowerCase() === resolvedDrop.toLowerCase()) {
      setRouteError('Pickup and drop locations must be different.');
      return;
    }
    setRouteError(null);
    setPickupAddress(resolvedPickup);
    setDropAddress(resolvedDrop);
    scheduleRoutePassDailyRides({
      pickupAddress: resolvedPickup,
      dropAddress: resolvedDrop,
      pickupTime,
      returnTime,
      rideCount,
    });
    navigation.navigate('PassVehicleSelection', {
      tier: rideCount === 2 ? 'weekly' : tier,
      passType: 'route',
      ridePref,
      rideCount,
    });
  };

  return (
    <ScreenContainer backgroundColor="#FFFFFF" edges={['top', 'bottom']}>
      <View
        style={[styles.yellowHeader, { paddingHorizontal: horizontalPadding }]}
      >
        <Pressable
          onPress={() => setRouteStep('rides')}
          hitSlop={8}
          accessibilityRole="button"
          style={({ pressed }) => [styles.whiteCircleBack, pressed && styles.pressed]}
        >
          <FigmaIcon name="pc-back" width={16.5} height={16} />
        </Pressable>
        <Text style={styles.yellowHeaderTitle}>Ultra Rapido</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        style={styles.scrollBody}
        contentContainerStyle={[
          styles.scheduleScrollContent,
          { paddingHorizontal: horizontalPadding },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.scheduleHeroRow}>
          <View style={styles.topHeroCol}>
            <View style={styles.readyWhenPill}>
              <Text style={styles.sparkleGlyph}>✨</Text>
              <Text style={styles.readyWhenText}>READY WHEN YOU ARE</Text>
            </View>
            <Text style={styles.scheduleHeroQuestion}>
              When would you like your ride?
            </Text>
            <Text style={styles.heroHint}>
              {'Set your time & route for a seamless ride.'}
            </Text>
          </View>
          <View style={styles.cornerCarBox}>
            <FigmaIcon name="pc-car" width={24} height={24} />
            <View style={styles.cornerCarPinBadge}>
              <FigmaIcon name="pc-car-badge" width={9} height={11} />
            </View>
          </View>
        </View>

        {/* Pickup Stop Card */}
        <Pressable
          onPress={() => openMapLocationPicker('pickup')}
          accessibilityRole="button"
          accessibilityLabel="Select pickup location"
          style={({ pressed }) => [styles.stopCard, pressed && styles.pressed]}
        >
          <View style={styles.pickupIconBox}>
            <FigmaIcon name="pc-pickup-dot" width={18.5} height={18.5} />
          </View>
          <View style={styles.stopCardBody}>
            <Text style={styles.stopCardCap}>PICKUP LOCATION</Text>
            <Text style={styles.stopCardTitle} numberOfLines={1}>
              {pickupTitle}
            </Text>
            <Text style={styles.stopCardSub} numberOfLines={2}>
              {pickupSubLabel}
            </Text>
          </View>
          <FigmaIcon name="pc-chev" width={6.5} height={10.5} />
        </Pressable>

        {/* Tactile Dotted Journey Connector */}
        <View style={styles.routeConnectorRow}>
          <View style={styles.routeDotsCol}>
            <View style={styles.routeDotItem} />
            <View style={styles.routeDotItem} />
            <View style={styles.routeDotItem} />
          </View>
          <Text style={styles.estRouteLabel}>
            {routeLoading
              ? 'Calculating route distance...'
              : routeMetrics
                ? `Est. route ~ ${routeMetrics.distanceText} (${routeMetrics.durationText})`
                : pickupLocation && dropLocation && bookingRouteError
                  ? bookingRouteError
                  : 'Select pickup & drop on map for route distance'}
          </Text>
        </View>

        {/* Pickup Time Yellow Card */}
        <View style={styles.timeCardYellow}>
          <View style={styles.timeEyebrowRow}>
            <FigmaIcon name="pc-clock" width={15} height={15} />
            <Text style={styles.timeEyebrow}>PICKUP TIME</Text>
          </View>
          <View style={styles.timeCardMain}>
            <Text style={styles.timeValue}>{pickupTime}</Text>
            <Pressable
              onPress={() =>
                setEditingTime(editingTime === 'out' ? null : 'out')
              }
              style={styles.tapEditBtn}
            >
              <FigmaIcon name="pc-pencil" width={10.5} height={10.5} />
              <Text style={styles.tapEditText}>Tap to edit</Text>
            </Pressable>
          </View>
          {editingTime === 'out' ? (
            <View style={styles.slotRow}>
              {TIME_SLOTS.map((slot) => (
                <Pressable
                  key={slot}
                  onPress={() => {
                    setPickupTime(slot);
                    setEditingTime(null);
                  }}
                  style={[
                    styles.slotChip,
                    pickupTime === slot && styles.slotChipActive,
                  ]}
                >
                  <Text style={styles.slotChipText}>{slot}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>

        {/* Drop Stop Card */}
        <Pressable
          onPress={() => openMapLocationPicker('drop')}
          accessibilityRole="button"
          accessibilityLabel="Select drop location"
          style={({ pressed }) => [styles.stopCard, pressed && styles.pressed]}
        >
          <View style={styles.dropIconBox}>
            <FigmaIcon name="pc-drop-pin" width={15} height={18.5} />
          </View>
          <View style={styles.stopCardBody}>
            <Text style={styles.stopCardCap}>DROP LOCATION</Text>
            <Text style={styles.stopCardTitle} numberOfLines={1}>
              {dropTitle}
            </Text>
            <Text style={styles.stopCardSub} numberOfLines={2}>
              {dropSubLabel}
            </Text>
          </View>
          <FigmaIcon name="pc-chev" width={6.5} height={10.5} />
        </Pressable>

        {pickupLocation && dropLocation && hasGoogleMapsApiKey() ? (
          <View style={styles.routeMapPreviewCard}>
            <GoogleMapView
              center={{
                latitude: (pickupLocation.latitude + dropLocation.latitude) / 2,
                longitude: (pickupLocation.longitude + dropLocation.longitude) / 2,
              }}
              zoom={13}
              pickupMarker={{
                latitude: pickupLocation.latitude,
                longitude: pickupLocation.longitude,
              }}
              dropMarker={{
                latitude: dropLocation.latitude,
                longitude: dropLocation.longitude,
              }}
              routeCoordinates={routeMetrics?.polyline}
              interactive={false}
              showControls={false}
            />
          </View>
        ) : null}

        {rideCount === 2 ? (
          <View style={styles.returnTimeCard}>
            <View style={styles.timeEyebrowRow}>
              <FigmaIcon name="pc-return-clock" width={15} height={15} />
              <Text style={styles.timeEyebrowGold}>
                RETURN PICKUP TIME (ROUND TRIP)
              </Text>
            </View>
            <View style={styles.timeCardMain}>
              <Text style={styles.timeValue}>{returnTime}</Text>
              <Pressable
                onPress={() =>
                  setEditingTime(editingTime === 'ret' ? null : 'ret')
                }
                style={styles.tapEditBtn}
              >
                <FigmaIcon name="pc-pencil" width={10.5} height={10.5} />
                <Text style={styles.tapEditText}>Tap to edit</Text>
              </Pressable>
            </View>
            {editingTime === 'ret' ? (
              <View style={styles.slotRow}>
                {TIME_SLOTS.map((slot) => (
                  <Pressable
                    key={slot}
                    onPress={() => {
                      setReturnTime(slot);
                      setEditingTime(null);
                    }}
                    style={[
                      styles.slotChip,
                      returnTime === slot && styles.slotChipActive,
                    ]}
                  >
                    <Text style={styles.slotChipText}>{slot}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </View>
        ) : null}

        {routeError ? <Text style={styles.errorText}>{routeError}</Text> : null}
      </ScrollView>

      <View
        style={[styles.scheduleFooter, { paddingHorizontal: horizontalPadding }]}
      >
        <Pressable
          onPress={handleScheduleContinue}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.scheduleContinueBtn,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.scheduleContinueBtnText}>Continue</Text>
          <FigmaIcon name="pc-arrow-right" width={13.5} height={13.5} />
        </Pressable>
        <View style={styles.trustMicrocopyCol}>
          <View style={styles.trustMainRow}>
            <FigmaIcon name="pc-check-green" width={14} height={13.5} />
            <Text style={styles.trustMainText}>
              Guaranteed on-time pickup with Ultra Express Fleet
            </Text>
          </View>
          <Text style={styles.trustSubText}>
            Free cancellation anytime before captain arrives
          </Text>
        </View>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  scrollBody: { flex: 1 },
  scrollContent: {
    paddingTop: 18,
    paddingBottom: 24,
    gap: 14,
  },
  pressed: { opacity: 0.82 },
  // Distance Pass Header
  kmTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#EEEEEE',
  },
  plainBackBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kmHeaderTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 17,
    color: '#1A1C1C',
  },
  kmHeroCard: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 16,
    padding: 16,
    gap: 12,
  },
  kmBadgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  kmTagYellow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.brandYellow,
    borderRadius: 9999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  kmTagYellowText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 11,
    color: '#1A1C1C',
  },
  kmTagGreen: {
    backgroundColor: '#DCFCE7',
    borderRadius: 9999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  kmTagGreenText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 11,
    color: '#15803D',
  },
  kmHeroMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  kmHeroTextCol: {
    flex: 1,
    gap: 4,
  },
  kmHeroTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 18,
    lineHeight: 23,
    color: '#1A1C1C',
  },
  kmHeroSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    lineHeight: 17,
    color: '#4E4633',
  },
  kmCarBadge: {
    width: 56,
    height: 56,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#F3EAD0',
    overflow: 'hidden',
  },
  kmCarImage: {
    width: 46,
    height: 46,
  },
  whiteCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#EAEAEA',
    padding: 16,
    gap: 12,
  },
  capEyebrow: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 11,
    letterSpacing: 0.6,
    color: '#5F5E5E',
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  kmStepBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  kmStepBtnGold: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnDisabled: {
    opacity: 0.45,
  },
  kmValueBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 48,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: COLORS.brandYellow,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  kmValueBoxError: {
    borderColor: '#DC2626',
  },
  kmValueInput: {
    padding: 0,
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 22,
    lineHeight: 28,
    color: '#1A1C1C',
    textAlign: 'center',
  },
  kmValueUnit: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 12,
    color: '#5F5E5E',
  },
  kmEditIconWrap: {
    marginLeft: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kmErrorText: {
    textAlign: 'center',
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 11.5,
    color: '#DC2626',
  },
  yellowBtnDisabled: {
    opacity: 0.5,
  },
  coverPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#F3F4F6',
    borderRadius: 9999,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  greenDotSmall: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#16A34A',
  },
  coverPillText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    color: '#4B5563',
  },
  kmChipsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  kmChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
  },
  kmChipActive: {
    backgroundColor: COLORS.brandYellow,
  },
  kmChipIdle: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  kmChipText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12,
    color: '#4B5563',
  },
  kmChipTextActive: {
    color: '#1A1C1C',
  },
  benefitsSplitRow: {
    flexDirection: 'row',
    gap: 10,
  },
  benefitMiniBox: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
  benefitMiniTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 12.5,
    color: '#1A1C1C',
  },
  benefitMiniSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11,
    color: '#5F5E5E',
  },
  selectedDistRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  selectedDistLabel: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 12.5,
    color: '#4E4633',
  },
  distRightPills: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  distTagText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 12,
    color: '#5F5E5E',
  },
  distKmPill: {
    backgroundColor: '#FEF3C7',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  distKmPillText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 11.5,
    color: '#755B00',
  },
  // Route Pass Yellow Header & Cards
  yellowHeader: {
    backgroundColor: COLORS.brandYellow,
    paddingTop: 14,
    paddingBottom: 16,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#000000',
    shadowOpacity: 0.05,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  whiteCircleBack: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOpacity: 0.05,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  yellowHeaderTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 20,
    letterSpacing: -0.5,
    color: '#17233C',
  },
  headerSpacer: {
    width: 44,
  },
  topHeroRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  topHeroCol: {
    flex: 1,
    gap: 6,
  },
  quickBookingPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFF3CD',
    borderRadius: 9999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  quickBookingText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 10.5,
    letterSpacing: 0.5,
    color: '#755B00',
  },
  heroQuestion: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 22,
    lineHeight: 28,
    color: '#1A1C1C',
  },
  heroHint: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13,
    lineHeight: 18,
    color: '#5F5E5E',
  },
  cornerCarBox: {
    width: 64,
    height: 64,
    borderRadius: 16,
    backgroundColor: '#FFF9C4',
    borderWidth: 1,
    borderColor: 'rgba(245, 230, 162, 0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    shadowColor: '#000000',
    shadowOpacity: 0.05,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  cornerCarPinBadge: {
    position: 'absolute',
    right: -4,
    top: -4,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.brandYellow,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOpacity: 0.08,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  rideOptionCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    borderRadius: 16,
    padding: 14,
    backgroundColor: '#FFFFFF',
  },
  rideOptionSelected: {
    borderWidth: 1.5,
    borderColor: COLORS.brandYellow,
    backgroundColor: '#FFFDF5',
  },
  rideOptionIdle: {
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  rideIconBadge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#FFF8E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rideOptionBody: {
    flex: 1,
    gap: 4,
  },
  rideTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  rideOptionTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 15.5,
    color: '#1A1C1C',
  },
  popularPill: {
    backgroundColor: '#FDE68A',
    borderRadius: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  popularPillText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 9.5,
    color: '#755B00',
  },
  roundTripPill: {
    backgroundColor: '#F3F4F6',
    borderRadius: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  roundTripPillText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 9.5,
    color: '#4B5563',
  },
  rideOptionSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12.5,
    color: '#5F5E5E',
  },
  rideOptionMeta: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    color: '#6B7280',
  },
  savingsTagBox: {
    backgroundColor: '#FFF8E1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginTop: 2,
  },
  savingsTagText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 11.5,
    color: '#755B00',
  },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  radioActive: {
    borderWidth: 2,
    borderColor: COLORS.brandYellow,
  },
  radioIdle: {
    borderWidth: 1.5,
    borderColor: '#D1D5DB',
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#1A1C1C',
  },
  guaranteeCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 14,
    padding: 14,
  },
  guaranteeIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#FFF3CD',
    alignItems: 'center',
    justifyContent: 'center',
  },
  guaranteeBody: {
    flex: 1,
    gap: 2,
  },
  guaranteeTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 13,
    color: '#1A1C1C',
  },
  guaranteeSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    lineHeight: 16,
    color: '#5F5E5E',
  },
  // Schedule View
  scheduleScrollContent: {
    paddingTop: 18,
    paddingBottom: 14,
  },
  scheduleHeroRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 14,
  },
  readyWhenPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFF9C4',
    borderWidth: 1,
    borderColor: '#F5E6A2',
    borderRadius: 9999,
    paddingHorizontal: 11,
    paddingVertical: 3,
  },
  sparkleGlyph: {
    fontSize: 12,
    lineHeight: 16,
    color: '#785900',
  },
  readyWhenText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 11,
    letterSpacing: 0.28,
    color: '#785900',
  },
  scheduleHeroQuestion: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 23,
    lineHeight: 30,
    letterSpacing: -0.5,
    color: '#1A1C1C',
    marginTop: 2,
  },
  stopCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.04)',
    shadowColor: '#000000',
    shadowOpacity: 0.05,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  pickupIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#F3F3F3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dropIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 218, 214, 0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stopCardBody: {
    flex: 1,
    gap: 2,
  },
  stopCardCap: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 11.5,
    letterSpacing: 0.6,
    color: '#5F5E5E',
  },
  stopCardTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 17,
    lineHeight: 22,
    color: '#1A1C1C',
  },
  stopCardSub: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 12,
    lineHeight: 16,
    color: '#5F5E5E',
  },
  routeMapPreviewCard: {
    height: 136,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    marginTop: 10,
  },
  stopInlineInput: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 16,
    color: '#1A1C1C',
    paddingVertical: 2,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.brandYellow,
  },
  routeConnectorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingLeft: 28,
    paddingVertical: 6,
  },
  routeDotsCol: {
    alignItems: 'center',
    gap: 4,
  },
  routeDotItem: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#E2DFDE',
  },
  estRouteLabel: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 12,
    letterSpacing: 0.4,
    color: '#5F5E5E',
  },
  timeCardYellow: {
    backgroundColor: '#FFF9C4',
    borderRadius: 16,
    padding: 12,
    gap: 8,
    marginBottom: 10,
    shadowColor: '#000000',
    shadowOpacity: 0.04,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  returnTimeCard: {
    backgroundColor: 'rgba(255, 249, 196, 0.7)',
    borderWidth: 1,
    borderColor: 'rgba(245, 230, 162, 0.8)',
    borderRadius: 16,
    padding: 12,
    gap: 8,
    marginTop: 10,
    shadowColor: '#000000',
    shadowOpacity: 0.05,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  timeEyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  timeCardMain: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  timeEyebrow: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12,
    letterSpacing: 0.6,
    color: '#4F4632',
  },
  timeEyebrowGold: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.6,
    color: '#9D4400',
  },
  timeValue: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 23,
    lineHeight: 30,
    letterSpacing: -0.6,
    color: '#1A1C1C',
  },
  tapEditBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.8)',
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  tapEditText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 12,
    color: '#785900',
  },
  slotRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  slotChip: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#E5DEC9',
  },
  slotChipActive: {
    backgroundColor: COLORS.brandYellow,
    borderColor: COLORS.brandYellow,
  },
  slotChipText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12,
    color: '#1A1C1C',
  },
  errorText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: '#BA1A1A',
  },
  footer: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#EEEEEE',
    paddingTop: 12,
    paddingBottom: 16,
    gap: 6,
  },
  yellowBtn: {
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.brandYellow,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  yellowBtnText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 15.5,
    color: '#1A1C1C',
  },
  cancelCaption: {
    textAlign: 'center',
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11,
    color: '#6B7280',
  },
  scheduleFooter: {
    backgroundColor: '#FFFFFF',
    paddingTop: 8,
    paddingBottom: 14,
    gap: 10,
  },
  scheduleContinueBtn: {
    height: 54,
    borderRadius: 16,
    backgroundColor: COLORS.brandYellow,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: COLORS.brandYellow,
    shadowOpacity: 0.35,
    shadowRadius: 7,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  scheduleContinueBtnText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 17,
    letterSpacing: 0.4,
    color: '#17233C',
  },
  trustMicrocopyCol: {
    alignItems: 'center',
    gap: 2,
  },
  trustMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  trustMainText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 12,
    color: '#1A1C1C',
  },
  trustSubText: {
    textAlign: 'center',
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11,
    color: '#5F5E5E',
  },
});
