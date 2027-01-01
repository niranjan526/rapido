import * as Location from 'expo-location';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';

import { useAppState } from '@/hooks/AppStateContext';
import {
  BackendNotConfiguredError,
  backendConfig,
  rideOtpService,
  riderDashboardService,
  type RiderColleagueDto,
  type RiderDashboardRideDto,
  type RiderNotificationDto,
  type RiderSummaryDto,
  type VerifyRideOtpResult,
} from '@/services/backendContract';
import {
  presentLocalNotificationAsync,
} from '@/services/pushNotifications';
import {
  emitDriverLocationTelemetry,
  joinRideRoom,
  subscribeHubRoom,
  subscribeSocketEvent,
  type RealtimeNewRequestEvent,
  type RealtimeRideStatusEvent,
} from '@/services/realtimeSocket';
import { getLocalDateIso } from '@/utils/dailyOtp';

export type RiderRideStatus = RiderDashboardRideDto['status'];
export type RiderPaymentMode = RiderDashboardRideDto['paymentMode'];
export type RiderAssignmentStatus = NonNullable<
  RiderDashboardRideDto['assignmentStatus']
>;
export type RiderScheduleChange = NonNullable<
  RiderDashboardRideDto['scheduleChanges']
>[number];
export type RiderAssignmentChange = NonNullable<
  RiderDashboardRideDto['assignmentHistory']
>[number];
export type RiderRideItem = RiderDashboardRideDto;
export type EligibleColleagueRider = RiderColleagueDto;
export type RiderNotificationItem = RiderNotificationDto;

export type RiderPassValidity =
  | 'active'
  | 'expiring_soon'
  | 'expired'
  | 'invalid'
  | 'exhausted'
  | 'unverified';

export interface RiderActionResult<T = RiderRideItem> {
  ok: boolean;
  data?: T;
  missed?: boolean;
  error?: string;
}

const EMPTY_SUMMARY: RiderSummaryDto = {
  isOnline: false,
  currentZone: '',
  todayEarningsInr: null,
  completedCount: null,
  acceptedCount: null,
  totalDistanceKm: null,
  riderRating: null,
  passesAcceptedToday: null,
  passesAcceptedMonth: null,
  passesAcceptedTotal: null,
  lowWalletBalanceInr: null,
};

function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const parsed = new Date(year, month - 1, day);
  return (
    parsed.getFullYear() === year &&
    parsed.getMonth() === month - 1 &&
    parsed.getDate() === day
  );
}

/**
 * Computes pass validity strictly from backend-supplied pass metadata without
 * fabricating pass balances or expiry dates.
 */
export function getRiderPassValidity(
  ride: RiderRideItem,
  scheduledAtIso = ride.scheduledAtIso
): RiderPassValidity {
  if (!ride.isPassRide) return 'unverified';

  if (
    ride.bookingType === 'distance_pass' &&
    ride.passRemainingKm !== undefined &&
    ride.passRemainingKm <= 0
  ) {
    return 'exhausted';
  }

  if (ride.passRidesRemaining !== undefined && ride.passRidesRemaining <= 0) {
    return 'exhausted';
  }

  if (
    !ride.passValidUntilIso &&
    ride.passRidesRemaining === undefined &&
    ride.passRemainingKm === undefined
  ) {
    return 'unverified';
  }

  if (ride.passValidUntilIso) {
    const validityDate = scheduledAtIso?.slice(0, 10) ?? getLocalDateIso();
    if (!isValidIsoDate(ride.passValidUntilIso) || !isValidIsoDate(validityDate)) {
      return 'invalid';
    }
    if (ride.passActivatedAtIso && !isValidIsoDate(ride.passActivatedAtIso)) {
      return 'invalid';
    }
    if (ride.passActivatedAtIso && ride.passActivatedAtIso > validityDate) {
      return 'invalid';
    }
    if (ride.passValidUntilIso < validityDate) {
      return 'expired';
    }
    if (ride.passValidUntilIso === validityDate) {
      return 'expiring_soon';
    }
  }

  return 'active';
}

