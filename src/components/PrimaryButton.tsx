import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';

import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { SHADOWS } from '@/styles/shadows';

type ButtonVariant = 'primary' | 'pill' | 'hero' | 'secondary' | 'dark' | 'danger';

interface PrimaryButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  style?: ViewStyle;
  textStyle?: TextStyle;
}

const VARIANT_STYLES: Record<
  ButtonVariant,
  { container: ViewStyle; text: TextStyle; spinnerColor: string }
> = {
  primary: {
    container: {
      backgroundColor: COLORS.brandYellow,
      borderRadius: RADII.md,
      ...SHADOWS.buttonYellow,
    },
    text: {
      color: COLORS.brandDarkOnYellow,
      fontFamily: FONT_FAMILIES.poppinsSemiBold,
    },
    spinnerColor: COLORS.brandDarkOnYellow,
  },
  pill: {
    container: {
      backgroundColor: COLORS.brandYellow,
      borderRadius: RADII.pill,
      ...SHADOWS.cardSoft,
    },
    text: {
      color: COLORS.brandDarkOnYellow,
      fontFamily: FONT_FAMILIES.beVietnamMedium,
    },
    spinnerColor: COLORS.brandDarkOnYellow,
  },
  hero: {
    container: {
      backgroundColor: COLORS.brandHeroYellow,
      borderRadius: RADII.sm,
      borderWidth: 2,
      borderColor: COLORS.borderHeroDark,
    },
    text: {
      color: COLORS.brandDarkGoldText,
      fontFamily: FONT_FAMILIES.interBold,
      fontSize: 18,
      letterSpacing: 0.6,
      textTransform: 'uppercase',
    },
    spinnerColor: COLORS.brandDarkGoldText,
  },
  secondary: {
    container: {
      backgroundColor: COLORS.white,
      borderRadius: RADII.sm,
      borderWidth: 1,
      borderColor: COLORS.borderWarm,
      ...SHADOWS.cardSoft,
    },
    text: {
      color: COLORS.textInk,
      fontFamily: FONT_FAMILIES.poppinsSemiBold,
    },
    spinnerColor: COLORS.textInk,
  },
  dark: {
    container: {
      backgroundColor: COLORS.textInk,
      borderRadius: RADII.md,
      ...SHADOWS.card,
    },
    text: {
      color: COLORS.white,
      fontFamily: FONT_FAMILIES.poppinsSemiBold,
    },
    spinnerColor: COLORS.white,
  },
  danger: {
    container: {
      backgroundColor: COLORS.dangerRed,
      borderRadius: RADII.md,
      ...SHADOWS.card,
    },
    text: {
      color: COLORS.white,
      fontFamily: FONT_FAMILIES.poppinsSemiBold,
    },
    spinnerColor: COLORS.white,
  },
};

/**
 * Primary action button supporting all Figma button styles (pill, card CTA, hero, outlined, dark, danger).
 */
export function PrimaryButton({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  leftIcon,
  rightIcon,
  style,
  textStyle,
}: PrimaryButtonProps) {
  const palette = VARIANT_STYLES[variant];
  const isDisabled = disabled || loading;

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={({ pressed }) => [
        styles.base,
        palette.container,
        isDisabled && styles.disabled,
        pressed && !isDisabled && styles.pressed,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={palette.spinnerColor} />
      ) : (
        <View style={styles.content}>
          {leftIcon ? <View style={styles.iconLeft}>{leftIcon}</View> : null}
          <Text style={[styles.label, palette.text, textStyle]}>{label}</Text>
          {rightIcon ? <View style={styles.iconRight}>{rightIcon}</View> : null}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 48,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 15,
    lineHeight: 20,
    textAlign: 'center',
  },
  iconLeft: {
    marginRight: SPACING.sm,
  },
  iconRight: {
    marginLeft: SPACING.sm,
  },
  disabled: {
    opacity: 0.5,
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.99 }],
  },
});
