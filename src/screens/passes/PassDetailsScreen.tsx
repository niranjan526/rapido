import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { FigmaIcon, ScreenContainer } from '@/components';
import { PASS_PLANS_CATALOG } from '@/constants/appCatalog';
import { COLORS, FONT_FAMILIES } from '@/constants/theme';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'PassDetails'>;

/**
 * Captain Broadcast Confirmation screen matching Figma Prototype `Pass Request Sent!` (`3047-6720`).
 */
export function PassDetailsScreen({ navigation, route }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const { planId, passType, kmLimit, tier, vehicleId } = route.params;

  const plan =
    PASS_PLANS_CATALOG.find((item) => item.id === planId) ?? PASS_PLANS_CATALOG[0];

  return (
    <ScreenContainer backgroundColor="#FFFFFF" edges={['top', 'bottom']}>
      {/* Yellow Header matching Figma 3047-6720 */}
      <View
        style={[styles.yellowHeader, { paddingHorizontal: horizontalPadding }]}
      >
        <Pressable
          onPress={() => navigation.goBack()}
          hitSlop={8}
          accessibilityRole="button"
          style={({ pressed }) => [styles.whiteCircleBtn, pressed && styles.pressed]}
        >
          <FigmaIcon name="cb-back" width={13} height={13} />
        </Pressable>
        <Text style={styles.yellowHeaderTitle}>Ultra Rapido</Text>
        <Pressable
          onPress={() => navigation.navigate('Notifications')}
          hitSlop={8}
          style={({ pressed }) => [styles.whiteCircleBtn, pressed && styles.pressed]}
        >
          <FigmaIcon name="cb-bell" width={14} height={17} />
        </Pressable>
      </View>

      <ScrollView
        style={styles.scrollBody}
        contentContainerStyle={[
          styles.content,
          { paddingHorizontal: horizontalPadding },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Broadcast Graphic Box matching Figma step_127.png */}
        <View style={styles.broadcastCard}>
          <View style={styles.captainPillTopLeft}>
            <View style={styles.captainAvatarDark}>
              <Ionicons name="person" size={12} color={COLORS.brandYellow} />
            </View>
            <Text style={styles.captainText}>Raj ★ 4.9</Text>
          </View>

          <View style={styles.captainPillTopRight}>
            <View style={styles.captainAvatarDark}>
              <Ionicons name="bicycle" size={12} color={COLORS.brandYellow} />
            </View>
            <Text style={styles.captainText}>Suresh ★ 4.8</Text>
          </View>

          <View style={styles.phoneHub}>
            <View style={styles.hubBadge}>
              <Text style={styles.hubBadgeText}>BROADCAST</Text>
            </View>
            <View style={styles.hubIconCircle}>
              <Ionicons name="radio" size={20} color="#755B00" />
            </View>
            <View style={styles.hubOnlinePill}>
              <View style={styles.onlineDot} />
              <Text style={styles.hubOnlineText}>3 ONLINE</Text>
            </View>
          </View>

          <View style={styles.captainPillBottomRight}>
            <Text style={styles.captainText}>Vikram ★ 4.9</Text>
          </View>
        </View>

        <View style={styles.headlineBlock}>
          <Text style={styles.title}>Pass Request Sent!</Text>
          <Text style={styles.subtitle}>
            Your request for a pass has been broadcasted to verified captains on your route.
          </Text>
        </View>

        {/* What happens next Timeline Card */}
        <View style={styles.timelineCard}>
          <View style={styles.timelineHeaderRow}>
            <Text style={styles.timelineTitle}>What happens next?</Text>
            <View style={styles.etaPill}>
              <Ionicons name="time-outline" size={11} color="#755B00" />
              <Text style={styles.etaPillText}>Typically accepts within 2 hrs</Text>
            </View>
          </View>

          {/* Step 1 */}
          <View style={styles.stepRow}>
            <View style={styles.stepTrackCol}>
              <View style={styles.stepIconYellow}>
                <Ionicons name="megaphone" size={14} color="#1A1C1C" />
              </View>
              <View style={styles.stepConnector} />
            </View>
            <View style={styles.stepBody}>
              <View style={styles.stepTopLine}>
                <Text style={styles.stepTitle}>Step 1: Broadcasted</Text>
                <View style={styles.activeBadgeGreen}>
                  <Text style={styles.activeBadgeText}>• ACTIVE</Text>
                </View>
              </View>
              <Text style={styles.stepDesc}>
                Captains along your route are reviewing your commute slot.
              </Text>
            </View>
          </View>

          {/* Step 2 */}
          <View style={styles.stepRow}>
            <View style={styles.stepTrackCol}>
              <View style={styles.stepIconGrey}>
                <Ionicons name="shield-checkmark-outline" size={14} color="#6B7280" />
              </View>
              <View style={styles.stepConnector} />
            </View>
            <View style={styles.stepBody}>
              <View style={styles.stepTopLine}>
                <Text style={styles.stepTitle}>Step 2: Captain Confirms</Text>
                <Text style={styles.stepRightNote}>~within 2–4 hrs</Text>
              </View>
              <Text style={styles.stepDesc}>
                Once accepted, your dedicated captain profile is assigned.
              </Text>
            </View>
          </View>

          {/* Step 3 */}
          <View style={styles.stepRow}>
            <View style={styles.stepTrackCol}>
              <View style={styles.stepIconGrey}>
                <Ionicons name="card-outline" size={14} color="#6B7280" />
              </View>
            </View>
            <View style={styles.stepBody}>
              <View style={styles.stepTopLine}>
                <Text style={styles.stepTitle}>Step 3: Pay & Ride</Text>
                <Text style={styles.stepRightNote}>Instant Activation</Text>
              </View>
              <Text style={styles.stepDesc}>
                Pay via UPI or card to lock in discounts for tomorrow&apos;s rides.
              </Text>
            </View>
          </View>
        </View>

        {/* Blue Notification Banner */}
        <View style={styles.smsBanner}>
          <Ionicons name="notifications" size={18} color="#2563EB" />
          <Text style={styles.smsText}>
            We&apos;ll send an instant SMS & WhatsApp notification as soon as a captain accepts.
          </Text>
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingHorizontal: horizontalPadding }]}>
        <Pressable
          onPress={() => navigation.navigate('MainTabs', { screen: 'HomeTab' })}
          accessibilityRole="button"
          style={({ pressed }) => [styles.yellowBtn, pressed && styles.pressed]}
        >
          <Text style={styles.yellowBtnText}>Back to Home</Text>
          <Ionicons name="arrow-forward" size={17} color="#1A1C1C" />
        </Pressable>

        <Pressable
          onPress={() =>
            navigation.navigate('PassPayment', {
              planId: plan.id,
              amountInr: plan.priceInr,
              passType,
              kmLimit,
              tier,
              vehicleId,
            })
          }
          hitSlop={6}
          style={({ pressed }) => [styles.checkoutLinkBtn, pressed && styles.pressed]}
        >
          <Text style={styles.checkoutLinkText}>
            Preview Payment Checkout →
          </Text>
        </Pressable>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  yellowHeader: {
    backgroundColor: COLORS.brandYellow,
    paddingVertical: 14,
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  whiteCircleBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  yellowHeaderTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 17,
    color: '#1A1C1C',
  },
  pressed: { opacity: 0.82 },
  scrollBody: { flex: 1 },
  content: {
    paddingTop: 16,
    paddingBottom: 24,
    gap: 14,
  },
  broadcastCard: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 18,
    padding: 16,
    minHeight: 146,
    alignItems: 'center',
    justifyContent: 'center',
  },
  captainPillTopLeft: {
    position: 'absolute',
    top: 14,
    left: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    borderRadius: 9999,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: '#F3EAD0',
  },
  captainPillTopRight: {
    position: 'absolute',
    top: 22,
    right: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    borderRadius: 9999,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: '#F3EAD0',
  },
  captainPillBottomRight: {
    position: 'absolute',
    bottom: 12,
    right: 18,
    backgroundColor: '#FFFFFF',
    borderRadius: 9999,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: '#F3EAD0',
  },
  captainAvatarDark: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#1A1C1C',
    alignItems: 'center',
    justifyContent: 'center',
  },
  captainText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 10.5,
    color: '#1A1C1C',
  },
  phoneHub: {
    width: 84,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 2,
    borderColor: '#1A1C1C',
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 6,
  },
  hubBadge: {
    backgroundColor: COLORS.brandYellow,
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  hubBadgeText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 8.5,
    color: '#1A1C1C',
  },
  hubIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FFF3CD',
    alignItems: 'center',
    justifyContent: 'center',
  },
  hubOnlinePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#DCFCE7',
    borderRadius: 9999,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  onlineDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#16A34A',
  },
  hubOnlineText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 8,
    color: '#15803D',
  },
  headlineBlock: {
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
  },
  title: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 22,
    color: '#1A1C1C',
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13,
    lineHeight: 19,
    color: '#5F5E5E',
    textAlign: 'center',
  },
  timelineCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 16,
    padding: 14,
    gap: 12,
  },
  timelineHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  timelineTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 14,
    color: '#1A1C1C',
  },
  etaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 9999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  etaPillText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 10,
    color: '#755B00',
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  stepTrackCol: {
    alignItems: 'center',
    width: 28,
  },
  stepIconYellow: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepIconGrey: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepConnector: {
    width: 1.5,
    height: 26,
    backgroundColor: '#E5E7EB',
    marginTop: 4,
  },
  stepBody: {
    flex: 1,
    gap: 2,
    paddingBottom: 6,
  },
  stepTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  stepTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 13,
    color: '#1A1C1C',
  },
  activeBadgeGreen: {
    backgroundColor: '#DCFCE7',
    borderRadius: 9999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  activeBadgeText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 9.5,
    color: '#15803D',
  },
  stepRightNote: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11,
    color: '#6B7280',
  },
  stepDesc: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    lineHeight: 16,
    color: '#5F5E5E',
  },
  smsBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#EFF6FF',
    borderRadius: 12,
    padding: 12,
  },
  smsText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 11.5,
    lineHeight: 16,
    color: '#1E3A8A',
  },
  footer: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#EEEEEE',
    paddingTop: 10,
    paddingBottom: 16,
    gap: 8,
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
  checkoutLinkBtn: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  checkoutLinkText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12.5,
    color: '#755B00',
  },
});