interface RiderContextValue {
  isLoading: boolean;
  isSyncing: boolean;
  isBackendConfigured: boolean;
  backendError: string | null;
  lastMissedNotice: string | null;
  clearMissedNotice: () => void;
  isOnline: boolean;
  toggleOnline: () => Promise<RiderActionResult<boolean>>;
  currentZone: string;
  todayEarningsInr: number | null;
  completedCount: number | null;
  acceptedCount: number | null;
  totalDistanceKm: number | null;
  riderRating: number | null;
  passesAcceptedToday: number | null;
  passesAcceptedMonth: number | null;
  passesAcceptedTotal: number | null;
  lowWalletBalanceInr: number | null;
  incomingRequests: RiderRideItem[];
  rides: RiderRideItem[];
  notifications: RiderNotificationItem[];
  eligibleColleagues: EligibleColleagueRider[];
  activeRide: RiderRideItem | undefined;
  reloadDashboard: () => Promise<void>;
  acceptRequest: (requestId: string) => Promise<RiderActionResult>;
  declineRequest: (requestId: string) => Promise<RiderActionResult<boolean>>;
  markArrivedAtPickup: (rideId: string) => Promise<RiderActionResult>;
  verifyAndStartRide: (rideId: string, customerOtp: string) => Promise<VerifyRideOtpResult>;
  completeRide: (
    rideId: string,
    collectionMethod?: 'qr' | 'cash' | 'pass'
  ) => Promise<RiderActionResult>;
  cancelRide: (rideId: string, reason?: string) => Promise<RiderActionResult>;
  requestPassReassignment: (payload: {
    rideId: string;
    unavailableDate: string;
    reason: string;
    mode: 'colleague' | 'dispatcher';
    targetRiderId?: string;
    targetRiderName?: string;
    note?: string;
  }) => Promise<RiderActionResult>;
}

const RiderContext = createContext<RiderContextValue | null>(null);

function extractErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof BackendNotConfiguredError) {
    return `${err.message}. Configure EXPO_PUBLIC_API_BASE_URL to connect live rider dispatch.`;
  }
  if (err instanceof Error && err.message.trim()) {
    return err.message;
  }
  return fallback;
}

/**
 * Backend-backed Rider Dashboard, Incoming Requests, My Rides, and OTP state provider.
 * Fails closed to empty/unconfigured states rather than inventing fake rider or ride records.
 */
