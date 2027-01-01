import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  INITIAL_ACTIVE_PASSES,
  INITIAL_CHAT_MESSAGES,
  INITIAL_CUSTOMER_USER,
  INITIAL_NOTIFICATIONS,
  INITIAL_TRIPS,
  INITIAL_TRUSTED_CONTACTS,
  INITIAL_WALLET_TRANSACTIONS,
} from '@/constants/appCatalog';
import { RIDE_PAYMENT_METHODS, VEHICLE_CATALOG } from '@/constants/rideCatalog';
import {
  authApi,
  type AuthSessionResponse,
  type AuthUserDto,
  type CustomerSignupResponse,
  normalizeDigitsPhone,
} from '@/services/authApi';
import {
  confirmFirebasePhoneOtp,
  hasPendingFirebasePhoneConfirmation,
  isFirebasePhoneAuthWebAvailable,
  sendFirebasePhoneOtp,
} from '@/services/firebasePhoneAuth';
import {
  BackendNotConfiguredError,
  type RideOtpDetails,
  customerBackendConfig,
  customerNotificationService,
  customerProfileService,
  customerRideService,
  customerSafetyService,
  customerSupportService,
  customerWalletService,
  distancePassService,
  driverNotificationPushService,
  mapBackendNotificationToAppNotification,
  razorpayPaymentService,
  rideOtpService,
  routePassService,
  setBackendAuthToken,
} from '@/services/backendContract';
import {
  presentLocalNotificationAsync,
  registerForPushNotificationsAsync,
  type PushRegistrationOutcome,
} from '@/services/pushNotifications';
import { startRazorpayCheckout } from '@/services/razorpayCheckout';
import {
  joinRideRoom,
  leaveRideRoomTracking,
  setRealtimeAuthToken,
  subscribeSocketEvent,
  type RealtimeDriverLocationEvent,
  type RealtimeRideStatusEvent,
} from '@/services/realtimeSocket';
import type {
  ActivePass,
  AppNotification,
  BookingType,
  ChatMessage,
  CustomerUser,
  DistancePassRecord,
  JourneySlot,
  NotificationPrefs,
  PassTier,
  PaymentMethodItem,
  RidePassCoverage,
  RoutePassDailyRide,
  SelectedLocationData,
  SupportIssueTopic,
  TripRecord,
  TrustedContact,
  VehicleId,
  WalletTransaction,
} from '@/types';
import {
  buildDailyRoutePassScheduleInstances,
  getLocalDateIso,
} from '@/utils/dailyOtp';
import {
  findEligibleDistancePass,
  isDistancePass,
  normalizeDistancePass,
} from '@/utils/distancePass';

import {
  deriveRoutePassStatus,
  findActiveRoutePass,
  isRoutePass,
} from '@/utils/routePass';
const DISTANCE_PASSES_STORAGE_KEY = 'ultra_rapido_distance_passes_v1';
const ROUTE_PASSES_STORAGE_KEY = 'ultra_rapido_route_passes_v1';
const DEDUCTED_TRIPS_STORAGE_KEY = 'ultra_rapido_pass_deducted_trips_v1';
const ROUTE_PASS_DAILY_RIDES_STORAGE_KEY =
  'ultra_rapido_route_pass_daily_rides_v1';

export type { NotificationPrefs } from '@/types';

export type PushRegistrationStatus =
  | 'idle'
  | 'registering'
  | 'registered'
  | 'web_realtime'
  | 'missing_project_id'
  | 'permission_denied'
  | 'device_required'
  | 'error';

export interface SubmittedIssueTicket {
  ticketId: string;
  topic: SupportIssueTopic | string;
  description: string;
  tripId?: string;
  createdAtLabel: string;
}

export interface PendingCustomerSignUp {
  fullName: string;
  email?: string;
  phone: string;
  devSmsOtp?: string;
  devEmailOtp?: string;
  smsOtpLength?: number;
  smsNotice?: string;
  rememberMe?: boolean;
}

const CUSTOMER_SESSION_STORAGE_KEY = 'ultra_rapido_customer_session_v1';
const CUSTOMER_TRIPS_STORAGE_KEY = 'ultra_rapido_customer_trips_v1';

interface PersistedCustomerSession {
  isAuthenticated: boolean;
  user: CustomerUser;
  role: 'customer' | 'captain';
  accessToken?: string | null;
  refreshToken?: string | null;
}

interface AppStateValue {
  isAuthReady: boolean;
  isAuthenticated: boolean;
  appRole: 'customer' | 'captain';
  accessToken: string | null;
  refreshToken: string | null;
  pendingCustomerSignUp: PendingCustomerSignUp | null;
  setPendingCustomerSignUp: (draft: PendingCustomerSignUp | null) => void;
  registerCustomerWithBackend: (payload: {
    fullName: string;
    countryCode: string;
    phone: string;
    password: string;
    email?: string;
  }) => Promise<CustomerSignupResponse>;
  requestLoginOtp: (payload: {
    role: 'customer' | 'captain';
    countryCode: string;
    phone: string;
    rememberMe?: boolean;
  }) => Promise<{
    phone: string;
    devOtpCode?: string;
    codeLength?: number;
    resendCooldownSeconds?: number;
    notice?: string;
  }>;
  verifyAuthOtp: (payload: {
    scope: 'customer' | 'captain';
    target: string;
    code: string;
    channel: 'sms' | 'email';
    purpose?: 'signup' | 'login' | 'reset';
    rememberMe?: boolean;
  }) => Promise<{
    verified: boolean;
    authenticated?: boolean;
    signupCompleted?: boolean;
    isPhoneVerified?: boolean;
    isEmailVerified?: boolean;
  }>;
  resendAuthOtp: (payload: {
    scope: 'customer' | 'captain';
    target: string;
    channel: 'sms' | 'email';
    purpose?: 'signup' | 'login' | 'reset';
  }) => Promise<{
    devOtpCode?: string;
    previewUrl?: string;
    otpLength?: number;
    codeLength?: number;
    resendCooldownSeconds?: number;
    notice?: string;
  }>;
  signInCustomer: (payload: {
    identifier: string;
    password?: string;
    rememberMe?: boolean;
    role?: 'customer' | 'captain';
  }) => Promise<void>;
  signInRider: (payload: {
    identifier: string;
    password?: string;
    rememberMe?: boolean;
  }) => Promise<void>;
  signInWithOAuth: (payload: {
    provider: 'google' | 'apple';
    role: 'customer' | 'captain';
    idToken: string;
    firebaseIdToken?: string;
    authorizationCode?: string;
    email?: string;
    fullName?: string;
    firstName?: string;
    lastName?: string;
    avatarUrl?: string;
    phone?: string;
  }) => Promise<AuthSessionResponse>;
  completeCustomerSignUp: (
    overrides?: Partial<PendingCustomerSignUp>
  ) => Promise<void>;
  signOutCustomer: () => Promise<void>;

