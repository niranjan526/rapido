import { useWindowDimensions } from 'react-native';

export interface ResponsiveMetrics {
  width: number;
  height: number;
  windowWidth: number;
  windowHeight: number;
  showMobileFrame: boolean;
  isVeryCompact: boolean;
  isCompactMobile: boolean;
  isMobile: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  isShortScreen: boolean;
  isTightHeight: boolean;
  scale: number;
  horizontalPadding: number;
  authMaxWidth: number;
  contentMaxWidth: number;
  heroMaxWidth: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * Responsive viewport metrics powered by React Native's `useWindowDimensions()`.
 * On tablet/desktop viewports (`windowWidth >= 520`), reports the dimensions of
 * the centered mobile frame (`<= 412x915`) so all screens stay mobile-proportioned.
 */
export function useResponsiveLayout(): ResponsiveMetrics {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();

  const showMobileFrame = windowWidth >= 520;
  const width = showMobileFrame ? Math.min(windowWidth - 32, 412) : windowWidth;
  const height = showMobileFrame ? Math.min(windowHeight - 24, 915) : windowHeight;

  const isVeryCompact = width <= 360;
  const isCompactMobile = width < 400 || height < 700;
  const isMobile = true;
  const isTablet = false;
  const isDesktop = false;
  const isShortScreen = height < 700;
  const isTightHeight = height < 620;

  const scale = clamp(width / 412, 0.78, 1.05);
  const horizontalPadding = isVeryCompact ? 14 : 18;
  const authMaxWidth = width;
  const contentMaxWidth = width;
  const heroMaxWidth = width;

  return {
    width,
    height,
    windowWidth,
    windowHeight,
    showMobileFrame,
    isVeryCompact,
    isCompactMobile,
    isMobile,
    isTablet,
    isDesktop,
    isShortScreen,
    isTightHeight,
    scale,
    horizontalPadding,
    authMaxWidth,
    contentMaxWidth,
    heroMaxWidth,
  };
}
