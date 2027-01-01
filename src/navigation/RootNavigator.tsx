import {
  NavigationContainer,
  useNavigationContainerRef,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React, { useEffect } from 'react';

import { AppStateProvider, useAppState } from '@/hooks/AppStateContext';
import { BookingProvider } from '@/hooks/BookingContext';
import { RiderProvider } from '@/hooks/RiderContext';
import { RiderProfileProvider } from '@/hooks/RiderProfileContext';
import {
  RiderAllOrdersScreen,
  RiderDocumentsScreen,
  RiderEarningsGuideScreen,
  RiderEarningsScreen,
  RiderEditProfileScreen,
  RiderIdCardScreen,
  RiderIncentivesScreen,
  RiderLanguageSettingsScreen,
  RiderNotificationsScreen,
  RiderPassesScreen,
  RiderRaiseIssueScreen,
  RiderRateCardScreen,
  RiderRequestSubstituteScreen,
  RiderRideDetailScreen,
  RiderSettingsScreen,
  RiderSupportHubScreen,
  RiderVehicleInfoScreen,
} from '@/screens/rider';
import {
  LocationSearchScreen,
  RideAcceptedScreen,
  RideBookingDetailScreen,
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
import { NotificationsScreen } from '@/screens/notifications';
import {
  PassBenefitsUsedScreen,
  PassConfigScreen,
  PassDetailsScreen,
  PassPaymentScreen,
  PassPaymentSuccessScreen,
  PassUsageScreen,
  PassVehicleSelectionScreen,
} from '@/screens/passes';
import { EditProfileScreen, MenuDrawerScreen } from '@/screens/profile';
import {
  AddTrustedContactScreen,
  ConfirmSafePlaceScreen,
  EmergencyAlertScreen,
  MeetInSafePlaceScreen,
  SafetyCenterScreen,
  SafetyTipsScreen,
  ShareRideDetailsScreen,
  TrustedContactsScreen,
  VerifyRideScreen,
} from '@/screens/safety';
import {
  LanguageSettingsScreen,
  NotificationSettingsScreen,
} from '@/screens/settings';
import {
  AboutScreen,
  ChatbotSupportScreen,
  ContactSupportScreen,
  ReportIssueScreen,
  SupportIssueDetailScreen,
  TermsAndConditionsScreen,
} from '@/screens/support';
import { ReportSubmittedScreen, TripDetailScreen } from '@/screens/trips';
import type { RootStackParamList } from '@/types';
import { AuthNavigator } from './AuthNavigator';
import { MainTabNavigator } from './MainTabNavigator';
import { subscribePushNotificationEvents } from '@/services/pushNotifications';

const RootStack = createNativeStackNavigator<RootStackParamList>();

function RootRoutes() {
  const { isAuthReady, isAuthenticated, appRole } = useAppState();
  const navigationRef = useNavigationContainerRef<RootStackParamList>();

  useEffect(() => {
    if (!isAuthenticated) {
      return;
    }

    return subscribePushNotificationEvents({
      onNotificationTap: (target) => {
        if (!navigationRef.isReady()) return;

        if (appRole === 'captain' || target.roleScope === 'captain') {
          if (target.rideId) {
            navigationRef.navigate('RiderRideDetail', { rideId: target.rideId });
            return;
          }
          if (target.screen === 'RiderDocuments') {
            navigationRef.navigate('RiderDocuments');
            return;
          }
          if (target.screen === 'RiderEarnings') {
            navigationRef.navigate('RiderEarnings', { initialTab: 'wallet' });
            return;
          }
          navigationRef.navigate('RiderNotifications');
          return;
        }

        if (target.screen === 'EmergencyAlert') {
          navigationRef.navigate('EmergencyAlert', { mode: 'standard' });
          return;
        }
        if (target.screen === 'WalletTab') {
          navigationRef.navigate('MainTabs', { screen: 'WalletTab' });
          return;
        }
        if (target.rideId) {
          navigationRef.navigate('TripDetail', { tripId: target.rideId });
          return;
        }
        navigationRef.navigate('Notifications');
      },
    });
  }, [appRole, isAuthenticated, navigationRef]);

  if (!isAuthReady) {
    return null;
  }

  return (
    <NavigationContainer ref={navigationRef}>
      <RootStack.Navigator
        screenOptions={{ headerShown: false, animation: 'slide_from_right' }}
      >
        {isAuthenticated ? (
          <>
            <RootStack.Screen name="MainTabs" component={MainTabNavigator} />

            {/* Batch 2 & 3: Location & Ride Booking Flow */}
            <RootStack.Screen name="LocationSearch" component={LocationSearchScreen} />
            <RootStack.Screen name="SelectOnMap" component={SelectOnMapScreen} />
            <RootStack.Screen name="SavedPlaces" component={SavedPlacesScreen} />
            <RootStack.Screen
              name="RideScheduleOptions"
              component={RideScheduleOptionsScreen}
            />
            <RootStack.Screen name="VehicleSelection" component={VehicleSelectionScreen} />
            <RootStack.Screen name="RideBookingDetail" component={RideBookingDetailScreen} />
            <RootStack.Screen
              name="RidePaymentSelection"
              component={RidePaymentSelectionScreen}
            />
            <RootStack.Screen name="RideSearching" component={RideSearchingScreen} />
            <RootStack.Screen name="RideAccepted" component={RideAcceptedScreen} />
            <RootStack.Screen name="RideInProgress" component={RideInProgressScreen} />
            <RootStack.Screen name="RideCompleted" component={RideCompletedScreen} />
            <RootStack.Screen name="RideCancel" component={RideCancelScreen} />

            {/* Batch 3: Passes Flow */}
            <RootStack.Screen
              name="PassVehicleSelection"
              component={PassVehicleSelectionScreen}
            />
            <RootStack.Screen name="PassConfig" component={PassConfigScreen} />
            <RootStack.Screen name="PassDetails" component={PassDetailsScreen} />
            <RootStack.Screen name="PassPayment" component={PassPaymentScreen} />
            <RootStack.Screen
              name="PassPaymentSuccess"
              component={PassPaymentSuccessScreen}
            />
            <RootStack.Screen name="PassUsage" component={PassUsageScreen} />
            <RootStack.Screen
              name="PassBenefitsUsed"
              component={PassBenefitsUsedScreen}
            />

            {/* Batch 4: Trips, Profile, Settings & Support */}
            <RootStack.Screen name="TripDetail" component={TripDetailScreen} />
            <RootStack.Screen name="RiderRideDetail" component={RiderRideDetailScreen} />
            <RootStack.Screen
              name="RiderRequestSubstitute"
              component={RiderRequestSubstituteScreen}
            />
            <RootStack.Screen
              name="RiderNotifications"
              component={RiderNotificationsScreen}
            />
            <RootStack.Screen name="RiderPasses" component={RiderPassesScreen} />
            <RootStack.Screen name="ReportIssue" component={ReportIssueScreen} />
            <RootStack.Screen name="ReportSubmitted" component={ReportSubmittedScreen} />
            <RootStack.Screen name="EditProfile" component={EditProfileScreen} />
            <RootStack.Screen name="MenuDrawer" component={MenuDrawerScreen} />
            <RootStack.Screen name="Notifications" component={NotificationsScreen} />
            <RootStack.Screen
              name="NotificationSettings"
              component={NotificationSettingsScreen}
            />
            <RootStack.Screen
              name="LanguageSettings"
              component={LanguageSettingsScreen}
            />
            <RootStack.Screen name="About" component={AboutScreen} />
            <RootStack.Screen
              name="TermsAndConditions"
              component={TermsAndConditionsScreen}
            />
            <RootStack.Screen name="ChatbotSupport" component={ChatbotSupportScreen} />

            {/* Batch 5: Safety Center, Contacts & Emergency */}
            <RootStack.Screen name="SafetyCenter" component={SafetyCenterScreen} />
            <RootStack.Screen name="VerifyRide" component={VerifyRideScreen} />
            <RootStack.Screen name="SafetyTips" component={SafetyTipsScreen} />
            <RootStack.Screen name="TrustedContacts" component={TrustedContactsScreen} />
            <RootStack.Screen
              name="AddTrustedContact"
              component={AddTrustedContactScreen}
            />
            <RootStack.Screen
              name="ShareRideDetails"
              component={ShareRideDetailsScreen}
            />
            <RootStack.Screen
              name="MeetInSafePlace"
              component={MeetInSafePlaceScreen}
            />
            <RootStack.Screen
              name="ConfirmSafePlace"
              component={ConfirmSafePlaceScreen}
            />
            <RootStack.Screen name="ContactSupport" component={ContactSupportScreen} />
            <RootStack.Screen
              name="SupportIssueDetail"
              component={SupportIssueDetailScreen}
            />
            <RootStack.Screen name="EmergencyAlert" component={EmergencyAlertScreen} />

            {/* Rider Earnings & Profile */}
            <RootStack.Screen name="RiderEarnings" component={RiderEarningsScreen} />
            <RootStack.Screen name="RiderAllOrders" component={RiderAllOrdersScreen} />
            <RootStack.Screen name="RiderRateCard" component={RiderRateCardScreen} />
            <RootStack.Screen name="RiderEarningsGuide" component={RiderEarningsGuideScreen} />
            <RootStack.Screen name="RiderIncentives" component={RiderIncentivesScreen} />
            <RootStack.Screen name="RiderEditProfile" component={RiderEditProfileScreen} />
            <RootStack.Screen name="RiderVehicleInfo" component={RiderVehicleInfoScreen} />
            <RootStack.Screen name="RiderDocuments" component={RiderDocumentsScreen} />
            <RootStack.Screen name="RiderIdCard" component={RiderIdCardScreen} />
            <RootStack.Screen name="RiderSettings" component={RiderSettingsScreen} />
            <RootStack.Screen
              name="RiderLanguageSettings"
              component={RiderLanguageSettingsScreen}
            />
            <RootStack.Screen name="RiderSupportHub" component={RiderSupportHubScreen} />
            <RootStack.Screen name="RiderRaiseIssue" component={RiderRaiseIssueScreen} />
          </>
        ) : (
          <RootStack.Screen name="Auth" component={AuthNavigator} />
        )}
      </RootStack.Navigator>
    </NavigationContainer>
  );
}

export function RootNavigator() {
  return (
    <AppStateProvider>
      <BookingProvider>
        <RiderProvider>
          <RiderProfileProvider>
            <RootRoutes />
          </RiderProfileProvider>
        </RiderProvider>
      </BookingProvider>
    </AppStateProvider>
  );
}
