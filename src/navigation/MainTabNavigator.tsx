import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AppHeader, BottomNavBar, ScreenContainer } from '@/components';
import { COLORS, FONT_FAMILIES, SPACING } from '@/constants/theme';
import type { MainTabParamList } from '@/types';

const Tab = createBottomTabNavigator<MainTabParamList>();

function createTabPlaceholder(label: string) {
  return function TabPlaceholderScreen() {
    return (
      <ScreenContainer backgroundColor={COLORS.canvasLight} edges={['top']}>
        <AppHeader variant="brand" title="Ultra Rapido" />
        <View style={styles.body}>
          <Text style={styles.title}>{label}</Text>
          <Text style={styles.subtitle}>
            This tab will be populated in the upcoming Stage 4 screen batches.
          </Text>
        </View>
      </ScreenContainer>
    );
  };
}

const HomePlaceholder = createTabPlaceholder('Home Dashboard');
const TripsPlaceholder = createTabPlaceholder('Trips');
const PassesPlaceholder = createTabPlaceholder('Passes');
const WalletPlaceholder = createTabPlaceholder('Wallet');
const ProfilePlaceholder = createTabPlaceholder('Profile');

export function MainTabNavigator() {
  return (
    <Tab.Navigator
      tabBar={(props) => <BottomNavBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tab.Screen name="HomeTab" component={HomePlaceholder} options={{ title: 'Home' }} />
      <Tab.Screen name="TripsTab" component={TripsPlaceholder} options={{ title: 'Trips' }} />
      <Tab.Screen name="PassesTab" component={PassesPlaceholder} options={{ title: 'Passes' }} />
      <Tab.Screen name="WalletTab" component={WalletPlaceholder} options={{ title: 'Wallet' }} />
      <Tab.Screen name="ProfileTab" component={ProfilePlaceholder} options={{ title: 'Profile' }} />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  body: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.xxl,
    gap: SPACING.sm,
  },
  title: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 24,
    color: COLORS.textPrimary,
  },
  subtitle: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    lineHeight: 21,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
});
