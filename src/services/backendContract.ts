import type {
  ActivePass,
  CustomerUser,
  PassPlan,
  PaymentMethodItem,
  TripRecord,
  TrustedContact,
  VehicleOption,
  WalletTransaction,
} from '@/types';

/**
 * Thrown when a feature requires a live backend endpoint that has not yet been
 * configured in Stage 6. Keeps frontend validation/state cleanly separated
 * from pending backend integration.
 */
export class BackendNotConfiguredError extends Error {
  readonly feature: string;

  constructor(feature: string) {
    super(`Backend integration pending for: ${feature}`);
    this.name = 'BackendNotConfiguredError';
    this.feature = feature;
  }
}

export const PENDING_BACKEND_FEATURES = [
  'Customer authentication, OTP dispatch/verification, and password reset',
  'Live geocoding, map routing, and pickup/drop distance calculation',
  'Real-time ride matching, driver dispatch, live tracking, and ride cancellation',
  'Payment gateway execution (UPI, Cards, Wallet top-up, and Pass checkout)',
  'Pass subscription provisioning and ride-redemption ledger sync',
  'Rider pass validation and acceptance ledger synchronization',
  'Rider-assigned pass schedule updates, notifications, and schedule history',
  'Rider unavailability requests and dispatch-authorized driver reassignment',
  'Trip history persistence and customer support / safety incident submission',
  'Emergency SOS alert dispatch and live ride-sharing links',
  'Push notifications and automated support chatbot responses',
] as const;

export interface AuthBackendContract {
  login(identifier: string, password: string): Promise<CustomerUser>;
  register(payload: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
  }): Promise<{ verificationRequired: boolean }>;
  verifyOtp(target: string, code: string, channel: 'sms' | 'email'): Promise<boolean>;
  requestPasswordReset(target: string): Promise<void>;
}

export interface RideBackendContract {
  fetchVehicleQuotes(pickup: string, drop: string): Promise<VehicleOption[]>;
  requestRide(payload: {
    pickup: string;
    drop: string;
    vehicleId: VehicleOption['id'];
    paymentMethodId: string;
  }): Promise<TripRecord>;
  cancelRide(tripId: string, reason: string): Promise<void>;
  fetchTripHistory(): Promise<TripRecord[]>;
}

export interface PassBackendContract {
  fetchPassCatalog(): Promise<PassPlan[]>;
  fetchActivePasses(): Promise<ActivePass[]>;
  purchasePass(planId: string, paymentMethodId: string): Promise<ActivePass>;
}

export interface WalletBackendContract {
  fetchBalanceAndTransactions(): Promise<{
    balanceInr: number;
    methods: PaymentMethodItem[];
    transactions: WalletTransaction[];
  }>;
  topUpWallet(amountInr: number, methodId: string): Promise<WalletTransaction>;
}

export interface SafetyBackendContract {
  fetchTrustedContacts(): Promise<TrustedContact[]>;
  addTrustedContact(contact: Omit<TrustedContact, 'id'>): Promise<TrustedContact>;
  triggerEmergencyAlert(locationLabel: string): Promise<void>;
  submitSupportReport(payload: {
    topic: string;
    description: string;
    tripId?: string;
  }): Promise<{ ticketId: string }>;
}

export const backendConfig = {
  apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL ?? '',
  isConfigured: Boolean(process.env.EXPO_PUBLIC_API_BASE_URL),
};
