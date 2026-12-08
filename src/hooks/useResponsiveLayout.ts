import { useWindowDimensions } from 'react-native';

export interface ResponsiveMetrics {
  width: number;
  height: number;
  isVeryCompact: boolean;
  isCompactMobile: boolean;
  isMobile: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  isShortScreen: boolean;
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
 */
export function useResponsiveLayout(): ResponsiveMetrics {
  const { width, height } = useWindowDimensions();

  const isVeryCompact = width < 360;
  const isCompactMobile = width < 400 || height < 700;
  const isMobile = width < 768;
  const isTablet = width >= 768 && width < 1024;
  const isDesktop = width >= 1024;
  const isShortScreen = height < 700;

  const scale = clamp(width / 412, 0.78, 1.15);
  const horizontalPadding = isVeryCompact ? 14 : isMobile ? 18 : 24;
  const authMaxWidth = isMobile ? width : 460;
  const contentMaxWidth = isDesktop ? 920 : isTablet ? 680 : width;
  const heroMaxWidth = isDesktop ? 1080 : isTablet ? 640 : 480;

  return {
    width,
    height,
    isVeryCompact,
    isCompactMobile,
    isMobile,
    isTablet,
    isDesktop,
    isShortScreen,
    scale,
    horizontalPadding,
    authMaxWidth,
    contentMaxWidth,
    heroMaxWidth,
  };
}
