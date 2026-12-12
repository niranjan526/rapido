import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { type ExtraFigmaIconName, FigmaIcon, ScreenContainer } from '@/components';
import { COLORS, FONT_FAMILIES } from '@/constants/theme';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'ConfirmSafePlace'>;

const MAP_PREVIEW_IMG = require('../../../assets/images/safe-place-map.png');

const SAFE_POINT_META: Record<
  string,
  { title: string; subtitle: string; icon: ExtraFigmaIconName; areaLabel: string }
> = {
  mall: {
    title: 'Shopping Mall',
    subtitle: 'Public, well-lit area with people and security nearby.',
    icon: 'cs-mall',
    areaLabel: 'Downtown Area',
  },
  coffee: {
    title: 'Coffee Shop',
    subtitle: 'Visible seating location with staff and cameras nearby.',
    icon: 'ms-coffee',
    areaLabel: 'Main Road Plaza',
  },
  petrol: {
    title: 'Petrol Station',
    subtitle: 'Well-lit 24x7 monitored forecourt with public access.',
    icon: 'ms-petrol',
    areaLabel: 'Collectorate Junction',
  },
  police: {
    title: 'Police Station',
    subtitle: 'Official safety station monitored continuously nearby.',
    icon: 'ms-police',
    areaLabel: 'Town Station Area',
  },
};

/**
 * Confirm Safe Place screen matching Figma Prototype node `1736:2189`.
 */
export function ConfirmSafePlaceScreen({ navigation, route }: Props) {
  const placeId = route.params?.placeId ?? 'mall';
  const meta = SAFE_POINT_META[placeId] ?? SAFE_POINT_META.mall;

  return (
    <ScreenContainer backgroundColor={COLORS.white} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable
          onPress={() => navigation.goBack()}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}>
          <FigmaIcon name="cs-back" width={16} height={16} />
        </Pressable>
        <Text style={styles.headerTitle}>Confirm Safe Place</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.mainContent}>
        <View style={styles.heroCircle}>
          <FigmaIcon name="cs-pin" width={32} height={40} />
        </View>

        <Text style={styles.heroTitle}>Safe Place Confirmed</Text>
        <Text style={styles.heroSub}>
          You’ve selected a safe public location for your meeting.
        </Text>

        <View style={styles.selectedCard}>
          <View style={styles.placeIconCircle}>
            <FigmaIcon name={meta.icon} width={16} height={20} />
          </View>
          <View style={styles.placeTextCol}>
            <Text style={styles.placeTitle}>{meta.title}</Text>
            <Text style={styles.placeSub}>{meta.subtitle}</Text>
          </View>
          <View style={styles.checkBadge}>
            <FigmaIcon name="cs-check" width={11} height={8} />
          </View>
        </View>

        <View style={styles.reminderCard}>
          <View style={styles.reminderHeader}>
            <FigmaIcon name="cs-shield" width={13} height={17} />
            <Text style={styles.reminderHeading}>Stay Safe</Text>
          </View>
          <Text style={styles.reminderBody}>
            Meet in a public place, stay aware of your surroundings, and let a trusted person know where you are.
          </Text>
        </View>

        <View style={styles.mapPreviewCard}>
          <Image
            source={MAP_PREVIEW_IMG}
            style={styles.mapImg}
            resizeMode="cover"
          />
          <View style={styles.areaPill}>
            <Text style={styles.areaPillText}>{meta.areaLabel}</Text>
          </View>
        </View>
      </ScrollView>

      <View style={styles.bottomBar}>
        <Pressable
          onPress={() => navigation.navigate('SafetyCenter')}
          accessibilityRole="button"
          style={({ pressed }) => [styles.doneBtn, pressed && styles.pressed]}>
          <Text style={styles.doneBtnText}>Done</Text>
        </Pressable>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    height: 56,
    backgroundColor: '#FCF9F8',
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 1,
    elevation: 1,
  },
  backBtn: {
    width: 32,
    height: 48,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  headerTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.22,
    color: '#1C1B1B',
  },
  headerSpacer: {
    width: 32,
  },
  mainContent: {
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 108,
    alignItems: 'center',
  },
  heroCircle: {
    width: 96,
    height: 96,
    borderRadius: 9999,
    backgroundColor: 'rgba(253, 203, 45, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  heroTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.56,
    color: '#755B00',
    textAlign: 'center',
    marginBottom: 8,
  },
  heroSub: {
    maxWidth: 280,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    lineHeight: 20,
    color: '#4E4633',
    textAlign: 'center',
    marginBottom: 24,
  },
  selectedCard: {
    width: '100%',
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: 'rgba(210, 197, 172, 0.3)',
    borderRadius: 12,
    padding: 17,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 16,
    marginBottom: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 1,
    elevation: 1,
  },
  placeIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 9999,
    backgroundColor: '#EAE7E7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeTextCol: {
    flex: 1,
    gap: 4,
  },
  placeTitle: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 16,
    lineHeight: 24,
    color: '#1C1B1B',
  },
  placeSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    lineHeight: 20,
    color: '#4E4633',
  },
  checkBadge: {
    width: 24,
    height: 24,
    borderRadius: 9999,
    backgroundColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  reminderCard: {
    width: '100%',
    backgroundColor: 'rgba(253, 203, 45, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(253, 203, 45, 0.3)',
    borderRadius: 12,
    padding: 17,
    gap: 8,
    marginBottom: 24,
  },
  reminderHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  reminderHeading: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 16,
    lineHeight: 24,
    color: '#755B00',
  },
  reminderBody: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    lineHeight: 20,
    color: '#4E4633',
  },
  mapPreviewCard: {
    width: '100%',
    height: 128,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#EAE7E7',
    position: 'relative',
  },
  mapImg: {
    width: '100%',
    height: '100%',
  },
  areaPill: {
    position: 'absolute',
    left: 8,
    bottom: 8,
    backgroundColor: 'rgba(252, 249, 248, 0.92)',
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  areaPillText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.6,
    color: '#1C1B1B',
  },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#FCF9F8',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 20,
  },
  doneBtn: {
    height: 56,
    borderRadius: 12,
    backgroundColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 2,
  },
  doneBtnText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.22,
    color: '#241A00',
  },
  pressed: {
    opacity: 0.85,
  },
});
