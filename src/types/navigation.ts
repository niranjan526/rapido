import type { NavigatorScreenParams } from '@react-navigation/native';
import type {
  PassTier,
  RidePassCoverage,
  SupportIssueTopic,
  VehicleId,
} from './domain';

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
    scope?: 'customer' | 'captain';
    purpose?: 'signup' | 'login' | 'reset';
    devOtpHint?: string;
    otpLength?: number;
    notice?: string;
    resendCooldownSeconds?: number;
    rememberMe?: boolean;
    nextRoute?: 'EmailVerification' | 'RiderDocumentUpload' | 'RiderVerificationStatus' | 'MainTabs' | 'Login';
  };
  EmailVerification: {
    email: string;
    fullName?: string;
    phone?: string;
    scope?: 'customer' | 'captain';
    purpose?: 'signup' | 'login' | 'reset';
    devOtpHint?: string;
    nextRoute?: 'RiderDocumentUpload' | 'RiderVerificationStatus' | 'MainTabs' | 'Login';
  };
  VerificationComplete: { mode: 'signup' | 'login' };
  ResetPassword: { role?: 'customer' | 'captain' } | undefined;
  ResetLinkSent: {
    target: string;
    scope?: 'customer' | 'captain';
    devOtpHint?: string;
    otpLength?: number;
    resendCooldownSeconds?: number;
  };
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
    returnTo?: 'LocationSearch' | 'PassConfig' | 'VehicleSelection';
  };
  SelectOnMap: {
    field: 'pickup' | 'drop';
    initialAddress?: string;
    initialLatitude?: number;
    initialLongitude?: number;
    initialPlaceId?: string;
    initialTitle?: string;
    returnTo?: 'LocationSearch' | 'PassConfig' | 'VehicleSelection';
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
    routeDistanceKm?: number;
    routeDurationMinutes?: number;
  };
  RideBookingDetail: {
    vehicleId: VehicleId;
    pickupAddress: string;
    dropAddress: string;
    routeDistanceKm?: number;
    routeDurationMinutes?: number;
  };
  RidePaymentSelection: {
    vehicleId: VehicleId;
    fareInr: number;
    pickupAddress: string;
    dropAddress: string;
    routeDistanceKm?: number;
    routeDurationMinutes?: number;
    passCoverage?: RidePassCoverage;
  };
  RideSearching: {
    vehicleId: VehicleId;
    fareInr: number;
    pickupAddress: string;
    dropAddress: string;
    paymentLabel: string;
    routeDistanceKm?: number;
    routeDurationMinutes?: number;
    passCoverage?: RidePassCoverage;
  };
  RideAccepted: {
    tripId: string;
    vehicleId: VehicleId;
    fareInr: number;
    pickupAddress: string;
    dropAddress: string;
    paymentLabel: string;
    routeDistanceKm?: number;
    passCoverage?: RidePassCoverage;
  };
  RideInProgress: {
    tripId: string;
    vehicleId: VehicleId;
    fareInr: number;
    pickupAddress: string;
    dropAddress: string;
    paymentLabel: string;
    routeDistanceKm?: number;
    passCoverage?: RidePassCoverage;
  };
  RideCompleted: {
    tripId: string;
    vehicleId: VehicleId;
    fareInr: number;
    pickupAddress: string;
    dropAddress: string;
    paymentLabel: string;
    routeDistanceKm?: number;
    passCoverage?: RidePassCoverage;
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
  PassPayment: {
    planId: string;
    amountInr: number;
    passType?: 'route' | 'distance';
    kmLimit?: number;
    tier?: PassTier;
    vehicleId?: VehicleId;
  };
  PassPaymentSuccess: {
    planId: string;
    tier: PassTier;
    passType?: 'route' | 'distance';
    kmLimit?: number;
    activatedPassId?: string;
  };
  PassUsage: undefined;
  PassBenefitsUsed: undefined;

  // Trips & Issue Reporting
  TripDetail: { tripId: string };
  RiderRideDetail: { rideId: string };
  RiderRequestSubstitute: { rideId: string };
  RiderNotifications: undefined;
  RiderPasses: undefined;
  RiderEarnings: { initialTab?: 'earnings' | 'wallet' } | undefined;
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
