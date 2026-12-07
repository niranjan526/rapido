import { Ionicons } from '@expo/vector-icons';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { SHADOWS } from '@/styles/shadows';

interface TabMeta {
  label: string;
  activeIcon: keyof typeof Ionicons.glyphMap;
  inactiveIcon: keyof typeof Ionicons.glyphMap;
}

const TAB_CONFIG: Record<string, TabMeta> = {
  HomeTab: {
    label: 'Home',
    activeIcon: 'home',
    inactiveIcon: 'home-outline',
  },
  TripsTab: {
    label: 'Trips',
    activeIcon: 'car',
    inactiveIcon: 'car-outline',
  },
  PassesTab: {
    label: 'Passes',
    activeIcon: 'ticket',
    inactiveIcon: 'ticket-outline',
  },
  WalletTab: {
    label: 'Wallet',
    activeIcon: 'wallet',
    inactiveIcon: 'wallet-outline',
  },
  ProfileTab: {
    label: 'Profile',
    activeIcon: 'person',
    inactiveIcon: 'person-outline',
  },
};

/**
 * Custom 5-tab bottom navigation bar matching Figma `BottomNavBar` (`2520:34`).
 */
export function BottomNavBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.container,
        { paddingBottom: Math.max(insets.bottom, SPACING.sm) },
      ]}
    >
      {state.routes.map((route, index) => {
        const isFocused = state.index === index;
        const { options } = descriptors[route.key];
        const meta = TAB_CONFIG[route.name] ?? {
          label: options.title ?? route.name,
          activeIcon: 'ellipse',
          inactiveIcon: 'ellipse-outline',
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
            <Ionicons
              name={isFocused ? meta.activeIcon : meta.inactiveIcon}
              size={20}
              color={isFocused ? COLORS.black : COLORS.textMuted}
            />
            <Text style={[styles.label, isFocused && styles.labelActive]}>
              {meta.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    backgroundColor: COLORS.white,
    borderTopLeftRadius: RADII.md,
    borderTopRightRadius: RADII.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
    paddingTop: SPACING.sm,
    paddingHorizontal: SPACING.sm,
    ...SHADOWS.bottomBar,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: SPACING.xs,
    gap: 3,
  },
  label: {
    fontFamily: FONT_FAMILIES.interSemiBold,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.3,
    color: COLORS.textMuted,
  },
  labelActive: {
    color: COLORS.black,
  },
  pressed: {
    opacity: 0.75,
  },
});
