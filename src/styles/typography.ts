import { TextStyle } from 'react-native';

import { COLORS, FONT_FAMILIES } from '@/constants/theme';

export const TYPOGRAPHY: Record<string, TextStyle> = {
  heroHeadline: {
    fontFamily: FONT_FAMILIES.interExtraBold,
    fontSize: 42,
    lineHeight: 50,
    letterSpacing: -1.0,
    color: COLORS.white,
    textTransform: 'uppercase',
  },
  brandTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 28,
    lineHeight: 36,
    letterSpacing: -0.7,
    color: COLORS.textPrimary,
  },
  headerBrandUpper: {
    fontFamily: FONT_FAMILIES.plusJakartaBold,
    fontSize: 22,
    lineHeight: 28,
    color: COLORS.textDark,
  },
  screenHeading: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 28,
    lineHeight: 36,
    letterSpacing: -0.56,
    color: COLORS.textDark,
  },
  headerTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 20,
    lineHeight: 28,
    color: COLORS.textPrimary,
  },
  sectionTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 18,
    lineHeight: 24,
    color: COLORS.textPrimary,
  },
  cardTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 16,
    lineHeight: 22,
    color: COLORS.textPrimary,
  },
  body: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 15,
    lineHeight: 22,
    color: COLORS.textSecondary,
  },
  bodyMedium: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.textPrimary,
  },
  bodySmall: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textSecondary,
  },
  sectionLabel: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: 0.65,
    color: COLORS.textSecondary,
    textTransform: 'uppercase',
  },
  button: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 15,
    lineHeight: 20,
    letterSpacing: 0.2,
    color: COLORS.brandDarkOnYellow,
  },
  caption: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 12,
    lineHeight: 16,
    color: COLORS.textSecondary,
  },
  badge: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 11,
    lineHeight: 15,
    color: COLORS.textInk,
  },
  navLabel: {
    fontFamily: FONT_FAMILIES.interSemiBold,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.4,
  },
};
