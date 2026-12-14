import type {
  ActivePass,
  BookingType,
  CustomerUser,
  DistancePassRecord,
  JourneySlot,
  PassPlan,
  PassTier,
  PaymentMethodItem,
  RideOtpStatus,
  RidePassCoverage,
  RoutePassDailyRide,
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
  'Per-ride and daily Route Pass OTP generation, date/slot isolation, expiry, attempt limits, and server-side verification',
  'Payment gateway execution (UPI, Cards, Wallet top-up, and Pass checkout)',
  'Pass subscription provisioning and ride-redemption ledger sync',
  'Rider pass validation and acceptance ledger synchronization',
  'Rider-assigned pass schedule updates, notifications, and schedule history',
  'Rider unavailability requests and dispatch-authorized driver reassignment',
  'Rider earnings aggregation, incentive milestones, wallet payouts, and bank/UPI withdrawals',
  'Rider profile updates, vehicle details, and KYC document re-verification',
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
  fetchActiveRoutePasses(): Promise<ActivePass[]>;
  purchaseRoutePass(payload: {
    planId: string;
    tier: PassTier;
    vehicleId: VehicleId;
    paymentMethodId: string;
    pickupAddress?: string;
    dropAddress?: string;
    scheduledTimeLabel?: string;
  }): Promise<ActivePass>;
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

export interface RideOtpQuery {
  rideId: string;
  bookingType?: BookingType;
  passId?: string;
  scheduledDateIso?: string;
  scheduledTimeLabel?: string;
  journeySlot?: JourneySlot;
}

export interface RideOtpDetails {
  rideId: string;
  otpCode: string | null;
  status: RideOtpStatus;
  bookingType?: BookingType;
  passId?: string;
  scheduledDateIso?: string;
  scheduledTimeLabel?: string;
  journeySlot?: JourneySlot;
  assignedRiderId?: string;
  assignedRiderName?: string;
  expiresAtIso?: string;
  verifiedAtIso?: string;
  attemptsRemaining?: number;
  maxAttempts?: number;
  unavailableReason?: string;
}

export interface VerifyRideOtpResult {
  verified: boolean;
  status:
    | 'verified'
    | 'incorrect'
    | 'expired'
    | 'locked'
    | 'cancelled'
    | 'unauthorized'
    | 'backend_not_configured'
    | 'error';
  message: string;
  attemptsRemaining?: number;
  verifiedAtIso?: string;
  rideStatus?: 'in_progress';
}

export interface RideOtpBackendContract {
  fetchCustomerRideOtp(input: string | RideOtpQuery): Promise<RideOtpDetails>;
  fetchRoutePassDailyRides(
    passId: string,
    scheduledDateIso?: string
  ): Promise<RoutePassDailyRide[]>;
  verifyRiderRideOtp(payload: {
    rideId: string;
    otp: string;
    riderId?: string;
    bookingType?: BookingType;
    passId?: string;
    scheduledDateIso?: string;
    journeySlot?: JourneySlot;
  }): Promise<VerifyRideOtpResult>;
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

export const rideOtpService: RideOtpBackendContract = {
  async fetchCustomerRideOtp(input): Promise<RideOtpDetails> {
    const query: RideOtpQuery =
      typeof input === 'string' ? { rideId: input } : input;

    if (!backendConfig.isConfigured) {
      return {
        rideId: query.rideId,
        otpCode: null,
        status: 'unavailable',
        bookingType: query.bookingType,
        passId: query.passId,
        scheduledDateIso: query.scheduledDateIso,
        scheduledTimeLabel: query.scheduledTimeLabel,
        journeySlot: query.journeySlot,
        unavailableReason:
          query.bookingType === 'route_pass'
            ? `Daily Route Pass OTP (${query.scheduledDateIso ?? 'scheduled ride'}${query.scheduledTimeLabel ? ` • ${query.scheduledTimeLabel}` : ''}) requires backend generation (EXPO_PUBLIC_API_BASE_URL is not configured).`
            : 'Ride OTP service is not connected (EXPO_PUBLIC_API_BASE_URL is not configured). Backend OTP generation is required.',
      };
    }

    const params = new URLSearchParams();
    if (query.bookingType) params.set('bookingType', query.bookingType);
    if (query.passId) params.set('passId', query.passId);
    if (query.scheduledDateIso) params.set('scheduledDateIso', query.scheduledDateIso);
    if (query.scheduledTimeLabel) {
      params.set('scheduledTimeLabel', query.scheduledTimeLabel);
    }
    if (query.journeySlot) params.set('journeySlot', query.journeySlot);
    const qs = params.toString();

    try {
      const response = await fetch(
        buildApiUrl(
          `/rides/${encodeURIComponent(query.rideId)}/otp${qs ? `?${qs}` : ''}`
        ),
        {
          method: 'GET',
          headers: { Accept: 'application/json' },
        }
      );

      const data = (await response.json().catch(() => ({}))) as Partial<RideOtpDetails> & {
        message?: string;
      };

      if (!response.ok) {
        return {
          rideId: query.rideId,
          otpCode: null,
          status: response.status === 410 ? 'expired' : 'unavailable',
          bookingType: query.bookingType,
          passId: query.passId,
          scheduledDateIso: query.scheduledDateIso,
          scheduledTimeLabel: query.scheduledTimeLabel,
          journeySlot: query.journeySlot,
          unavailableReason:
            data.unavailableReason ||
            data.message ||
            `Unable to load ride OTP (HTTP ${response.status}).`,
        };
      }

      return {
        rideId: data.rideId ?? query.rideId,
        otpCode: data.otpCode ?? null,
        status: data.status ?? (data.otpCode ? 'active' : 'unavailable'),
        bookingType: data.bookingType ?? query.bookingType,
        passId: data.passId ?? query.passId,
        scheduledDateIso: data.scheduledDateIso ?? query.scheduledDateIso,
        scheduledTimeLabel: data.scheduledTimeLabel ?? query.scheduledTimeLabel,
        journeySlot: data.journeySlot ?? query.journeySlot,
        assignedRiderId: data.assignedRiderId,
        assignedRiderName: data.assignedRiderName,
        expiresAtIso: data.expiresAtIso,
        verifiedAtIso: data.verifiedAtIso,
        attemptsRemaining: data.attemptsRemaining,
        maxAttempts: data.maxAttempts,
        unavailableReason: data.unavailableReason,
      };
    } catch {
      return {
        rideId: query.rideId,
        otpCode: null,
        status: 'unavailable',
        bookingType: query.bookingType,
        passId: query.passId,
        scheduledDateIso: query.scheduledDateIso,
        scheduledTimeLabel: query.scheduledTimeLabel,
        journeySlot: query.journeySlot,
        unavailableReason: 'Unable to reach the ride OTP service right now.',
      };
    }
  },

  async fetchRoutePassDailyRides(
    passId: string,
    scheduledDateIso?: string
  ): Promise<RoutePassDailyRide[]> {
    if (!backendConfig.isConfigured) {
      return [];
    }
    const qs = scheduledDateIso
      ? `?date=${encodeURIComponent(scheduledDateIso)}`
      : '';
    return requestJson<RoutePassDailyRide[]>(
      `/passes/route/${encodeURIComponent(passId)}/daily-rides${qs}`,
      { method: 'GET' }
    );
  },

  async verifyRiderRideOtp({
    rideId,
    otp,
    riderId,
    bookingType,
    passId,
    scheduledDateIso,
    journeySlot,
  }): Promise<VerifyRideOtpResult> {
    if (!/^\d{4}$/.test(otp.trim())) {
      return {
        verified: false,
        status: 'incorrect',
        message: 'Enter a valid 4-digit OTP shared by the customer.',
      };
    }

    if (!backendConfig.isConfigured) {
      return {
        verified: false,
        status: 'backend_not_configured',
        message:
          'Ride OTP verification failed: backend service is not configured (EXPO_PUBLIC_API_BASE_URL missing). Server validation is required before starting a ride.',
      };
    }

    try {
      const response = await fetch(
        buildApiUrl(`/rides/${encodeURIComponent(rideId)}/verify-otp`),
        {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            otp: otp.trim(),
            riderId,
            bookingType,
            passId,
            scheduledDateIso,
            journeySlot,
          }),
        }
      );

      const data = (await response.json().catch(() => ({}))) as Partial<VerifyRideOtpResult>;

      if (response.ok && data.verified) {
        return {
          verified: true,
          status: 'verified',
          message: data.message ?? 'OTP verified. Ride started.',
          verifiedAtIso: data.verifiedAtIso,
          rideStatus: 'in_progress',
        };
      }

      if (response.status === 410) {
        return {
          verified: false,
          status: 'expired',
          message: data.message ?? 'This ride OTP has expired and cannot start the ride.',
        };
      }

      if (response.status === 429) {
        return {
          verified: false,
          status: 'locked',
          attemptsRemaining: 0,
          message:
            data.message ??
            'Maximum OTP attempts exceeded. Request dispatcher assistance.',
        };
      }

      if (response.status === 403) {
        return {
          verified: false,
          status: 'unauthorized',
          message:
            data.message ??
            'You are no longer the assigned rider for this booking.',
        };
      }

      if (response.status === 409) {
        return {
          verified: false,
          status: 'cancelled',
          message:
            data.message ??
            'This ride was cancelled or already started.',
        };
      }

      return {
        verified: false,
        status: data.status ?? 'incorrect',
        attemptsRemaining: data.attemptsRemaining,
        message:
          data.message ??
          (typeof data.attemptsRemaining === 'number'
            ? `Incorrect OTP. ${data.attemptsRemaining} attempt(s) remaining.`
            : 'Incorrect OTP. Please ask the customer to verify the code.'),
      };
    } catch {
      return {
        verified: false,
        status: 'error',
        message: 'Network error while validating OTP with the server.',
      };
    }
  },
};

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

export const routePassService: Pick<
  PassBackendContract,
  'fetchActiveRoutePasses' | 'purchaseRoutePass'
> = {
  async fetchActiveRoutePasses() {
    if (!backendConfig.isConfigured) {
      return [];
    }
    return requestJson<ActivePass[]>('/passes/route/active', { method: 'GET' });
  },

  async purchaseRoutePass(payload) {
    return requestJson<ActivePass>('/passes/route/purchase', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};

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
