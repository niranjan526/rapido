import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { FigmaIconName } from '@/constants/figmaIcons';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { SHADOWS } from '@/styles/shadows';
import { FigmaIcon } from './FigmaIcon';

interface TabMeta {
  label: string;
  activeIcon: FigmaIconName;
  inactiveIcon: FigmaIconName;
}

/** Uniform icon box dimension applied identically to all five navigation items. */
const NAV_ICON_SIZE = 20;

const TAB_CONFIG: Record<string, TabMeta> = {
  HomeTab: {
    label: 'Home',
    activeIcon: 'nav-home',
    inactiveIcon: 'nav-home-inactive',
  },
  TripsTab: {
    label: 'Trips',
    activeIcon: 'nav-trips-active',
    inactiveIcon: 'nav-trips',
  },
  MyRidesTab: {
    label: 'My Rides',
    activeIcon: 'nav-trips-active',
    inactiveIcon: 'nav-trips',
  },
  PassesTab: {
    label: 'Passes',
    activeIcon: 'nav-passes-active',
    inactiveIcon: 'nav-passes',
  },
  WalletTab: {
    label: 'Wallet',
    activeIcon: 'nav-wallet-active',
    inactiveIcon: 'nav-wallet',
  },
  EarningsTab: {
    label: 'Earnings',
    activeIcon: 'nav-wallet-active',
    inactiveIcon: 'nav-wallet',
  },
  ProfileTab: {
    label: 'Profile',
    activeIcon: 'nav-profile-active',
    inactiveIcon: 'nav-profile',
  },
};

/**
 * Custom 5-tab bottom navigation bar matching Figma `BottomNavBar` (`2520:34`).
 */
export function BottomNavBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { isMobile } = useResponsiveLayout();

  return (
    <View
      style={[
        styles.outerBar,
        { paddingBottom: Math.max(insets.bottom, SPACING.sm) },
      ]}
    >
      <View style={[styles.container, !isMobile && styles.containerWide]}>
        {state.routes.map((route, index) => {
          const isFocused = state.index === index;
          const { options } = descriptors[route.key];
          const meta = TAB_CONFIG[route.name] ?? {
            label: options.title ?? route.name,
            activeIcon: 'nav-home' as FigmaIconName,
            inactiveIcon: 'nav-home-inactive' as FigmaIconName,
          };

          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!isFocused && !event.defaultPrevented) {
              navigation.navigate(route.name);
            }
          };

          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={isFocused ? { selected: true } : {}}
              accessibilityLabel={options.tabBarAccessibilityLabel ?? meta.label}
              onPress={onPress}
              style={({ pressed }) => [styles.tabItem, pressed && styles.pressed]}
            >
              <View style={[styles.iconSlot, isFocused && styles.iconSlotActive]}>
                <FigmaIcon
                  name={isFocused ? meta.activeIcon : meta.inactiveIcon}
                  width={NAV_ICON_SIZE}
                  height={NAV_ICON_SIZE}
                  color={isFocused ? COLORS.black : COLORS.textMuted}
                />
              </View>
              <Text
                style={[styles.label, isFocused && styles.labelActive]}
                numberOfLines={1}
              >
                {meta.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outerBar: {
    width: '100%',
    backgroundColor: COLORS.white,
    borderTopLeftRadius: RADII.md,
    borderTopRightRadius: RADII.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceMuted,
    paddingTop: SPACING.sm,
    paddingHorizontal: SPACING.sm,
    alignItems: 'center',
    ...SHADOWS.bottomBar,
  },
  container: {
    flexDirection: 'row',
    width: '100%',
  },
  containerWide: {
    maxWidth: 640,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: SPACING.xs,
    gap: 3,
  },
  iconSlot: {
    width: 44,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconSlotActive: {
    backgroundColor: COLORS.brandYellow,
  },
  label: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.3,
    textAlign: 'center',
    color: COLORS.textMuted,
  },
  labelActive: {
    color: COLORS.black,
  },
  pressed: {
    opacity: 0.75,
  },
});
