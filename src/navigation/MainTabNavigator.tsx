import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import React from 'react';

import { BottomNavBar } from '@/components';
import { DashboardScreen } from '@/screens/home';
import { PassesScreen } from '@/screens/passes';
import { ProfileScreen } from '@/screens/profile';
import { TripsScreen } from '@/screens/trips';
import { WalletScreen } from '@/screens/wallet';
import {
  RiderDashboardScreen,
  RiderEarningsScreen,
  RiderMyRidesScreen,
  RiderPassesScreen,
  RiderProfileScreen,
} from '@/screens/rider';
import { useAppState } from '@/hooks/AppStateContext';
import type { MainTabParamList } from '@/types';

const Tab = createBottomTabNavigator<MainTabParamList>();

export function MainTabNavigator() {
  const { appRole } = useAppState();

  if (appRole === 'captain') {
    return (
      <Tab.Navigator
        tabBar={(props) => <BottomNavBar {...props} />}
        screenOptions={{ headerShown: false }}
      >
        <Tab.Screen
          name="HomeTab"
          component={RiderDashboardScreen}
          options={{ title: 'Home' }}
        />
        <Tab.Screen
          name="MyRidesTab"
          component={RiderMyRidesScreen}
          options={{ title: 'My Rides' }}
        />
        <Tab.Screen
          name="PassesTab"
          component={RiderPassesScreen}
          options={{ title: 'Passes' }}
        />
        <Tab.Screen
          name="EarningsTab"
          component={RiderEarningsScreen}
          options={{ title: 'Earnings' }}
        />
        <Tab.Screen
          name="ProfileTab"
          component={RiderProfileScreen}
          options={{ title: 'Profile' }}
        />
      </Tab.Navigator>
    );
  }

  return (
    <Tab.Navigator
      tabBar={(props) => <BottomNavBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tab.Screen name="HomeTab" component={DashboardScreen} options={{ title: 'Home' }} />
      <Tab.Screen name="TripsTab" component={TripsScreen} options={{ title: 'Trips' }} />
      <Tab.Screen name="PassesTab" component={PassesScreen} options={{ title: 'Passes' }} />
      <Tab.Screen name="WalletTab" component={WalletScreen} options={{ title: 'Wallet' }} />
      <Tab.Screen name="ProfileTab" component={ProfileScreen} options={{ title: 'Profile' }} />
    </Tab.Navigator>
  );
}
