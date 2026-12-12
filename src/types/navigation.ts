import type { NavigatorScreenParams } from '@react-navigation/native';
import type { PassTier, SupportIssueTopic, VehicleId } from './domain';

export type AuthStackParamList = {
  Welcome: undefined;
  Login: undefined;
  SignUp: undefined;
  RiderWelcome: undefined;
  RiderProfileSetup: undefined;
  RiderDocumentUpload: undefined;
  RiderVehicleDetails: undefined;
  RiderVerificationStatus: undefined;
  MobileVerification: {
    phone: string;
    email?: string;
    nextRoute?: 'EmailVerification' | 'MainTabs';
  };
  EmailVerification: { email: string };
  VerificationComplete: { mode: 'signup' | 'login' };
  ResetPassword: undefined;
  ResetLinkSent: { target: string };
};

export type MainTabParamList = {
  HomeTab: undefined;
  TripsTab: undefined;
  PassesTab: undefined;
  WalletTab: undefined;
  ProfileTab: undefined;
};

export type RootStackParamList = {
  Auth: NavigatorScreenParams<AuthStackParamList>;
  MainTabs: NavigatorScreenParams<MainTabParamList>;

  // Location & Ride Booking Flow
  LocationSearch: { focusField?: 'pickup' | 'drop' };
  SelectOnMap: { field: 'pickup' | 'drop' };
  SavedPlaces: undefined;
  RideScheduleOptions: undefined;
  VehicleSelection: { pickupAddress: string; dropAddress: string };
  RideBookingDetail: { vehicleId: VehicleId; pickupAddress: string; dropAddress: string };
  RidePaymentSelection: { vehicleId: VehicleId; fareInr: number };
  RideSearching: { vehicleId: VehicleId; fareInr: number };
  RideAccepted: { tripId: string };
  RideInProgress: { tripId: string };
  RideCompleted: { tripId: string };
  RideCancel: { tripId: string };

  // Passes Flow
  PassVehicleSelection: { tier: PassTier };
  PassConfig: { tier: PassTier; vehicleId: VehicleId };
  PassDetails: { tier: PassTier; vehicleId: VehicleId; planId: string };
  PassPayment: { planId: string; amountInr: number };
  PassPaymentSuccess: { planId: string; tier: PassTier };
  PassUsage: undefined;
  PassBenefitsUsed: undefined;

  // Trips & Issue Reporting
  TripDetail: { tripId: string };
  ReportIssue: { tripId?: string; vehicleId?: VehicleId };
  ReportSubmitted: undefined;

  // Profile, Settings & Assistant
  EditProfile: undefined;
  MenuDrawer: undefined;
  Notifications: undefined;
  NotificationSettings: undefined;
  LanguageSettings: undefined;
  About: undefined;
  TermsAndConditions: undefined;
  ChatbotSupport: undefined;

  // Safety Center & Emergency
  SafetyCenter: undefined;
  VerifyRide: { tripId?: string };
  SafetyTips: undefined;
  TrustedContacts: undefined;
  AddTrustedContact: undefined;
  ShareRideDetails: { tripId?: string };
  MeetInSafePlace: undefined;
  ConfirmSafePlace: { placeId: string };
  ContactSupport: undefined;
  SupportIssueDetail: { topic: SupportIssueTopic };
  EmergencyAlert: { mode?: 'standard' | 'direct' };
};
