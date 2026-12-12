import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { type ExtraFigmaIconName, FigmaIcon, ScreenContainer } from '@/components';
import { COLORS, FONT_FAMILIES } from '@/constants/theme';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'MeetInSafePlace'>;

interface MeetingPointSpec {
  id: string;
  title: string;
  subtitle: string;
  icon: ExtraFigmaIconName;
  w: number;
  h: number;
}

const MEETING_POINTS: MeetingPointSpec[] = [
  {
    id: 'mall',
    title: 'Shopping Mall',
    subtitle: 'Busy public areas with security and people around.',
    icon: 'ms-mall',
    w: 16,
    h: 20,
  },
  {
    id: 'coffee',
    title: 'Coffee Shop',
    subtitle: 'Choose a visible location with staff nearby.',
    icon: 'ms-coffee',
    w: 18,
    h: 18,
  },
  {
    id: 'petrol',
    title: 'Petrol Station',
    subtitle: 'A well-lit location that is usually open and monitored.',
    icon: 'ms-petrol',
    w: 17,
    h: 18,
  },
  {
    id: 'police',
    title: 'Police Station',
    subtitle: 'Choose this option when you need a higher level of safety.',
    icon: 'ms-police',
    w: 16,
    h: 20,
  },
];

/**
 * Meet in a Safe Place screen matching Figma Prototype node `1736:1740`.
 */
export function MeetInSafePlaceScreen({ navigation }: Props) {
  const [selectedId, setSelectedId] = useState<string>('mall');

  return (
    <ScreenContainer backgroundColor={COLORS.white} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable
          onPress={() => navigation.goBack()}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}>
          <FigmaIcon name="ms-back" width={16} height={16} />
        </Pressable>
        <Text style={styles.headerTitle}>Meet in a Safe Place</Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}>
        <View style={styles.heroSection}>
          <View style={styles.heroCircle}>
            <FigmaIcon name="ms-shield" width={24} height={30} />
          </View>
          <Text style={styles.heroTitle}>Choose a Safe Meeting Point</Text>
          <Text style={styles.heroSub}>
            Meet in a well-lit, public place where other people are nearby.
          </Text>
        </View>

        <View style={styles.optionsList}>
          {MEETING_POINTS.map((point) => {
            const selected = selectedId === point.id;
            return (
              <Pressable
                key={point.id}
                onPress={() => setSelectedId(point.id)}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                style={({ pressed }) => [
                  styles.optionCard,
                  point.id === 'coffee' && styles.optionCardMutedBorder,
                  pressed && styles.pressed,
                ]}>
                <View style={styles.optionIconCircle}>
                  <FigmaIcon name={point.icon} width={point.w} height={point.h} />
                </View>
                <View style={styles.optionTextCol}>
                  <Text style={styles.optionTitle}>{point.title}</Text>
                  <Text style={styles.optionSub}>{point.subtitle}</Text>
                </View>
                <View
                  style={[
                    styles.radioCircle,
                    selected ? styles.radioActive : styles.radioInactive,
                  ]}>
                  {selected ? (
                    <FigmaIcon name="ms-check" width={11} height={8} />
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.tipBox}>
          <FigmaIcon name="ms-info" width={20} height={20} />
          <View style={styles.tipTextCol}>
            <Text style={styles.tipTitle}>Safety Tip</Text>
            <Text style={styles.tipBody}>
              Always choose a public, well-lit location and let someone you trust know where you are meeting.
            </Text>
          </View>
        </View>
      </ScrollView>

      <View style={styles.bottomSheet}>
        <Pressable
          onPress={() =>
            navigation.navigate('ConfirmSafePlace', { placeId: selectedId })
          }
          accessibilityRole="button"
          style={({ pressed }) => [styles.confirmBtn, pressed && styles.pressed]}>
          <Text style={styles.confirmBtnText}>Confirm Safe Place</Text>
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
    gap: 16,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 1,
    elevation: 1,
  },
  backBtn: {
    width: 28,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.22,
    color: '#1C1B1B',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 104,
    gap: 24,
  },
  heroSection: {
    alignItems: 'center',
  },
  heroCircle: {
    width: 80,
    height: 80,
    borderRadius: 9999,
    backgroundColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 1,
    elevation: 1,
  },
  heroTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.22,
    color: '#1C1B1B',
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
  },
  optionsList: {
    gap: 12,
  },
  optionCard: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#E5E2E1',
    borderRadius: 12,
    padding: 17,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },
  optionCardMutedBorder: {
    borderColor: '#CCCCCC',
  },
  optionIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 9999,
    backgroundColor: '#EAE7E7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionTextCol: {
    flex: 1,
    gap: 4,
  },
  optionTitle: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 16,
    lineHeight: 24,
    color: '#1C1B1B',
  },
  optionSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    lineHeight: 20,
    color: '#4E4633',
  },
  radioCircle: {
    width: 24,
    height: 24,
    borderRadius: 9999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioActive: {
    backgroundColor: COLORS.brandYellow,
    borderWidth: 2,
    borderColor: COLORS.brandYellow,
  },
  radioInactive: {
    borderWidth: 2,
    borderColor: '#D2C5AC',
    backgroundColor: COLORS.white,
  },
  tipBox: {
    backgroundColor: '#FFF9E6',
    borderWidth: 1,
    borderColor: '#FDEBB3',
    borderRadius: 12,
    padding: 17,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  tipTextCol: {
    flex: 1,
    gap: 4,
  },
  tipTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 16,
    lineHeight: 24,
    color: '#1C1B1B',
  },
  tipBody: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    lineHeight: 20,
    color: '#4E4633',
  },
  bottomSheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: COLORS.white,
    paddingHorizontal: 20,
    paddingVertical: 16,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 6,
  },
  confirmBtn: {
    height: 56,
    borderRadius: 12,
    backgroundColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 1,
    elevation: 1,
  },
  confirmBtnText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 16,
    lineHeight: 24,
    color: '#1A1A1A',
  },
  pressed: {
    opacity: 0.85,
  },
});
