import { Platform, ViewStyle } from 'react-native';

import { COLORS } from '@/constants/theme';

export const SHADOWS: Record<string, ViewStyle> = {
  card: Platform.select<ViewStyle>({
    android: {
      elevation: 2,
    },
    default: {
      shadowColor: COLORS.black,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.05,
      shadowRadius: 12,
    },
  }),
  cardSoft: Platform.select<ViewStyle>({
    android: {
      elevation: 1,
    },
    default: {
      shadowColor: COLORS.black,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.03,
      shadowRadius: 8,
    },
  }),
  darkCard: Platform.select<ViewStyle>({
    android: {
      elevation: 5,
    },
    default: {
      shadowColor: COLORS.black,
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.12,
      shadowRadius: 20,
    },
  }),
  buttonYellow: Platform.select<ViewStyle>({
    android: {
      elevation: 4,
    },
    default: {
      shadowColor: COLORS.brandYellow,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.35,
      shadowRadius: 7,
    },
  }),
  sheet: Platform.select<ViewStyle>({
    android: {
      elevation: 8,
    },
    default: {
      shadowColor: COLORS.black,
      shadowOffset: { width: 0, height: -4 },
      shadowOpacity: 0.08,
      shadowRadius: 10,
    },
  }),
  bottomBar: Platform.select<ViewStyle>({
    android: {
      elevation: 8,
    },
    default: {
      shadowColor: COLORS.black,
      shadowOffset: { width: 0, height: -4 },
      shadowOpacity: 0.05,
      shadowRadius: 6,
    },
  }),
};
