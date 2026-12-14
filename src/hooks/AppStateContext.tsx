import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

import {
  INITIAL_ACTIVE_PASSES,
  INITIAL_CHAT_MESSAGES,
  INITIAL_CUSTOMER_USER,
  INITIAL_NOTIFICATIONS,
  INITIAL_TRIPS,
  INITIAL_TRUSTED_CONTACTS,
  INITIAL_WALLET_TRANSACTIONS,
} from '@/constants/appCatalog';
import { RIDE_PAYMENT_METHODS } from '@/constants/rideCatalog';
import { type RideOtpDetails, rideOtpService } from '@/services/backendContract';
import type {
  ActivePass,
  AppNotification,
  ChatMessage,
  CustomerUser,
  PaymentMethodItem,
  SupportIssueTopic,
  TripRecord,
  TrustedContact,
  VehicleId,
  WalletTransaction,
} from '@/types';

export interface NotificationPrefs {
  pushNotifications: boolean;
  rideUpdates: boolean;
  upcomingReminders: boolean;
  driverUpdates: boolean;
  paymentUpdates: boolean;
  walletUpdates: boolean;
  passAlerts: boolean;
  promoOffers: boolean;
  safetyAlerts: boolean;
  channelPush: boolean;
  emailNotifications: boolean;
  smsNotifications: boolean;
}

export interface SubmittedIssueTicket {
  ticketId: string;
  topic: SupportIssueTopic | string;
  description: string;
  tripId?: string;
  createdAtLabel: string;
}

export interface PendingCustomerSignUp {
  fullName: string;
  email: string;
  phone: string;
}

const CUSTOMER_SESSION_STORAGE_KEY = 'ultra_rapido_customer_session_v1';
const CUSTOMER_TRIPS_STORAGE_KEY = 'ultra_rapido_customer_trips_v1';

interface PersistedCustomerSession {
  isAuthenticated: boolean;
  user: CustomerUser;
  role: 'customer' | 'captain';
}

interface AppStateValue {
  isAuthReady: boolean;
  isAuthenticated: boolean;
  appRole: 'customer' | 'captain';
  pendingCustomerSignUp: PendingCustomerSignUp | null;
  setPendingCustomerSignUp: (draft: PendingCustomerSignUp | null) => void;
  signInCustomer: (payload: {
    identifier: string;
    rememberMe?: boolean;
    role?: 'customer' | 'captain';
  }) => Promise<void>;
  signInRider: (payload: {
    identifier: string;
    rememberMe?: boolean;
  }) => Promise<void>;
  completeCustomerSignUp: (
    overrides?: Partial<PendingCustomerSignUp>
  ) => Promise<void>;
  signOutCustomer: () => Promise<void>;

  user: CustomerUser;
  updateUserProfile: (updates: Pick<CustomerUser, 'fullName' | 'email' | 'phone'>) => void;

  trips: TripRecord[];
  registerBookedRide: (payload: {
    id: string;
    pickupAddress: string;
    dropAddress: string;
    vehicleName: string;
    vehicleId: VehicleId;
    fareInr: number;
    driverName: string;
    assignedRiderId?: string;
    vehiclePlate?: string;
  }) => void;
  refreshRideOtp: (tripId: string) => Promise<RideOtpDetails>;
  markRideOtpVerified: (tripId: string, verifiedAtIso?: string) => void;
  cancelBookedRide: (tripId: string) => void;
  activePasses: ActivePass[];
  walletBalanceInr: number;
  walletTransactions: WalletTransaction[];
  paymentMethods: PaymentMethodItem[];

  notifications: AppNotification[];
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;

  notificationPrefs: NotificationPrefs;
  toggleNotificationPref: (key: keyof NotificationPrefs) => void;

  selectedLanguageCode: string;
  setSelectedLanguageCode: (code: string) => void;

  trustedContacts: TrustedContact[];
  addTrustedContact: (contact: Omit<TrustedContact, 'id'>) => void;
  removeTrustedContact: (id: string) => void;

