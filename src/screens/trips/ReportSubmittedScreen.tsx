import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { FigmaIcon, ScreenContainer } from '@/components';
import { COLORS, FONT_FAMILIES } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'ReportSubmitted'>;

/**
 * Report submitted success screen matching Figma Prototype node `1524:543`.
 */
export function ReportSubmittedScreen({ navigation }: Props) {
  const { lastSubmittedTicket } = useAppState();

  return (
    <ScreenContainer backgroundColor="#F9F9F9" edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Success</Text>
      </View>

      <View style={styles.contentCanvas}>
        <View style={styles.visualCircle}>
          <FigmaIcon name="rep-done-check" width={33} height={24} />
        </View>
        <Text style={styles.title}>Report submitted</Text>
        <Text style={styles.subtitle}>
          Thanks for letting us know. We’ll review your feedback and take the necessary action.
        </Text>
        {lastSubmittedTicket ? (
          <Text style={styles.refNote}>{`Reference: ${lastSubmittedTicket.ticketId}`}</Text>
        ) : null}
      </View>

      <View style={styles.bottomBar}>
        <Pressable
          onPress={() =>
            navigation.reset({
              index: 0,
              routes: [{ name: 'MainTabs', params: { screen: 'TripsTab' } }],
            })
          }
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
    height: 64,
    backgroundColor: '#F9F9F9',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  headerTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 24,
    lineHeight: 32,
    color: '#1A1C1C',
  },
  contentCanvas: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingBottom: 96,
  },
  visualCircle: {
    width: 96,
    height: 96,
    borderRadius: 9999,
    backgroundColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 32,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 1,
    elevation: 1,
  },
  title: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 28,
    lineHeight: 36,
    color: '#1A1C1C',
    textAlign: 'center',
    marginBottom: 12,
  },
  subtitle: {
    maxWidth: 320,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 16,
    lineHeight: 24,
    color: '#4E4633',
    textAlign: 'center',
  },
  refNote: {
    marginTop: 12,
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 12,
    color: '#755B00',
  },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#F9F9F9',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 24,
  },
  doneBtn: {
    height: 48,
    borderRadius: 8,
    backgroundColor: '#1A1C1C',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 3,
  },
  doneBtnText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 13,
    lineHeight: 18,
    color: '#F9F9F9',
  },
  pressed: {
    opacity: 0.85,
  },
});
