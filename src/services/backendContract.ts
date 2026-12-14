import type {
  ActivePass,
  CustomerUser,
  DistancePassRecord,
  PassPlan,
  PassTier,
  PaymentMethodItem,
  RidePassCoverage,
  TripRecord,
  TrustedContact,
  VehicleId,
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
  'Distance Pass purchase, KM balance ledger, automatic ride coverage evaluation, and idempotent completion KM deduction',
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

export interface DistancePassBackendContract {
  fetchDistancePasses(): Promise<DistancePassRecord[]>;
  purchaseDistancePass(payload: {
    planId: string;
    tier: PassTier;
    vehicleId: VehicleId;
    kmLimit: number;
    paymentMethodId: string;
  }): Promise<DistancePassRecord>;
  evaluateRideCoverage(payload: {
    pickupAddress: string;
    dropAddress: string;
    vehicleId: VehicleId;
    quotedFareInr: number;
    routeDistanceKm?: number;
  }): Promise<RidePassCoverage | null>;
  bookRideWithDistancePass(payload: {
    pickupAddress: string;
    dropAddress: string;
    vehicleId: VehicleId;
    paymentMethodId: string;
    quotedFareInr: number;
    routeDistanceKm?: number;
    passId?: string;
  }): Promise<{
    trip: TripRecord;
    updatedPass?: DistancePassRecord | null;
  }>;
  completeRideWithPassDeduction(payload: {
    rideId: string;
    actualDistanceKm?: number;
    idempotencyKey: string;
  }): Promise<{
    trip: TripRecord;
    updatedPass?: DistancePassRecord | null;
    deductedDistanceKm: number;
    duplicatePrevented?: boolean;
  }>;
  cancelRideWithoutDeduction(payload: {
    rideId: string;
    reason: string;
  }): Promise<{ tripId: string; status: 'cancelled'; deductedDistanceKm: 0 }>;
}

export const backendConfig = {
  apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL ?? '',
  isConfigured: Boolean(process.env.EXPO_PUBLIC_API_BASE_URL),
};

function buildApiUrl(path: string): string {
  const base = backendConfig.apiBaseUrl.replace(/\/+$/, '');
  return `${base}${path}`;
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  if (!backendConfig.isConfigured) {
    throw new BackendNotConfiguredError('Distance Pass & Ride Ledger API');
  }
  const response = await fetch(buildApiUrl(path), {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  if (!response.ok) {
    throw new Error(`Distance Pass API error (${response.status})`);
  }
  return (await response.json()) as T;
}

export const distancePassService: DistancePassBackendContract = {
  async fetchDistancePasses() {
    if (!backendConfig.isConfigured) {
      return [];
    }
    return requestJson<DistancePassRecord[]>('/passes/distance', { method: 'GET' });
  },

  async purchaseDistancePass(payload) {
    return requestJson<DistancePassRecord>('/passes/distance/purchase', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async evaluateRideCoverage(payload) {
    if (!backendConfig.isConfigured) {
      return null;
    }
    return requestJson<RidePassCoverage | null>('/passes/distance/evaluate-coverage', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async bookRideWithDistancePass(payload) {
    return requestJson<{
      trip: TripRecord;
      updatedPass?: DistancePassRecord | null;
    }>('/rides/book', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async completeRideWithPassDeduction(payload) {
    return requestJson<{
      trip: TripRecord;
      updatedPass?: DistancePassRecord | null;
      deductedDistanceKm: number;
      duplicatePrevented?: boolean;
    }>(`/rides/${encodeURIComponent(payload.rideId)}/complete`, {
      method: 'POST',
      body: JSON.stringify({
        actualDistanceKm: payload.actualDistanceKm,
        idempotencyKey: payload.idempotencyKey,
      }),
    });
  },

  async cancelRideWithoutDeduction(payload) {
    return requestJson<{
      tripId: string;
      status: 'cancelled';
      deductedDistanceKm: 0;
    }>(`/rides/${encodeURIComponent(payload.rideId)}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason: payload.reason }),
    });
  },
};