  user: CustomerUser;
  updateUserProfile: (
    updates: Partial<Pick<CustomerUser, 'fullName' | 'email' | 'phone' | 'avatarUri'>> & {
      emergencyContactPhone?: string;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  updateCustomerProfilePhoto: (payload: {
    uri: string;
    name: string;
    mimeType?: string | null;
    webFile?: Blob | null;
  }) => Promise<{ ok: boolean; error?: string; avatarUri?: string }>;

  trips: TripRecord[];
  activePasses: ActivePass[];
  activeRoutePass: ActivePass | undefined;
  latestRoutePassStatus: 'ACTIVE' | 'EXPIRED' | 'EXHAUSTED' | 'INACTIVE' | undefined;
  refreshRoutePasses: () => Promise<void>;
  purchaseRoutePass: (payload: {
    planId: string;
    tier: PassTier;
    vehicleId: VehicleId;
    paymentMethodId: string;
    pickupAddress?: string;
    dropAddress?: string;
    scheduledTimeLabel?: string;
  }) => Promise<{ ok: boolean; pass?: ActivePass; error?: string }>;
  distancePasses: DistancePassRecord[];
  activeDistancePass: DistancePassRecord | undefined;
  distancePassSyncError: string | null;
  getEligibleDistancePassForVehicle: (vehicleId?: VehicleId) => DistancePassRecord | undefined;
  refreshDistancePasses: () => Promise<void>;
  purchaseDistancePass: (payload: {
    planId: string;
    tier: PassTier;
    vehicleId: VehicleId;
    kmLimit: number;
    paymentMethodId: string;
  }) => Promise<{ ok: boolean; pass?: DistancePassRecord; error?: string }>;
  registerBookedRide: (payload: {
    id: string;
    vehicleId: VehicleId;
    fareInr: number;
    pickupAddress: string;
    dropAddress: string;
    pickupLocation?: SelectedLocationData;
    dropLocation?: SelectedLocationData;
    vehicleName?: string;
    driverName?: string;
    assignedRiderId?: string;
    vehiclePlate?: string;
    paymentLabel?: string;
    paymentMethodId?: string;
    gatewayPaymentId?: string;
    bookingType?: BookingType;
    passId?: string;
    scheduledDateIso?: string;
    scheduledTimeLabel?: string;
    journeySlot?: JourneySlot;
    distanceKm?: number;
    passCoverage?: RidePassCoverage;
  }) => Promise<{ syncedWithBackend: boolean; trip?: TripRecord; error?: string }>;
  syncTripFromBackend: (tripId: string) => Promise<TripRecord | null>;
  rateBookedRide: (tripId: string, rating: number, feedback?: string) => Promise<void>;
  routePassDailyRides: RoutePassDailyRide[];
  refreshRideOtp: (tripId: string) => Promise<RideOtpDetails>;
  refreshRoutePassRideOtp: (rideInstanceId: string) => Promise<RideOtpDetails>;
  markRideOtpVerified: (rideId: string, verifiedAtIso?: string) => void;
  scheduleRoutePassDailyRides: (payload: {
    pickupAddress?: string;
    dropAddress?: string;
    pickupTime: string;
    returnTime?: string;
    rideCount: 1 | 2;
  }) => void;
  cancelRoutePassDailyRide: (rideInstanceId: string) => void;
  completeBookedRide: (payload: {
    tripId: string;
    actualDistanceKm?: number;
  }) => Promise<{
    deductedDistanceKm: number;
    syncedWithBackend: boolean;
    error?: string;
  }>;
  cancelBookedRide: (tripId: string, reason?: string) => Promise<void>;
  walletBalanceInr: number;
  walletTransactions: WalletTransaction[];
  paymentMethods: PaymentMethodItem[];
  refreshWallet: () => Promise<void>;
  topUpWallet: (payload: {
    amountInr: number;
    paymentMethodId?: string;
    paymentMethod?: string;
  }) => Promise<{ ok: boolean; balanceInr?: number; error?: string }>;
  addWalletPaymentMethod: (payload: {
    methodType: 'cash' | 'upi' | 'card' | 'wallet';
    label: string;
    subtitle?: string;
    isDefault?: boolean;
  }) => Promise<{ ok: boolean; method?: PaymentMethodItem; error?: string }>;

  notifications: AppNotification[];
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;

  notificationPrefs: NotificationPrefs;
  toggleNotificationPref: (key: keyof NotificationPrefs) => void;
  pushRegistrationStatus: PushRegistrationStatus;
  pushStatusMessage: string | null;
  sendTestPushNotification: () => Promise<{ ok: boolean; message: string }>;

  selectedLanguageCode: string;
  setSelectedLanguageCode: (code: string) => void;

  trustedContacts: TrustedContact[];
  addTrustedContact: (
    contact: Omit<TrustedContact, 'id'>
  ) => Promise<{ ok: boolean; error?: string }>;
  removeTrustedContact: (id: string) => Promise<void>;
  triggerEmergencySos: (payload?: {
    rideId?: string;
    latitude?: number;
    longitude?: number;
    locationLabel?: string;
  }) => Promise<{ ok: boolean; emergencyDialNumber: string; notifiedCount: number }>;
  shareRideLink: (rideId: string) => Promise<{
    ok: boolean;
    fullUrl?: string;
    error?: string;
  }>;

  lastSubmittedTicket: SubmittedIssueTicket | null;
  submitIssueReport: (payload: {
    topic: SupportIssueTopic | string;
    description: string;
    tripId?: string;
    vehicleId?: VehicleId;
  }) => Promise<SubmittedIssueTicket>;

  chatMessages: ChatMessage[];
  sendChatMessage: (text: string) => void;
}

const AppStateContext = createContext<AppStateValue | null>(null);

function formatNowTime(): string {
  const now = new Date();
  return now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function buildAssistantReply(input: string): string {
  const lower = input.toLowerCase();
  if (lower.includes('pass') || lower.includes('plan')) {
    return 'You can view or configure Daily, Weekly, and Monthly passes from the Passes tab. Active pass ride history is in Pass Usage.';
  }
  if (lower.includes('refund') || lower.includes('wallet') || lower.includes('fare') || lower.includes('pay')) {
    return 'Wallet balances, top-ups, and recent ride deductions appear in the Wallet tab.';
  }
  if (lower.includes('cancel') || lower.includes('trip')) {
    return 'Open any trip from the Trips tab to inspect its route, fare breakdown, or raise a Trip Issue report.';
  }
  if (lower.includes('safe') || lower.includes('sos') || lower.includes('emergency') || lower.includes('contact')) {
    return 'For urgent help, open Safety Center to verify your ride PIN, manage Trusted Contacts, trigger SOS, or share ride tracking.';
  }
  return 'Thanks for sharing that. Open Report an Issue to create a live support ticket or share your Ride ID here.';
}

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [appRole, setAppRole] = useState<'customer' | 'captain'>('customer');
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState<string | null>(null);
  const latestAuthTokensRef = useRef<{
    accessToken: string | null;
    refreshToken: string | null;
  }>({ accessToken: null, refreshToken: null });
  const [pendingCustomerSignUp, setPendingCustomerSignUp] =
    useState<PendingCustomerSignUp | null>(null);
  const [user, setUser] = useState<CustomerUser>(INITIAL_CUSTOMER_USER);
  const [trips, setTrips] = useState<TripRecord[]>(INITIAL_TRIPS);
  const [routePasses, setRoutePasses] = useState<ActivePass[]>([]);
  const [routePassDailyRides, setRoutePassDailyRides] = useState<RoutePassDailyRide[]>(
    []
  );
  const [distancePasses, setDistancePasses] = useState<DistancePassRecord[]>([]);
  const [distancePassSyncError, setDistancePassSyncError] = useState<string | null>(
    null
  );
  const [processedDeductionTripIds, setProcessedDeductionTripIds] = useState<
    string[]
  >([]);
  const [walletBalanceInr, setWalletBalanceInr] = useState<number>(0);
  const [walletTransactions, setWalletTransactions] = useState<WalletTransaction[]>(
    customerBackendConfig.isConfigured ? [] : INITIAL_WALLET_TRANSACTIONS
  );
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodItem[]>(
    RIDE_PAYMENT_METHODS
  );

  const [notifications, setNotifications] = useState<AppNotification[]>(
    customerBackendConfig.isConfigured ? [] : INITIAL_NOTIFICATIONS
  );
  const [pushRegistrationStatus, setPushRegistrationStatus] =
    useState<PushRegistrationStatus>('idle');
  const [pushStatusMessage, setPushStatusMessage] = useState<string | null>(null);
  const registeredPushTokenRef = useRef<string | null>(null);
  const [notificationPrefs, setNotificationPrefs] = useState<NotificationPrefs>({
    pushNotifications: true,
    rideUpdates: true,
    upcomingReminders: true,
    driverUpdates: true,
    paymentUpdates: true,
    walletUpdates: true,
    passAlerts: true,
    promoOffers: false,
    safetyAlerts: true,
    channelPush: true,
    emailNotifications: true,
    smsNotifications: true,
  });
  const [selectedLanguageCode, setSelectedLanguageCodeState] = useState('en');
  const [trustedContacts, setTrustedContacts] = useState<TrustedContact[]>(
    INITIAL_TRUSTED_CONTACTS
  );
  const [lastSubmittedTicket, setLastSubmittedTicket] =
    useState<SubmittedIssueTicket | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(
    INITIAL_CHAT_MESSAGES
  );

  const persistTrips = useCallback(async (nextTrips: TripRecord[]) => {
    try {
      await AsyncStorage.setItem(
        CUSTOMER_TRIPS_STORAGE_KEY,
        JSON.stringify(nextTrips)
      );
    } catch {
      // Ignore non-fatal storage failures while preserving in-memory trip state.
    }
  }, []);

  const persistDistancePasses = useCallback(
    async (nextPasses: DistancePassRecord[]) => {
      try {
        await AsyncStorage.setItem(
          DISTANCE_PASSES_STORAGE_KEY,
          JSON.stringify(nextPasses)
        );
      } catch {
        // Ignore storage persistence errors while keeping runtime state consistent.
      }
    },
    []
  );

  const persistProcessedDeductions = useCallback(async (nextIds: string[]) => {
    try {
      await AsyncStorage.setItem(
        DEDUCTED_TRIPS_STORAGE_KEY,
        JSON.stringify(nextIds)
      );
    } catch {
      // Ignore storage persistence errors.
    }
  }, []);

  const persistRoutePasses = useCallback(async (nextPasses: ActivePass[]) => {
    try {
      await AsyncStorage.setItem(
        ROUTE_PASSES_STORAGE_KEY,
        JSON.stringify(nextPasses)
      );
    } catch {
      // Ignore storage persistence errors.
    }
  }, []);

  const persistRoutePassDailyRides = useCallback(
    async (nextRides: RoutePassDailyRide[]) => {
      try {
        await AsyncStorage.setItem(
          ROUTE_PASS_DAILY_RIDES_STORAGE_KEY,
          JSON.stringify(nextRides)
        );
      } catch {
        // Ignore storage persistence errors.
      }
    },
    []
  );

  const refreshRoutePasses = useCallback(async () => {
    if (!customerBackendConfig.isConfigured) {
      return;
    }
    try {
      const serverRoutePasses = await routePassService.fetchActiveRoutePasses();
      const filtered = serverRoutePasses.filter(isRoutePass);
      setRoutePasses(filtered);
      await persistRoutePasses(filtered);
      const validActive = findActiveRoutePass(filtered);
      if (!validActive) {
        setRoutePassDailyRides([]);
        await persistRoutePassDailyRides([]);
      }
    } catch {
      // Keep current cached Route Pass state safely without fabricating an active pass.
    }
  }, [persistRoutePassDailyRides, persistRoutePasses]);

  const refreshDistancePasses = useCallback(async () => {
    if (!customerBackendConfig.isConfigured) {
      setDistancePassSyncError(
        'Distance Pass backend API is not configured.'
      );
      return;
    }

    try {
      const serverPasses = await distancePassService.fetchDistancePasses();
      const normalized = serverPasses
        .filter(isDistancePass)
        .map((item) => normalizeDistancePass(item));
      setDistancePasses(normalized);
      setDistancePassSyncError(null);
      await persistDistancePasses(normalized);
    } catch (error) {
      setDistancePassSyncError(
        error instanceof Error
          ? error.message
          : 'Failed to sync Distance Pass balance from backend.'
      );
    }
  }, [persistDistancePasses]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [
          sessionRaw,
          tripsRaw,
          passesRaw,
          routePassesRaw,
          deductedRaw,
          dailyRidesRaw,
        ] =
          await Promise.all([
            AsyncStorage.getItem(CUSTOMER_SESSION_STORAGE_KEY),
            AsyncStorage.getItem(CUSTOMER_TRIPS_STORAGE_KEY),
            AsyncStorage.getItem(DISTANCE_PASSES_STORAGE_KEY),
            AsyncStorage.getItem(ROUTE_PASSES_STORAGE_KEY),
            AsyncStorage.getItem(DEDUCTED_TRIPS_STORAGE_KEY),
            AsyncStorage.getItem(ROUTE_PASS_DAILY_RIDES_STORAGE_KEY),
          ]);
        if (!active) return;
        if (tripsRaw) {
          const parsedTrips = JSON.parse(tripsRaw) as TripRecord[];
          if (Array.isArray(parsedTrips) && parsedTrips.length > 0) {
            setTrips(parsedTrips);
          }
        }
        if (passesRaw) {
          const parsedPasses = JSON.parse(passesRaw) as DistancePassRecord[];
          if (Array.isArray(parsedPasses)) {
            setDistancePasses(
              parsedPasses.map((item) => normalizeDistancePass(item))
            );
          }
        }
        let restoredRoutePasses: ActivePass[] = [];
        if (routePassesRaw) {
          const parsedRoutePasses = JSON.parse(routePassesRaw) as ActivePass[];
          if (Array.isArray(parsedRoutePasses)) {
            restoredRoutePasses = parsedRoutePasses.filter(isRoutePass);
            setRoutePasses(restoredRoutePasses);
          }
        }
        if (deductedRaw) {
          const parsedIds = JSON.parse(deductedRaw) as string[];
          if (Array.isArray(parsedIds)) {
            setProcessedDeductionTripIds(parsedIds);
          }
        }
        if (dailyRidesRaw && findActiveRoutePass(restoredRoutePasses)) {
          const parsedDaily = JSON.parse(dailyRidesRaw) as RoutePassDailyRide[];
          if (Array.isArray(parsedDaily) && parsedDaily.length > 0) {
            const todayIso = getLocalDateIso();
            // Do not carry over unverified yesterday OTPs as active for today
            const sanitized = parsedDaily.map((item) =>
              item.scheduledDateIso < todayIso && item.otpStatus === 'active'
                ? {
                    ...item,
                    pinCode: undefined,
                    otpStatus: 'expired' as const,
                    otpUnavailableReason:
                      'Previous day OTP expired automatically.',
                  }
                : item
            );
            setRoutePassDailyRides(sanitized);
          }
        }
        if (sessionRaw) {
          const parsed = JSON.parse(sessionRaw) as Partial<PersistedCustomerSession>;
          if (parsed.isAuthenticated && parsed.user) {
            setBackendAuthToken(parsed.accessToken ?? null);
            setUser(parsed.user);
            setAppRole(parsed.role === 'captain' ? 'captain' : 'customer');
            setAccessToken(parsed.accessToken ?? null);
            setRefreshToken(parsed.refreshToken ?? null);
            setIsAuthenticated(true);
          }
        }
      } catch {
        // Corrupted or unavailable local session leaves user unauthenticated safely.
      } finally {
        if (active) {
          setIsAuthReady(true);
        }
      }
      if (active) {
        await Promise.all([refreshDistancePasses(), refreshRoutePasses()]);
      }
    })();

