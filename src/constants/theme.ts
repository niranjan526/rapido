/**
 * Core visual tokens extracted from the Figma `customer-point-of-view` design.
 * Stage 3 will extend these into full typography presets and reusable components.
 */
export const COLORS = {
  brandYellow: '#FDCB2D',
  brandHeroYellow: '#F6D32D',
  brandGoldText: '#755B00',
  brandDarkGoldText: '#6F5600',
  brandDarkOnYellow: '#241A00',

  creamSurface: '#FFF8F1',
  creamBanner: '#FFFDF0',
  creamTag: '#FFF8E1',
  creamIconBg: '#F7EDDC',

  white: '#FFFFFF',
  canvasLight: '#F9F9F9',
  canvasSoft: '#F8F8F8',
  canvasWarm: '#FBF9F9',
  sheetSurface: '#F9F9FF',
  surfaceMuted: '#F3F4F6',
  surfaceChip: '#EEEEEE',
  darkCard: '#2F3131',

  textPrimary: '#1A1C1C',
  textInk: '#1A1A1A',
  textDark: '#1F1B11',
  textSlate: '#111827',
  textSecondary: '#4E4633',
  textMuted: '#5F5E5E',
  textPlaceholder: '#6B7280',

  borderLight: '#E2E2E2',
  borderWarm: '#D2C5AC',
  borderDashed: '#D5DCE5',
  borderInput: '#D1D5DB',
  borderYellowSoft: 'rgba(253, 224, 71, 0.8)',

  successGreen: '#16A05D',
  promoTextGreen: '#059669',
  promoBgGreen: '#D1FAE5',
  safetyBlue: '#0053DB',
  safetyBlueText: '#0051D6',
  safetyBlueBg: 'rgba(219, 225, 255, 0.9)',
  dangerRed: '#DC2626',
  black: '#000000',
} as const;

export const FONT_FAMILIES = {
  poppinsRegular: 'Poppins_400Regular',
  poppinsMedium: 'Poppins_500Medium',
  poppinsSemiBold: 'Poppins_600SemiBold',
  poppinsBold: 'Poppins_700Bold',
  poppinsExtraBold: 'Poppins_800ExtraBold',

  interRegular: 'Inter_400Regular',
  interMedium: 'Inter_500Medium',
  interSemiBold: 'Inter_600SemiBold',
  interBold: 'Inter_700Bold',
  interExtraBold: 'Inter_800ExtraBold',

  beVietnamRegular: 'BeVietnamPro_400Regular',
  beVietnamMedium: 'BeVietnamPro_500Medium',
  beVietnamSemiBold: 'BeVietnamPro_600SemiBold',
  beVietnamBold: 'BeVietnamPro_700Bold',

  plusJakartaBold: 'PlusJakartaSans_700Bold',
} as const;

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const RADII = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  sheet: 24,
  pill: 9999,
} as const;
