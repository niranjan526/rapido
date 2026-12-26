import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Image, Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';

import { FigmaIcon, ScreenContainer } from '@/components';
import { VEHICLE_IMAGES } from '@/constants/rideCatalog';
import { COLORS, FONT_FAMILIES } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'ShareRideDetails'>;

/**
 * Share Ride Details screen matching Figma Prototype node `1574:4`.
 */
export function ShareRideDetailsScreen({ navigation, route }: Props) {
  const { trips, trustedContacts, shareRideLink } = useAppState();
  const trip =
    trips.find((t) => t.id === route.params?.tripId) ??
    trips.find((t) => t.status === 'upcoming' || t.status === 'pending') ??
    trips[0];

  const [selectedContactId, setSelectedContactId] = useState<string | null>(
    trustedContacts[0]?.id ?? null
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);

  const selectedContact = trustedContacts.find((c) => c.id === selectedContactId);

  const handleShare = async () => {
    if (sharing) return;
    const recipient = selectedContact?.name ?? 'trusted contacts';
    let shareMessage = `Ultra Rapido Live Ride: ${trip?.vehicleName ?? 'Ride'} (${trip?.vehiclePlate ?? 'Vehicle assigned'}) from ${trip?.pickupAddress ?? 'Pickup'} to ${trip?.dropAddress ?? 'Drop'}.`;

    if (trip?.id?.startsWith('RID-')) {
      setSharing(true);
      try {
        const res = await shareRideLink(trip.id);
        if (res.ok && res.fullUrl) {
          shareMessage = `${shareMessage} Track live: ${res.fullUrl}`;
        }
      } finally {
        setSharing(false);
      }
    }

    try {
      if (
        Platform.OS === 'web' &&
        typeof navigator !== 'undefined' &&
        navigator.clipboard?.writeText
      ) {
        await navigator.clipboard.writeText(shareMessage);
        setNotice(`Live ride link copied and ready to send to ${recipient}.`);
        return;
      }
      await Share.share({ message: shareMessage });
      setNotice(`Ride tracking details shared with ${recipient}.`);
    } catch {
      setNotice(`Live ride link prepared for ${recipient}: ${shareMessage}`);
    }
  };

  return (
    <ScreenContainer backgroundColor="#F9F9F9" edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable
          onPress={() => navigation.goBack()}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}>
          <FigmaIcon name="sh-back" width={16} height={16} />
        </Pressable>
        <Text style={styles.headerTitle}>Share Ride Details</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScreenContainer
        scrollable
        backgroundColor="#F9F9F9"
        edges={[]}
        style={styles.scrollWrap}>
        <View style={styles.main}>
          <View style={styles.heroSection}>
            <View style={styles.heroCircle}>
              <FigmaIcon name="sh-shield" width={27} height={33} />
            </View>
            <Text style={styles.heroTitle}>
              {'Share your ride with\nsomeone you trust'}
            </Text>
            <Text style={styles.heroSub}>
              Let a trusted contact follow your ride in real time for added safety.
            </Text>
          </View>

          <View style={styles.rideCard}>
            <View style={styles.rideTopRow}>
              <View style={styles.rideProgressLeft}>
                <FigmaIcon name="sh-route" width={15} height={15} />
                <Text style={styles.rideProgressText}>Ride in progress</Text>
              </View>
              <View style={styles.activeBadge}>
                <View style={styles.activeDot} />
                <Text style={styles.activeBadgeText}>Ride is active</Text>
              </View>
            </View>

            <View style={styles.rideMiddleRow}>
              <View style={styles.bikeThumbBox}>
                <Image
                  source={VEHICLE_IMAGES[trip?.vehicleId ?? 'bike'] ?? VEHICLE_IMAGES.bike}
                  style={styles.bikeImg}
                  resizeMode="contain"
                />
              </View>
              <View style={styles.vehicleTextCol}>
                <Text style={styles.vehicleLabel}>
                  {trip?.vehicleName ? trip.vehicleName.toUpperCase() : 'BIKE'}
                </Text>
                <Text style={styles.plateLabel}>
                  {trip?.vehiclePlate ?? 'Pending assignment'}
                </Text>
              </View>
            </View>

            <View style={styles.rideBottomRow}>
              <View style={styles.routeSnippet}>
                <View style={styles.dotDark} />
                <Text style={styles.pickupText}>Pickup</Text>
                <FigmaIcon name="sh-arrow" width={9} height={9} />
                <View style={styles.dotYellow} />
                <Text style={styles.destText}>Destination</Text>
              </View>
              <View style={styles.etaChip}>
                <FigmaIcon name="sh-clock" width={13} height={13} />
                <Text style={styles.etaText}>12 min</Text>
              </View>
            </View>
          </View>

          <View style={styles.contactsSection}>
            <Text style={styles.sectionLabel}>SHARE WITH A TRUSTED CONTACT</Text>

            <Pressable
              onPress={() => navigation.navigate('AddTrustedContact')}
              accessibilityRole="button"
              style={({ pressed }) => [styles.actionRowCard, pressed && styles.pressed]}>
              <View style={styles.rowLeft}>
                <View style={styles.rowCircle}>
                  <FigmaIcon name="sh-add" width={22} height={16} />
                </View>
                <View style={styles.rowTextCol}>
                  <Text style={styles.rowTitle}>Select from your contacts</Text>
                  <Text style={styles.rowSub}>Quickly add someone you trust</Text>
                </View>
              </View>
              <FigmaIcon name="sh-chev" width={7} height={12} />
            </Pressable>

            <Pressable
              onPress={() => {
                if (trustedContacts.length > 0) {
                  const idx = trustedContacts.findIndex(
                    (c) => c.id === selectedContactId
                  );
                  const next = trustedContacts[(idx + 1) % trustedContacts.length];
                  setSelectedContactId(next.id);
                  setNotice(null);
                } else {
                  navigation.navigate('TrustedContacts');
                }
              }}
              accessibilityRole="button"
              style={({ pressed }) => [styles.actionRowCard, pressed && styles.pressed]}>
              <View style={styles.rowLeft}>
                <View style={styles.rowCircle}>
                  <FigmaIcon name="sh-add" width={22} height={16} />
                </View>
                <View style={styles.rowTextCol}>
                  <Text style={styles.rowTitle}>
                    {selectedContact
                      ? `from trusted people (${selectedContact.name})`
                      : 'from trusted people'}
                  </Text>
                  <Text style={styles.rowSub}>Quickly add someone you trust</Text>
                </View>
              </View>
              <FigmaIcon name="sh-chev" width={7} height={12} />
            </Pressable>
          </View>

          {notice ? (
            <View style={styles.noticeBox}>
              <Text style={styles.noticeText}>{notice}</Text>
            </View>
          ) : null}
        </View>
      </ScreenContainer>

      <View style={styles.stickyBottom}>
        <Pressable
          onPress={() => void handleShare()}
          disabled={sharing}
          accessibilityRole="button"
          style={({ pressed }) => [styles.shareBtn, pressed && styles.pressed]}>
          <FigmaIcon name="sh-btn" width={15} height={17} />
          <Text style={styles.shareBtnText}>
            {sharing ? 'GENERATING LINK...' : 'SHARE RIDE DETAILS'}
          </Text>
        </Pressable>
        <View style={styles.secureRow}>
          <FigmaIcon name="sh-lock" width={11} height={14} />
          <Text style={styles.secureText}>
            Your driver, vehicle, route, and live ride status will be shared securely.
          </Text>
        </View>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    height: 56,
    backgroundColor: '#F9F9F9',
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 9999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 24,
    lineHeight: 32,
    color: '#1A1C1C',
  },
  headerSpacer: {
    width: 40,
  },
  scrollWrap: {
    flex: 1,
  },
  main: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 156,
    gap: 28,
  },
  heroSection: {
    alignItems: 'center',
    gap: 8,
  },
  heroCircle: {
    width: 80,
    height: 80,
    borderRadius: 9999,
    backgroundColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  heroTitle: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 28,
    lineHeight: 36,
    color: '#1A1C1C',
    textAlign: 'center',
  },
  heroSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 16,
    lineHeight: 24,
    color: '#5F5E5E',
    textAlign: 'center',
  },
  rideCard: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#EEEEEE',
    borderRadius: 12,
    padding: 17,
    gap: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  rideTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 13,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E2E2',
  },
  rideProgressLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  rideProgressText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13,
    lineHeight: 18,
    color: '#1A1C1C',
  },
  activeBadge: {
    backgroundColor: '#E6F4EA',
    borderRadius: 9999,
    paddingHorizontal: 8,
    paddingVertical: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  activeDot: {
    width: 8,
    height: 8,
    borderRadius: 9999,
    backgroundColor: '#137333',
  },
  activeBadgeText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 11,
    lineHeight: 16,
    letterSpacing: 0.44,
    color: '#137333',
  },
  rideMiddleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 6,
  },
  bikeThumbBox: {
    width: 48,
    height: 48,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  bikeImg: {
    width: 44,
    height: 44,
  },
  vehicleTextCol: {
    gap: 2,
  },
  vehicleLabel: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 16,
    lineHeight: 24,
    color: '#1A1C1C',
  },
  plateLabel: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 13,
    lineHeight: 18,
    color: '#5F5E5E',
  },
  rideBottomRow: {
    paddingTop: 13,
    borderTopWidth: 1,
    borderTopColor: '#E2E2E2',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  routeSnippet: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dotDark: {
    width: 8,
    height: 8,
    borderRadius: 9999,
    backgroundColor: '#1A1C1C',
  },
  pickupText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 13,
    color: '#5F5E5E',
  },
  dotYellow: {
    width: 8,
    height: 8,
    borderRadius: 9999,
    backgroundColor: COLORS.brandYellow,
  },
  destText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 13,
    color: '#1A1C1C',
  },
  etaChip: {
    backgroundColor: '#F3F3F3',
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  etaText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 13,
    lineHeight: 18,
    color: '#1A1C1C',
  },
  contactsSection: {
    gap: 12,
  },
  sectionLabel: {
    paddingLeft: 8,
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: 0.65,
    color: '#5F5E5E',
    textTransform: 'uppercase',
  },
  actionRowCard: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#EEEEEE',
    borderRadius: 12,
    padding: 17,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    flex: 1,
  },
  rowCircle: {
    width: 48,
    height: 48,
    borderRadius: 9999,
    backgroundColor: 'rgba(253, 203, 45, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTextCol: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 16,
    lineHeight: 24,
    color: '#1A1C1C',
  },
  rowSub: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 13,
    lineHeight: 18,
    color: '#5F5E5E',
  },
  noticeBox: {
    backgroundColor: '#FFF9E6',
    borderWidth: 1,
    borderColor: '#FDEBB3',
    borderRadius: 12,
    padding: 14,
  },
  noticeText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 13,
    lineHeight: 19,
    color: '#755B00',
  },
  stickyBottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 24,
    gap: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 6,
  },
  shareBtn: {
    height: 56,
    borderRadius: 12,
    backgroundColor: COLORS.brandYellow,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 2,
  },
  shareBtnText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: 0.325,
    color: '#6F5600',
  },
  secureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 8,
  },
  secureText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 11,
    lineHeight: 15.13,
    letterSpacing: 0.44,
    color: '#5F5E5E',
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.85,
  },
});