export function RiderProvider({ children }: { children: React.ReactNode }) {
  const { user, appRole, isAuthenticated, accessToken } = useAppState();
  const acceptedRequestIds = useRef(new Set<string>());
  const startedRideIds = useRef(new Set<string>());
  const lastSocketLocAtRef = useRef(0);
  const lastHttpLocAtRef = useRef(0);

  const [isLoading, setIsLoading] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [backendError, setBackendError] = useState<string | null>(
    backendConfig.isConfigured
      ? null
      : 'Rider dispatch backend is not configured (EXPO_PUBLIC_API_BASE_URL missing).'
  );
  const [lastMissedNotice, setLastMissedNotice] = useState<string | null>(null);

  const [summary, setSummary] = useState<RiderSummaryDto>(EMPTY_SUMMARY);
  const [incomingRequests, setIncomingRequests] = useState<RiderRideItem[]>([]);
  const [rides, setRides] = useState<RiderRideItem[]>([]);
  const [notifications, setNotifications] = useState<RiderNotificationItem[]>([]);
  const [eligibleColleagues, setEligibleColleagues] = useState<EligibleColleagueRider[]>([]);

  const reloadDashboard = useCallback(async () => {
    if (!backendConfig.isConfigured) {
      setIsLoading(false);
      setIsSyncing(false);
      setSummary(EMPTY_SUMMARY);
      setIncomingRequests([]);
      setRides([]);
      setNotifications([]);
      setEligibleColleagues([]);
      setBackendError(
        'Rider dispatch backend is not configured (EXPO_PUBLIC_API_BASE_URL missing).'
      );
      return;
    }

    setIsLoading(true);
    setBackendError(null);
    try {
      const snapshot = await riderDashboardService.fetchDashboardSnapshot(user.id || undefined);
      setSummary(snapshot.summary);
      setIncomingRequests(snapshot.summary.isOnline ? snapshot.incomingRequests : []);
      setRides(snapshot.rides);
      setNotifications(snapshot.notifications);
      setEligibleColleagues(snapshot.eligibleColleagues);
    } catch (err) {
      setBackendError(extractErrorMessage(err, 'Unable to load rider dashboard from backend.'));
    } finally {
      setIsLoading(false);
    }
  }, [user.id]);

  useEffect(() => {
    if (appRole !== 'captain' || !backendConfig.isConfigured) {
      return;
    }
    let active = true;
    riderDashboardService
      .fetchDashboardSnapshot(user.id || undefined)
      .then((snapshot) => {
        if (!active) return;
        setSummary(snapshot.summary);
        setIncomingRequests(snapshot.summary.isOnline ? snapshot.incomingRequests : []);
        setRides(snapshot.rides);
        setNotifications(snapshot.notifications);
        setEligibleColleagues(snapshot.eligibleColleagues);
        setBackendError(null);
      })
      .catch((err) => {
        if (!active) return;
        setBackendError(
          extractErrorMessage(err, 'Unable to load rider dashboard from backend.')
        );
      });
    return () => {
      active = false;
    };
  }, [appRole, user.id]);

  const syncDashboardQuietly = useCallback(async () => {
    if (appRole !== 'captain' || !backendConfig.isConfigured) {
      return;
    }
    try {
      const snapshot = await riderDashboardService.fetchDashboardSnapshot(
        user.id || undefined
      );
      setSummary(snapshot.summary);
      setIncomingRequests(
        snapshot.summary.isOnline ? snapshot.incomingRequests : []
      );
      setRides(snapshot.rides);
      setNotifications(snapshot.notifications);
      setEligibleColleagues(snapshot.eligibleColleagues);
      setBackendError(null);
    } catch {
      // Preserve current state during quiet background sync.
    }
  }, [appRole, user.id]);

  const toggleOnline = useCallback(async (): Promise<RiderActionResult<boolean>> => {
    const nextOnline = !summary.isOnline;
    if (!backendConfig.isConfigured) {
      const msg =
        'Cannot change duty status: rider dispatch backend is not configured.';
      setBackendError(msg);
      return { ok: false, error: msg };
    }

    setIsSyncing(true);
    try {
      const res = await riderDashboardService.setAvailability(nextOnline);
      setSummary((prev) => ({ ...prev, isOnline: res.isOnline }));
      if (!res.isOnline) {
        setIncomingRequests([]);
      } else {
        await reloadDashboard();
      }
      return { ok: true, data: res.isOnline };
    } catch (err) {
      const msg = extractErrorMessage(err, 'Failed to update rider duty status.');
      const isConnectivityError =
        err instanceof BackendNotConfiguredError ||
        /unable to reach|network|timed out|failed to fetch/i.test(msg);
      if (isConnectivityError) {
        setBackendError(msg);
      }
      return { ok: false, error: msg };
    } finally {
      setIsSyncing(false);
    }
  }, [summary.isOnline, reloadDashboard]);

  const acceptRequest = useCallback(
    async (requestId: string): Promise<RiderActionResult> => {
      if (!summary.isOnline) {
        return { ok: false, error: 'Go ON DUTY before accepting a ride request.' };
      }
      if (acceptedRequestIds.current.has(requestId)) {
        return { ok: false, error: 'Ride acceptance already submitted.' };
      }

      const target = incomingRequests.find((r) => r.id === requestId);
      if (!target) {
        return {
          ok: false,
          missed: true,
          error: 'Order is no longer available.',
        };
      }

      if (
        target.requestExpiresAtIso &&
        Date.parse(target.requestExpiresAtIso) <= Date.now()
      ) {
        setIncomingRequests((prev) => prev.filter((r) => r.id !== requestId));
        const missedMsg = 'This ride request expired before acceptance.';
        setLastMissedNotice(missedMsg);
        return { ok: false, missed: true, error: missedMsg };
      }

      if (target.isPassRide) {
        const validity = getRiderPassValidity(target);
        if (validity !== 'active' && validity !== 'expiring_soon') {
          return {
            ok: false,
            error: `Pass booking cannot be accepted because pass status is ${validity.toUpperCase()}.`,
          };
        }
      }

      setIsSyncing(true);
      try {
        acceptedRequestIds.current.add(requestId);
        const acceptedRide = await riderDashboardService.acceptRideRequest(requestId);
        setIncomingRequests((prev) => prev.filter((r) => r.id !== requestId));
        setRides((prev) => [
          acceptedRide,
          ...prev.filter((r) => r.id !== acceptedRide.id),
        ]);
        await reloadDashboard();
        return { ok: true, data: acceptedRide };
      } catch (err) {
        acceptedRequestIds.current.delete(requestId);
        const msg = extractErrorMessage(err, 'Could not accept ride request.');
        const missed = /missed|expired|another/i.test(msg);
        if (missed) {
          setIncomingRequests((prev) => prev.filter((r) => r.id !== requestId));
          setLastMissedNotice(msg);
        }
        return { ok: false, missed, error: msg };
      } finally {
        setIsSyncing(false);
      }
    },
    [summary.isOnline, incomingRequests, reloadDashboard]
  );

  const declineRequest = useCallback(
    async (requestId: string): Promise<RiderActionResult<boolean>> => {
      setIsSyncing(true);
      try {
        await riderDashboardService.rejectRideRequest(requestId);
        setIncomingRequests((prev) => prev.filter((r) => r.id !== requestId));
        return { ok: true, data: true };
      } catch (err) {
        return {
          ok: false,
          error: extractErrorMessage(err, 'Unable to reject ride request.'),
        };
      } finally {
        setIsSyncing(false);
      }
    },
    []
  );

  const markArrivedAtPickup = useCallback(
    async (rideId: string): Promise<RiderActionResult> => {
      setIsSyncing(true);
      try {
        const updated = await riderDashboardService.markArrivedAtPickup(rideId);
        setRides((prev) =>
          prev.map((item) => (item.id === rideId ? updated : item))
        );
        return { ok: true, data: updated };
      } catch (err) {
        return {
          ok: false,
          error: extractErrorMessage(err, 'Unable to update pickup arrival status.'),
        };
      } finally {
        setIsSyncing(false);
      }
    },
    []
  );

  const verifyAndStartRide = useCallback(
    async (rideId: string, customerOtp: string): Promise<VerifyRideOtpResult> => {
      const target = rides.find((item) => item.id === rideId);
      if (!target) {
        return {
          verified: false,
          status: 'error',
          message: 'Ride record could not be found.',
        };
      }
      if (target.assignmentStatus === 'reassigned') {
        return {
          verified: false,
          status: 'unauthorized',
          message:
            'This ride has been reassigned. OTP access is revoked for your account.',
        };
      }
      if (target.status === 'cancelled') {
        return {
          verified: false,
          status: 'cancelled',
          message: 'This ride was cancelled. OTP verification is no longer valid.',
        };
      }
      if (
        (target.status !== 'active' && target.status !== 'upcoming') ||
        startedRideIds.current.has(rideId)
      ) {
        return {
          verified: false,
          status: 'error',
          message: 'This ride is already started or completed.',
        };
      }
      if (
        target.otpExpiresAtIso &&
        Date.parse(target.otpExpiresAtIso) <= Date.now()
      ) {
        return {
          verified: false,
          status: 'expired',
          message: 'Ride OTP has expired. Ask the customer to refresh their OTP screen.',
        };
      }

      const scheduledDateIso = target.scheduledAtIso?.slice(0, 10);
      if (
        target.bookingType === 'route_pass' &&
        scheduledDateIso &&
        scheduledDateIso < getLocalDateIso()
      ) {
        return {
          verified: false,
          status: 'expired',
          message:
            'This previous-day Route Pass OTP has expired. Only today’s daily OTP is valid.',
        };
      }

      const result = await rideOtpService.verifyRiderRideOtp({
        rideId,
        otp: customerOtp,
        riderId: target.assignedRiderId ?? user.id ?? '',
        bookingType: target.bookingType,
        passId: target.passId,
        scheduledDateIso,
        journeySlot: target.journeySlot,
      });

      if (!result.verified) {
        setRides((prev) =>
          prev.map((item) =>
            item.id === rideId ? { ...item, otpStatusMessage: result.message } : item
          )
        );
        return result;
      }

      startedRideIds.current.add(rideId);
      setRides((prev) =>
        prev.map((item) =>
          item.id === rideId
            ? {
                ...item,
                status: 'in_progress',
                dateLabel: 'In Progress • Heading to drop-off',
                otpStatusMessage: result.message,
              }
            : item
        )
      );
      return result;
    },
    [rides, user.id]
  );

  const completeRide = useCallback(
    async (
      rideId: string,
      collectionMethod?: 'qr' | 'cash' | 'pass'
    ): Promise<RiderActionResult> => {
      setIsSyncing(true);
      try {
        const updated = await riderDashboardService.completeAssignedRide(rideId, {
          collectionMethod,
        });
        setRides((prev) =>
          prev.map((item) => (item.id === rideId ? updated : item))
        );
        await reloadDashboard();
        return { ok: true, data: updated };
      } catch (err) {
        return {
          ok: false,
          error: extractErrorMessage(err, 'Unable to complete ride on server.'),
        };
      } finally {
        setIsSyncing(false);
      }
    },
    [reloadDashboard]
  );

  const cancelRide = useCallback(
    async (rideId: string, reason?: string): Promise<RiderActionResult> => {
      setIsSyncing(true);
      try {
        const updated = await riderDashboardService.cancelAssignedRide(rideId, reason);
        setRides((prev) =>
          prev.map((item) => (item.id === rideId ? updated : item))
        );
        return { ok: true, data: updated };
      } catch (err) {
        return {
          ok: false,
          error: extractErrorMessage(err, 'Unable to cancel ride on server.'),
        };
      } finally {
        setIsSyncing(false);
      }
    },
    []
  );

  const requestPassReassignment: RiderContextValue['requestPassReassignment'] =
    useCallback(
      async (payload) => {
        const existing = rides.find((item) => item.id === payload.rideId);
        if (
          !existing ||
          !existing.isPassRide ||
          existing.status === 'completed' ||
          existing.status === 'cancelled' ||
          existing.assignmentStatus === 'reassigned'
        ) {
          return {
            ok: false,
            error:
              'This pass booking cannot be reassigned in its current status.',
          };
        }

        setIsSyncing(true);
        try {
          const updated = await riderDashboardService.requestPassReassignment(payload);
          setRides((prev) =>
            prev.map((item) => (item.id === payload.rideId ? updated : item))
          );
          return { ok: true, data: updated };
        } catch (err) {
          return {
            ok: false,
            error: extractErrorMessage(
              err,
              'Unable to request reassignment without backend dispatch.'
            ),
          };
        } finally {
          setIsSyncing(false);
        }
      },
      [rides]
    );

  const activeRide = rides.find(
    (r) =>
      (r.status === 'active' || r.status === 'in_progress') &&
      r.assignmentStatus !== 'reassigned'
  );
  const activeRideId = activeRide?.id;

  useEffect(() => {
    if (
      appRole !== 'captain' ||
      !isAuthenticated ||
      !accessToken ||
      !backendConfig.isConfigured
    ) {
      return;
    }

    subscribeHubRoom('zone-1');
    if (activeRideId) {
      joinRideRoom(activeRideId);
    }

    const offNewReq = subscribeSocketEvent<RealtimeNewRequestEvent>(
      'ride:new_request',
      () => {
        if (summary.isOnline) {
          void syncDashboardQuietly();
        }
      }
    );
    const offClaimed = subscribeSocketEvent<{ rideId?: string }>(
      'ride:claimed',
      (payload) => {
        if (payload?.rideId) {
          setIncomingRequests((prev) =>
            prev.filter((r) => r.id !== payload.rideId)
          );
        }
      }
    );
    const offCancelled = subscribeSocketEvent<{ rideId?: string }>(
      'ride:cancelled',
      (payload) => {
        if (payload?.rideId) {
          setIncomingRequests((prev) =>
            prev.filter((r) => r.id !== payload.rideId)
          );
          void syncDashboardQuietly();
        }
      }
    );
    const offStatus = subscribeSocketEvent<RealtimeRideStatusEvent>(
      'ride:status',
      () => {
        void syncDashboardQuietly();
      }
    );
    const offNotification = subscribeSocketEvent<Record<string, any>>(
      'notification:new',
      (payload) => {
        if (!payload || (payload.roleScope && payload.roleScope !== 'captain')) {
          return;
        }
        const kindRaw = String(payload.kind ?? 'request').toLowerCase();
        const kind: RiderNotificationItem['kind'] =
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
                      : kindRaw === 'kyc' ||
                          kindRaw === 'account_status' ||
                          kindRaw === 'document_expiry'
                        ? 'kyc'
                        : 'request';
        const nextNotif: RiderNotificationItem = {
          id: String(payload.id ?? `NTF-${Date.now()}`),
          rideId: typeof payload.rideId === 'string' ? payload.rideId : undefined,
          title: String(payload.title ?? 'Captain Alert'),
          detail: String(payload.body ?? payload.detail ?? ''),
          timestampLabel: 'Just now',
          kind,
          isUnread: true,
        };
        setNotifications((prev) => [
          nextNotif,
          ...prev.filter((item) => item.id !== nextNotif.id),
        ]);
        void presentLocalNotificationAsync({
          title: nextNotif.title,
          body: nextNotif.detail,
          data: {
            rideId: nextNotif.rideId,
            roleScope: 'captain',
            screen: nextNotif.rideId ? 'RiderRideDetail' : 'RiderNotifications',
          },
        });
        if (kind === 'request' || kind === 'kyc' || kind === 'cancelled') {
          void syncDashboardQuietly();
        }
      }
    );

    return () => {
      offNewReq();
      offClaimed();
      offCancelled();
      offStatus();
      offNotification();
    };
  }, [
    accessToken,
    activeRideId,
    appRole,
    isAuthenticated,
    summary.isOnline,
    syncDashboardQuietly,
  ]);

  useEffect(() => {
    if (
      appRole !== 'captain' ||
      !isAuthenticated ||
      !backendConfig.isConfigured ||
      (!summary.isOnline && !activeRideId)
    ) {
      return;
    }

    const timer = setInterval(() => {
      void syncDashboardQuietly();
    }, 4000);
    return () => clearInterval(timer);
  }, [activeRideId, appRole, isAuthenticated, summary.isOnline, syncDashboardQuietly]);

  useEffect(() => {
    if (
      appRole !== 'captain' ||
      !isAuthenticated ||
      !backendConfig.isConfigured ||
      (!summary.isOnline && !activeRideId)
    ) {
      return;
    }

    let active = true;
    let subscription: Location.LocationSubscription | null = null;

    const pushTelemetry = (coords: Location.LocationObjectCoords) => {
      if (!active) return;
      const nowMs = Date.now();
      const heading =
        typeof coords.heading === 'number' && coords.heading >= 0
          ? coords.heading
          : undefined;
      const speedKmh =
        typeof coords.speed === 'number' && coords.speed >= 0
          ? Math.round(coords.speed * 3.6 * 10) / 10
          : undefined;

      if (nowMs - lastSocketLocAtRef.current >= 2500) {
        lastSocketLocAtRef.current = nowMs;
        emitDriverLocationTelemetry({
          latitude: coords.latitude,
          longitude: coords.longitude,
          heading,
          speedKmh,
          rideId: activeRideId,
        });
      }
      if (nowMs - lastHttpLocAtRef.current >= 6000) {
        lastHttpLocAtRef.current = nowMs;
        void riderDashboardService
          .sendLocationUpdate({
            latitude: coords.latitude,
            longitude: coords.longitude,
            heading,
            speedKmh,
            rideId: activeRideId,
          })
          .catch(() => {
            // Ignore transient GPS upload errors.
          });
      }
    };

    void (async () => {
      try {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (!active || perm.status !== 'granted') return;

        try {
          const current = await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
          });
          if (active) {
            pushTelemetry(current.coords);
          }
        } catch {
          // Ignore single initial fix failure; watcher will continue trying.
        }

        subscription = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.Balanced,
            timeInterval: 4000,
            distanceInterval: 15,
          },
          (loc) => {
            pushTelemetry(loc.coords);
          }
        );
      } catch {
        // Gracefully skip telemetry when browser/device location is unavailable.
      }
    })();

    return () => {
      active = false;
      subscription?.remove();
    };
  }, [activeRideId, appRole, isAuthenticated, summary.isOnline]);

  const clearMissedNotice = useCallback(() => setLastMissedNotice(null), []);

  return (
    <RiderContext.Provider
      value={{
        isLoading,
        isSyncing,
        isBackendConfigured: backendConfig.isConfigured,
        backendError,
        lastMissedNotice,
        clearMissedNotice,
        isOnline: summary.isOnline,
        toggleOnline,
        currentZone: summary.currentZone,
        todayEarningsInr: summary.todayEarningsInr,
        completedCount: summary.completedCount,
        acceptedCount: summary.acceptedCount,
        totalDistanceKm: summary.totalDistanceKm,
        riderRating: summary.riderRating,
        passesAcceptedToday: summary.passesAcceptedToday,
        passesAcceptedMonth: summary.passesAcceptedMonth,
        passesAcceptedTotal: summary.passesAcceptedTotal,
        lowWalletBalanceInr: summary.lowWalletBalanceInr ?? null,
        incomingRequests,
        rides,
        notifications,
        eligibleColleagues,
        activeRide,
        reloadDashboard,
        acceptRequest,
        declineRequest,
        markArrivedAtPickup,
        verifyAndStartRide,
        completeRide,
        cancelRide,
        requestPassReassignment,
      }}
    >
      {children}
    </RiderContext.Provider>
  );
}

export function useRiderState(): RiderContextValue {
  const ctx = useContext(RiderContext);
  if (!ctx) {
    throw new Error('useRiderState must be used within RiderProvider');
  }
  return ctx;
}
