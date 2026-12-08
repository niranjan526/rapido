import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';

type HeaderVariant = 'back' | 'brand' | 'title';

interface AppHeaderProps {
  variant?: HeaderVariant;
  title?: string;
  onBackPress?: () => void;
  avatarUri?: string;
  rightElement?: React.ReactNode;
  backgroundColor?: string;
  showBottomBorder?: boolean;
  uppercaseBrand?: boolean;
}

/**
 * Top app bar matching the Figma back-navigation, brand-avatar, and centered-title headers.
 */
export function AppHeader({
  variant = 'back',
  title = 'Ultra Rapido',
  onBackPress,
  avatarUri,
  rightElement,
  backgroundColor = COLORS.canvasLight,
  showBottomBorder = false,
  uppercaseBrand = false,
}: AppHeaderProps) {
  const { isVeryCompact, horizontalPadding } = useResponsiveLayout();

  if (variant === 'brand') {
    return (
      <View
        style={[
          styles.container,
          { backgroundColor, paddingHorizontal: horizontalPadding },
          showBottomBorder && styles.bottomBorder,
        ]}
      >
        <View style={styles.brandRow}>
          <View style={styles.avatarWrap}>
            {avatarUri ? (
              <Image source={{ uri: avatarUri }} style={styles.avatarImage} />
            ) : (
              <Ionicons name="person" size={18} color={COLORS.textSecondary} />
            )}
          </View>
          <Text
            style={[
              styles.brandText,
              isVeryCompact && styles.brandTextCompact,
              uppercaseBrand && styles.brandTextUppercase,
            ]}
            numberOfLines={1}
          >
            {title}
          </Text>
        </View>
        {rightElement ? <View style={styles.rightSlot}>{rightElement}</View> : null}
      </View>
    );
  }

  if (variant === 'title') {
    return (
      <View
        style={[
          styles.container,
          styles.centeredContainer,
          { backgroundColor, paddingHorizontal: horizontalPadding },
          showBottomBorder && styles.bottomBorder,
        ]}
      >
        <Text
          style={[styles.brandCenterText, isVeryCompact && styles.brandCenterCompact]}
          numberOfLines={1}
        >
          {title}
        </Text>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.container,
        { backgroundColor, paddingHorizontal: horizontalPadding },
        showBottomBorder && styles.bottomBorder,
      ]}
    >
      <Pressable
        onPress={onBackPress}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="Go back"
        style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
      >
        <Ionicons name="arrow-back" size={20} color={COLORS.textPrimary} />
      </Pressable>
      <Text
        style={[styles.backTitle, isVeryCompact && styles.backTitleCompact]}
        numberOfLines={1}
      >
        {title}
      </Text>
      <View style={styles.rightPlaceholder}>{rightElement}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 56,
    paddingHorizontal: SPACING.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  centeredContainer: {
    justifyContent: 'center',
  },
  bottomBorder: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    flex: 1,
  },
  avatarWrap: {
    width: 36,
    height: 36,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surfaceChip,
    borderWidth: 1.5,
    borderColor: COLORS.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  brandText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 24,
    lineHeight: 30,
    letterSpacing: -0.5,
    color: COLORS.textPrimary,
  },
  brandTextCompact: {
    fontSize: 20,
    lineHeight: 26,
  },
  brandTextUppercase: {
    fontFamily: FONT_FAMILIES.plusJakartaBold,
    fontSize: 22,
    letterSpacing: 0.2,
    textTransform: 'uppercase',
    color: COLORS.textDark,
  },
  brandCenterText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 26,
    lineHeight: 32,
    letterSpacing: -0.8,
    color: COLORS.textPrimary,
  },
  brandCenterCompact: {
    fontSize: 22,
    lineHeight: 28,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backTitle: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 20,
    lineHeight: 26,
    color: COLORS.textDark,
    textAlign: 'center',
    marginHorizontal: SPACING.sm,
  },
  backTitleCompact: {
    fontSize: 18,
    lineHeight: 24,
  },
  rightPlaceholder: {
    minWidth: 40,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  rightSlot: {
    marginLeft: SPACING.sm,
  },
  pressed: {
    opacity: 0.65,
  },
});
