import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';

import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { SHADOWS } from '@/styles/shadows';
import type { TripRecord } from '@/types';
import { showMobileToast } from './MobileFramePortal';
import { StatusBadge } from './StatusBadge';

interface RideOtpCardProps {
  trip: TripRecord;
  isRefreshing?: boolean;
  onRefreshOtp?: () => void;
}

/**
 * Prominent mobile-frame-safe Ride Start OTP card for Customer active booking and Trip Details.
 * Displays OTP only when assigned and awaiting ride-start verification; never fabricates a fallback OTP.
 */
export function RideOtpCard({
  trip,
  isRefreshing = false,
  onRefreshOtp,
}: RideOtpCardProps) {
  const [copied, setCopied] = useState(false);

  const shouldHide =
    trip.status === 'completed' ||
    trip.status === 'cancelled' ||
    trip.otpStatus === 'verified' ||
    !trip.driverName;

  if (shouldHide) {
    return null;
  }

  const otpDigits = trip.pinCode?.trim() ? trip.pinCode.trim().split('') : [];
  const hasOtp = otpDigits.length > 0 && trip.otpStatus !== 'expired';

  const handleCopyOtp = async () => {
    if (!trip.pinCode) return;
    const code = trip.pinCode.trim();
    try {
      if (
        Platform.OS === 'web' &&
        typeof navigator !== 'undefined' &&
        navigator.clipboard?.writeText
      ) {
        await navigator.clipboard.writeText(code);
        setCopied(true);
        showMobileToast({
          title: 'Ride OTP Copied',
          message: `OTP ${code} copied. Share it with your rider to start.`,
          tone: 'success',
        });
        setTimeout(() => setCopied(false), 2000);
        return;
      }
      await Share.share({
        message: `My Ultra Rapido ride start OTP is ${code}.`,
      });
    } catch {
      showMobileToast({
        title: 'Share OTP Verbally',
        message: `Provide ${code} directly to your rider.`,
        tone: 'info',
      });
    }
  };

  return (
    <View style={styles.card}>
      {/* High-visibility Ultra Rapido Yellow Spotlight Header */}
      <View style={styles.highlightRibbon}>
        <View style={styles.ribbonLeft}>
          <Ionicons name="key" size={15} color={COLORS.brandDarkOnYellow} />
          <Text style={styles.ribbonTitle}>RIDE START OTP</Text>
        </View>
        <View style={styles.ribbonPill}>
          <Text style={styles.ribbonPillText}>
            {hasOtp
              ? 'SHARE TO START'
              : trip.otpStatus === 'expired'
                ? 'EXPIRED'
                : isRefreshing
                  ? 'SYNCING'
                  : 'REQUIRED'}
          </Text>
        </View>
      </View>

      <View style={styles.cardBody}>
        <View style={styles.topRow}>
          <View style={styles.headingCopy}>
            <Text style={styles.heading}>
              Share this OTP with your rider to start your ride.
            </Text>
            <Text style={styles.subMeta}>
              {trip.driverName
                ? `Assigned Rider: ${trip.driverName}${trip.vehiclePlate ? ` • ${trip.vehiclePlate}` : ''}`
                : 'Rider assigned'}
            </Text>
          </View>
          {onRefreshOtp ? (
            <Pressable
              onPress={onRefreshOtp}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Refresh ride OTP"
              style={({ pressed }) => [styles.refreshBtn, pressed && styles.pressed]}
            >
              <Ionicons
                name="refresh"
                size={16}
                color={COLORS.textPrimary}
              />
            </Pressable>
          ) : null}
        </View>

        {hasOtp ? (
          <>
            <View style={styles.otpRow}>
              <View style={styles.digitsGroup}>
                {otpDigits.map((digit, index) => (
                  <View key={`${digit}-${index}`} style={styles.digitBox}>
                    <Text style={styles.digitText}>{digit}</Text>
                  </View>
                ))}
              </View>

              <Pressable
                onPress={() => void handleCopyOtp()}
                accessibilityRole="button"
                accessibilityLabel="Copy ride OTP"
                style={({ pressed }) => [
                  styles.copyBtn,
                  copied && styles.copyBtnCopied,
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons
                  name={copied ? 'checkmark' : 'copy-outline'}
                  size={15}
                  color={copied ? COLORS.white : COLORS.brandDarkOnYellow}
                />
                <Text style={[styles.copyText, copied && styles.copyTextCopied]}>
                  {copied ? 'Copied' : 'Copy OTP'}
                </Text>
              </Pressable>
            </View>

            {trip.otpExpiresAtIso ? (
              <Text style={styles.expiryNote}>
                {`Valid until ${new Date(trip.otpExpiresAtIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • Never share before your rider arrives`}
              </Text>
            ) : (
              <Text style={styles.expiryNote}>
                Verify the vehicle plate before sharing your start OTP.
              </Text>
            )}
          </>
        ) : (
          <View style={styles.unavailableBox}>
            <View style={styles.unavailableHead}>
              <StatusBadge
                label={
                  trip.otpStatus === 'expired'
                    ? 'OTP EXPIRED'
                    : isRefreshing
                      ? 'FETCHING OTP'
                      : 'OTP UNAVAILABLE'
                }
                variant={trip.otpStatus === 'expired' ? 'cancelled' : 'pending'}
              />
            </View>
            <Text style={styles.unavailableText}>
              {trip.otpStatus === 'expired'
                ? 'This ride OTP has expired. Tap refresh to request a new OTP from the server.'
                : trip.otpUnavailableReason ??
                  'Ride OTP is awaiting backend generation. Start verification cannot proceed without a server-issued OTP.'}
            </Text>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFF9DB',
    borderWidth: 2.5,
    borderColor: COLORS.brandYellow,
    borderRadius: RADII.lg,
    overflow: 'hidden',
    ...SHADOWS.buttonYellow,
  },
  highlightRibbon: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.brandYellow,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 9,
  },
  ribbonLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  ribbonTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 12.5,
    letterSpacing: 0.8,
    color: COLORS.brandDarkOnYellow,
  },
  ribbonPill: {
    backgroundColor: COLORS.textPrimary,
    borderRadius: RADII.pill,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  ribbonPillText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 10,
    letterSpacing: 0.4,
    color: COLORS.brandYellow,
  },
  cardBody: {
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  headingCopy: {
    flex: 1,
    gap: 2,
  },
  heading: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.textPrimary,
  },
  subMeta: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    color: COLORS.textSecondary,
  },
  refreshBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  otpRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
    flexWrap: 'wrap',
  },
  digitsGroup: {
    flexDirection: 'row',
    gap: 8,
  },
  digitBox: {
    width: 48,
    height: 54,
    borderRadius: RADII.md,
    backgroundColor: COLORS.textPrimary,
    borderWidth: 2,
    borderColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  digitText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 24,
    color: COLORS.brandYellow,
  },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.brandYellow,
    borderRadius: RADII.pill,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  copyBtnCopied: {
    backgroundColor: COLORS.successGreen,
  },
  copyText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12.5,
    color: COLORS.brandDarkOnYellow,
  },
  copyTextCopied: {
    color: COLORS.white,
  },
  expiryNote: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 11.5,
    color: COLORS.brandGoldText,
  },
  unavailableBox: {
    backgroundColor: '#FFFDF5',
    borderRadius: RADII.md,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: COLORS.brandYellow,
    padding: SPACING.md,
    gap: 6,
  },
  unavailableHead: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  unavailableText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.textSecondary,
  },
  pressed: {
    opacity: 0.84,
  },
});
