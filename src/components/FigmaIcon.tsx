import React from 'react';
import { type StyleProp, type ViewStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { FIGMA_ICONS, type FigmaIconName } from '@/constants/figmaIcons';
import { FIGMA_ICONS_EXTRA } from '@/constants/figmaIconsExtra';

export type ExtraFigmaIconName = keyof typeof FIGMA_ICONS_EXTRA;
export type AnyFigmaIconName = FigmaIconName | ExtraFigmaIconName;

const ALL_FIGMA_ICONS: Record<AnyFigmaIconName, string> = {
  ...FIGMA_ICONS,
  ...FIGMA_ICONS_EXTRA,
};

interface FigmaIconProps {
  name: AnyFigmaIconName;
  width: number;
  height: number;
  color?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * Renders original vector SVG icons exported from the Figma design using react-native-svg.
 */
export function FigmaIcon({ name, width, height, color, style }: FigmaIconProps) {
  const xml = React.useMemo(() => {
    const raw = ALL_FIGMA_ICONS[name];
    if (!color) {
      return raw;
    }
    return raw.replace(/fill="(?!none)[^"]*"/g, `fill="${color}"`);
  }, [name, color]);

  return <SvgXml xml={xml} width={width} height={height} style={style} />;
}