    return () => {
      active = false;
    };
  }, [refreshDistancePasses, refreshRoutePasses]);

  const mapBackendUser = (dto: AuthUserDto): CustomerUser => ({
    id: dto.id,
    fullName: dto.fullName || INITIAL_CUSTOMER_USER.fullName,
    email: dto.email || '',
    phone: dto.phone || '',
    avatarUri: dto.avatarUrl ?? undefined,
    emergencyContactPhone:
      dto.emergencyContactPhone ?? dto.emergencyContact ?? undefined,
  });

  const persistSession = useCallback(
    async (
      nextUser: CustomerUser,
      role: 'customer' | 'captain' = appRole,
      nextAccessToken: string | null = accessToken,
      nextRefreshToken: string | null = refreshToken
    ) => {
      try {
        const payload: PersistedCustomerSession = {
          isAuthenticated: true,
          user: nextUser,
          role,
          accessToken: nextAccessToken,
          refreshToken: nextRefreshToken,
        };
        await AsyncStorage.setItem(
          CUSTOMER_SESSION_STORAGE_KEY,
          JSON.stringify(payload)
        );
      } catch {
        // Ignore non-fatal storage failures while preserving in-memory session state.
      }
    },
    [accessToken, appRole, refreshToken]
  );

  const registerCustomerWithBackend: AppStateValue['registerCustomerWithBackend'] =
    async ({ fullName, countryCode, phone, password, email }) => {
      const cleanPhone = normalizeDigitsPhone(countryCode, phone);
      const formattedPhone =
        countryCode === '+91' ? cleanPhone : `${countryCode}${cleanPhone}`;
      const res = await authApi.registerCustomer({
        fullName: fullName.trim(),
        phone: formattedPhone,
        password,
        ...(email?.trim() ? { email: email.trim().toLowerCase() } : {}),
      });

      const nextUser = mapBackendUser(res.user);
      setUser(nextUser);
      if (res.accessToken && res.refreshToken) {
        latestAuthTokensRef.current = {
          accessToken: res.accessToken,
          refreshToken: res.refreshToken,
        };
        setBackendAuthToken(res.accessToken);
        setAppRole('customer');
        setAccessToken(res.accessToken);
        setRefreshToken(res.refreshToken);
        setPendingCustomerSignUp(null);
        setIsAuthenticated(true);
        await persistSession(
          nextUser,
          'customer',
          res.accessToken,
          res.refreshToken
        );
        void Promise.all([refreshDistancePasses(), refreshRoutePasses()]);
      } else {
        setPendingCustomerSignUp({
          fullName: nextUser.fullName,
          email: nextUser.email || email?.trim().toLowerCase() || undefined,
          phone: `${countryCode} ${cleanPhone}`,
          devEmailOtp: res.verification?.email?.devOtpCode,
          rememberMe: true,
        });
      }

      return res;
    };

  const applyVerifiedOtpSession = async (
    scope: 'customer' | 'captain',
    res: {
      verified: boolean;
      user?: AuthUserDto;
      accessToken?: string;
      refreshToken?: string;
    },
    rememberMe?: boolean
  ): Promise<boolean> => {
    if (res.accessToken) {
      latestAuthTokensRef.current = {
        accessToken: res.accessToken,
        refreshToken: res.refreshToken ?? null,
      };
    }
    if (!res.verified || !res.accessToken || !res.refreshToken || !res.user) {
      if (res.accessToken) {
        setBackendAuthToken(res.accessToken);
        setAccessToken(res.accessToken);
        setRefreshToken(res.refreshToken ?? null);
      }
      if (res.user) {
        setUser(mapBackendUser(res.user));
      }
      return false;
    }

    const nextUser = mapBackendUser(res.user);
    const shouldPersist =
      rememberMe ?? pendingCustomerSignUp?.rememberMe ?? true;
    setBackendAuthToken(res.accessToken);
    setUser(nextUser);
    setAppRole(scope);
    setAccessToken(res.accessToken);
    setRefreshToken(res.refreshToken);
    setPendingCustomerSignUp(null);
    setIsAuthenticated(true);
    if (shouldPersist) {
      await persistSession(nextUser, scope, res.accessToken, res.refreshToken);
    } else {
      try {
        await AsyncStorage.removeItem(CUSTOMER_SESSION_STORAGE_KEY);
      } catch {
        // Ignore storage cleanup errors after clearing in-memory auth state.
      }
    }
    if (scope === 'customer') {
      void Promise.all([refreshDistancePasses(), refreshRoutePasses()]);
    }
    return true;
  };

  const requestLoginOtp: AppStateValue['requestLoginOtp'] = async ({
    role,
    countryCode,
    phone,
    rememberMe = true,
  }) => {
    const cleanPhone = normalizeDigitsPhone(countryCode, phone);
    const requestPhone =
      countryCode === '+91' ? cleanPhone : `${countryCode}${cleanPhone}`;
    const res = await authApi.requestLoginOtp({
      scope: role,
      target: requestPhone,
      channel: 'sms',
    });

    let codeLength = res.codeLength;
    let devOtpCode = res.devOtpCode;
    let smsNotice: string | undefined;

    if (
      !res.delivered &&
      res.provider !== 'twilio-verify' &&
      isFirebasePhoneAuthWebAvailable()
    ) {
      const fbRes = await sendFirebasePhoneOtp(cleanPhone, countryCode);
      if (fbRes.sent) {
        codeLength = 6;
        devOtpCode = undefined;
        smsNotice = `6-digit SMS OTP sent via Firebase to ${fbRes.e164Phone}.`;
      }
    }

    setPendingCustomerSignUp({
      fullName: user.fullName,
      phone: `${countryCode} ${cleanPhone}`,
      devSmsOtp: devOtpCode,
      smsOtpLength: codeLength,
      smsNotice,
      rememberMe,
    });
    return {
      phone: `${countryCode} ${cleanPhone}`,
      devOtpCode,
      codeLength,
      resendCooldownSeconds: res.resendCooldownSeconds,
      notice: smsNotice,
    };
  };

  const verifyAuthOtp: AppStateValue['verifyAuthOtp'] = async ({
    scope,
    target,
    code,
    channel,
    purpose = 'signup',
    rememberMe,
  }) => {
    if (channel === 'sms' && hasPendingFirebasePhoneConfirmation(target)) {
      const confirmed = await confirmFirebasePhoneOtp(target, code);
      const res = await authApi.verifyFirebasePhoneOtp({
        scope,
        firebaseIdToken: confirmed.firebaseIdToken,
        phone: normalizeDigitsPhone('+91', target),
        purpose,
      });
      const authenticated = await applyVerifiedOtpSession(scope, res, rememberMe);
      return {
        verified: res.verified,
        authenticated,
        signupCompleted: res.verificationStatus?.signupCompleted,
        isPhoneVerified: res.verificationStatus?.isPhoneVerified,
        isEmailVerified: res.verificationStatus?.isEmailVerified,
      };
    }

    const compact = target.trim().replace(/[\s-]/g, '');
    const normalizedTarget =
      channel === 'sms'
        ? compact.startsWith('+') && !compact.startsWith('+91')
          ? compact
          : normalizeDigitsPhone('+91', target)
        : target.trim().toLowerCase();
    const res = await authApi.verifyOtp({
      scope,
      target: normalizedTarget,
      code: code.trim(),
      channel,
      purpose,
    });
    const authenticated = await applyVerifiedOtpSession(scope, res, rememberMe);
    return {
      verified: res.verified,
      authenticated,
      signupCompleted: res.verificationStatus?.signupCompleted,
      isPhoneVerified: res.verificationStatus?.isPhoneVerified,
      isEmailVerified: res.verificationStatus?.isEmailVerified,
    };
  };

  const resendAuthOtp: AppStateValue['resendAuthOtp'] = async ({
    scope,
    target,
    channel,
    purpose = 'signup',
  }) => {
    const normalizedTarget =
      channel === 'sms'
        ? normalizeDigitsPhone('+91', target)
        : target.trim().toLowerCase();
    const res = await authApi.sendOtp({
      scope,
      target: normalizedTarget,
      channel,
      purpose,
    });

    if (
      channel === 'sms' &&
      !res.delivered &&
      res.provider !== 'twilio-verify' &&
      isFirebasePhoneAuthWebAvailable()
    ) {
      const fbRes = await sendFirebasePhoneOtp(target);
      if (fbRes.sent) {
        return {
          devOtpCode: undefined,
          otpLength: 6,
          codeLength: 6,
          resendCooldownSeconds: res.resendCooldownSeconds,
          notice: `6-digit SMS OTP re-sent via Firebase to ${fbRes.e164Phone}.`,
        };
      }
    }

    return {
      devOtpCode: res.devOtpCode,
      previewUrl: res.previewUrl,
      otpLength: res.codeLength ?? 4,
      codeLength: res.codeLength,
      resendCooldownSeconds: res.resendCooldownSeconds,
      notice: undefined,
    };
  };

  const signInWithOAuth: AppStateValue['signInWithOAuth'] = async (payload) => {
    const res = payload.firebaseIdToken
      ? await authApi.firebaseOAuthSignIn({
          scope: payload.role,
          firebaseIdToken: payload.firebaseIdToken,
          phone: payload.phone,
          fullName: payload.fullName,
        })
      : await authApi.oauthSignIn({
          scope: payload.role,
          provider: payload.provider,
          idToken: payload.idToken,
          authorizationCode: payload.authorizationCode,
          email: payload.email,
          fullName: payload.fullName,
          firstName: payload.firstName,
          lastName: payload.lastName,
          avatarUrl: payload.avatarUrl,
          phone: payload.phone,
        });

    const nextUser = mapBackendUser(res.user);
    latestAuthTokensRef.current = {
      accessToken: res.accessToken,
      refreshToken: res.refreshToken ?? null,
    };
    setBackendAuthToken(res.accessToken);
    setUser(nextUser);
    setAppRole(payload.role);
    setAccessToken(res.accessToken);
    setRefreshToken(res.refreshToken);
    setPendingCustomerSignUp(null);
    setIsAuthenticated(true);
    await persistSession(nextUser, payload.role, res.accessToken, res.refreshToken);
    if (payload.role === 'customer') {
      void Promise.all([refreshDistancePasses(), refreshRoutePasses()]);
    }
    return res;
  };

  const signInCustomer: AppStateValue['signInCustomer'] = async ({
    identifier,
    password,
    rememberMe = true,
    role = 'customer',
  }) => {
    const cleanIdentifier = identifier.trim();

    if (password !== undefined) {
      const compactIdentifier = cleanIdentifier.replace(/[\s-]/g, '');
      const normalizedIdentifier = cleanIdentifier.includes('@')
        ? cleanIdentifier.toLowerCase()
        : compactIdentifier.startsWith('+') && !compactIdentifier.startsWith('+91')
          ? compactIdentifier
          : normalizeDigitsPhone('+91', cleanIdentifier);
      const res = await authApi.login({
        scope: role,
        identifier: normalizedIdentifier,
        password,
        rememberMe,
      });

      const nextUser = mapBackendUser(res.user);
      setBackendAuthToken(res.accessToken);
      setUser(nextUser);
      setAppRole(role);
      setAccessToken(res.accessToken);
      setRefreshToken(res.refreshToken);
      setPendingCustomerSignUp(null);
      setIsAuthenticated(true);

      if (rememberMe) {
        await persistSession(nextUser, role, res.accessToken, res.refreshToken);
      } else {
        try {
          await AsyncStorage.removeItem(CUSTOMER_SESSION_STORAGE_KEY);
        } catch {
          // Ignore storage cleanup errors after clearing in-memory auth state.
        }
      }
      if (role === 'customer') {
        void Promise.all([refreshDistancePasses(), refreshRoutePasses()]);
      }
      return;
    }

    const isEmail = cleanIdentifier.includes('@');
    const derivedName = isEmail
      ? cleanIdentifier
          .split('@')[0]
          .replace(/[._-]+/g, ' ')
          .replace(/\b\w/g, (ch) => ch.toUpperCase())
      : user.fullName;

    const nextUser: CustomerUser = {
      ...user,
      fullName: derivedName || INITIAL_CUSTOMER_USER.fullName,
      email: isEmail ? cleanIdentifier : user.email,
      phone: isEmail ? user.phone : cleanIdentifier,
    };

    setUser(nextUser);
    setAppRole(role);
    setPendingCustomerSignUp(null);
    setIsAuthenticated(true);
    if (rememberMe) {
      await persistSession(nextUser, role);
    } else {
      try {
        await AsyncStorage.removeItem(CUSTOMER_SESSION_STORAGE_KEY);
      } catch {
        // Ignore storage cleanup errors after clearing in-memory auth state.
      }
    }
  };

  const completeCustomerSignUp: AppStateValue['completeCustomerSignUp'] = async (
    overrides
  ) => {
    const mergedName =
      overrides?.fullName?.trim() ||
      pendingCustomerSignUp?.fullName?.trim() ||
      user.fullName;
    const mergedPhone =
      overrides?.phone?.trim() ||
      pendingCustomerSignUp?.phone?.trim() ||
      user.phone;

    const nextUser: CustomerUser = {
      ...user,
      id: user.id || `usr-${Date.now()}`,
      fullName: mergedName || INITIAL_CUSTOMER_USER.fullName,
      email: user.email || '',
      phone: mergedPhone || INITIAL_CUSTOMER_USER.phone,
    };

    const effectiveAccessToken = latestAuthTokensRef.current.accessToken ?? accessToken;
    const effectiveRefreshToken = latestAuthTokensRef.current.refreshToken ?? refreshToken;

    setBackendAuthToken(effectiveAccessToken);
    setUser(nextUser);
    setAppRole('customer');
    setPendingCustomerSignUp(null);
    setIsAuthenticated(true);
    await persistSession(nextUser, 'customer', effectiveAccessToken, effectiveRefreshToken);
    void Promise.all([refreshDistancePasses(), refreshRoutePasses()]);
  };

  const signInRider: AppStateValue['signInRider'] = async (payload) => {
    await signInCustomer({ ...payload, role: 'captain' });
  };

  const signOutCustomer: AppStateValue['signOutCustomer'] = async () => {
    const activePushToken = registeredPushTokenRef.current;
    if (customerBackendConfig.isConfigured && accessToken) {
      try {
        if (appRole === 'captain') {
          await driverNotificationPushService.unregisterPushToken(
            activePushToken ?? undefined
          );
        } else {
          await customerNotificationService.unregisterPushToken(
            activePushToken ?? undefined
          );
        }
      } catch {
        // Ignore best-effort push token cleanup errors on sign out.
      }
    }
    registeredPushTokenRef.current = null;
    setPushRegistrationStatus('idle');
    setPushStatusMessage(null);
    try {
      await authApi.logout({
        scope: appRole,
        accessToken,
        refreshToken,
      });
    } catch {
      // Clear local session cleanly even if backend is unreachable.
    }
    latestAuthTokensRef.current = { accessToken: null, refreshToken: null };
    setBackendAuthToken(null);
    setIsAuthenticated(false);
    setAppRole('customer');
    setAccessToken(null);
    setRefreshToken(null);
    setPendingCustomerSignUp(null);
    setUser(INITIAL_CUSTOMER_USER);
    setNotifications(customerBackendConfig.isConfigured ? [] : INITIAL_NOTIFICATIONS);
    setRoutePasses([]);
    setDistancePasses([]);
    setRoutePassDailyRides([]);
    setWalletBalanceInr(0);
    setWalletTransactions([]);
    setPaymentMethods(RIDE_PAYMENT_METHODS);
    setTrustedContacts(INITIAL_TRUSTED_CONTACTS);
    setChatMessages(INITIAL_CHAT_MESSAGES);
    setLastSubmittedTicket(null);
    try {
      await AsyncStorage.multiRemove([
        CUSTOMER_SESSION_STORAGE_KEY,
        ROUTE_PASSES_STORAGE_KEY,
        DISTANCE_PASSES_STORAGE_KEY,
        ROUTE_PASS_DAILY_RIDES_STORAGE_KEY,
      ]);
    } catch {
      // Ignore storage cleanup errors after clearing in-memory auth state.
    }
  };

  const normalizedDistancePasses = useMemo(
    () => distancePasses.map((item) => normalizeDistancePass(item)),
    [distancePasses]
  );

  const activeDistancePass = useMemo(() => {
    const activeMatch = normalizedDistancePasses.find(
      (item) => item.status === 'ACTIVE' && item.remainingKm > 0
    );
    if (activeMatch) return activeMatch;
    return (
      normalizedDistancePasses.find((item) => item.status === 'EXHAUSTED') ??
      normalizedDistancePasses[0]
    );
  }, [normalizedDistancePasses]);

  const activeRoutePass = useMemo(
    () => findActiveRoutePass(routePasses),
    [routePasses]
  );

  const latestRoutePassStatus = useMemo(() => {
    const routeOnly = routePasses.filter(isRoutePass);
    if (routeOnly.length === 0) return undefined;
    if (activeRoutePass) return 'ACTIVE' as const;
    return deriveRoutePassStatus(routeOnly[0]);
  }, [activeRoutePass, routePasses]);

  const activePasses = useMemo(
    () => [...normalizedDistancePasses, ...routePasses],
    [normalizedDistancePasses, routePasses]
  );

  const purchaseRoutePass: AppStateValue['purchaseRoutePass'] = useCallback(
    async (payload) => {
      try {
        let purchased: ActivePass | undefined;
        const payViaGateway =
          customerBackendConfig.isConfigured &&
          Boolean(accessToken) &&
          payload.paymentMethodId !== 'wallet' &&
          payload.paymentMethodId !== 'pm-wallet';

        if (payViaGateway) {
          const gwConfig = await razorpayPaymentService
            .fetchPaymentConfig()
            .catch(() => null);
          if (gwConfig?.enabled) {
            const outcome = await startRazorpayCheckout({
              purpose: 'route_pass',
              planId: payload.planId,
              tier: payload.tier,
              vehicleId: payload.vehicleId,
              vehicleCategory: payload.vehicleId,
              pickupAddress: payload.pickupAddress,
              dropAddress: payload.dropAddress,
              morningTime: payload.scheduledTimeLabel,
              paymentMethod: payload.paymentMethodId,
            });
            if (!outcome.ok) {
              return {
                ok: false,
                error:
                  outcome.error ??
                  'Route Pass payment was cancelled or failed.',
              };
            }
            purchased = outcome.verification?.pass as ActivePass | undefined;
            if (!purchased) {
              const latest = await routePassService.fetchActiveRoutePasses();
              purchased = latest[0];
            }
          }
        }

        if (!purchased) {
          purchased = await routePassService.purchaseRoutePass(payload);
        }

        setRoutePasses((prev) => {
          const next = [
            purchased!,
            ...prev.filter((item) => item.id !== purchased!.id),
          ];
          void persistRoutePasses(next);
          return next;
        });
        return { ok: true, pass: purchased };
      } catch (error) {
        const message =
          error instanceof BackendNotConfiguredError
            ? 'Route Pass checkout requires a configured backend API (EXPO_PUBLIC_API_BASE_URL). No pass was activated locally.'
            : error instanceof Error
              ? error.message
              : 'Unable to purchase Route Pass.';
        return { ok: false, error: message };
      }
    },
    [accessToken, persistRoutePasses]
  );

  const getEligibleDistancePassForVehicle = useCallback(
    (vehicleId?: VehicleId) =>
      findEligibleDistancePass(normalizedDistancePasses, vehicleId),
    [normalizedDistancePasses]
  );

  const purchaseDistancePass: AppStateValue['purchaseDistancePass'] = useCallback(
    async (payload) => {
      try {
        let purchased: DistancePassRecord | undefined;
        const payViaGateway =
          customerBackendConfig.isConfigured &&
          Boolean(accessToken) &&
          payload.paymentMethodId !== 'wallet' &&
          payload.paymentMethodId !== 'pm-wallet';

        if (payViaGateway) {
          const gwConfig = await razorpayPaymentService
            .fetchPaymentConfig()
            .catch(() => null);
          if (gwConfig?.enabled) {
            const outcome = await startRazorpayCheckout({
              purpose: 'distance_pass',
              planId: payload.planId,
              tier: payload.tier,
              vehicleId: payload.vehicleId,
              vehicleCategory: payload.vehicleId,
              kmLimit: payload.kmLimit,
              paymentMethod: payload.paymentMethodId,
            });
            if (!outcome.ok) {
              return {
                ok: false,
                error:
                  outcome.error ??
                  'Distance Pass payment was cancelled or failed.',
              };
            }
            purchased = outcome.verification?.pass as
              | DistancePassRecord
              | undefined;
            if (!purchased) {
              const latest = await distancePassService.fetchDistancePasses();
              purchased = latest[0];
            }
          }
        }

        if (!purchased) {
          purchased = await distancePassService.purchaseDistancePass(payload);
        }

        const normalized = normalizeDistancePass(purchased);
        setDistancePasses((prev) => {
          const next = [
            normalized,
            ...prev.filter((item) => item.id !== normalized.id),
          ];
          void persistDistancePasses(next);
          return next;
        });
        setDistancePassSyncError(null);
        return { ok: true, pass: normalized };
      } catch (error) {
        const message =
          error instanceof BackendNotConfiguredError
            ? 'Distance Pass checkout requires a configured backend ledger API (EXPO_PUBLIC_API_BASE_URL). No pass or KM balance was fabricated locally.'
            : error instanceof Error
              ? error.message
              : 'Unable to purchase Distance Pass.';
        return { ok: false, error: message };
      }
    },
    [accessToken, persistDistancePasses]
  );

  const registerBookedRide: AppStateValue['registerBookedRide'] = useCallback(
    async (payload) => {
      const eligiblePass = findEligibleDistancePass(
        normalizedDistancePasses,
        payload.vehicleId
      );
      const effectiveCoverage =
        payload.passCoverage &&
        eligiblePass &&
        payload.passCoverage.passId === eligiblePass.id
          ? payload.passCoverage
          : undefined;

      if (customerBackendConfig.isConfigured) {
        try {
          const payLower = (payload.paymentLabel ?? '').toLowerCase();
          const inferredPayMethod = payLower.includes('wallet')
            ? 'wallet'
            : payLower.includes('upi')
              ? 'upi'
              : payLower.includes('card') ||
                  payLower.includes('debit') ||
                  payLower.includes('credit')
                ? 'card'
                : 'cash';
          const isFullyCoveredPass =
            effectiveCoverage?.coverageStatus === 'covered_by_pass' ||
            (Boolean(effectiveCoverage?.coveredByDistancePass) &&
              payload.fareInr <= 0);
          const paymentMethodId = isFullyCoveredPass
            ? 'pass'
            : payload.paymentMethodId || inferredPayMethod;

          const response = await distancePassService.bookRideWithDistancePass({
            pickupAddress: payload.pickupAddress,
            dropAddress: payload.dropAddress,
            pickupLat: payload.pickupLocation?.latitude,
            pickupLng: payload.pickupLocation?.longitude,
            dropLat: payload.dropLocation?.latitude,
            dropLng: payload.dropLocation?.longitude,
            pickupLocation: payload.pickupLocation,
            dropLocation: payload.dropLocation,
            vehicleId: payload.vehicleId,
            paymentMethodId,
            ...(payload.gatewayPaymentId
              ? { gatewayPaymentId: payload.gatewayPaymentId }
              : {}),
            quotedFareInr: payload.fareInr,
            routeDistanceKm: payload.distanceKm,
            passId: effectiveCoverage?.passId,
          });
          const mergedTrip: TripRecord = {
            ...response.trip,
            pickupLocation: payload.pickupLocation ?? response.trip.pickupLocation,
            dropLocation: payload.dropLocation ?? response.trip.dropLocation,
            paymentLabel:
              payload.paymentLabel ??
              response.trip.paymentLabel ??
              (effectiveCoverage?.coveredByDistancePass ? 'Distance Pass' : 'Cash'),
            coveredByDistancePass:
              Boolean(effectiveCoverage?.coveredByDistancePass) ||
              response.trip.coveredByDistancePass,
            passCoverage: effectiveCoverage ?? response.trip.passCoverage,
          };
          setTrips((prev) => {
            const next = [
              mergedTrip,
              ...prev.filter((item) => item.id !== mergedTrip.id),
            ];
            void persistTrips(next);
            return next;
          });
          joinRideRoom(mergedTrip.id);
          if (response.updatedPass) {
            const updatedPass = normalizeDistancePass(response.updatedPass);
            setDistancePasses((prev) => {
              const next = prev.map((item) =>
                item.id === updatedPass.id ? updatedPass : item
              );
              void persistDistancePasses(next);
              return next;
            });
          }
          return { syncedWithBackend: true, trip: mergedTrip };
        } catch (error) {
          return {
            syncedWithBackend: false,
            error:
              error instanceof Error
                ? error.message
                : 'Backend booking sync failed.',
          };
        }
      }

      const resolvedVehicleName =
        payload.vehicleName ??
        VEHICLE_CATALOG.find((v) => v.id === payload.vehicleId)?.name ??
        'Ride';
      const resolvedBookingType: BookingType = effectiveCoverage?.coveredByDistancePass
        ? 'distance_pass'
        : payload.bookingType ?? 'standard';
      const localRecord: TripRecord = {
        id: payload.id,
        dateLabel: `Today, ${formatNowTime()}`,
        pickupAddress: payload.pickupAddress,
        dropAddress: payload.dropAddress,
        pickupLocation: payload.pickupLocation,
        dropLocation: payload.dropLocation,
        vehicleName: resolvedVehicleName,
        vehicleId: payload.vehicleId,
        fareInr:
          effectiveCoverage?.coveredByDistancePass &&
          effectiveCoverage.uncoveredFareInr !== null &&
          typeof effectiveCoverage.uncoveredFareInr === 'number'
            ? effectiveCoverage.uncoveredFareInr
            : payload.fareInr,
        status: 'upcoming',
        bookingType: resolvedBookingType,
        passId: effectiveCoverage?.passId ?? payload.passId,
        scheduledDateIso: payload.scheduledDateIso ?? getLocalDateIso(),
        scheduledTimeLabel: payload.scheduledTimeLabel ?? formatNowTime(),
        journeySlot: payload.journeySlot,
        driverName: payload.driverName ?? 'Rajesh Kumar',
        assignedRiderId: payload.assignedRiderId ?? 'cap-1',
        vehiclePlate: payload.vehiclePlate ?? 'AP 30 UR 4829',
        otpStatus: 'unavailable',
        otpUnavailableReason:
          'Ride OTP requires backend generation (EXPO_PUBLIC_API_BASE_URL is not configured).',
        distanceKm: payload.distanceKm,
        paymentLabel: effectiveCoverage?.coveredByDistancePass
          ? 'Distance Pass'
          : payload.paymentLabel,
        coveredByDistancePass: Boolean(effectiveCoverage?.coveredByDistancePass),
        passCoverage: effectiveCoverage,
      };

      setTrips((prev) => {
        if (prev.some((item) => item.id === payload.id)) {
          return prev;
        }
        const next = [localRecord, ...prev];
        void persistTrips(next);
        return next;
      });
      return {
        syncedWithBackend: false,
        error: 'Backend booking ledger API is not configured.',
      };
    },
    [normalizedDistancePasses, persistDistancePasses, persistTrips]
  );

  const completeBookedRide: AppStateValue['completeBookedRide'] = useCallback(
    async ({ tripId, actualDistanceKm }) => {
      if (processedDeductionTripIds.includes(tripId)) {
        return {
          deductedDistanceKm: 0,
          syncedWithBackend: customerBackendConfig.isConfigured,
        };
      }

      if (!customerBackendConfig.isConfigured) {
        setTrips((prev) => {
          const next = prev.map((item) =>
            item.id === tripId
              ? {
                  ...item,
                  status: 'completed' as const,
                }
              : item
          );
          void persistTrips(next);
          return next;
        });
        return {
          deductedDistanceKm: 0,
          syncedWithBackend: false,
          error:
            'Ride marked completed in UI preview only. Backend KM deduction API is not configured, so no Distance Pass KM was deducted locally.',
        };
      }

      try {
        const result = await distancePassService.completeRideWithPassDeduction({
          rideId: tripId,
          actualDistanceKm,
          idempotencyKey: `complete-${tripId}`,
        });

        setTrips((prev) => {
          const next = prev.map((item) =>
            item.id === tripId ? result.trip : item
          );
          void persistTrips(next);
          return next;
        });

        if (result.updatedPass) {
          const updatedPass = normalizeDistancePass(result.updatedPass);
          setDistancePasses((prev) => {
            const next = prev.map((item) =>
              item.id === updatedPass.id ? updatedPass : item
            );
            void persistDistancePasses(next);
            return next;
          });
        }

        setProcessedDeductionTripIds((prev) => {
          if (prev.includes(tripId)) return prev;
          const next = [...prev, tripId];
          void persistProcessedDeductions(next);
          return next;
        });

        if (accessToken) {
          void customerWalletService
            .fetchWalletSummary()
            .then((summary) => {
              setWalletBalanceInr(summary.balanceInr);
              setWalletTransactions(summary.transactions);
            })
            .catch(() => {});
        }

        return {
          deductedDistanceKm: result.deductedDistanceKm,
          syncedWithBackend: true,
        };
      } catch (error) {
        return {
          deductedDistanceKm: 0,
          syncedWithBackend: false,
          error:
            error instanceof Error
              ? error.message
              : 'Failed to record ride completion on backend.',
        };
      }
    },
    [
      accessToken,
      persistDistancePasses,
      persistProcessedDeductions,
      persistTrips,
      processedDeductionTripIds,
    ]
  );

  const cancelBookedRide: AppStateValue['cancelBookedRide'] = useCallback(
    async (tripId, reason = 'Cancelled by customer') => {
      if (customerBackendConfig.isConfigured) {
        leaveRideRoomTracking(tripId);
        try {
          await distancePassService.cancelRideWithoutDeduction({
            rideId: tripId,
            reason,
          });
        } catch {
          // Keep cancellation failure surfaced cleanly on local list without deducting pass KM.
        }
      }

      setTrips((prev) => {
        const next = prev.map((item) =>
          item.id === tripId
            ? {
                ...item,
                status: 'cancelled' as const,
                pinCode: undefined,
                otpStatus: 'cancelled' as const,
                otpUnavailableReason: 'Ride cancelled; OTP invalidated.',
                passCoverage: item.passCoverage
                  ? {
                      ...item.passCoverage,
                      deductedDistanceKm: 0,
                    }
                  : undefined,
              }
            : item
        );
        void persistTrips(next);
        return next;
      });
    },
    [persistTrips]
  );

  const refreshRideOtp: AppStateValue['refreshRideOtp'] = useCallback(
    async (tripId: string) => {
      const target = trips.find((item) => item.id === tripId);
      const details = await rideOtpService.fetchCustomerRideOtp({
        rideId: tripId,
        bookingType:
          target?.bookingType ??
          (target?.coveredByDistancePass ? 'distance_pass' : 'standard'),
        passId: target?.passId ?? target?.passCoverage?.passId,
        scheduledDateIso: target?.scheduledDateIso,
        scheduledTimeLabel: target?.scheduledTimeLabel,
        journeySlot: target?.journeySlot,
      });

      setTrips((prev) => {
        const next = prev.map((item) => {
          if (item.id !== tripId) return item;
          if (item.status === 'cancelled' || item.status === 'completed') {
            return { ...item, pinCode: undefined, otpStatus: 'cancelled' as const };
          }
          if (details.status === 'verified') {
            return {
              ...item,
              pinCode: undefined,
              otpStatus: 'verified' as const,
              otpVerifiedAtIso: details.verifiedAtIso,
            };
          }
          return {
            ...item,
            pinCode: details.otpCode ?? undefined,
            otpStatus: details.status,
            otpExpiresAtIso: details.expiresAtIso,
            otpVerifiedAtIso: details.verifiedAtIso,
            otpUnavailableReason: details.unavailableReason,
            driverName: details.assignedRiderName ?? item.driverName,
            assignedRiderId: details.assignedRiderId ?? item.assignedRiderId,
          };
        });
        void persistTrips(next);
        return next;
      });
      return details;
    },
    [persistTrips, trips]
  );

  const syncTripFromBackend: AppStateValue['syncTripFromBackend'] = useCallback(
    async (tripId: string) => {
      if (!customerBackendConfig.isConfigured || !tripId) {
        return null;
      }
      const existing = trips.find((t) => t.id === tripId);
      try {
        const fetched = await customerRideService.fetchTripById(tripId, existing);
        let merged = fetched;

        if (
          (fetched.backendStatus === 'accepted' ||
            fetched.backendStatus === 'arrived') &&
          !fetched.pinCode
        ) {
          try {
            const otpDetails = await rideOtpService.fetchCustomerRideOtp({
              rideId: tripId,
              bookingType: fetched.bookingType,
              passId: fetched.passId,
              scheduledDateIso: fetched.scheduledDateIso,
              scheduledTimeLabel: fetched.scheduledTimeLabel,
              journeySlot: fetched.journeySlot,
            });
            merged = {
              ...fetched,
              pinCode: otpDetails.otpCode ?? fetched.pinCode,
              otpStatus: otpDetails.status,
              otpExpiresAtIso: otpDetails.expiresAtIso ?? fetched.otpExpiresAtIso,
              otpVerifiedAtIso: otpDetails.verifiedAtIso ?? fetched.otpVerifiedAtIso,
              otpUnavailableReason:
                otpDetails.unavailableReason ?? fetched.otpUnavailableReason,
            };
          } catch {
            // Keep fetched trip even if OTP refresh fails transiently.
          }
        }

        setTrips((prev) => {
          const exists = prev.some((item) => item.id === tripId);
          const next = exists
            ? prev.map((item) => (item.id === tripId ? { ...item, ...merged } : item))
            : [merged, ...prev];
          void persistTrips(next);
          return next;
        });

        if (merged.backendStatus === 'completed' || merged.backendStatus === 'cancelled') {
          leaveRideRoomTracking(tripId);
        } else {
          joinRideRoom(tripId);
        }

        return merged;
      } catch {
        return null;
      }
    },
    [persistTrips, trips]
  );

  const rateBookedRide: AppStateValue['rateBookedRide'] = useCallback(
    async (tripId: string, rating: number, feedback?: string) => {
      if (customerBackendConfig.isConfigured && tripId.startsWith('RID-')) {
        try {
          await customerRideService.rateTrip(tripId, rating, feedback);
        } catch {
          // Non-fatal if rating fails on transient offline state.
        }
      }
      setTrips((prev) => {
        const next = prev.map((item) =>
          item.id === tripId
            ? { ...item, customerRatingSubmitted: rating }
            : item
        );
        void persistTrips(next);
        return next;
      });
    },
    [persistTrips]
  );

  useEffect(() => {
    setRealtimeAuthToken(isAuthenticated ? accessToken : null);
  }, [accessToken, isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated || !accessToken || appRole !== 'customer') {
      return;
    }

    const applyRealtimeStatus = (event: RealtimeRideStatusEvent) => {
      if (!event?.rideId) return;
      const nextBackendStatus = event.status;
      const nextStatus: TripRecord['status'] =
        nextBackendStatus === 'completed'
          ? 'completed'
          : nextBackendStatus === 'cancelled'
            ? 'cancelled'
            : nextBackendStatus === 'requested' || nextBackendStatus === 'searching'
              ? 'pending'
              : 'upcoming';

      setTrips((prev) => {
        let changed = false;
        const next = prev.map((item) => {
          if (item.id !== event.rideId) return item;
          changed = true;
          const clearOtp =
            nextBackendStatus === 'in_progress' ||
            nextBackendStatus === 'completed' ||
            nextBackendStatus === 'cancelled';
          return {
            ...item,
            status: nextStatus,
            backendStatus: nextBackendStatus,
            assignedRiderId: event.driverId ?? item.assignedRiderId,
            driverName: event.captainName ?? item.driverName,
            driverRating:
              event.captainRating !== undefined ? event.captainRating : item.driverRating,
            driverTotalTrips:
              event.driverTotalTrips !== undefined
                ? event.driverTotalTrips
                : item.driverTotalTrips,
            vehicleModel:
              event.vehicleModelLabel !== undefined && event.vehicleModelLabel !== null
                ? event.vehicleModelLabel
                : item.vehicleModel,
            vehiclePlate:
              event.vehiclePlateNumber !== undefined && event.vehiclePlateNumber !== null
                ? event.vehiclePlateNumber
                : item.vehiclePlate,
            driverLocation:
              typeof event.driverLat === 'number' && typeof event.driverLng === 'number'
                ? { latitude: event.driverLat, longitude: event.driverLng }
                : item.driverLocation,
            ...(clearOtp
              ? {
                  pinCode: undefined,
                  otpStatus:
                    nextBackendStatus === 'cancelled'
                      ? ('cancelled' as const)
                      : ('verified' as const),
                }
              : {}),
          };
        });
        if (changed) {
          void persistTrips(next);
        }
        return changed ? next : prev;
      });
    };

    const applyDriverLocation = (event: RealtimeDriverLocationEvent) => {
      if (!event?.rideId) return;
      if (typeof event.latitude !== 'number' || typeof event.longitude !== 'number') {
        return;
      }
      setTrips((prev) => {
        let changed = false;
        const next = prev.map((item) => {
          if (item.id !== event.rideId) return item;
          changed = true;
          return {
            ...item,
            driverLocation: {
              latitude: event.latitude,
              longitude: event.longitude,
              heading: event.heading ?? null,
              recordedAtIso: event.recordedAtIso ?? event.recordedAt,
            },
          };
        });
        return changed ? next : prev;
      });
    };

    const offStatus = subscribeSocketEvent<RealtimeRideStatusEvent>(
      'ride:status',
      applyRealtimeStatus
    );
    const offAccepted = subscribeSocketEvent<RealtimeRideStatusEvent>(
      'ride:accepted',
      (payload) =>
        applyRealtimeStatus({
          ...payload,
          status: payload.status ?? 'accepted',
        })
    );
    const offArrived = subscribeSocketEvent<RealtimeRideStatusEvent>(
      'ride:arrived',
      (payload) =>
        applyRealtimeStatus({
          ...payload,
          status: 'arrived',
        })
    );
    const offStarted = subscribeSocketEvent<RealtimeRideStatusEvent>(
      'ride:started',
      (payload) =>
        applyRealtimeStatus({
          ...payload,
          status: 'in_progress',
        })
    );
    const offLoc1 = subscribeSocketEvent<RealtimeDriverLocationEvent>(
      'ride:driver_location',
      applyDriverLocation
    );
    const offLoc2 = subscribeSocketEvent<RealtimeDriverLocationEvent>(
      'trip:driver_location',
      applyDriverLocation
    );
    const offWallet = subscribeSocketEvent<{
      roleScope?: string;
      balanceInr?: number;
    }>('wallet:updated', (payload) => {
      if (
        (!payload?.roleScope || payload.roleScope === 'customer') &&
        typeof payload?.balanceInr === 'number'
      ) {
        setWalletBalanceInr(payload.balanceInr);
      }
    });
    const offNotification = subscribeSocketEvent<Record<string, any>>(
      'notification:new',
      (payload) => {
        if (!payload || (payload.roleScope && payload.roleScope !== 'customer')) {
          return;
        }
        const mapped = mapBackendNotificationToAppNotification(payload);
        setNotifications((prev) => [
          mapped,
          ...prev.filter((item) => item.id !== mapped.id),
        ]);
        if (notificationPrefs.pushNotifications && notificationPrefs.channelPush) {
          void presentLocalNotificationAsync({
            title: mapped.title,
            body: mapped.body,
            data:
              payload.metadata && typeof payload.metadata === 'object'
                ? (payload.metadata as Record<string, unknown>)
                : { rideId: payload.rideId },
          });
        }
      }
    );

    return () => {
      offStatus();
      offAccepted();
      offArrived();
      offStarted();
      offLoc1();
      offLoc2();
      offWallet();
      offNotification();
    };
  }, [
    accessToken,
    appRole,
    isAuthenticated,
    notificationPrefs.channelPush,
    notificationPrefs.pushNotifications,
    persistTrips,
  ]);

  const refreshRoutePassRideOtp: AppStateValue['refreshRoutePassRideOtp'] =
    useCallback(
      async (rideInstanceId: string) => {
        const target = routePassDailyRides.find(
          (item) => item.id === rideInstanceId
        );
        const details = await rideOtpService.fetchCustomerRideOtp({
          rideId: rideInstanceId,
          bookingType: 'route_pass',
          passId: target?.passId,
          scheduledDateIso: target?.scheduledDateIso,
          scheduledTimeLabel: target?.scheduledTimeLabel,
          journeySlot: target?.journeySlot,
        });

        setRoutePassDailyRides((prev) => {
          const next = prev.map((item) => {
            if (item.id !== rideInstanceId) return item;
            if (item.status === 'cancelled' || item.status === 'completed') {
              return { ...item, pinCode: undefined, otpStatus: 'cancelled' as const };
            }
            if (details.status === 'verified') {
              return {
                ...item,
                pinCode: undefined,
                otpStatus: 'verified' as const,
                otpVerifiedAtIso: details.verifiedAtIso,
              };
            }
            return {
              ...item,
              pinCode: details.otpCode ?? undefined,
              otpStatus: details.status,
              otpExpiresAtIso: details.expiresAtIso,
              otpVerifiedAtIso: details.verifiedAtIso,
              otpUnavailableReason: details.unavailableReason,
              driverName: details.assignedRiderName ?? item.driverName,
              assignedRiderId: details.assignedRiderId ?? item.assignedRiderId,
            };
          });
          void persistRoutePassDailyRides(next);
          return next;
        });

        return details;
      },
      [persistRoutePassDailyRides, routePassDailyRides]
    );

  const markRideOtpVerified: AppStateValue['markRideOtpVerified'] = useCallback(
    (rideId: string, verifiedAtIso?: string) => {
      const ts = verifiedAtIso ?? new Date().toISOString();
      setTrips((prev) => {
        const next = prev.map((item) =>
          item.id === rideId
            ? {
                ...item,
                pinCode: undefined,
                otpStatus: 'verified' as const,
                otpVerifiedAtIso: ts,
              }
            : item
        );
        void persistTrips(next);
        return next;
      });
      setRoutePassDailyRides((prev) => {
        const next = prev.map((item) =>
          item.id === rideId
            ? {
                ...item,
                pinCode: undefined,
                status: 'completed' as const,
                otpStatus: 'verified' as const,
                otpVerifiedAtIso: ts,
              }
            : item
        );
        void persistRoutePassDailyRides(next);
        return next;
      });
    },
    [persistRoutePassDailyRides, persistTrips]
  );

  const scheduleRoutePassDailyRides: AppStateValue['scheduleRoutePassDailyRides'] =
    useCallback(
      (payload) => {
        const activeRoutePass =
          routePasses[0] ?? INITIAL_ACTIVE_PASSES[0];
        if (!activeRoutePass) return;
        const vehicleName =
          VEHICLE_CATALOG.find((v) => v.id === activeRoutePass.vehicleId)
            ?.name ?? 'Bike';
        const nextInstances = buildDailyRoutePassScheduleInstances(
          activeRoutePass,
          {
            pickupAddress: payload.pickupAddress ?? activeRoutePass.sourceLabel,
            dropAddress: payload.dropAddress ?? activeRoutePass.destinationLabel,
            pickupTime: payload.pickupTime,
            returnTime: payload.returnTime,
            rideCount: payload.rideCount,
            vehicleName,
          }
        );
        setRoutePassDailyRides(nextInstances);
        void persistRoutePassDailyRides(nextInstances);
      },
      [persistRoutePassDailyRides, routePasses]
    );

  const cancelRoutePassDailyRide: AppStateValue['cancelRoutePassDailyRide'] =
    useCallback(
      (rideInstanceId: string) => {
        setRoutePassDailyRides((prev) => {
          const next = prev.map((item) =>
            item.id === rideInstanceId
              ? {
                  ...item,
                  status: 'cancelled' as const,
                  pinCode: undefined,
                  otpStatus: 'cancelled' as const,
                  otpUnavailableReason:
                    'Scheduled Route Pass ride cancelled; OTP invalidated.',
                }
              : item
          );
          void persistRoutePassDailyRides(next);
          return next;
        });
      },
      [persistRoutePassDailyRides]
    );

  const refreshWallet = useCallback(async () => {
    if (!customerBackendConfig.isConfigured || !accessToken) {
      return;
    }
    try {
      const summary = await customerWalletService.fetchWalletSummary();
      setWalletBalanceInr(summary.balanceInr);
      setWalletTransactions(summary.transactions);
      if (summary.paymentMethods.length > 0) {
        setPaymentMethods(summary.paymentMethods);
      }
    } catch {
      // Preserve last loaded wallet state on transient failure.
    }
  }, [accessToken]);

  const topUpWallet: AppStateValue['topUpWallet'] = useCallback(
    async ({ amountInr, paymentMethodId, paymentMethod }) => {
      if (!customerBackendConfig.isConfigured || !accessToken) {
        return {
          ok: false,
          error: 'Sign in while connected to the backend to top up your wallet.',
        };
      }
      try {
        const gwConfig = await razorpayPaymentService
          .fetchPaymentConfig()
          .catch(() => null);

        if (gwConfig?.enabled) {
          const outcome = await startRazorpayCheckout({
            purpose: 'wallet_topup',
            amountInr,
            paymentMethod: paymentMethod ?? 'UPI',
          });
          if (!outcome.ok) {
            return {
              ok: false,
              error:
                outcome.error ?? 'Razorpay wallet top-up was cancelled or failed.',
            };
          }
          const nextBal =
            typeof outcome.verification?.balanceInr === 'number'
              ? outcome.verification.balanceInr
              : walletBalanceInr + amountInr;
          setWalletBalanceInr(nextBal);
          void refreshWallet();
          return { ok: true, balanceInr: nextBal };
        }

        const res = await customerWalletService.topUpWallet({
          amountInr,
          paymentMethodId,
          paymentMethod,
        });
        setWalletBalanceInr(res.balanceInr);
        if (res.transaction) {
          setWalletTransactions((prev) => [
            res.transaction!,
            ...prev.filter((item) => item.id !== res.transaction!.id),
          ]);
        } else {
          void refreshWallet();
        }
        return { ok: true, balanceInr: res.balanceInr };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error ? err.message : 'Unable to top up wallet.',
        };
      }
    },
    [accessToken, refreshWallet, walletBalanceInr]
  );

  const addWalletPaymentMethod: AppStateValue['addWalletPaymentMethod'] =
    useCallback(
      async (payload) => {
        if (!customerBackendConfig.isConfigured || !accessToken) {
          return {
            ok: false,
            error: 'Backend connection required to save payment methods.',
          };
        }
        try {
          const method = await customerWalletService.addPaymentMethod(payload);
          setPaymentMethods((prev) => {
            const base = payload.isDefault
              ? prev.map((m) => ({ ...m, isDefault: false }))
              : prev;
            return [method, ...base.filter((m) => m.id !== method.id)];
          });
          return { ok: true, method };
        } catch (err) {
          return {
            ok: false,
            error:
              err instanceof Error
                ? err.message
                : 'Unable to save payment method.',
          };
        }
      },
      [accessToken]
    );

  useEffect(() => {
    if (
      !isAuthenticated ||
      !accessToken ||
      appRole !== 'customer' ||
      !customerBackendConfig.isConfigured
    ) {
      return;
    }
    let active = true;
    void (async () => {
      await Promise.allSettled([
        refreshWallet(),
        customerRideService.fetchTrips().then((remoteTrips) => {
          if (!active || !Array.isArray(remoteTrips)) return;
          setTrips((prev) => {
            const merged = new Map<string, TripRecord>();
            for (const item of remoteTrips) {
              merged.set(item.id, item);
            }
            for (const item of prev) {
              if (!merged.has(item.id) && !item.id.startsWith('TRP-')) {
                merged.set(item.id, item);
              }
            }
            const next = Array.from(merged.values());
            void persistTrips(next);
            return next;
          });
        }),
        customerProfileService.fetchProfile().then((profileRes) => {
          if (!active) return;
          setUser((prev) => {
            const next: CustomerUser = {
              ...prev,
              id: profileRes.user.id || prev.id,
              fullName: profileRes.user.fullName || prev.fullName,
              email: profileRes.user.email || prev.email,
              phone: profileRes.user.phone || prev.phone,
              avatarUri: profileRes.user.avatarUri ?? prev.avatarUri,
              emergencyContactPhone:
                profileRes.user.emergencyContactPhone ??
                prev.emergencyContactPhone,
            };
            void persistSession(next, 'customer', accessToken, refreshToken);
            return next;
          });
          if (profileRes.selectedLanguageCode) {
            setSelectedLanguageCodeState(profileRes.selectedLanguageCode);
          }
          if (profileRes.notificationPrefs) {
            setNotificationPrefs((prev) => ({
              ...prev,
              ...profileRes.notificationPrefs,
            }));
          }
        }),
        customerSafetyService.fetchTrustedContacts().then((contacts) => {
          if (!active) return;
          setTrustedContacts(contacts);
        }),
        customerSupportService.fetchChatMessages().then((msgs) => {
          if (!active || msgs.length === 0) return;
          setChatMessages(
            msgs.map((m) => ({
              id: m.id,
              sender: m.sender,
              text: m.text,
              timestampLabel: new Date(m.createdAtIso).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              }),
            }))
          );
        }),
        customerNotificationService.fetchNotifications().then((res) => {
          if (!active) return;
          setNotifications(res.items);
        }),
      ]);
    })();

    return () => {
      active = false;
    };
  }, [
    accessToken,
    appRole,
    isAuthenticated,
    persistSession,
    persistTrips,
    refreshToken,
    refreshWallet,
  ]);

  useEffect(() => {
    if (!isAuthenticated || !accessToken || !customerBackendConfig.isConfigured) {
      return;
    }

    let active = true;

    const mapOutcomeStatus = (
      outcome: PushRegistrationOutcome
    ): PushRegistrationStatus => {
      if (outcome.ok) return 'registered';
      switch (outcome.reason) {
        case 'web_unsupported':
          return 'web_realtime';
        case 'missing_project_id':
          return 'missing_project_id';
        case 'permission_denied':
          return 'permission_denied';
        case 'device_required':
          return 'device_required';
        default:
          return 'error';
      }
    };

    void registerForPushNotificationsAsync().then(async (outcome) => {
      if (!active) return;
      if (!outcome.ok || !outcome.expoPushToken) {
        setPushRegistrationStatus(mapOutcomeStatus(outcome));
        setPushStatusMessage(outcome.message);
        return;
      }

      try {
        if (appRole === 'captain') {
          await driverNotificationPushService.registerPushToken({
            expoPushToken: outcome.expoPushToken,
            devicePushToken: outcome.devicePushToken,
            platform: outcome.platform,
            deviceName: outcome.deviceName,
            appVersion: outcome.appVersion,
          });
        } else {
          await customerNotificationService.registerPushToken({
            expoPushToken: outcome.expoPushToken,
            devicePushToken: outcome.devicePushToken,
            roleScope: 'customer',
            platform: outcome.platform,
            deviceName: outcome.deviceName,
            appVersion: outcome.appVersion,
          });
        }
        if (!active) return;
        registeredPushTokenRef.current = outcome.expoPushToken;
        setPushRegistrationStatus('registered');
        setPushStatusMessage('Expo Push active for this device.');
      } catch (err) {
        if (!active) return;
        setPushRegistrationStatus('error');
        setPushStatusMessage(
          err instanceof Error
            ? err.message
            : 'Failed to register push token with backend.'
        );
      }
    });

    return () => {
      active = false;
    };
  }, [accessToken, appRole, isAuthenticated]);

  const updateUserProfile: AppStateValue['updateUserProfile'] = async (
    updates
  ) => {
    const optimisticUser: CustomerUser = { ...user, ...updates };
    setUser(optimisticUser);
    if (isAuthenticated) {
      void persistSession(optimisticUser);
    }

    const hasBackendProfilePatch =
      updates.fullName !== undefined ||
      updates.email !== undefined ||
      updates.emergencyContactPhone !== undefined;

    if (customerBackendConfig.isConfigured && accessToken && hasBackendProfilePatch) {
      try {
        const updated = await customerProfileService.updateProfile({
          fullName: updates.fullName,
          email: updates.email || undefined,
          emergencyContactPhone: updates.emergencyContactPhone,
        });
        setUser((prev) => {
          const next = {
            ...prev,
            ...updated,
            avatarUri: updates.avatarUri ?? prev.avatarUri,
          };
          if (isAuthenticated) {
            void persistSession(next);
          }
          return next;
        });
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : 'Saved locally, but backend profile sync failed.',
        };
      }
    }
    return { ok: true };
  };

  const updateCustomerProfilePhoto: AppStateValue['updateCustomerProfilePhoto'] = async (
    payload
  ) => {
    const optimisticUser: CustomerUser = { ...user, avatarUri: payload.uri };
    setUser(optimisticUser);
    if (isAuthenticated) {
      void persistSession(optimisticUser);
    }

    if (customerBackendConfig.isConfigured && accessToken) {
      try {
        const uploaded = await customerProfileService.uploadProfilePhoto({
          fileUri: payload.uri,
          fileName: payload.name,
          mimeType: payload.mimeType,
          webFile: payload.webFile,
        });
        const resolvedUri = uploaded.avatarUri || payload.uri;
        setUser((prev) => {
          const next: CustomerUser = { ...prev, avatarUri: resolvedUri };
          if (isAuthenticated) {
            void persistSession(next);
          }
          return next;
        });
        return { ok: true, avatarUri: resolvedUri };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : 'Unable to upload profile photo right now.',
        };
      }
    }
    return { ok: true, avatarUri: payload.uri };
  };

  const markNotificationRead = (id: string) => {
    setNotifications((prev) =>
      prev.map((item) => (item.id === id ? { ...item, read: true } : item))
    );
    if (customerBackendConfig.isConfigured && accessToken && appRole === 'customer') {
      void customerNotificationService.markRead(id).catch(() => {});
    }
  };

  const markAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((item) => ({ ...item, read: true })));
    if (customerBackendConfig.isConfigured && accessToken && appRole === 'customer') {
      void customerNotificationService.markAllRead().catch(() => {});
    }
  };

  const toggleNotificationPref = (key: keyof NotificationPrefs) => {
    setNotificationPrefs((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (customerBackendConfig.isConfigured && accessToken) {
        void customerProfileService
          .updateSettings({
            notificationPrefs: {
              pushNotifications: next.pushNotifications,
              rideUpdates: next.rideUpdates,
              upcomingReminders: next.upcomingReminders,
              driverUpdates: next.driverUpdates,
              paymentUpdates: next.paymentUpdates,
              walletUpdates: next.walletUpdates,
              walletAlerts: next.walletUpdates,
              passAlerts: next.passAlerts,
              promoOffers: next.promoOffers,
              channelPush: next.channelPush,
              emailNotifications: next.emailNotifications,
              smsNotifications: next.smsNotifications,
              safetyAlerts: true,
            },
          })
          .catch(() => {});
      }
      return next;
    });
  };

  const sendTestPushNotification: AppStateValue['sendTestPushNotification'] = async () => {
    if (!customerBackendConfig.isConfigured || !accessToken) {
      return {
        ok: false,
        message: 'Sign in while connected to backend to test push notifications.',
      };
    }
    try {
      const res =
        appRole === 'captain'
          ? await driverNotificationPushService.sendTestPush()
          : await customerNotificationService.sendTestPush();
      if (res.sent) {
        return {
          ok: true,
          message: 'Test push sent via Expo Push Service!',
        };
      }
      return {
        ok: true,
        message:
          res.pushResult?.skippedReason === 'no_active_device_tokens'
            ? 'In-app alert created! Remote push requires running on an Android/iOS build with EAS projectId.'
            : `Alert saved (${res.pushResult?.skippedReason ?? 'delivered'}).`,
      };
    } catch (err) {
      return {
        ok: false,
        message:
          err instanceof Error
            ? err.message
            : 'Unable to trigger test push notification.',
      };
    }
  };

  const setSelectedLanguageCode = (code: string) => {
    setSelectedLanguageCodeState(code);
    if (customerBackendConfig.isConfigured && accessToken) {
      void customerProfileService
        .updateSettings({ selectedLanguageCode: code })
        .catch(() => {});
    }
  };

  const addTrustedContact: AppStateValue['addTrustedContact'] = async (
    contact
  ) => {
    if (customerBackendConfig.isConfigured && accessToken) {
      try {
        const created = await customerSafetyService.addTrustedContact(contact);
        setTrustedContacts((prev) => [
          created,
          ...prev.filter((item) => item.id !== created.id),
        ]);
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : 'Unable to save trusted contact.',
        };
      }
    }

    setTrustedContacts((prev) => [
      { ...contact, id: `tc-${Date.now()}` },
      ...prev,
    ]);
    return { ok: true };
  };

  const removeTrustedContact: AppStateValue['removeTrustedContact'] = async (
    id
  ) => {
    setTrustedContacts((prev) => prev.filter((item) => item.id !== id));
    if (customerBackendConfig.isConfigured && accessToken) {
      try {
        await customerSafetyService.deleteTrustedContact(id);
      } catch {
        // Ignore transient network failures after optimistic UI removal.
      }
    }
  };

  const triggerEmergencySos: AppStateValue['triggerEmergencySos'] = async (
    payload
  ) => {
    if (customerBackendConfig.isConfigured) {
      try {
        const res = await customerSafetyService.triggerSos(payload ?? {});
        return {
          ok: true,
          emergencyDialNumber: res.emergencyDialNumber,
          notifiedCount: res.notifiedCount,
        };
      } catch {
        return { ok: false, emergencyDialNumber: '112', notifiedCount: 0 };
      }
    }
    return { ok: false, emergencyDialNumber: '112', notifiedCount: 0 };
  };

  const shareRideLink: AppStateValue['shareRideLink'] = async (rideId) => {
    if (!customerBackendConfig.isConfigured || !accessToken) {
      return {
        ok: false,
        error: 'Live ride sharing link requires an active signed-in session.',
      };
    }
    try {
      const res = await customerSafetyService.shareRide(rideId);
      return { ok: true, fullUrl: res.fullUrl };
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : 'Unable to create shareable tracking link right now.',
      };
    }
  };

  const submitIssueReport: AppStateValue['submitIssueReport'] = async ({
    topic,
    description,
    tripId,
  }) => {
    const cleanDesc = description.trim();
    if (customerBackendConfig.isConfigured && accessToken) {
      try {
        const created = await customerSupportService.createTicket({
          topic,
          description: cleanDesc,
          rideId: tripId,
        });
        const ticket: SubmittedIssueTicket = {
          ticketId: created.ticketCode,
          topic: created.topic,
          description: created.description,
          tripId: created.rideId,
          createdAtLabel: `Submitted to support desk • ${formatNowTime()}`,
        };
        setLastSubmittedTicket(ticket);
        return ticket;
      } catch {
        // Fall back to local ticket reference if request fails.
      }
    }

    const ticket: SubmittedIssueTicket = {
      ticketId: `UR-${Math.floor(100000 + Math.random() * 900000)}`,
      topic,
      description: cleanDesc,
      tripId,
      createdAtLabel: `Draft saved locally • ${formatNowTime()}`,
    };
    setLastSubmittedTicket(ticket);
    return ticket;
  };

  const sendChatMessage = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) {
      return;
    }
    const time = formatNowTime();
    const userMsg: ChatMessage = {
      id: `msg-u-${Date.now()}`,
      sender: 'user',
      text: trimmed,
      timestampLabel: time,
    };

    if (customerBackendConfig.isConfigured && accessToken) {
      setChatMessages((prev) => [...prev, userMsg]);
      void customerSupportService
        .sendChatMessage(trimmed)
        .then((res) => {
          const replyText =
            res.botReply?.text || buildAssistantReply(trimmed);
          const botMsg: ChatMessage = {
            id: res.botReply?.id ?? `msg-b-${Date.now() + 1}`,
            sender: 'bot',
            text: replyText,
            timestampLabel: formatNowTime(),
          };
          setChatMessages((prev) => [...prev, botMsg]);
        })
        .catch(() => {
          const botMsg: ChatMessage = {
            id: `msg-b-${Date.now() + 1}`,
            sender: 'bot',
            text: buildAssistantReply(trimmed),
            timestampLabel: formatNowTime(),
          };
          setChatMessages((prev) => [...prev, botMsg]);
        });
      return;
    }

    const botMsg: ChatMessage = {
      id: `msg-b-${Date.now() + 1}`,
      sender: 'bot',
      text: buildAssistantReply(trimmed),
      timestampLabel: time,
    };
    setChatMessages((prev) => [...prev, userMsg, botMsg]);
  };

  return (
    <AppStateContext.Provider
      value={{
        isAuthReady,
        isAuthenticated,
        appRole,
        accessToken,
        refreshToken,
        pendingCustomerSignUp,
        setPendingCustomerSignUp,
        registerCustomerWithBackend,
        requestLoginOtp,
        verifyAuthOtp,
        resendAuthOtp,
        signInCustomer,
        signInRider,
        signInWithOAuth,
        completeCustomerSignUp,
        signOutCustomer,
        user,
        updateUserProfile,
        updateCustomerProfilePhoto,
        trips,
        routePassDailyRides,
        activePasses,
        activeRoutePass,
        latestRoutePassStatus,
        refreshRoutePasses,
        purchaseRoutePass,
        distancePasses: normalizedDistancePasses,
        activeDistancePass,
        distancePassSyncError,
        getEligibleDistancePassForVehicle,
        refreshDistancePasses,
        purchaseDistancePass,
        registerBookedRide,
        syncTripFromBackend,
        rateBookedRide,
        completeBookedRide,
        cancelBookedRide,
        refreshRideOtp,
        refreshRoutePassRideOtp,
        markRideOtpVerified,
        scheduleRoutePassDailyRides,
        cancelRoutePassDailyRide,
        walletBalanceInr,
        walletTransactions,
        paymentMethods,
        refreshWallet,
        topUpWallet,
        addWalletPaymentMethod,
        notifications,
        markNotificationRead,
        markAllNotificationsRead,
        notificationPrefs,
        toggleNotificationPref,
        pushRegistrationStatus,
        pushStatusMessage,
        sendTestPushNotification,
        selectedLanguageCode,
        setSelectedLanguageCode,
        trustedContacts,
        addTrustedContact,
        removeTrustedContact,
        triggerEmergencySos,
        shareRideLink,
        lastSubmittedTicket,
        submitIssueReport,
        chatMessages,
        sendChatMessage,
      }}
    >
      {children}
    </AppStateContext.Provider>
  );
}

export function useAppState(): AppStateValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) {
    throw new Error('useAppState must be used within AppStateProvider');
  }
  return ctx;
}
