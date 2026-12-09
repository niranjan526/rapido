import { NavigationContainer } from '@react-navigation/native';
import {
  createNativeStackNavigator,
  type NativeStackScreenProps,
} from '@react-navigation/native-stack';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AppHeader, ScreenContainer } from '@/components';
import { COLORS, FONT_FAMILIES, SPACING } from '@/constants/theme';
import { BookingProvider } from '@/hooks/BookingContext';
import {
  LocationSearchScreen,
  RideAcceptedScreen,
  RideCancelScreen,
  RideCompletedScreen,
  RideInProgressScreen,
  RidePaymentSelectionScreen,
  RideScheduleOptionsScreen,
  RideSearchingScreen,
  SavedPlacesScreen,
  SelectOnMapScreen,
  VehicleSelectionScreen,
} from '@/screens/booking';
import type { RootStackParamList } from '@/types';
import { AuthNavigator } from './AuthNavigator';
import { MainTabNavigator } from './MainTabNavigator';

const RootStack = createNativeStackNavigator<RootStackParamList>();

function createPendingModuleStub(title: string, batchLabel: string) {
  return function PendingModuleScreen({
    navigation,
  }: NativeStackScreenProps<RootStackParamList>) {
    return (
      <ScreenContainer backgroundColor={COLORS.canvasLight}>
        <AppHeader
          variant="back"
          title={title}
          onBackPress={() => navigation.goBack()}
        />
        <View style={stubStyles.body}>
          <Text style={stubStyles.title}>{title}</Text>
          <Text style={stubStyles.subtitle}>
            {`This screen will be implemented in ${batchLabel}.`}
          </Text>
        </View>
      </ScreenContainer>
    );
  };
}

const NotificationsStub = createPendingModuleStub('Notifications', 'Stage 4 Batch 4');
const ReportIssueStub = createPendingModuleStub('Report an Issue', 'Stage 4 Batch 4');
const SafetyCenterStub = createPendingModuleStub('Safety Center', 'Stage 4 Batch 5');

export function RootNavigator() {
  return (
    <BookingProvider>
      <NavigationContainer>
        <RootStack.Navigator
          initialRouteName="MainTabs"
          screenOptions={{ headerShown: false }}
        >
          <RootStack.Screen name="Auth" component={AuthNavigator} />
          <RootStack.Screen name="MainTabs" component={MainTabNavigator} />

          {/* Batch 2: Location & Ride Booking Flow */}
          <RootStack.Screen name="LocationSearch" component={LocationSearchScreen} />
          <RootStack.Screen name="SelectOnMap" component={SelectOnMapScreen} />
          <RootStack.Screen name="SavedPlaces" component={SavedPlacesScreen} />
          <RootStack.Screen
            name="RideScheduleOptions"
            component={RideScheduleOptionsScreen}
          />
          <RootStack.Screen name="VehicleSelection" component={VehicleSelectionScreen} />
          <RootStack.Screen
            name="RidePaymentSelection"
            component={RidePaymentSelectionScreen}
          />
          <RootStack.Screen name="RideSearching" component={RideSearchingScreen} />
          <RootStack.Screen name="RideAccepted" component={RideAcceptedScreen} />
          <RootStack.Screen name="RideInProgress" component={RideInProgressScreen} />
          <RootStack.Screen name="RideCompleted" component={RideCompletedScreen} />
          <RootStack.Screen name="RideCancel" component={RideCancelScreen} />

          {/* Temporary stubs for Batch 4-5 cross-links */}
          <RootStack.Screen name="Notifications" component={NotificationsStub} />
          <RootStack.Screen name="ReportIssue" component={ReportIssueStub} />
          <RootStack.Screen name="SafetyCenter" component={SafetyCenterStub} />
        </RootStack.Navigator>
      </NavigationContainer>
    </BookingProvider>
  );
}

const stubStyles = StyleSheet.create({
  body: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.xxl,
    gap: SPACING.sm,
  },
  title: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 22,
    color: COLORS.textPrimary,
  },
  subtitle: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
});
