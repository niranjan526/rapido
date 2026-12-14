import type { NavigatorScreenParams } from '@react-navigation/native';
import type { PassTier, SupportIssueTopic, VehicleId } from './domain';

export type AuthStackParamList = {
  Welcome: undefined;
  Login: { role?: 'customer' | 'captain' } | undefined;
  SignUp: undefined;
  RiderWelcome: undefined;
  RiderProfileSetup: undefined;
  RiderDocumentUpload: undefined;
  RiderVehicleDetails: undefined;
  RiderVerificationStatus: undefined;
  MobileVerification: {
    phone: string;
    email?: string;
    fullName?: string;
    nextRoute?: 'EmailVerification' | 'MainTabs';
  };
  EmailVerification: {
    email: string;
    fullName?: string;
    phone?: string;
  };
  VerificationComplete: { mode: 'signup' | 'login' };
  ResetPassword: undefined;
  ResetLinkSent: { target: string };
};

export type MainTabParamList = {
  HomeTab: undefined;
  TripsTab: undefined;
  MyRidesTab: undefined;
  PassesTab: undefined;
  WalletTab: undefined;
  EarningsTab: undefined;
  ProfileTab: undefined;
};

export type RootStackParamList = {
  Auth: NavigatorScreenParams<AuthStackParamList>;
  MainTabs: NavigatorScreenParams<MainTabParamList>;

  // Location & Ride Booking Flow
  LocationSearch: {
    focusField?: 'pickup' | 'drop';
    pickupAddress?: string;
    dropAddress?: string;
  };
  SelectOnMap: {
    field: 'pickup' | 'drop';
    initialAddress?: string;
  };
  SavedPlaces: {
    onSelectMode?: boolean;
  } | undefined;
  RideScheduleOptions: {
    initialTime?: string;
  } | undefined;
  VehicleSelection: {
    pickupAddress: string;
    dropAddress: string;
    stops?: string[];
    preselectedVehicleId?: VehicleId;
  };
  RideBookingDetail: {
    vehicleId: VehicleId;
    pickupAddress: string;
    dropAddress: string;
  };
  RidePaymentSelection: {
    vehicleId: VehicleId;
    fareInr: number;
    pickupAddress: string;
    dropAddress: string;
  };
  RideSearching: {
    vehicleId: VehicleId;
    fareInr: number;
    pickupAddress: string;
    dropAddress: string;
    paymentLabel: string;
  };
  RideAccepted: {
    tripId: string;
    vehicleId: VehicleId;
    fareInr: number;
    pickupAddress: string;
    dropAddress: string;
    paymentLabel: string;
  };
  RideInProgress: {
    tripId: string;
    vehicleId: VehicleId;
    fareInr: number;
    pickupAddress: string;
    dropAddress: string;
    paymentLabel: string;
  };
  RideCompleted: {
    tripId: string;
    vehicleId: VehicleId;
    fareInr: number;
    pickupAddress: string;
    dropAddress: string;
    paymentLabel: string;
  };
  RideCancel: {
    tripId: string;
    pickupAddress: string;
    dropAddress: string;
    fareInr: number;
    vehicleName: string;
  };

  // Passes Flow
  PassVehicleSelection: {
    tier: PassTier;
    passType?: 'route' | 'distance';
    ridePref?: 'self' | 'shared';
    kmLimit?: number;
    rideCount?: 1 | 2;
  };
  PassConfig: {
    tier: PassTier;
    vehicleId: VehicleId;
    passType?: 'route' | 'distance';
    ridePref?: 'self' | 'shared';
  };
  PassDetails: {
    tier: PassTier;
    vehicleId: VehicleId;
    planId: string;
    passType?: 'route' | 'distance';
    ridePref?: 'self' | 'shared';
    kmLimit?: number;
  };
  PassPayment: { planId: string; amountInr: number };
  PassPaymentSuccess: { planId: string; tier: PassTier };
  PassUsage: undefined;
  PassBenefitsUsed: undefined;

  // Trips & Issue Reporting
  TripDetail: { tripId: string };
  RiderRideDetail: { rideId: string };
  RiderRequestSubstitute: { rideId: string };
  RiderNotifications: undefined;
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

  // Rider Earnings & Profile
  RiderAllOrders: { initialVehicle?: 'All' | 'Bike' | 'Auto' | 'Cab' } | undefined;
  RiderRateCard: undefined;
  RiderEarningsGuide: undefined;
  RiderIncentives: undefined;
  RiderEditProfile: undefined;
  RiderVehicleInfo: undefined;
  RiderDocuments: undefined;
  RiderIdCard: undefined;
  RiderSettings: undefined;
  RiderLanguageSettings: undefined;
  RiderSupportHub: undefined;
  RiderRaiseIssue: undefined;
};
