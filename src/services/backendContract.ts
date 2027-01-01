import {
  API_HOST,
  CUSTOMER_API_BASE_URL,
  DRIVER_API_BASE_URL,
  IS_DRIVER_API_CONFIGURED,
} from '@/config/api';
import { authApi, normalizeDigitsPhone } from '@/services/authApi';
import { appendFormDataFile } from '@/services/multipartUpload';
import {
  confirmFirebasePhoneOtp,
  hasPendingFirebasePhoneConfirmation,
  isFirebasePhoneAuthWebAvailable,
  sendFirebasePhoneOtp,
} from '@/services/firebasePhoneAuth';
import type {
  ActivePass,
  AppNotification,
  BackendRideStatus,
  BookingType,
  CustomerUser,
  DistancePassRecord,
  JourneySlot,
  NotificationPrefs,
  PassPlan,
  PassTier,
  PaymentMethodItem,
  RideOtpStatus,
  RidePassCoverage,
  RoutePassDailyRide,
  SelectedLocationData,
  TripRecord,
  TripStatus,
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
    pickupLat?: number;
    pickupLng?: number;
    dropLat?: number;
    dropLng?: number;
    pickupLocation?: SelectedLocationData;
    dropLocation?: SelectedLocationData;
    vehicleId: VehicleId;
    paymentMethodId: string;
    gatewayPaymentId?: string;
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

let backendAuthToken: string | null = null;

export function setBackendAuthToken(token: string | null): void {
  backendAuthToken = token && token.trim() ? token.trim() : null;
}

export const backendConfig = {
  apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL || DRIVER_API_BASE_URL,
  isConfigured: Boolean(
    process.env.EXPO_PUBLIC_API_BASE_URL || IS_DRIVER_API_CONFIGURED
  ),
};

export const customerBackendConfig = {
  apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL || CUSTOMER_API_BASE_URL,
  isConfigured: Boolean(
    process.env.EXPO_PUBLIC_API_BASE_URL || CUSTOMER_API_BASE_URL
  ),
};

function buildApiUrl(path: string): string {
  const base = backendConfig.apiBaseUrl.replace(/\/+$/, '');
  return `${base}${path}`;
}

function buildCustomerApiUrl(path: string): string {
  const base = customerBackendConfig.apiBaseUrl.replace(/\/+$/, '');
  return `${base}${path}`;
}

export const rideOtpService: RideOtpBackendContract = {
  async fetchCustomerRideOtp(input): Promise<RideOtpDetails> {
    const query: RideOtpQuery =
      typeof input === 'string' ? { rideId: input } : input;

    if (!customerBackendConfig.isConfigured) {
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
            ? `Daily Route Pass OTP (${query.scheduledDateIso ?? 'scheduled ride'}${query.scheduledTimeLabel ? ` • ${query.scheduledTimeLabel}` : ''}) requires backend generation.`
            : 'Ride OTP service is not connected. Backend OTP generation is required.',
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
        buildCustomerApiUrl(
          `/rides/${encodeURIComponent(query.rideId)}/otp${qs ? `?${qs}` : ''}`
        ),
        {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            ...(backendAuthToken
              ? { Authorization: `Bearer ${backendAuthToken}` }
              : {}),
          },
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
    if (!customerBackendConfig.isConfigured) {
      return [];
    }
    const qs = scheduledDateIso
      ? `?date=${encodeURIComponent(scheduledDateIso)}`
      : '';
    return requestCustomerJson<RoutePassDailyRide[]>(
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
          'Ride OTP verification failed: driver backend service is not configured. Server validation is required before starting a ride.',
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
            ...(backendAuthToken
              ? { Authorization: `Bearer ${backendAuthToken}` }
              : {}),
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

      const data = (await response.json().catch(() => ({}))) as Partial<VerifyRideOtpResult> & {
        error?: {
          message?: string;
          details?: { attemptsRemaining?: number };
        };
      };
      const serverMessage = data.error?.message || data.message;
      const attemptsRemaining =
        data.attemptsRemaining ?? data.error?.details?.attemptsRemaining;

      if (response.ok && data.verified) {
        return {
          verified: true,
          status: 'verified',
          message: serverMessage ?? 'OTP verified. Ride started.',
          verifiedAtIso: data.verifiedAtIso,
          rideStatus: 'in_progress',
        };
      }

      if (response.status === 410) {
        return {
          verified: false,
          status: 'expired',
          message: serverMessage ?? 'This ride OTP has expired and cannot start the ride.',
        };
      }

      if (response.status === 429) {
        return {
          verified: false,
          status: 'locked',
          attemptsRemaining: 0,
          message:
            serverMessage ??
            'Maximum OTP attempts exceeded. Request dispatcher assistance.',
        };
      }

      if (response.status === 403) {
        return {
          verified: false,
          status: 'unauthorized',
          message:
            serverMessage ??
            'You are no longer the assigned rider for this booking.',
        };
      }

      if (response.status === 409) {
        return {
          verified: false,
          status: 'cancelled',
          message:
            serverMessage ??
            'This ride was cancelled or already started.',
        };
      }

      return {
        verified: false,
        status: data.status ?? 'incorrect',
        attemptsRemaining,
        message:
          serverMessage ??
          (typeof attemptsRemaining === 'number'
            ? `Incorrect OTP. ${attemptsRemaining} attempt(s) remaining.`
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

async function performBackendJsonRequest<T>(
  configured: boolean,
  apiLabel: string,
  url: string,
  fallbackLabel: string,
  init?: RequestInit
): Promise<T> {
  if (!configured) {
    throw new BackendNotConfiguredError(apiLabel);
  }
  const isFormData =
    typeof FormData !== 'undefined' && init?.body instanceof FormData;
  const response = await fetch(url, {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(backendAuthToken ? { Authorization: `Bearer ${backendAuthToken}` } : {}),
      ...(init?.headers ?? {}),
    },
  });
  if (!response.ok) {
    const errPayload = (await response.json().catch(() => ({}))) as {
      message?: string;
      error?: { message?: string };
    };
    throw new Error(
      errPayload.error?.message ||
        errPayload.message ||
        `${fallbackLabel} (${response.status})`
    );
  }
  return (await response.json()) as T;
}

async function requestCustomerJson<T>(path: string, init?: RequestInit): Promise<T> {
  return performBackendJsonRequest<T>(
    customerBackendConfig.isConfigured,
    'Customer Pass & Ride Ledger API',
    buildCustomerApiUrl(path),
    'Customer API error',
    init
  );
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  return performBackendJsonRequest<T>(
    backendConfig.isConfigured,
    'Rider Captain Backend API',
    buildApiUrl(path),
    'Driver API error',
    init
  );
}

export const routePassService: Pick<
  PassBackendContract,
  'fetchActiveRoutePasses' | 'purchaseRoutePass'
> = {
  async fetchActiveRoutePasses() {
    if (!customerBackendConfig.isConfigured) {
      return [];
    }
    return requestCustomerJson<ActivePass[]>('/passes/route/active', { method: 'GET' });
  },

  async purchaseRoutePass(payload) {
    return requestCustomerJson<ActivePass>('/passes/route/purchase', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};

function normalizeBackendStatus(status: unknown): BackendRideStatus {
  const s = String(status ?? 'requested').toLowerCase();
  if (
    s === 'searching' ||
    s === 'accepted' ||
    s === 'arrived' ||
    s === 'in_progress' ||
    s === 'completed' ||
    s === 'cancelled'
  ) {
    return s;
  }
  return 'requested';
}

function mapBackendStatusToTripStatus(status: BackendRideStatus): TripStatus {
  if (status === 'completed') return 'completed';
  if (status === 'cancelled') return 'cancelled';
  if (status === 'requested' || status === 'searching') return 'pending';
  return 'upcoming';
}

export function mapBackendRideToTripRecord(
  raw: Record<string, any>,
  options?: {
    fallback?: Partial<TripRecord>;
    otpCode?: string | null;
    pickupLocation?: SelectedLocationData;
    dropLocation?: SelectedLocationData;
    paymentLabel?: string;
  }
): TripRecord {
  const fallback = options?.fallback;
  const backendStatus = normalizeBackendStatus(raw.status ?? fallback?.backendStatus);
  const status = mapBackendStatusToTripStatus(backendStatus);
  const vehicleId = (raw.vehicleCategory ??
    raw.vehicleId ??
    fallback?.vehicleId ??
    'bike') as VehicleId;
  const vehicleName = String(
    raw.vehicleLabel ?? raw.vehicleName ?? fallback?.vehicleName ?? mapVehicleLabel(vehicleId)
  );
  const bookingType = (raw.bookingType ??
    fallback?.bookingType ??
    'standard') as BookingType;

  const rawDriver = (raw.driver ?? {}) as Record<string, any>;
  const pickupLat =
    typeof raw.pickupLat === 'number' ? raw.pickupLat : options?.pickupLocation?.latitude;
  const pickupLng =
    typeof raw.pickupLng === 'number' ? raw.pickupLng : options?.pickupLocation?.longitude;
  const dropLat =
    typeof raw.dropLat === 'number' ? raw.dropLat : options?.dropLocation?.latitude;
  const dropLng =
    typeof raw.dropLng === 'number' ? raw.dropLng : options?.dropLocation?.longitude;

  const resolvedPickupLocation =
    options?.pickupLocation ??
    fallback?.pickupLocation ??
    (typeof pickupLat === 'number' && typeof pickupLng === 'number'
      ? {
          locationName: String(raw.pickupAddress ?? fallback?.pickupAddress ?? 'Pickup').split(',')[0],
          address: String(raw.pickupAddress ?? fallback?.pickupAddress ?? ''),
          latitude: pickupLat,
          longitude: pickupLng,
          locationType: 'pickup' as const,
        }
      : undefined);

  const resolvedDropLocation =
    options?.dropLocation ??
    fallback?.dropLocation ??
    (typeof dropLat === 'number' && typeof dropLng === 'number'
      ? {
          locationName: String(raw.dropAddress ?? fallback?.dropAddress ?? 'Drop').split(',')[0],
          address: String(raw.dropAddress ?? fallback?.dropAddress ?? ''),
          latitude: dropLat,
          longitude: dropLng,
          locationType: 'drop' as const,
        }
      : undefined);

  const driverLat =
    typeof rawDriver.currentLat === 'number'
      ? rawDriver.currentLat
      : fallback?.driverLocation?.latitude;
  const driverLng =
    typeof rawDriver.currentLng === 'number'
      ? rawDriver.currentLng
      : fallback?.driverLocation?.longitude;

  const resolvedOtp =
    backendStatus === 'in_progress' ||
    backendStatus === 'completed' ||
    backendStatus === 'cancelled'
      ? undefined
      : options?.otpCode ?? raw.otpCode ?? fallback?.pinCode;

  const otpStatus: RideOtpStatus | undefined =
    backendStatus === 'cancelled'
      ? 'cancelled'
      : backendStatus === 'in_progress' || backendStatus === 'completed'
        ? 'verified'
        : resolvedOtp
          ? 'active'
          : fallback?.otpStatus;

  const driverRatingRaw =
    raw.captainRating ?? rawDriver.ratingAvg ?? fallback?.driverRating;
  const driverRatingNum =
    driverRatingRaw !== undefined && driverRatingRaw !== null
      ? Number(driverRatingRaw)
      : undefined;

  return {
    ...(fallback ?? {}),
    id: String(raw.id ?? fallback?.id ?? ''),
    dateLabel:
      fallback?.dateLabel ??
      (raw.createdAt
        ? new Date(String(raw.createdAt)).toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
          })
        : 'Today'),
    pickupAddress: String(raw.pickupAddress ?? fallback?.pickupAddress ?? ''),
    dropAddress: String(raw.dropAddress ?? fallback?.dropAddress ?? ''),
    pickupLocation: resolvedPickupLocation,
    dropLocation: resolvedDropLocation,
    vehicleName,
    vehicleId,
    fareInr: Number(
      raw.finalFareInr ?? raw.estimatedFareInr ?? raw.quotedFareInr ?? raw.fareInr ?? fallback?.fareInr ?? 0
    ),
    status,
    backendStatus,
    bookingType,
    passId: raw.passId ?? fallback?.passId ?? undefined,
    scheduledDateIso: raw.scheduledDateIso ?? fallback?.scheduledDateIso ?? undefined,
    scheduledTimeLabel: raw.scheduledTimeLabel ?? fallback?.scheduledTimeLabel ?? undefined,
    journeySlot: raw.journeySlot ?? fallback?.journeySlot ?? undefined,
    driverName: raw.captainName ?? raw.driverName ?? fallback?.driverName ?? undefined,
    driverRating:
      driverRatingNum !== undefined && Number.isFinite(driverRatingNum)
        ? driverRatingNum
        : undefined,
    driverTotalTrips:
      rawDriver.totalTrips !== undefined && rawDriver.totalTrips !== null
        ? Number(rawDriver.totalTrips)
        : fallback?.driverTotalTrips,
    vehicleModel:
      raw.vehicleModelLabel ?? raw.vehicleModel ?? fallback?.vehicleModel ?? undefined,
    assignedRiderId:
      raw.driverId ?? raw.assignedRiderId ?? fallback?.assignedRiderId ?? undefined,
    vehiclePlate:
      raw.vehiclePlateNumber ?? raw.vehiclePlate ?? fallback?.vehiclePlate ?? undefined,
    driverLocation:
      typeof driverLat === 'number' && typeof driverLng === 'number'
        ? {
            latitude: driverLat,
            longitude: driverLng,
            recordedAtIso: rawDriver.lastLocationAt
              ? String(rawDriver.lastLocationAt)
              : fallback?.driverLocation?.recordedAtIso,
          }
        : undefined,
    pinCode: resolvedOtp,
    otpStatus,
    distanceKm:
      raw.actualDistanceKm !== undefined && raw.actualDistanceKm !== null
        ? Number(raw.actualDistanceKm)
        : raw.estimatedDistanceKm !== undefined && raw.estimatedDistanceKm !== null
          ? Number(raw.estimatedDistanceKm)
          : raw.routeDistanceKm !== undefined && raw.routeDistanceKm !== null
            ? Number(raw.routeDistanceKm)
            : fallback?.distanceKm,
    paymentLabel:
      options?.paymentLabel ??
      fallback?.paymentLabel ??
      (raw.paymentMethodType ? mapPaymentModeLabel(raw.paymentMethodType) : undefined),
    coveredByDistancePass:
      fallback?.coveredByDistancePass ??
      (raw.passCoverageStatus
        ? raw.passCoverageStatus === 'covered_by_pass' ||
          raw.passCoverageStatus === 'covered_by_distance_pass' ||
          raw.passCoverageStatus === 'partially_covered'
        : bookingType === 'distance_pass'),
    passCoverage: fallback?.passCoverage,
  };
}

export const customerRideService = {
  async fetchTrips(): Promise<TripRecord[]> {
    const raw = await requestCustomerJson<{ trips?: Record<string, any>[] } | Record<string, any>[]>(
      '/rides',
      { method: 'GET' }
    );
    const items = Array.isArray(raw) ? raw : raw.trips ?? [];
    return items.map((item) => mapBackendRideToTripRecord(item));
  },
  async fetchTripById(
    rideId: string,
    fallback?: Partial<TripRecord>
  ): Promise<TripRecord> {
    const raw = await requestCustomerJson<Record<string, any>>(
      `/rides/${encodeURIComponent(rideId)}`,
      { method: 'GET' }
    );
    return mapBackendRideToTripRecord((raw.ride ?? raw) as Record<string, any>, {
      fallback,
    });
  },
  async rateTrip(rideId: string, rating: number, feedback?: string): Promise<void> {
    await requestCustomerJson(`/rides/${encodeURIComponent(rideId)}/rate`, {
      method: 'POST',
      body: JSON.stringify({
        rating,
        ...(feedback?.trim() ? { feedback: feedback.trim() } : {}),
      }),
    });
  },
};

function mapWalletCategory(raw: unknown): WalletTransaction['category'] {
  const c = String(raw ?? '').toLowerCase();
  if (c === 'topup') return 'topup';
  if (c === 'pass' || c.includes('pass')) return 'pass';
  if (c === 'refund') return 'refund';
  return 'ride';
}

function mapWalletTransaction(raw: Record<string, any>): WalletTransaction {
  const created = raw.createdAtIso ?? raw.createdAt;
  const timestampLabel = created
    ? new Date(String(created)).toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      })
    : 'Recently';
  return {
    id: String(raw.id),
    title: String(raw.title ?? 'Wallet Transaction'),
    timestampLabel,
    amountInr: Number(raw.amountInr ?? 0),
    direction: String(raw.txType ?? '').toLowerCase() === 'credit' ? 'credit' : 'debit',
    category: mapWalletCategory(raw.category),
  };
}

function mapPaymentMethodItem(raw: Record<string, any>): PaymentMethodItem {
  const rawType = String(raw.methodType ?? raw.type ?? 'upi').toLowerCase();
  const type: PaymentMethodItem['type'] =
    rawType === 'cash' ||
    rawType === 'wallet' ||
    rawType === 'card' ||
    rawType === 'pass'
      ? rawType
      : 'upi';
  return {
    id: String(raw.id),
    type,
    label: String(raw.label ?? type.toUpperCase()),
    subtitle: String(raw.subtitle ?? ''),
    isDefault: Boolean(raw.isDefault),
  };
}

export const customerWalletService = {
  async fetchWalletSummary(): Promise<{
    balanceInr: number;
    transactions: WalletTransaction[];
    paymentMethods: PaymentMethodItem[];
  }> {
    const res = await requestCustomerJson<{
      wallet?: { balanceInr?: number | string };
      transactions?: Record<string, any>[];
      paymentMethods?: Record<string, any>[];
    }>('/wallet', { method: 'GET' });
    return {
      balanceInr: Number(res.wallet?.balanceInr ?? 0),
      transactions: (res.transactions ?? []).map(mapWalletTransaction),
      paymentMethods: (res.paymentMethods ?? []).map(mapPaymentMethodItem),
    };
  },
  async topUpWallet(payload: {
    amountInr: number;
    paymentMethodId?: string;
    paymentMethod?: string;
    idempotencyKey?: string;
  }): Promise<{ balanceInr: number; transaction?: WalletTransaction }> {
    const res = await requestCustomerJson<{
      balanceInr?: number;
      wallet?: { balanceInr?: number };
      transaction?: Record<string, any>;
    }>('/wallet/topup', {
      method: 'POST',
      body: JSON.stringify({
        amountInr: payload.amountInr,
        ...(payload.paymentMethodId ? { paymentMethodId: payload.paymentMethodId } : {}),
        ...(payload.paymentMethod ? { paymentMethod: payload.paymentMethod } : {}),
        idempotencyKey:
          payload.idempotencyKey ??
          `topup-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      }),
    });
    return {
      balanceInr: Number(res.balanceInr ?? res.wallet?.balanceInr ?? 0),
      transaction: res.transaction ? mapWalletTransaction(res.transaction) : undefined,
    };
  },
  async addPaymentMethod(payload: {
    methodType: 'cash' | 'upi' | 'card' | 'wallet';
    label: string;
    subtitle?: string;
    isDefault?: boolean;
  }): Promise<PaymentMethodItem> {
    const res = await requestCustomerJson<Record<string, any>>(
      '/wallet/payment-methods',
      {
        method: 'POST',
        body: JSON.stringify({
          methodType: payload.methodType,
          label: payload.label,
          subtitle: payload.subtitle ?? '',
          isDefault: Boolean(payload.isDefault),
        }),
      }
    );
    return mapPaymentMethodItem(res);
  },
};

export const customerProfileService = {
  async fetchProfile(): Promise<{
    user: CustomerUser;
    selectedLanguageCode: string;
    notificationPrefs?: Partial<NotificationPrefs> & {
      walletAlerts?: boolean;
    };
  }> {
    const res = await requestCustomerJson<Record<string, any>>('/users/me', {
      method: 'GET',
    });
    const settings = (res.settings ?? {}) as Record<string, any>;
    return {
      user: {
        id: String(res.id ?? ''),
        fullName: String(res.fullName ?? ''),
        email: String(res.email ?? ''),
        phone: String(res.phone ?? ''),
        avatarUri: res.avatarUrl ? String(res.avatarUrl) : undefined,
        emergencyContactPhone: res.emergencyContactPhone
          ? String(res.emergencyContactPhone)
          : undefined,
      },
      selectedLanguageCode: String(
        settings.selectedLanguageCode ?? settings.appLanguageCode ?? 'en'
      ),
      notificationPrefs: settings.notificationPrefs as
        | (Partial<NotificationPrefs> & { walletAlerts?: boolean })
        | undefined,
    };
  },
  async updateProfile(payload: {
    fullName?: string;
    email?: string;
    phone?: string;
    emergencyContactPhone?: string;
  }): Promise<CustomerUser> {
    const res = await requestCustomerJson<Record<string, any>>('/users/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return {
      id: String(res.id ?? ''),
      fullName: String(res.fullName ?? ''),
      email: String(res.email ?? ''),
      phone: String(res.phone ?? ''),
      avatarUri: res.avatarUrl ? String(res.avatarUrl) : undefined,
      emergencyContactPhone: res.emergencyContactPhone
        ? String(res.emergencyContactPhone)
        : undefined,
    };
  },
  async uploadProfilePhoto(payload: {
    fileUri: string;
    fileName: string;
    mimeType?: string | null;
    webFile?: Blob | null;
  }): Promise<{ avatarUri: string }> {
    const form = new FormData();
    await appendFormDataFile(form, 'photo', {
      uri: payload.fileUri,
      name: payload.fileName,
      mimeType: payload.mimeType,
      webFile: payload.webFile,
    });
    const res = await requestCustomerJson<Record<string, any>>('/users/me/photo', {
      method: 'POST',
      body: form,
    });
    return {
      avatarUri: String(res.avatarUrl ?? ''),
    };
  },
  async updateSettings(payload: {
    selectedLanguageCode?: string;
    notificationPrefs?: Partial<NotificationPrefs> & {
      walletAlerts?: boolean;
    };
  }): Promise<void> {
    await requestCustomerJson('/users/me/settings', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
};

function mapNotificationCategory(kindRaw: string): AppNotification['category'] {
  const k = kindRaw.toLowerCase();
  if (k === 'sos' || k === 'safety' || k === 'account_status' || k === 'document_expiry') {
    return 'safety';
  }
  if (k === 'payment' || k === 'wallet' || k === 'earnings') {
    return 'payment';
  }
  if (k === 'promo') {
    return 'promo';
  }
  if (k === 'pass') {
    return 'pass';
  }
  return 'ride';
}

function formatNotificationGroupLabel(createdAtIso?: string): AppNotification['groupLabel'] {
  if (!createdAtIso) return 'TODAY';
  const parsed = new Date(createdAtIso);
  if (Number.isNaN(parsed.getTime())) return 'TODAY';
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const yesterdayStart = todayStart - 24 * 60 * 60 * 1000;
  const ts = parsed.getTime();
  if (ts >= todayStart) return 'TODAY';
  if (ts >= yesterdayStart) return 'YESTERDAY';
  return 'EARLIER';
}

export function mapBackendNotificationToAppNotification(
  raw: Record<string, any>
): AppNotification {
  const createdAtIso =
    typeof raw.createdAt === 'string'
      ? raw.createdAt
      : typeof raw.createdAtIso === 'string'
        ? raw.createdAtIso
        : undefined;
  return {
    id: String(raw.id ?? `NTF-${Date.now()}`),
    title: String(raw.title ?? 'Notification'),
    body: String(raw.body ?? raw.detail ?? ''),
    timestampLabel: createdAtIso
      ? new Date(createdAtIso).toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
        })
      : 'Just now',
    read: Boolean(raw.isRead ?? raw.read ?? false),
    category: mapNotificationCategory(String(raw.kind ?? 'ride')),
    groupLabel: formatNotificationGroupLabel(createdAtIso),
  };
}

export interface PushTokenRegistrationPayload {
  expoPushToken: string;
  devicePushToken?: string | null;
  roleScope?: 'customer' | 'captain' | 'admin';
  platform: 'android' | 'ios' | 'web';
  deviceName?: string | null;
  appVersion?: string | null;
}

export const customerNotificationService = {
  async fetchNotifications(): Promise<{ items: AppNotification[]; unreadCount: number }> {
    const res = await requestCustomerJson<{
      items?: Record<string, any>[];
      unreadCount?: number;
    }>('/users/me/notifications', { method: 'GET' });
    const items = (res.items ?? []).map(mapBackendNotificationToAppNotification);
    return {
      items,
      unreadCount:
        typeof res.unreadCount === 'number'
          ? res.unreadCount
          : items.filter((i) => !i.read).length,
    };
  },

  async markRead(notificationId: string): Promise<void> {
    await requestCustomerJson(`/users/me/notifications/${encodeURIComponent(notificationId)}/read`, {
      method: 'PATCH',
    });
  },

  async markAllRead(): Promise<void> {
    await requestCustomerJson('/users/me/notifications/read-all', {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  async registerPushToken(payload: PushTokenRegistrationPayload): Promise<void> {
    await requestCustomerJson('/users/me/push-token', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async unregisterPushToken(expoPushToken?: string): Promise<void> {
    await requestCustomerJson('/users/me/push-token', {
      method: 'DELETE',
      body: JSON.stringify(expoPushToken ? { expoPushToken } : {}),
    });
  },

  async getPushStatus(): Promise<{ registered: boolean; activeDeviceCount: number }> {
    return requestCustomerJson('/users/me/push-status', { method: 'GET' });
  },

  async sendTestPush(): Promise<{ sent: boolean; pushResult?: { sentCount?: number; skippedReason?: string } }> {
    return requestCustomerJson('/users/me/notifications/test', {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },
};

export const driverNotificationPushService = {
  async registerPushToken(payload: Omit<PushTokenRegistrationPayload, 'roleScope'>): Promise<void> {
    await requestJson('/notifications/push-token', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async unregisterPushToken(expoPushToken?: string): Promise<void> {
    await requestJson('/notifications/push-token', {
      method: 'DELETE',
      body: JSON.stringify(expoPushToken ? { expoPushToken } : {}),
    });
  },

  async getPushStatus(): Promise<{ registered: boolean; activeDeviceCount: number }> {
    return requestJson('/notifications/push-status', { method: 'GET' });
  },

  async sendTestPush(): Promise<{ sent: boolean; pushResult?: { sentCount?: number; skippedReason?: string } }> {
    return requestJson('/notifications/test', {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },
};

export const customerSafetyService = {
  async fetchTrustedContacts(): Promise<TrustedContact[]> {
    const res = await requestCustomerJson<{ contacts?: Record<string, any>[] }>(
      '/safety/contacts',
      { method: 'GET' }
    );
    return (res.contacts ?? []).map((c) => ({
      id: String(c.id),
      name: String(c.name ?? ''),
      phone: String(c.phone ?? ''),
      relationship: c.relation
        ? String(c.relation)
        : c.relationship
          ? String(c.relationship)
          : 'Emergency',
    }));
  },
  async addTrustedContact(
    contact: Omit<TrustedContact, 'id'>
  ): Promise<TrustedContact> {
    const res = await requestCustomerJson<Record<string, any>>(
      '/safety/contacts',
      {
        method: 'POST',
        body: JSON.stringify({
          name: contact.name,
          phone: contact.phone,
          relation: contact.relationship ?? 'Emergency',
          notifyOnSos: true,
        }),
      }
    );
    return {
      id: String(res.id),
      name: String(res.name ?? contact.name),
      phone: String(res.phone ?? contact.phone),
      relationship: String(res.relation ?? contact.relationship ?? 'Emergency'),
    };
  },
  async deleteTrustedContact(contactId: string): Promise<void> {
    await requestCustomerJson(
      `/safety/contacts/${encodeURIComponent(contactId)}`,
      { method: 'DELETE' }
    );
  },
  async triggerSos(payload: {
    rideId?: string;
    latitude?: number;
    longitude?: number;
    locationLabel?: string;
  }): Promise<{ emergencyDialNumber: string; notifiedCount: number }> {
    const res = await requestCustomerJson<{
      emergencyDialNumber?: string;
      notifiedContacts?: unknown[];
    }>('/safety/sos', {
      method: 'POST',
      body: JSON.stringify({
        ...(payload.rideId ? { rideId: payload.rideId } : {}),
        ...(payload.latitude !== undefined ? { latitude: payload.latitude } : {}),
        ...(payload.longitude !== undefined ? { longitude: payload.longitude } : {}),
        locationLabel: payload.locationLabel ?? 'Live Trip Location',
      }),
    });
    return {
      emergencyDialNumber: res.emergencyDialNumber ?? '112',
      notifiedCount: Array.isArray(res.notifiedContacts)
        ? res.notifiedContacts.length
        : 0,
    };
  },
  async shareRide(rideId: string): Promise<{
    shareToken: string;
    shareUrl: string;
    fullUrl: string;
    expiresAtIso: string;
  }> {
    const res = await requestCustomerJson<{
      shareToken: string;
      shareUrl: string;
      expiresAtIso: string;
    }>('/safety/share-ride', {
      method: 'POST',
      body: JSON.stringify({ rideId }),
    });
    const hostBase = API_HOST.replace(/\/+$/, '');
    const fullUrl = res.shareUrl.startsWith('http')
      ? res.shareUrl
      : `${hostBase}${res.shareUrl.startsWith('/') ? '' : '/'}${res.shareUrl}`;
    return {
      shareToken: res.shareToken,
      shareUrl: res.shareUrl,
      fullUrl,
      expiresAtIso: res.expiresAtIso,
    };
  },
};

export const customerSupportService = {
  async createTicket(payload: {
    topic: string;
    description: string;
    rideId?: string;
  }): Promise<{
    id: string;
    ticketCode: string;
    topic: string;
    description: string;
    rideId?: string;
    createdAtIso: string;
  }> {
    const safeDesc =
      payload.description.trim().length >= 5
        ? payload.description.trim()
        : `${payload.topic}: ${payload.description.trim() || 'Issue report'}`.slice(0, 500);
    const res = await requestCustomerJson<Record<string, any>>(
      '/support/tickets',
      {
        method: 'POST',
        body: JSON.stringify({
          topic: payload.topic,
          description: safeDesc,
          ...(payload.rideId ? { rideId: payload.rideId } : {}),
        }),
      }
    );
    return {
      id: String(res.id),
      ticketCode: String(res.ticketCode ?? res.id),
      topic: String(res.topic ?? payload.topic),
      description: String(res.description ?? safeDesc),
      rideId: res.rideId ? String(res.rideId) : payload.rideId,
      createdAtIso: String(res.createdAt ?? new Date().toISOString()),
    };
  },
  async fetchChatMessages(): Promise<
    { id: string; sender: 'user' | 'bot'; text: string; createdAtIso: string }[]
  > {
    const res = await requestCustomerJson<{ messages?: Record<string, any>[] }>(
      '/support/chat',
      { method: 'GET' }
    );
    return (res.messages ?? []).map((m) => ({
      id: String(m.id),
      sender: String(m.sender).toLowerCase() === 'user' ? 'user' : 'bot',
      text: String(m.text ?? m.message ?? ''),
      createdAtIso: String(m.createdAt ?? new Date().toISOString()),
    }));
  },
  async sendChatMessage(text: string): Promise<{
    userMessage?: { id: string; text: string; createdAtIso: string };
    botReply?: { id: string; text: string; createdAtIso: string };
  }> {
    const res = await requestCustomerJson<{
      userMessage?: Record<string, any>;
      botReply?: Record<string, any>;
    }>('/support/chat', {
      method: 'POST',
      body: JSON.stringify({ message: text, text }),
    });
    return {
      userMessage: res.userMessage
        ? {
            id: String(res.userMessage.id),
            text: String(res.userMessage.text ?? res.userMessage.message ?? text),
            createdAtIso: String(
              res.userMessage.createdAt ?? new Date().toISOString()
            ),
          }
        : undefined,
      botReply: res.botReply
        ? {
            id: String(res.botReply.id),
            text: String(res.botReply.text ?? res.botReply.message ?? ''),
            createdAtIso: String(
              res.botReply.createdAt ?? new Date().toISOString()
            ),
          }
        : undefined,
    };
  },
};

export const distancePassService: DistancePassBackendContract = {
  async fetchDistancePasses() {
    if (!customerBackendConfig.isConfigured) {
      return [];
    }
    return requestCustomerJson<DistancePassRecord[]>('/passes/distance', { method: 'GET' });
  },

  async purchaseDistancePass(payload) {
    return requestCustomerJson<DistancePassRecord>('/passes/distance/purchase', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async evaluateRideCoverage(payload) {
    if (!customerBackendConfig.isConfigured) {
      return null;
    }
    return requestCustomerJson<RidePassCoverage | null>('/passes/distance/evaluate-coverage', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async bookRideWithDistancePass(payload) {
    const res = await requestCustomerJson<{
      trip?: Record<string, any>;
      ride?: Record<string, any>;
      otpCode?: string | null;
      updatedPass?: DistancePassRecord | null;
    }>('/rides/book', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const rawTrip = (res.trip ?? res.ride ?? {}) as Record<string, any>;
    return {
      trip: mapBackendRideToTripRecord(rawTrip, {
        otpCode: res.otpCode ?? null,
        pickupLocation: payload.pickupLocation,
        dropLocation: payload.dropLocation,
      }),
      updatedPass: res.updatedPass ?? null,
    };
  },

  async completeRideWithPassDeduction(payload) {
    const res = await requestCustomerJson<{
      trip?: Record<string, any>;
      ride?: Record<string, any>;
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
    const rawTrip = (res.trip ?? res.ride ?? { id: payload.rideId, status: 'completed' }) as Record<
      string,
      any
    >;
    return {
      trip: mapBackendRideToTripRecord(rawTrip),
      updatedPass: res.updatedPass ?? null,
      deductedDistanceKm: Number(res.deductedDistanceKm ?? 0),
      duplicatePrevented: res.duplicatePrevented,
    };
  },

  async cancelRideWithoutDeduction(payload) {
    return requestCustomerJson<{
      tripId: string;
      status: 'cancelled';
      deductedDistanceKm: 0;
    }>(`/rides/${encodeURIComponent(payload.rideId)}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason: payload.reason }),
    });
  },
};

export interface RiderSummaryDto {
  isOnline: boolean;
  currentZone: string;
  todayEarningsInr: number | null;
  completedCount: number | null;
  acceptedCount: number | null;
  totalDistanceKm: number | null;
  riderRating: number | null;
  passesAcceptedToday: number | null;
  passesAcceptedMonth: number | null;
  passesAcceptedTotal: number | null;
  lowWalletBalanceInr?: number | null;
}

export interface RiderNotificationDto {
  id: string;
  rideId?: string;
  title: string;
  detail: string;
  timestampLabel: string;
  kind:
    | 'request'
    | 'acceptance'
    | 'cancelled'
    | 'schedule'
    | 'assignment'
    | 'earnings'
    | 'wallet'
    | 'kyc';
  isUnread?: boolean;
}

export interface RiderDashboardRideDto {
  id: string;
  customerName: string;
  customerRating: number | null;
  maskedPhone: string;
  pickupAddress: string;
  dropAddress: string;
  distanceKm: string;
  etaMinutes: string;
  pickupDistanceKm?: string;
  dateLabel: string;
  fareInr: number;
  bonusInr: number;
  tipInr?: number;
  paymentMode: 'Cash' | 'UPI' | 'Ultra Pass' | 'Distance Pass' | 'Wallet';
  bookingType: BookingType;
  isPassRide: boolean;
  passTypeLabel?: 'Route Pass' | 'Distance Pass' | 'Ultra Pass';
  passId?: string;
  passTier?: PassTier;
  passActivatedAtIso?: string;
  passValidUntilIso?: string;
  passRidesRemaining?: number;
  passRemainingKm?: number;
  passTotalKm?: number;
  passTitle?: string;
  scheduledAtIso?: string;
  scheduledAtLabel?: string;
  journeySlot?: JourneySlot;
  requestExpiresAtIso?: string;
  otpExpiresAtIso?: string;
  otpStatusMessage?: string;
  arrivedAtPickup?: boolean;
  assignedRiderId?: string;
  assignedRiderName?: string;
  assignmentStatus?:
    | 'assigned'
    | 'reassignment_requested'
    | 'reassignment_in_progress'
    | 'reassigned'
    | 'cancelled';
  scheduleChanges?: {
    previousScheduleLabel: string;
    updatedScheduleLabel: string;
    changedAtLabel: string;
  }[];
  assignmentHistory?: {
    status:
      | 'assigned'
      | 'reassignment_requested'
      | 'reassignment_in_progress'
      | 'reassigned'
      | 'cancelled';
    timestampLabel: string;
    riderName?: string;
    note?: string;
  }[];
  vehicleId: VehicleId;
  vehicleLabel: string;
  status:
    | 'requested'
    | 'active'
    | 'in_progress'
    | 'upcoming'
    | 'completed'
    | 'cancelled';
  notes?: string;
}

export interface RiderColleagueDto {
  id: string;
  name: string;
  rating: number | null;
  vehicle: string;
  distanceKm: number | null;
  status: string;
}

export interface RiderDashboardSnapshotDto {
  summary: RiderSummaryDto;
  incomingRequests: RiderDashboardRideDto[];
  rides: RiderDashboardRideDto[];
  notifications: RiderNotificationDto[];
  eligibleColleagues: RiderColleagueDto[];
}

export interface RiderDashboardBackendContract {
  fetchDashboardSnapshot(riderId?: string): Promise<RiderDashboardSnapshotDto>;
  setAvailability(isOnline: boolean): Promise<{ isOnline: boolean }>;
  acceptRideRequest(requestId: string): Promise<RiderDashboardRideDto>;
  rejectRideRequest(requestId: string): Promise<{ requestId: string; rejected: boolean }>;
  markArrivedAtPickup(rideId: string): Promise<RiderDashboardRideDto>;
  completeAssignedRide(
    rideId: string,
    payload?: { collectionMethod?: 'qr' | 'cash' | 'pass' }
  ): Promise<RiderDashboardRideDto>;
  cancelAssignedRide(rideId: string, reason?: string): Promise<RiderDashboardRideDto>;
  requestPassReassignment(payload: {
    rideId: string;
    unavailableDate: string;
    reason: string;
    mode: 'dispatcher' | 'colleague';
    targetRiderId?: string;
    targetRiderName?: string;
    note?: string;
  }): Promise<RiderDashboardRideDto>;
  sendLocationUpdate(payload: {
    latitude: number;
    longitude: number;
    heading?: number;
    speedKmh?: number;
    rideId?: string;
  }): Promise<void>;
}

function mapPaymentModeLabel(
  mode: unknown
): RiderDashboardRideDto['paymentMode'] {
  const m = String(mode ?? 'Cash').toLowerCase();
  if (m === 'upi') return 'UPI';
  if (m === 'wallet') return 'Wallet';
  if (m === 'distance_pass' || m === 'distance pass') return 'Distance Pass';
  if (m === 'ultra_pass' || m === 'route_pass' || m === 'ultra pass') {
    return 'Ultra Pass';
  }
  return 'Cash';
}

function mapVehicleLabel(category: VehicleId): string {
  switch (category) {
    case 'bike_lite':
      return 'Bike Lite';
    case 'auto':
      return 'Auto';
    case 'car':
      return 'Cab';
    case 'maxi_cab':
      return 'Maxi Cab';
    case 'travels_van':
      return 'Travels Van';
    default:
      return 'Bike';
  }
}

function maskCustomerPhone(phone: unknown): string {
  if (typeof phone !== 'string' || !phone.trim()) return '+91 ••••• •••••';
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return '+91 ••••• •••••';
  return `+91 ••••• ${digits.slice(-4)}`;
}

function mapDriverRideStatus(
  status: unknown
): RiderDashboardRideDto['status'] {
  const s = String(status ?? 'requested').toLowerCase();
  if (s === 'accepted' || s === 'arrived' || s === 'active') return 'active';
  if (s === 'in_progress') return 'in_progress';
  if (s === 'completed') return 'completed';
  if (s === 'cancelled') return 'cancelled';
  if (s === 'upcoming') return 'upcoming';
  return 'requested';
}

function mapDriverRideToDto(raw: Record<string, any>): RiderDashboardRideDto {
  const vehicleId = (raw.vehicleId ?? raw.vehicleCategory ?? 'bike') as VehicleId;
  const bookingType = (raw.bookingType ?? 'standard') as BookingType;
  const status = mapDriverRideStatus(raw.status);
  const distanceNum = Number(
    raw.actualDistanceKm ?? raw.estimatedDistanceKm ?? raw.distanceKm ?? 0
  );
  const etaNum = Number(
    raw.estimatedDurationMins ?? raw.actualDurationMins ?? raw.etaMinutes ?? 0
  );
  const fareNum = Number(
    raw.finalFareInr ?? raw.estimatedFareInr ?? raw.fareInr ?? 0
  );
  const customer = raw.customer as Record<string, any> | undefined;
  const pass = raw.pass as Record<string, any> | undefined;

  return {
    id: String(raw.id),
    customerName: String(raw.customerName ?? customer?.fullName ?? 'Customer'),
    customerRating:
      raw.customerRating !== undefined
        ? Number(raw.customerRating)
        : customer?.ratingAvg !== undefined
          ? Number(customer.ratingAvg)
          : null,
    maskedPhone:
      typeof raw.maskedPhone === 'string'
        ? raw.maskedPhone
        : maskCustomerPhone(customer?.phone),
    pickupAddress: String(raw.pickupAddress ?? ''),
    dropAddress: String(raw.dropAddress ?? ''),
    distanceKm: Number.isFinite(distanceNum) ? distanceNum.toFixed(1) : '0.0',
    etaMinutes: Number.isFinite(etaNum) ? String(Math.round(etaNum)) : '0',
    pickupDistanceKm:
      raw.pickupDistanceKm !== undefined && raw.pickupDistanceKm !== null
        ? Number(raw.pickupDistanceKm).toFixed(1)
        : undefined,
    dateLabel:
      raw.dateLabel ??
      (status === 'in_progress'
        ? 'In Progress • Heading to drop-off'
        : status === 'active'
          ? raw.arrivedAt
            ? 'Arrived at pickup • Enter OTP'
            : 'Accepted • Head to pickup'
          : raw.scheduledDateIso || 'Now'),
    fareInr: Number.isFinite(fareNum) ? fareNum : 0,
    bonusInr: Number(raw.bonusInr ?? 0),
    tipInr: raw.tipInr !== undefined ? Number(raw.tipInr) : undefined,
    paymentMode: mapPaymentModeLabel(raw.paymentMode ?? raw.paymentMethodType),
    bookingType,
    isPassRide: Boolean(raw.isPassRide ?? bookingType !== 'standard'),
    passTypeLabel:
      raw.passTypeLabel ??
      (bookingType === 'distance_pass'
        ? 'Distance Pass'
        : bookingType === 'route_pass'
          ? 'Route Pass'
          : undefined),
    passId: raw.passId ?? pass?.id ?? undefined,
    passTitle: raw.passTitle ?? pass?.title ?? undefined,
    scheduledAtIso: raw.scheduledAtIso ?? raw.scheduledDateIso ?? undefined,
    journeySlot: raw.journeySlot ?? undefined,
    requestExpiresAtIso: raw.requestExpiresAtIso ?? raw.requestExpiresAt ?? undefined,
    arrivedAtPickup: Boolean(
      raw.arrivedAtPickup ?? (String(raw.status) === 'arrived' || raw.arrivedAt)
    ),
    assignedRiderId:
      raw.assignedRiderId ?? raw.assignedDriverId ?? raw.driverId ?? undefined,
    assignedRiderName: raw.assignedRiderName ?? raw.captainName ?? undefined,
    vehicleId,
    vehicleLabel: String(raw.vehicleLabel ?? mapVehicleLabel(vehicleId)),
    status,
    notes: raw.notes ?? undefined,
  };
}

function mapDriverNotificationToDto(
  raw: Record<string, any>
): RiderNotificationDto {
  const kindRaw = String(raw.kind ?? 'request').toLowerCase();
  const kind: RiderNotificationDto['kind'] =
    kindRaw === 'ride_accepted' || kindRaw === 'acceptance'
      ? 'acceptance'
      : kindRaw === 'cancelled' || kindRaw === 'cancellation'
        ? 'cancelled'
        : kindRaw === 'schedule'
          ? 'schedule'
          : kindRaw === 'assignment'
            ? 'assignment'
            : kindRaw === 'earnings' || kindRaw === 'earning'
              ? 'earnings'
              : kindRaw === 'wallet' || kindRaw === 'payment'
                ? 'wallet'
                : kindRaw === 'kyc' || kindRaw === 'account_status' || kindRaw === 'document_expiry'
                  ? 'kyc'
                  : 'request';
  return {
    id: String(raw.id),
    rideId: raw.rideId ?? undefined,
    title: String(raw.title ?? 'Notification'),
    detail: String(raw.detail ?? raw.body ?? ''),
    timestampLabel: raw.timestampLabel
      ? String(raw.timestampLabel)
      : raw.createdAt
        ? new Date(String(raw.createdAt)).toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
          })
        : 'Now',
    kind,
    isUnread: raw.isUnread !== undefined ? Boolean(raw.isUnread) : !raw.isRead,
  };
}

export const riderDashboardService: RiderDashboardBackendContract = {
  async fetchDashboardSnapshot() {
    const [dashboard, ridesRes, notificationsRes, colleaguesRes, openRequestsRes] =
      await Promise.all([
        requestJson<Record<string, any>>('/dashboard', { method: 'GET' }),
        requestJson<{ items?: Record<string, any>[] }>('/rides?limit=25', {
          method: 'GET',
        }).catch(() => ({ items: [] })),
        requestJson<{ items?: Record<string, any>[] }>(
          '/notifications?limit=20',
          { method: 'GET' }
        ).catch(() => ({ items: [] })),
        requestJson<{ colleagues?: RiderColleagueDto[] }>(
          '/passes/eligible-colleagues',
          { method: 'GET' }
        ).catch(() => ({ colleagues: [] })),
        requestJson<{ requests?: Record<string, any>[] }>(
          '/rides/requests',
          { method: 'GET' }
        ).catch(() => ({ requests: [] })),
      ]);

    const driver = (dashboard.driver ?? {}) as Record<string, any>;
    const dashSummary = (dashboard.summary ?? dashboard.metrics ?? {}) as Record<
      string,
      any
    >;
    const passStats = (dashboard.passStats ?? {}) as Record<string, any>;

    const ridesMap = new Map<string, RiderDashboardRideDto>();
    for (const item of ridesRes.items ?? []) {
      const dto = mapDriverRideToDto(item);
      ridesMap.set(dto.id, dto);
    }
    if (dashboard.activeRide) {
      const activeDto = mapDriverRideToDto(
        dashboard.activeRide as Record<string, any>
      );
      ridesMap.set(activeDto.id, activeDto);
    }

    const requestSource = Array.isArray(dashboard.nearbyRequests)
      ? dashboard.nearbyRequests
      : Array.isArray(dashboard.incomingRequests)
        ? dashboard.incomingRequests
        : [];
    const reqMap = new Map<string, RiderDashboardRideDto>();
    for (const r of requestSource) {
      const dto = mapDriverRideToDto(r as Record<string, any>);
      reqMap.set(dto.id, dto);
    }
    for (const r of openRequestsRes.requests ?? []) {
      const dto = mapDriverRideToDto(r);
      reqMap.set(dto.id, dto);
    }
    const incomingRequests = Array.from(reqMap.values());

    const completedCountRaw =
      dashSummary.completedCountToday ?? dashSummary.todayTripsCount;

    return {
      summary: {
        isOnline: Boolean(driver.isOnline),
        currentZone: String(
          driver.activeZoneName ?? driver.operatingZone ?? 'Hyderabad'
        ),
        todayEarningsInr:
          dashSummary.todayEarningsInr !== undefined
            ? Number(dashSummary.todayEarningsInr)
            : null,
        completedCount:
          completedCountRaw !== undefined ? Number(completedCountRaw) : null,
        acceptedCount: ridesMap.size,
        totalDistanceKm:
          dashSummary.totalDistanceTodayKm !== undefined
            ? Number(dashSummary.totalDistanceTodayKm)
            : null,
        riderRating:
          driver.rating !== undefined ? Number(driver.rating) : null,
        passesAcceptedToday:
          passStats.acceptedToday !== undefined
            ? Number(passStats.acceptedToday)
            : null,
        passesAcceptedMonth:
          passStats.thisMonth !== undefined ? Number(passStats.thisMonth) : null,
        passesAcceptedTotal:
          passStats.allTime !== undefined ? Number(passStats.allTime) : null,
        lowWalletBalanceInr:
          dashSummary.walletBalanceInr !== undefined
            ? Number(dashSummary.walletBalanceInr)
            : null,
      },
      incomingRequests,
      rides: Array.from(ridesMap.values()),
      notifications: (notificationsRes.items ?? []).map(
        mapDriverNotificationToDto
      ),
      eligibleColleagues: colleaguesRes.colleagues ?? [],
    };
  },
  async setAvailability(isOnline) {
    const res = await requestJson<{ isOnline?: boolean; availabilityStatus?: string }>(
      '/availability',
      {
        method: 'PATCH',
        body: JSON.stringify({ isOnline }),
      }
    );
    return {
      isOnline:
        res.isOnline ??
        (res.availabilityStatus !== undefined
          ? res.availabilityStatus !== 'offline'
          : isOnline),
    };
  },
  async acceptRideRequest(requestId) {
    const res = await requestJson<Record<string, any>>(
      `/rides/${encodeURIComponent(requestId)}/accept`,
      { method: 'POST' }
    );
    return mapDriverRideToDto((res.ride ?? res) as Record<string, any>);
  },
  async rejectRideRequest(requestId) {
    const res = await requestJson<{ rideId?: string; rejected?: boolean }>(
      `/rides/${encodeURIComponent(requestId)}/reject`,
      {
        method: 'POST',
        body: JSON.stringify({}),
      }
    );
    return {
      requestId: res.rideId ?? requestId,
      rejected: Boolean(res.rejected ?? true),
    };
  },
  async markArrivedAtPickup(rideId) {
    const res = await requestJson<Record<string, any>>(
      `/rides/${encodeURIComponent(rideId)}/arrived`,
      { method: 'POST' }
    );
    return mapDriverRideToDto((res.ride ?? res) as Record<string, any>);
  },
  async completeAssignedRide(rideId) {
    const res = await requestJson<Record<string, any>>(
      `/rides/${encodeURIComponent(rideId)}/complete`,
      {
        method: 'POST',
        body: JSON.stringify({
          idempotencyKey: `app-complete-${rideId}-${Date.now()}`,
        }),
      }
    );
    return mapDriverRideToDto((res.ride ?? res) as Record<string, any>);
  },
  async cancelAssignedRide(rideId, reason) {
    const res = await requestJson<Record<string, any>>(
      `/rides/${encodeURIComponent(rideId)}/cancel`,
      {
        method: 'POST',
        body: JSON.stringify({
          reason: reason?.trim() || 'Cancelled by rider',
          cancelledBy: 'driver',
        }),
      }
    );
    return mapDriverRideToDto((res.ride ?? res) as Record<string, any>);
  },
  async requestPassReassignment(payload) {
    const rideDetail = await requestJson<Record<string, any>>(
      `/rides/${encodeURIComponent(payload.rideId)}`,
      { method: 'GET' }
    );
    const passId = String(rideDetail.passId ?? payload.rideId);
    await requestJson<Record<string, any>>(
      `/passes/${encodeURIComponent(passId)}/reassignment`,
      {
        method: 'POST',
        body: JSON.stringify({
          rideId: payload.rideId,
          mode: payload.mode,
          ...(payload.targetRiderId ? { targetRiderId: payload.targetRiderId } : {}),
          unavailableWindow: payload.unavailableDate,
          reason: payload.reason,
          ...(payload.note ? { note: payload.note } : {}),
        }),
      }
    );
    const updated = await requestJson<Record<string, any>>(
      `/rides/${encodeURIComponent(payload.rideId)}`,
      { method: 'GET' }
    );
    return {
      ...mapDriverRideToDto(updated),
      assignmentStatus: 'reassigned',
    };
  },
  async sendLocationUpdate(payload) {
    const path = payload.rideId
      ? `/rides/${encodeURIComponent(payload.rideId)}/location`
      : '/location';
    await requestJson(path, {
      method: 'POST',
      body: JSON.stringify({
        latitude: payload.latitude,
        longitude: payload.longitude,
        ...(payload.heading !== undefined ? { heading: payload.heading } : {}),
        ...(payload.speedKmh !== undefined ? { speedKmh: payload.speedKmh } : {}),
        ...(payload.rideId ? { rideId: payload.rideId } : {}),
      }),
    });
  },
};

export interface RiderProfileDetailsDto {
  fullName: string;
  phone: string;
  email: string;
  gender: string;
  dob: string;
  languagesSpoken: string;
  emergencyContact: string;
  captainId: string;
  accountStatus: string;
  rating: number | null;
  ordersCount: number | null;
  yearsActive: string;
  bloodGroup: string;
  validUpto: string;
  avatarUri?: string;
  autoAcceptRides: boolean;
}

export interface RiderVehicleDto {
  vehicleType: VehicleId;
  vehicleLabel: string;
  vehicleMake: string;
  vehicleModel: string;
  vehicleNumber: string;
  vehicleColor: string;
  vehicleYear: string;
  seatingCapacity: string;
  operatingZone: string;
  rcStatus: 'Verified' | 'Pending' | 'Action Required' | 'Not Submitted';
  insurancePolicy: string;
  insuranceValidUntil: string;
}

export interface RiderDocumentDto {
  key: 'drivingLicence' | 'vehicleRc' | 'insurance' | 'aadhaarCard' | 'selfieId';
  title: string;
  maskedNumber: string;
  subtitle: string;
  expiryLabel: string;
  status: 'verified' | 'pending_review' | 'action_required' | 'not_submitted';
  fileName?: string;
}

export interface RiderOrderEarningDto {
  id: string;
  orderCode: string;
  vehicle: 'Bike' | 'Auto' | 'Cab';
  dateGroup: 'Today' | 'This Week' | 'This Month';
  dateTime: string;
  pickup: string;
  drop: string;
  distanceKm: number;
  durationMins: number;
  baseFareInr: number;
  bonusInr: number;
  platformFeeInr: number;
  netEarningInr: number;
  paymentMode: 'UPI' | 'Cash' | 'Ultra Pass' | 'Distance Pass' | 'Wallet';
  status: 'Done' | 'Cancelled';
  cancelNote?: string;
}

export interface RiderWalletTxDto {
  id: string;
  title: string;
  subtitle: string;
  dateGroup: 'TODAY' | 'YESTERDAY' | 'EARLIER';
  amountInr: number;
  type: 'credit' | 'debit';
  status: 'Completed' | 'Pending' | 'Failed';
  referenceId?: string;
}

export interface PayoutAccountDto {
  id: string;
  accountType: 'bank' | 'upi';
  accountLabel: string;
  holderName: string;
  accountNumber?: string | null;
  ifscCode?: string | null;
  upiId?: string | null;
  gatewayFundAccountId?: string | null;
  isPrimary: boolean;
  isVerified: boolean;
}

export interface RiderEarningsBreakdownDto {
  todayEarningsInr: number | null;
  weeklyEarningsInr: number | null;
  monthlyEarningsInr: number | null;
  totalEarningsInr: number | null;
  completedRidesToday: number | null;
  completedRidesTotal: number | null;
  incentivesEarnedInr: number | null;
  commissionTotalInr: number | null;
  walletBalanceInr: number | null;
  transfersRemaining: number | null;
  payoutAccountLabel: string;
}

export interface RiderProfileSnapshotDto {
  profile: RiderProfileDetailsDto | null;
  vehicle: RiderVehicleDto | null;
  documents: RiderDocumentDto[];
  earnings: RiderEarningsBreakdownDto | null;
  orders: RiderOrderEarningDto[];
  walletTransactions: RiderWalletTxDto[];
}

export interface RiderProfileBackendContract {
  fetchProfileSnapshot(riderId?: string): Promise<RiderProfileSnapshotDto>;
  updateProfile(
    patch: Partial<Pick<RiderProfileDetailsDto, 'fullName' | 'email' | 'emergencyContact' | 'languagesSpoken' | 'bloodGroup' | 'autoAcceptRides'>>
  ): Promise<RiderProfileDetailsDto>;
  uploadDocument(payload: {
    key: RiderDocumentDto['key'];
    fileName: string;
    fileUri?: string;
    mimeType?: string;
    webFile?: Blob | null;
  }): Promise<RiderDocumentDto>;
  uploadProfilePhoto(payload: {
    fileName: string;
    fileUri: string;
    mimeType?: string;
    webFile?: Blob | null;
  }): Promise<{ avatarUri: string }>;
  requestWithdrawal(payload: {
    amountInr: number;
    destinationLabel: string;
    payoutAccountId?: string;
  }): Promise<{
    transaction: RiderWalletTxDto;
    walletBalanceInr: number;
    gatewayMode?: 'razorpayx' | 'manual_pending';
    gatewayUtr?: string | null;
  }>;
  listPayoutAccounts(): Promise<PayoutAccountDto[]>;
  addPayoutAccount(payload: {
    accountType: 'bank' | 'upi';
    holderName?: string;
    accountNumber?: string;
    ifscCode?: string;
    upiId?: string;
    isPrimary?: boolean;
  }): Promise<PayoutAccountDto>;
  syncPayoutStatus(payoutId: string): Promise<{
    synced: boolean;
    status: string;
    gatewayUtr?: string | null;
  }>;
  submitSupportTicket(payload: {
    issueType: string;
    txnId: string;
    amountInr: string;
    description: string;
    attachmentName?: string;
  }): Promise<{ ticketId: string; createdAtLabel: string }>;
}

function mapProfileResponseToDto(
  raw: Record<string, any>
): RiderProfileDetailsDto {
  return {
    fullName: String(raw.fullName ?? ''),
    phone: String(raw.phone ?? ''),
    email: String(raw.email ?? ''),
    gender: String(raw.gender ?? 'Male'),
    dob: String(raw.dob ?? ''),
    languagesSpoken: String(raw.languagesSpoken ?? 'English'),
    emergencyContact: String(raw.emergencyContact ?? ''),
    captainId: String(raw.captainId ?? raw.captainCode ?? ''),
    accountStatus: String(raw.accountStatus ?? 'pending_verification'),
    rating: raw.rating !== undefined ? Number(raw.rating) : null,
    ordersCount: raw.ordersCount !== undefined ? Number(raw.ordersCount) : null,
    yearsActive: String(raw.yearsActive ?? '1+ yrs'),
    bloodGroup: String(raw.bloodGroup ?? ''),
    validUpto: String(raw.validUpto ?? ''),
    avatarUri: raw.avatarUrl ?? raw.avatarUri ?? undefined,
    autoAcceptRides: Boolean(raw.autoAcceptRides ?? true),
  };
}

function extractUploadedFileName(raw: Record<string, any>): string {
  if (typeof raw.fileName === 'string' && raw.fileName.trim()) {
    return raw.fileName.trim();
  }
  const sourceUrl = String(raw.frontFileUrl ?? raw.frontFileKey ?? '').trim();
  if (!sourceUrl) return 'Uploaded document';
  const clean = sourceUrl.split('?')[0];
  const last = clean.split('/').pop();
  return last || 'Uploaded document';
}

function maskDocNumber(raw: Record<string, any>): string {
  if (typeof raw.documentNumberMasked === 'string' && raw.documentNumberMasked.trim()) {
    return raw.documentNumberMasked.trim();
  }
  const num = String(raw.documentNumber ?? '').trim();
  if (!num) return 'Submitted';
  if (num.length <= 4) return num;
  return `${'•'.repeat(Math.max(4, num.length - 4))}${num.slice(-4)}`;
}

function mapDriverDocumentToDto(
  raw: Record<string, any>
): RiderDocumentDto {
  const docType = String(raw.documentType ?? raw.docType ?? '');
  const key: RiderDocumentDto['key'] =
    docType === 'profile_photo' ||
    docType === 'profilePhoto' ||
    docType === 'selfie_id' ||
    docType === 'selfieId'
      ? 'selfieId'
      : docType === 'vehicle_rc' || docType === 'vehicleRc' || docType === 'rc'
        ? 'vehicleRc'
        : docType === 'vehicle_insurance' ||
            docType === 'vehicleInsurance' ||
            docType === 'insurance'
          ? 'insurance'
          : docType === 'identity_aadhaar_pan' ||
              docType === 'identityAadhaarPan' ||
              docType === 'aadhaarCard' ||
              docType === 'panCard' ||
              docType === 'aadhaar' ||
              docType === 'pan'
            ? 'aadhaarCard'
            : 'drivingLicence';
  const titleMap: Record<RiderDocumentDto['key'], string> = {
    drivingLicence: 'Driving Licence',
    vehicleRc: 'Vehicle RC',
    insurance: 'Vehicle Insurance',
    aadhaarCard: 'Aadhaar Card',
    selfieId: 'Captain Selfie / Profile Photo',
  };
  const statusRaw = String(raw.status ?? raw.verificationStatus ?? 'not_submitted').toLowerCase();
  const status: RiderDocumentDto['status'] =
    statusRaw === 'verified'
      ? 'verified'
      : statusRaw === 'pending_review'
        ? 'pending_review'
        : statusRaw === 'action_required' ||
            statusRaw === 'rejected' ||
            statusRaw === 'expired'
          ? 'action_required'
          : 'not_submitted';
  const fileName = extractUploadedFileName(raw);
  return {
    key,
    title: titleMap[key],
    maskedNumber: maskDocNumber(raw),
    subtitle: fileName,
    expiryLabel: raw.expiryDate
      ? new Date(String(raw.expiryDate)).toLocaleDateString('en-IN')
      : 'Submitted',
    status,
    fileName,
  };
}

function mapWalletTxToDto(raw: Record<string, any>): RiderWalletTxDto {
  const statusRaw = String(raw.status ?? 'completed').toLowerCase();
  const status: RiderWalletTxDto['status'] =
    statusRaw === 'failed' || statusRaw === 'rejected'
      ? 'Failed'
      : statusRaw === 'pending' || statusRaw === 'processing'
        ? 'Pending'
        : 'Completed';
  return {
    id: String(raw.id),
    title: String(raw.title ?? 'Wallet Transaction'),
    subtitle: String(raw.subtitle ?? ''),
    dateGroup: 'TODAY',
    amountInr: Number(raw.amountInr ?? 0),
    type: raw.txType === 'debit' ? 'debit' : 'credit',
    status,
    ...(raw.referenceId ? { referenceId: String(raw.referenceId) } : {}),
  };
}

export const riderProfileService: RiderProfileBackendContract = {
  async fetchProfileSnapshot() {
    const [profileRaw, summaryRaw, ordersRaw, walletTxRaw] = await Promise.all([
      requestJson<Record<string, any>>('/profile', { method: 'GET' }),
      requestJson<Record<string, any>>('/financial-summary', {
        method: 'GET',
      }).catch(() => ({})),
      requestJson<{ items?: Record<string, any>[] }>('/orders?limit=25', {
        method: 'GET',
      }).catch(() => ({ items: [] })),
      requestJson<{ items?: Record<string, any>[] }>(
        '/wallet/transactions?limit=25',
        { method: 'GET' }
      ).catch(() => ({ items: [] })),
    ]);

    const rawVehicle = profileRaw.vehicle as Record<string, any> | null;
    const vehicleCategory = (rawVehicle?.vehicleCategory ?? 'bike') as VehicleId;
    const rcStatusRaw = String(rawVehicle?.approvalStatus ?? '');
    const vehicle: RiderVehicleDto | null = rawVehicle
      ? {
          vehicleType: vehicleCategory,
          vehicleLabel: `${rawVehicle.make ?? ''} ${rawVehicle.model ?? ''}`.trim() || mapVehicleLabel(vehicleCategory),
          vehicleMake: String(rawVehicle.make ?? ''),
          vehicleModel: String(rawVehicle.model ?? ''),
          vehicleNumber: String(rawVehicle.plateNumber ?? ''),
          vehicleColor: String(rawVehicle.color ?? ''),
          vehicleYear: String(rawVehicle.manufactureYear ?? ''),
          seatingCapacity: String(rawVehicle.seatingCapacity ?? '1 Pillion'),
          operatingZone: String(rawVehicle.operatingZone ?? ''),
          rcStatus:
            rcStatusRaw === 'approved'
              ? 'Verified'
              : rcStatusRaw === 'rejected'
                ? 'Action Required'
                : rcStatusRaw === 'pending_review'
                  ? 'Pending'
                  : 'Not Submitted',
          insurancePolicy: String(rawVehicle.insurancePolicy ?? ''),
          insuranceValidUntil: rawVehicle.insuranceValidUntil
            ? String(rawVehicle.insuranceValidUntil)
            : '',
        }
      : null;

    const earningsSummary = (summaryRaw as Record<string, any>).earnings as
      | Record<string, any>
      | undefined;
    const walletSummary = (summaryRaw as Record<string, any>).wallet as
      | Record<string, any>
      | undefined;

    const orders: RiderOrderEarningDto[] = (ordersRaw.items ?? []).map(
      (item) => {
        const cat = String(item.vehicleCategory ?? 'bike').toLowerCase();
        const vehicleName: RiderOrderEarningDto['vehicle'] =
          cat === 'auto' ? 'Auto' : cat === 'car' || cat === 'maxi_cab' ? 'Cab' : 'Bike';
        return {
          id: String(item.id),
          orderCode: String(item.orderCode ?? item.id),
          vehicle: vehicleName,
          dateGroup: 'Today',
          dateTime: item.createdAtIso
            ? new Date(String(item.createdAtIso)).toLocaleString('en-IN')
            : '',
          pickup: String(item.pickupAddress ?? ''),
          drop: String(item.dropAddress ?? ''),
          distanceKm: Number(item.distanceKm ?? 0),
          durationMins: Number(item.durationMins ?? 0),
          baseFareInr: Number(item.baseFareInr ?? 0),
          bonusInr: Number(item.bonusInr ?? 0),
          platformFeeInr: Number(item.platformFeeInr ?? 0),
          netEarningInr: Number(item.netEarningInr ?? 0),
          paymentMode: mapPaymentModeLabel(item.paymentMode),
          status: item.status === 'cancelled' ? 'Cancelled' : 'Done',
          cancelNote: item.cancelReason ?? undefined,
        };
      }
    );

    const earnings: RiderEarningsBreakdownDto | null =
      earningsSummary || walletSummary
        ? {
            todayEarningsInr:
              earningsSummary?.daily !== undefined
                ? Number(earningsSummary.daily)
                : null,
            weeklyEarningsInr:
              earningsSummary?.weekly !== undefined
                ? Number(earningsSummary.weekly)
                : null,
            monthlyEarningsInr:
              earningsSummary?.monthly !== undefined
                ? Number(earningsSummary.monthly)
                : null,
            totalEarningsInr:
              earningsSummary?.lifetime !== undefined
                ? Number(earningsSummary.lifetime)
                : null,
            completedRidesToday: null,
            completedRidesTotal:
              profileRaw.ordersCount !== undefined
                ? Number(profileRaw.ordersCount)
                : null,
            incentivesEarnedInr:
              earningsSummary?.totalBonusesAndIncentivesInr !== undefined
                ? Number(earningsSummary.totalBonusesAndIncentivesInr)
                : null,
            commissionTotalInr:
              earningsSummary?.totalPlatformCommissionInr !== undefined
                ? Number(earningsSummary.totalPlatformCommissionInr)
                : null,
            walletBalanceInr:
              walletSummary?.balanceInr !== undefined
                ? Number(walletSummary.balanceInr)
                : profileRaw.walletBalanceInr !== undefined
                  ? Number(profileRaw.walletBalanceInr)
                  : null,
            transfersRemaining: null,
            payoutAccountLabel: String(
              walletSummary?.linkedPayoutAccountLabel ?? 'Add UPI or Bank Account'
            ),
          }
        : null;

    return {
      profile: mapProfileResponseToDto(profileRaw),
      vehicle,
      documents: Array.isArray(profileRaw.documents)
        ? profileRaw.documents.map((d: Record<string, any>) =>
            mapDriverDocumentToDto(d)
          )
        : [],
      earnings,
      orders,
      walletTransactions: (walletTxRaw.items ?? []).map(mapWalletTxToDto),
    };
  },
  async updateProfile(patch) {
    const res = await requestJson<Record<string, any>>('/profile', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    return mapProfileResponseToDto(res);
  },
  async uploadDocument(payload) {
    const docType = payload.key === 'selfieId' ? 'profilePhoto' : payload.key;
    const form = new FormData();
    form.append('docType', docType);
    await appendFormDataFile(form, 'file', {
      uri: payload.fileUri ?? '',
      name: payload.fileName,
      mimeType: payload.mimeType,
      webFile: payload.webFile,
    });
    const res = await requestJson<Record<string, any>>('/documents', {
      method: 'POST',
      body: form,
    });
    return mapDriverDocumentToDto(res);
  },
  async uploadProfilePhoto(payload) {
    const form = new FormData();
    await appendFormDataFile(form, 'photo', {
      uri: payload.fileUri,
      name: payload.fileName,
      mimeType: payload.mimeType,
      webFile: payload.webFile,
    });
    const res = await requestJson<Record<string, any>>('/profile/photo', {
      method: 'POST',
      body: form,
    });
    return {
      avatarUri: String(res.avatarUrl ?? ''),
    };
  },
  async requestWithdrawal(payload) {
    const idempotencyKey = `app-payout-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const res = await requestJson<Record<string, any>>('/payouts', {
      method: 'POST',
      body: JSON.stringify({
        amountInr: payload.amountInr,
        destination: payload.destinationLabel,
        ...(payload.payoutAccountId ? { payoutAccountId: payload.payoutAccountId } : {}),
        idempotencyKey,
      }),
    });
    const payoutReq = (res.payoutRequest ?? res.payout ?? res) as Record<string, any>;
    const rawStatus = String(payoutReq.status ?? 'pending').toLowerCase();
    const mappedStatus: RiderWalletTxDto['status'] =
      rawStatus === 'completed' || rawStatus === 'settled'
        ? 'Completed'
        : rawStatus === 'failed' || rawStatus === 'rejected'
          ? 'Failed'
          : 'Pending';
    const wallet = await requestJson<Record<string, any>>('/wallet', {
      method: 'GET',
    }).catch(() => ({}));
    const utrSuffix = payoutReq.gatewayUtr ? ` • UTR ${String(payoutReq.gatewayUtr)}` : '';
    return {
      transaction: {
        id: String(payoutReq.id ?? idempotencyKey),
        title: 'Wallet Withdrawal',
        subtitle: `${payload.destinationLabel}${utrSuffix}`,
        dateGroup: 'TODAY',
        amountInr: Number(payoutReq.amountInr ?? payload.amountInr),
        type: 'debit',
        status: mappedStatus,
        ...(payoutReq.id ? { referenceId: String(payoutReq.id) } : {}),
      },
      walletBalanceInr: Number(
        (wallet as Record<string, any>).balanceInr ?? 0
      ),
      gatewayMode: res.gatewayMode === 'razorpayx' ? 'razorpayx' : 'manual_pending',
      gatewayUtr: payoutReq.gatewayUtr ? String(payoutReq.gatewayUtr) : null,
    };
  },
  async listPayoutAccounts() {
    const res = await requestJson<{ payoutAccounts?: PayoutAccountDto[] }>('/payout-accounts', {
      method: 'GET',
    });
    return Array.isArray(res.payoutAccounts) ? res.payoutAccounts : [];
  },
  async addPayoutAccount(payload) {
    return requestJson<PayoutAccountDto>('/payout-accounts', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async syncPayoutStatus(payoutId) {
    const res = await requestJson<{
      synced?: boolean;
      payout?: { status?: string; gatewayUtr?: string | null };
    }>(`/payouts/${encodeURIComponent(payoutId)}/sync`, {
      method: 'POST',
    });
    return {
      synced: Boolean(res.synced),
      status: String(res.payout?.status ?? 'pending'),
      gatewayUtr: res.payout?.gatewayUtr ?? null,
    };
  },
  async submitSupportTicket(payload) {
    const parsedAmount = Number(payload.amountInr);
    const res = await requestJson<Record<string, any>>('/support/tickets', {
      method: 'POST',
      body: JSON.stringify({
        issueCategory: payload.issueType,
        ...(payload.txnId ? { txnReference: payload.txnId } : {}),
        ...(Number.isFinite(parsedAmount) && parsedAmount >= 0
          ? { disputedAmountInr: parsedAmount }
          : {}),
        description: payload.description,
      }),
    });
    return {
      ticketId: String(res.ticketCode ?? res.id ?? ''),
      createdAtLabel: res.createdAt
        ? new Date(String(res.createdAt)).toLocaleString('en-IN')
        : 'Just now',
    };
  },
};

export type RiderSignupOtpChannel = 'phone' | 'email';

export interface SendRiderSignupOtpResult {
  sent: boolean;
  status: 'sent' | 'backend_not_configured' | 'duplicate' | 'rate_limited' | 'error';
  message: string;
  resendCooldownSeconds?: number;
  expiresInSeconds?: number;
  verificationToken?: string;
  devOtpCode?: string;
  previewUrl?: string;
  otpLength?: 4 | 6;
}

export interface VerifyRiderSignupOtpResult {
  verified: boolean;
  status:
    | 'verified'
    | 'incorrect'
    | 'expired'
    | 'locked'
    | 'backend_not_configured'
    | 'error';
  message: string;
  verifiedAtIso?: string;
  attemptsRemaining?: number;
}

export interface RiderSignupOtpBackendContract {
  sendOtp(payload: {
    channel: RiderSignupOtpChannel;
    destination: string;
  }): Promise<SendRiderSignupOtpResult>;
  verifyOtp(payload: {
    channel: RiderSignupOtpChannel;
    destination: string;
    otp: string;
    verificationToken?: string;
  }): Promise<VerifyRiderSignupOtpResult>;
}

function normalizeRiderOtpTarget(
  channel: RiderSignupOtpChannel,
  destination: string
): string {
  return channel === 'phone'
    ? normalizeDigitsPhone('+91', destination)
    : destination.trim().toLowerCase();
}

export const riderSignupOtpService: RiderSignupOtpBackendContract = {
  async sendOtp({ channel, destination }): Promise<SendRiderSignupOtpResult> {
    const channelLabel = channel === 'phone' ? 'Phone' : 'Email';
    const backendChannel = channel === 'phone' ? 'sms' : 'email';
    const target = normalizeRiderOtpTarget(channel, destination);

    if (channel === 'phone' && isFirebasePhoneAuthWebAvailable()) {
      const fbRes = await sendFirebasePhoneOtp(destination);
      if (fbRes.sent) {
        return {
          sent: true,
          status: 'sent',
          message: `6-digit SMS OTP sent via Firebase to ${fbRes.e164Phone}.`,
          resendCooldownSeconds: 30,
          otpLength: 6,
        };
      }
    }

    try {
      const response = await fetch(`${DRIVER_API_BASE_URL}/auth/send-otp`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          target,
          channel: backendChannel,
          purpose: 'signup',
        }),
      });

      const data = (await response.json().catch(() => ({}))) as Partial<
        SendRiderSignupOtpResult & {
          codeLength?: number;
          retryAfterSeconds?: number;
          error?: { message?: string };
        }
      > & { message?: string };

      if (response.ok && data.sent !== false) {
        const resolvedLen: 4 | 6 =
          data.codeLength === 6 || data.otpLength === 6 ? 6 : 4;
        return {
          sent: true,
          status: 'sent',
          message:
            data.message ??
            `Verification code sent to ${destination.trim()}.`,
          resendCooldownSeconds:
            typeof data.resendCooldownSeconds === 'number' &&
            data.resendCooldownSeconds > 0
              ? data.resendCooldownSeconds
              : 30,
          expiresInSeconds: data.expiresInSeconds,
          verificationToken: data.verificationToken,
          devOtpCode: data.devOtpCode,
          previewUrl: data.previewUrl,
          otpLength: resolvedLen,
        };
      }

      if (response.status === 409) {
        return {
          sent: false,
          status: 'duplicate',
          message:
            data.error?.message ??
            data.message ??
            `This ${channel === 'phone' ? 'mobile number' : 'email address'} is already registered.`,
        };
      }

      if (response.status === 429) {
        return {
          sent: false,
          status: 'rate_limited',
          resendCooldownSeconds:
            typeof data.retryAfterSeconds === 'number'
              ? data.retryAfterSeconds
              : 30,
          message:
            data.error?.message ??
            data.message ??
            'Too many OTP requests. Please wait before requesting another code.',
        };
      }

      return {
        sent: false,
        status: 'error',
        message:
          data.error?.message ??
          data.message ??
          `Unable to send ${channelLabel.toLowerCase()} OTP (HTTP ${response.status}).`,
      };
    } catch {
      return {
        sent: false,
        status: 'error',
        message: `Network error while requesting ${channelLabel.toLowerCase()} OTP.`,
      };
    }
  },

  async verifyOtp({
    channel,
    destination,
    otp,
  }): Promise<VerifyRiderSignupOtpResult> {
    const cleanedOtp = otp.replace(/\D/g, '');
    const isFirebasePending =
      channel === 'phone' && hasPendingFirebasePhoneConfirmation(destination);
    const expectedDigits = isFirebasePending ? 6 : 4;

    if (cleanedOtp.length !== expectedDigits) {
      return {
        verified: false,
        status: 'incorrect',
        message: `Enter the ${expectedDigits}-digit verification code.`,
      };
    }

    if (isFirebasePending) {
      try {
        const confirmed = await confirmFirebasePhoneOtp(destination, cleanedOtp);
        await authApi.verifyFirebasePhoneOtp({
          scope: 'captain',
          firebaseIdToken: confirmed.firebaseIdToken,
          phone: normalizeDigitsPhone('+91', destination),
          purpose: 'signup',
        });
        return {
          verified: true,
          status: 'verified',
          message: 'Mobile number verified via Firebase.',
          verifiedAtIso: new Date().toISOString(),
        };
      } catch (err) {
        return {
          verified: false,
          status: 'incorrect',
          message:
            err instanceof Error
              ? err.message
              : 'Incorrect Firebase SMS code. Please try again.',
        };
      }
    }

    const backendChannel = channel === 'phone' ? 'sms' : 'email';
    const target = normalizeRiderOtpTarget(channel, destination);

    try {
      const response = await fetch(`${DRIVER_API_BASE_URL}/auth/verify-otp`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          target,
          code: cleanedOtp,
          channel: backendChannel,
          purpose: 'signup',
        }),
      });

      const data = (await response.json().catch(() => ({}))) as Partial<VerifyRiderSignupOtpResult> & {
        message?: string;
        error?: { message?: string; details?: { attemptsRemaining?: number } };
      };

      if (response.ok && data.verified === true) {
        return {
          verified: true,
          status: 'verified',
          message:
            data.message ??
            `${channel === 'phone' ? 'Mobile number' : 'Email address'} verified.`,
          verifiedAtIso: data.verifiedAtIso,
        };
      }

      if (response.status === 410) {
        return {
          verified: false,
          status: 'expired',
          message:
            data.error?.message ??
            data.message ??
            'This verification code has expired. Please request a new OTP.',
        };
      }

      if (response.status === 429) {
        return {
          verified: false,
          status: 'locked',
          attemptsRemaining: 0,
          message:
            data.error?.message ??
            data.message ??
            'Too many incorrect attempts. Please request a new OTP later.',
        };
      }

      const attemptsRemaining =
        data.attemptsRemaining ?? data.error?.details?.attemptsRemaining;
      return {
        verified: false,
        status: 'incorrect',
        attemptsRemaining,
        message:
          data.error?.message ??
          data.message ??
          (typeof attemptsRemaining === 'number'
            ? `Incorrect OTP. ${attemptsRemaining} attempt(s) remaining.`
            : 'Incorrect verification code. Please check and try again.'),
      };
    } catch {
      return {
        verified: false,
        status: 'error',
        message: 'Network error while verifying OTP with the server.',
      };
    }
  },
};

export interface PaymentGatewayConfig {
  provider: 'razorpay';
  enabled: boolean;
  keyId: string | null;
  payoutsEnabled: boolean;
  currency: 'INR';
  mode: 'test' | 'live';
}

export interface CreateRazorpayOrderPayload {
  purpose: 'wallet_topup' | 'distance_pass' | 'route_pass' | 'ride_payment';
  amountInr?: number;
  planId?: string;
  rideId?: string;
  paymentMethod?: string;
  createPaymentLink?: boolean;
  callbackUrl?: string;
  tier?: string;
  vehicleId?: VehicleId;
  vehicleCategory?: VehicleId;
  kmLimit?: number;
  pickupStop?: string;
  dropStop?: string;
  pickupAddress?: string;
  dropAddress?: string;
  morningTime?: string;
  eveningTime?: string;
}

export interface RazorpayOrderResult {
  gatewayPaymentId: string;
  provider: 'razorpay';
  keyId: string;
  orderId: string;
  amountPaise: number;
  amountInr: number;
  currency: string;
  receipt: string;
  purpose: string;
  description: string;
  paymentLinkId: string | null;
  paymentLinkUrl: string | null;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
}

export interface RazorpayVerifyResult {
  verified: boolean;
  idempotent?: boolean;
  status: string;
  gatewayPaymentId: string;
  purpose: string;
  orderId: string;
  paymentId: string | null;
  referenceId: string | null;
  amountInr: number;
  balanceInr?: number;
  transaction?: Record<string, any>;
  pass?: Record<string, any>;
  verifiedAtIso: string | null;
}

export const razorpayPaymentService = {
  async fetchPaymentConfig(): Promise<PaymentGatewayConfig> {
    if (!customerBackendConfig.isConfigured) {
      return {
        provider: 'razorpay',
        enabled: false,
        keyId: null,
        payoutsEnabled: false,
        currency: 'INR',
        mode: 'test',
      };
    }
    return requestCustomerJson<PaymentGatewayConfig>('/payments/config', {
      method: 'GET',
    });
  },

  async createOrder(payload: CreateRazorpayOrderPayload): Promise<RazorpayOrderResult> {
    return requestCustomerJson<RazorpayOrderResult>('/payments/razorpay/order', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async verifyPayment(payload: {
    orderId: string;
    paymentId: string;
    signature: string;
  }): Promise<RazorpayVerifyResult> {
    return requestCustomerJson<RazorpayVerifyResult>('/payments/razorpay/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async verifyPaymentLink(paymentLinkId: string): Promise<RazorpayVerifyResult> {
    return requestCustomerJson<RazorpayVerifyResult>('/payments/razorpay/verify-link', {
      method: 'POST',
      body: JSON.stringify({ paymentLinkId }),
    });
  },

  async getOrderStatus(orderId: string): Promise<RazorpayVerifyResult> {
    return requestCustomerJson<RazorpayVerifyResult>(
      `/payments/status/${encodeURIComponent(orderId)}`,
      { method: 'GET' }
    );
  },
};
