import { CUSTOMER_API_BASE_URL, DRIVER_API_BASE_URL } from '@/config/api';
import { authApi, normalizeDigitsPhone } from '@/services/authApi';
import {
  confirmFirebasePhoneOtp,
  hasPendingFirebasePhoneConfirmation,
  isFirebasePhoneAuthWebAvailable,
  sendFirebasePhoneOtp,
} from '@/services/firebasePhoneAuth';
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
  SelectedLocationData,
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
    pickupLat?: number;
    pickupLng?: number;
    dropLat?: number;
    dropLng?: number;
    pickupLocation?: SelectedLocationData;
    dropLocation?: SelectedLocationData;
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

let backendAuthToken: string | null = null;

export function setBackendAuthToken(token: string | null): void {
  backendAuthToken = token && token.trim() ? token.trim() : null;
}

export const backendConfig = {
  apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL ?? '',
  isConfigured: Boolean(process.env.EXPO_PUBLIC_API_BASE_URL),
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

async function requestCustomerJson<T>(path: string, init?: RequestInit): Promise<T> {
  if (!customerBackendConfig.isConfigured) {
    throw new BackendNotConfiguredError('Customer Pass & Ride Ledger API');
  }
  const response = await fetch(buildCustomerApiUrl(path), {
    ...init,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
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
        `Customer API error (${response.status})`
    );
  }
  return (await response.json()) as T;
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  if (!backendConfig.isConfigured) {
    throw new BackendNotConfiguredError('Distance Pass & Ride Ledger API');
  }
  const response = await fetch(buildApiUrl(path), {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(backendAuthToken ? { Authorization: `Bearer ${backendAuthToken}` } : {}),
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
    return requestCustomerJson<{
      trip: TripRecord;
      updatedPass?: DistancePassRecord | null;
    }>('/rides/book', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async completeRideWithPassDeduction(payload) {
    return requestCustomerJson<{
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
}

export const riderDashboardService: RiderDashboardBackendContract = {
  async fetchDashboardSnapshot(riderId) {
    const query = riderId ? `?riderId=${encodeURIComponent(riderId)}` : '';
    return requestJson<RiderDashboardSnapshotDto>(`/rider/dashboard${query}`, {
      method: 'GET',
    });
  },
  async setAvailability(isOnline) {
    return requestJson<{ isOnline: boolean }>('/rider/availability', {
      method: 'POST',
      body: JSON.stringify({ isOnline }),
    });
  },
  async acceptRideRequest(requestId) {
    return requestJson<RiderDashboardRideDto>(
      `/rider/requests/${encodeURIComponent(requestId)}/accept`,
      { method: 'POST' }
    );
  },
  async rejectRideRequest(requestId) {
    return requestJson<{ requestId: string; rejected: boolean }>(
      `/rider/requests/${encodeURIComponent(requestId)}/reject`,
      { method: 'POST' }
    );
  },
  async markArrivedAtPickup(rideId) {
    return requestJson<RiderDashboardRideDto>(
      `/rider/rides/${encodeURIComponent(rideId)}/arrive`,
      { method: 'POST' }
    );
  },
  async completeAssignedRide(rideId, payload) {
    return requestJson<RiderDashboardRideDto>(
      `/rider/rides/${encodeURIComponent(rideId)}/complete`,
      {
        method: 'POST',
        body: JSON.stringify(payload ?? {}),
      }
    );
  },
  async cancelAssignedRide(rideId, reason) {
    return requestJson<RiderDashboardRideDto>(
      `/rider/rides/${encodeURIComponent(rideId)}/cancel`,
      {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }
    );
  },
  async requestPassReassignment(payload) {
    return requestJson<RiderDashboardRideDto>(
      `/rider/rides/${encodeURIComponent(payload.rideId)}/reassign`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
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
  }): Promise<RiderDocumentDto>;
  requestWithdrawal(payload: {
    amountInr: number;
    destinationLabel: string;
  }): Promise<{ transaction: RiderWalletTxDto; walletBalanceInr: number }>;
  submitSupportTicket(payload: {
    issueType: string;
    txnId: string;
    amountInr: string;
    description: string;
    attachmentName?: string;
  }): Promise<{ ticketId: string; createdAtLabel: string }>;
}

export const riderProfileService: RiderProfileBackendContract = {
  async fetchProfileSnapshot(riderId) {
    const query = riderId ? `?riderId=${encodeURIComponent(riderId)}` : '';
    return requestJson<RiderProfileSnapshotDto>(`/rider/profile${query}`, {
      method: 'GET',
    });
  },
  async updateProfile(patch) {
    return requestJson<RiderProfileDetailsDto>('/rider/profile', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },
  async uploadDocument(payload) {
    return requestJson<RiderDocumentDto>('/rider/documents', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async requestWithdrawal(payload) {
    return requestJson<{ transaction: RiderWalletTxDto; walletBalanceInr: number }>(
      '/rider/wallet/withdraw',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },
  async submitSupportTicket(payload) {
    return requestJson<{ ticketId: string; createdAtLabel: string }>(
      '/rider/support/tickets',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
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
        SendRiderSignupOtpResult & { retryAfterSeconds?: number; error?: { message?: string } }
      > & { message?: string };

      if (response.ok && data.sent !== false) {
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
          otpLength: 4,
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