  lastSubmittedTicket: SubmittedIssueTicket | null;
  submitIssueReport: (payload: {
    topic: SupportIssueTopic | string;
    description: string;
    tripId?: string;
    vehicleId?: VehicleId;
  }) => SubmittedIssueTicket;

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
    return 'Wallet balances and recent ride deductions appear in the Wallet tab. Live payment processing and automated refunds await Stage 6 gateway setup.';
  }
  if (lower.includes('cancel') || lower.includes('trip')) {
    return 'Open any trip from the Trips tab to inspect its route, fare breakdown, or raise a Trip Issue report.';
  }
  if (lower.includes('safe') || lower.includes('sos') || lower.includes('emergency') || lower.includes('contact')) {
    return 'For urgent help, open Safety Center to verify your ride PIN, manage Trusted Contacts, or locate a nearby Safe Place.';
  }
  return 'Thanks for sharing that. Local FAQ guidance is active right now; live support-agent escalation will connect in Stage 6, or you can log details via Report an Issue.';
}

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [appRole, setAppRole] = useState<'customer' | 'captain'>('customer');
  const [pendingCustomerSignUp, setPendingCustomerSignUp] =
    useState<PendingCustomerSignUp | null>(null);
  const [user, setUser] = useState<CustomerUser>(INITIAL_CUSTOMER_USER);
  const [trips, setTrips] = useState<TripRecord[]>(INITIAL_TRIPS);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [sessionRaw, tripsRaw] = await Promise.all([
          AsyncStorage.getItem(CUSTOMER_SESSION_STORAGE_KEY),
          AsyncStorage.getItem(CUSTOMER_TRIPS_STORAGE_KEY),
        ]);
        if (!active) return;
        if (tripsRaw) {
          const parsedTrips = JSON.parse(tripsRaw) as TripRecord[];
          if (Array.isArray(parsedTrips) && parsedTrips.length > 0) {
            setTrips(parsedTrips);
          }
        }
        if (sessionRaw) {
          const parsed = JSON.parse(sessionRaw) as Partial<PersistedCustomerSession>;
          if (parsed.isAuthenticated && parsed.user) {
            setUser(parsed.user);
            setAppRole(parsed.role === 'captain' ? 'captain' : 'customer');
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
    })();

    return () => {
      active = false;
    };
  }, []);

  const persistSession = async (
    nextUser: CustomerUser,
    role: 'customer' | 'captain' = appRole
  ) => {
    try {
      const payload: PersistedCustomerSession = {
        isAuthenticated: true,
        user: nextUser,
        role,
      };
      await AsyncStorage.setItem(
        CUSTOMER_SESSION_STORAGE_KEY,
        JSON.stringify(payload)
      );
    } catch {
      // Ignore non-fatal storage failures while preserving in-memory session state.
    }
  };

  const signInCustomer: AppStateValue['signInCustomer'] = async ({
    identifier,
    rememberMe = true,
    role = 'customer',
  }) => {
    const cleanIdentifier = identifier.trim();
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
    const mergedEmail =
      overrides?.email?.trim() ||
      pendingCustomerSignUp?.email?.trim() ||
      user.email;
    const mergedPhone =
      overrides?.phone?.trim() ||
      pendingCustomerSignUp?.phone?.trim() ||
      user.phone;

    const nextUser: CustomerUser = {
      id: `usr-${Date.now()}`,
      fullName: mergedName || INITIAL_CUSTOMER_USER.fullName,
      email: mergedEmail || INITIAL_CUSTOMER_USER.email,
      phone: mergedPhone || INITIAL_CUSTOMER_USER.phone,
    };

    setUser(nextUser);
    setAppRole('customer');
    setPendingCustomerSignUp(null);
    setIsAuthenticated(true);
    await persistSession(nextUser, 'customer');
  };

  const signInRider: AppStateValue['signInRider'] = async (payload) => {
    await signInCustomer({ ...payload, role: 'captain' });
  };

  const signOutCustomer: AppStateValue['signOutCustomer'] = async () => {
    setIsAuthenticated(false);
    setAppRole('customer');
    setPendingCustomerSignUp(null);
    setUser(INITIAL_CUSTOMER_USER);
    try {
      await AsyncStorage.removeItem(CUSTOMER_SESSION_STORAGE_KEY);
    } catch {
      // Ignore storage cleanup errors after clearing in-memory auth state.
    }
  };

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

  const registerBookedRide: AppStateValue['registerBookedRide'] = useCallback(
    (payload) => {
      setTrips((prev) => {
        if (prev.some((item) => item.id === payload.id)) {
          return prev;
        }
        const newTrip: TripRecord = {
          id: payload.id,
          dateLabel: `Today, ${formatNowTime()}`,
          pickupAddress: payload.pickupAddress,
          dropAddress: payload.dropAddress,
          vehicleName: payload.vehicleName,
          vehicleId: payload.vehicleId,
          fareInr: payload.fareInr,
          status: 'upcoming',
          driverName: payload.driverName,
          assignedRiderId: payload.assignedRiderId,
          vehiclePlate: payload.vehiclePlate,
          otpStatus: 'unavailable',
          otpUnavailableReason: 'Fetching ride OTP from backend...',
        };
        const next = [newTrip, ...prev];
        void persistTrips(next);
        return next;
      });
    },
    [persistTrips]
  );

  const refreshRideOtp: AppStateValue['refreshRideOtp'] = useCallback(
    async (tripId: string) => {
      const details = await rideOtpService.fetchCustomerRideOtp(tripId);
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
    [persistTrips]
  );

  const markRideOtpVerified: AppStateValue['markRideOtpVerified'] = useCallback(
    (tripId: string, verifiedAtIso?: string) => {
      setTrips((prev) => {
        const next = prev.map((item) =>
          item.id === tripId
            ? {
                ...item,
                pinCode: undefined,
                otpStatus: 'verified' as const,
                otpVerifiedAtIso: verifiedAtIso ?? new Date().toISOString(),
              }
            : item
        );
        void persistTrips(next);
        return next;
      });
    },
    [persistTrips]
  );

  const cancelBookedRide: AppStateValue['cancelBookedRide'] = useCallback(
    (tripId: string) => {
      setTrips((prev) => {
        const next = prev.map((item) =>
          item.id === tripId
            ? {
                ...item,
                status: 'cancelled' as const,
                pinCode: undefined,
                otpStatus: 'cancelled' as const,
                otpUnavailableReason: 'Ride cancelled; OTP invalidated.',
              }
            : item
        );
        void persistTrips(next);
        return next;
      });
    },
    [persistTrips]
  );
  const [activePasses] = useState<ActivePass[]>(INITIAL_ACTIVE_PASSES);
  const [walletBalanceInr] = useState<number>(1250);
  const [walletTransactions] = useState<WalletTransaction[]>(INITIAL_WALLET_TRANSACTIONS);
  const [paymentMethods] = useState<PaymentMethodItem[]>(RIDE_PAYMENT_METHODS);

  const [notifications, setNotifications] = useState<AppNotification[]>(
    INITIAL_NOTIFICATIONS
  );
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
  const [selectedLanguageCode, setSelectedLanguageCode] = useState('en');
  const [trustedContacts, setTrustedContacts] = useState<TrustedContact[]>(
    INITIAL_TRUSTED_CONTACTS
  );
  const [lastSubmittedTicket, setLastSubmittedTicket] =
    useState<SubmittedIssueTicket | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(
    INITIAL_CHAT_MESSAGES
  );

  const updateUserProfile = (
    updates: Pick<CustomerUser, 'fullName' | 'email' | 'phone'>
  ) => {
    setUser((prev) => {
      const next = { ...prev, ...updates };
      if (isAuthenticated) {
        void persistSession(next);
      }
      return next;
    });
  };

  const markNotificationRead = (id: string) => {
    setNotifications((prev) =>
      prev.map((item) => (item.id === id ? { ...item, read: true } : item))
    );
  };

  const markAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((item) => ({ ...item, read: true })));
  };

  const toggleNotificationPref = (key: keyof NotificationPrefs) => {
    setNotificationPrefs((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const addTrustedContact = (contact: Omit<TrustedContact, 'id'>) => {
    setTrustedContacts((prev) => [
      { ...contact, id: `tc-${Date.now()}` },
      ...prev,
    ]);
  };

  const removeTrustedContact = (id: string) => {
    setTrustedContacts((prev) => prev.filter((item) => item.id !== id));
  };

  const submitIssueReport: AppStateValue['submitIssueReport'] = ({
    topic,
    description,
    tripId,
  }) => {
    const ticket: SubmittedIssueTicket = {
      ticketId: `UR-${Math.floor(100000 + Math.random() * 900000)}`,
      topic,
      description: description.trim(),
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
        pendingCustomerSignUp,
        setPendingCustomerSignUp,
        signInCustomer,
        signInRider,
        completeCustomerSignUp,
        signOutCustomer,
        user,
        updateUserProfile,
        trips,
        registerBookedRide,
        refreshRideOtp,
        markRideOtpVerified,
        cancelBookedRide,
        activePasses,
        walletBalanceInr,
        walletTransactions,
        paymentMethods,
        notifications,
        markNotificationRead,
        markAllNotificationsRead,
        notificationPrefs,
        toggleNotificationPref,
        selectedLanguageCode,
        setSelectedLanguageCode,
        trustedContacts,
        addTrustedContact,
        removeTrustedContact,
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
