import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { rideOtpService, type VerifyRideOtpResult } from '@/services/backendContract';
import type { PassTier, VehicleId } from '@/types';
import { getLocalDateIso } from '@/utils/dailyOtp';

export type RiderRideStatus =
  | 'requested'
  | 'active'
  | 'in_progress'
  | 'upcoming'
  | 'completed'
  | 'cancelled';

export type RiderPaymentMode = 'Cash' | 'UPI' | 'Ultra Pass';
export type RiderPassValidity =
  | 'active'
  | 'expiring_soon'
  | 'expired'
  | 'invalid'
  | 'exhausted'
  | 'unverified';
export type RiderAssignmentStatus =
  | 'assigned'
  | 'reassignment_requested'
  | 'reassignment_in_progress'
  | 'reassigned'
  | 'cancelled';

export interface RiderScheduleChange {
  previousScheduleLabel: string;
  updatedScheduleLabel: string;
  changedAtLabel: string;
}

export interface RiderAssignmentChange {
  status: RiderAssignmentStatus;
  timestampLabel: string;
  riderName?: string;
  note?: string;
}

export interface EligibleColleagueRider {
  id: string;
  name: string;
  rating: number;
  vehicle: string;
  distanceKm: number;
  status: string;
}

export const ELIGIBLE_COLLEAGUE_RIDERS: EligibleColleagueRider[] = [
  {
    id: 'col-1',
    name: 'Ramesh Yadav',
    rating: 4.9,
    vehicle: 'Honda Activa • TS 09 CD 3319',
    distanceKm: 1.2,
    status: 'Online nearby',
  },
  {
    id: 'col-2',
    name: 'Suresh Babu',
    rating: 4.8,
    vehicle: 'TVS Jupiter • TS 09 EF 7742',
    distanceKm: 1.9,
    status: 'Available for pass',
  },
  {
    id: 'col-3',
    name: 'Karthik Reddy',
    rating: 4.9,
    vehicle: 'Bajaj Pulsar • TS 09 GH 1185',
    distanceKm: 2.4,
    status: 'Verified pass captain',
  },
];

export interface RiderRideItem {
  id: string;
  customerName: string;
  customerRating: number;
  maskedPhone: string;
  pickupAddress: string;
  dropAddress: string;
  distanceKm: string;
  etaMinutes: string;
  pickupDistanceKm?: string;
  dateLabel: string;
  fareInr: number;
  bonusInr: number;
  paymentMode: RiderPaymentMode;
  isPassRide: boolean;
  assignedRiderId?: string;
  otpExpiresAtIso?: string;
  otpStatusMessage?: string;
  passTier?: PassTier;
  passActivatedAtIso?: string;
  passValidUntilIso?: string;
  passRidesRemaining?: number;
  passTitle?: string;
  scheduledAtIso?: string;
  scheduledAtLabel?: string;
  scheduleChanges?: RiderScheduleChange[];
  assignedRiderName?: string;
  assignmentStatus?: RiderAssignmentStatus;
  assignmentHistory?: RiderAssignmentChange[];
  vehicleId: VehicleId;
  vehicleLabel: string;
  status: RiderRideStatus;
  notes?: string;
}

export const RIDER_ZONE_HUBS = [
  'Hitech City, Madhapur • Hyderabad',
  '215, A.P.H.B. Colony • Srikakulam',
  'RTC Complex Junction • Balaga',
] as const;

const SAMPLE_INCOMING_REQUESTS: RiderRideItem[] = [
  {
    id: 'URR-9041',
    customerName: 'Sneha Reddy',
    customerRating: 4.9,
    maskedPhone: '+91 ••••••4218',
    pickupAddress: 'Hitech City Metro Station',
    dropAddress: 'Inorbit Mall Road, Mindspace',
    distanceKm: '5.6 km',
    etaMinutes: '14 min',
    pickupDistanceKm: '2.4 km away',
    dateLabel: 'Sample request • Just now',
    fareInr: 248,
    bonusInr: 25,
    paymentMode: 'UPI',
    isPassRide: false,
    vehicleId: 'bike',
    vehicleLabel: 'Bike',
    status: 'requested',
    notes: 'Gate 2 pickup near metro escalator',
  },
  {
    id: 'URR-9042',
    customerName: 'Kiran Verma',
    customerRating: 4.8,
    maskedPhone: '+91 ••••••7731',
    pickupAddress: 'Durgam Cheruvu Metro',
    dropAddress: 'Cyber Towers Junction',
    distanceKm: '3.8 km',
    etaMinutes: '11 min',
    pickupDistanceKm: '1.3 km away',
    dateLabel: 'Sample pass request • 1m ago',
    fareInr: 175,
    bonusInr: 30,
    paymentMode: 'Ultra Pass',
    isPassRide: true,
    passTier: 'monthly',
    passActivatedAtIso: '2026-12-01',
    passValidUntilIso: '2026-12-30',
    passRidesRemaining: 32,
    passTitle: 'Monthly Pro Pass',
    scheduledAtIso: '2026-12-14T14:30:00',
    scheduledAtLabel: 'Today • 02:30 PM',
    vehicleId: 'bike_lite',
    vehicleLabel: 'Bike Lite',
    status: 'requested',
    notes: 'Monthly Route Pass commute trip',
  },
];

export function getRiderPassValidity(
  ride: RiderRideItem,
  scheduledAtIso = ride.scheduledAtIso
): RiderPassValidity {
  if (!ride.isPassRide) return 'unverified';
  if (ride.passRidesRemaining !== undefined && ride.passRidesRemaining <= 0) {
    return 'exhausted';
  }
  if (!ride.passValidUntilIso || ride.passRidesRemaining === undefined) {
    return 'unverified';
  }

  const validityDate =
    scheduledAtIso?.slice(0, 10) ??
    `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}`;
  const isIsoDate = (value: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split('-').map(Number);
    const parsed = new Date(year, month - 1, day);
    return (
      parsed.getFullYear() === year &&
      parsed.getMonth() === month - 1 &&
      parsed.getDate() === day
    );
  };
  if (!isIsoDate(ride.passValidUntilIso) || !isIsoDate(validityDate)) {
    return 'invalid';
  }
  if (ride.passActivatedAtIso && !isIsoDate(ride.passActivatedAtIso)) {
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
  return 'active';
}

const INITIAL_RIDER_RIDES: RiderRideItem[] = [
  {
    id: 'URT-5018',
    customerName: 'Ananya Rao',
    customerRating: 4.9,
    maskedPhone: '+91 ••••••8104',
    pickupAddress: 'Madhapur Image Hospital',
    dropAddress: 'Mindspace IT Park Gate 4',
    distanceKm: '4.1 km',
    etaMinutes: '12 min',
    dateLabel: 'Today • Scheduled 06:15 PM',
    fareInr: 164,
    bonusInr: 20,
    paymentMode: 'Ultra Pass',
    isPassRide: true,
    passTier: 'monthly',
    passActivatedAtIso: '2026-12-01',
    passValidUntilIso: '2026-12-30',
    passRidesRemaining: 32,
    passTitle: 'Monthly Pro Pass',
    scheduledAtIso: '2026-12-14T18:15:00',
    scheduledAtLabel: 'Today • 06:15 PM',
    scheduleChanges: [
      {
        previousScheduleLabel: 'Today • 05:30 PM',
        updatedScheduleLabel: 'Today • 06:15 PM',
        changedAtLabel: 'Customer updated 12m ago',
      },
    ],
    assignedRiderName: 'Current Captain (You)',
    assignmentStatus: 'assigned',
    assignmentHistory: [
      {
        status: 'assigned',
        timestampLabel: 'Assigned when pass slot confirmed',
        riderName: 'Current Captain (You)',
      },
    ],
    vehicleId: 'bike',
    vehicleLabel: 'Bike',
    status: 'upcoming',
    notes: 'Scheduled pass commute — customer shifted pickup by 45 mins',
  },
  {
    id: 'URT-4821',
    customerName: 'Vikram Nair',
    customerRating: 4.8,
    maskedPhone: '+91 ••••••5520',
    pickupAddress: 'Hitech City Junction',
    dropAddress: 'Gachibowli Circle',
    distanceKm: '6.4 km',
    etaMinutes: '18 min',
    dateLabel: 'Today • 10:42 AM',
    fareInr: 248,
    bonusInr: 0,
    paymentMode: 'UPI',
    isPassRide: false,
    vehicleId: 'bike',
    vehicleLabel: 'Bike',
    status: 'completed',
  },
  {
    id: 'URT-4819',
    customerName: 'Priya Sharma',
    customerRating: 4.7,
    maskedPhone: '+91 ••••••3912',
    pickupAddress: 'Kondapur Botanical Garden',
    dropAddress: 'Madhapur Police Station',
    distanceKm: '4.9 km',
    etaMinutes: '15 min',
    dateLabel: 'Today • 09:58 AM',
    fareInr: 186,
    bonusInr: 15,
    paymentMode: 'Ultra Pass',
    isPassRide: true,
    passTier: 'monthly',
    passActivatedAtIso: '2026-12-01',
    passValidUntilIso: '2026-12-30',
    passRidesRemaining: 31,
    passTitle: 'Monthly Pro Pass',
    vehicleId: 'bike',
    vehicleLabel: 'Bike',
    status: 'completed',
  },
  {
    id: 'URT-4805',
    customerName: 'Manoj K.',
    customerRating: 4.5,
    maskedPhone: '+91 ••••••1980',
    pickupAddress: 'Jubilee Hills Checkpost',
    dropAddress: 'Banjara Hills Road No. 12',
    distanceKm: '5.2 km',
    etaMinutes: '16 min',
    dateLabel: 'Yesterday • 06:15 PM',
    fareInr: 195,
    bonusInr: 0,
    paymentMode: 'Cash',
    isPassRide: false,
    vehicleId: 'bike',
    vehicleLabel: 'Bike',
    status: 'cancelled',
    notes: 'Cancelled by customer prior to pickup',
  },
];

interface RiderContextValue {
  isOnline: boolean;
  setIsOnline: (online: boolean) => void;
  toggleOnline: () => void;
  zoneIndex: number;
  currentZone: string;
  cycleZone: () => void;
  todayEarningsInr: number;
  completedCount: number;
  totalDistanceKm: number;
  riderRating: number;
  passesAcceptedToday: number;
  incomingRequests: RiderRideItem[];
  rides: RiderRideItem[];
  activeRide: RiderRideItem | undefined;
  acceptRequest: (requestId: string) => RiderRideItem | null;
  declineRequest: (requestId: string) => void;
  refreshRequests: () => void;
  verifyAndStartRide: (rideId: string, customerOtp: string) => Promise<VerifyRideOtpResult>;
  completeRide: (rideId: string) => void;
  cancelRide: (rideId: string) => void;
  requestPassReassignment: (payload: {
    rideId: string;
    unavailableDate: string;
    reason: string;
    mode: 'colleague' | 'dispatcher';
    targetRiderName?: string;
    note?: string;
  }) => RiderRideItem | null;
}

const RiderContext = createContext<RiderContextValue | null>(null);

/**
 * Local sample state provider for Rider Dashboard, incoming ride queue, My Rides, and Ride Details.
 * Backend live dispatch & telemetry remain pending Stage 6 integration.
 */
export function RiderProvider({ children }: { children: React.ReactNode }) {
  const acceptedRequestIds = useRef(new Set<string>());
  const startedRideIds = useRef(new Set<string>());
  const [isOnline, setIsOnline] = useState(true);
  const [zoneIndex, setZoneIndex] = useState(0);
  const [todayEarningsInr, setTodayEarningsInr] = useState(1248);
  const [completedCount, setCompletedCount] = useState(12);
  const [totalDistanceKm, setTotalDistanceKm] = useState(42);
  const [passesAcceptedToday, setPassesAcceptedToday] = useState(3);
  const [incomingRequests, setIncomingRequests] = useState<RiderRideItem[]>(
    SAMPLE_INCOMING_REQUESTS
  );
  const [rides, setRides] = useState<RiderRideItem[]>(INITIAL_RIDER_RIDES);

  const toggleOnline = useCallback(() => {
    setIsOnline((prev) => !prev);
  }, []);

  const cycleZone = useCallback(() => {
    setZoneIndex((prev) => (prev + 1) % RIDER_ZONE_HUBS.length);
  }, []);

  const acceptRequest = useCallback(
    (requestId: string): RiderRideItem | null => {
      if (acceptedRequestIds.current.has(requestId)) return null;
      if (rides.some((ride) => ride.id === requestId)) return null;
      const target = incomingRequests.find((r) => r.id === requestId);
      if (!target) return null;
      if (target.isPassRide) {
        const validity = getRiderPassValidity(target);
        if (validity !== 'active' && validity !== 'expiring_soon') return null;
      }

      acceptedRequestIds.current.add(requestId);
      const acceptedRide: RiderRideItem = {
        ...target,
        status: 'active',
        dateLabel: 'Active • Accepted just now',
        assignedRiderName: 'Current Captain (You)',
        assignmentStatus: 'assigned',
        assignmentHistory: [
          ...(target.assignmentHistory ?? []),
          {
            status: 'assigned',
            timestampLabel: 'Accepted just now',
            riderName: 'Current Captain (You)',
          },
        ],
      };

      setIncomingRequests((prev) => prev.filter((r) => r.id !== requestId));
      setRides((prev) => [acceptedRide, ...prev]);
      if (target.isPassRide) {
        setPassesAcceptedToday((c) => c + 1);
      }
      return acceptedRide;
    },
    [incomingRequests, rides]
  );

  const declineRequest = useCallback((requestId: string) => {
    setIncomingRequests((prev) => prev.filter((r) => r.id !== requestId));
  }, []);

  const refreshRequests = useCallback(() => {
    setIncomingRequests((prev) => {
      const activeIds = new Set(rides.map((r) => r.id));
      const existingIds = new Set(prev.map((r) => r.id));
      const candidates = SAMPLE_INCOMING_REQUESTS.filter(
        (item) => !activeIds.has(item.id) && !existingIds.has(item.id)
      );
      if (candidates.length > 0) {
        return [...prev, ...candidates];
      }
      return [
        {
          ...SAMPLE_INCOMING_REQUESTS[0],
          id: `URR-${Math.floor(9100 + Math.random() * 800)}`,
          dateLabel: 'Sample request • Just now',
        },
      ];
    });
  }, [rides]);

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
          message: 'This ride has been reassigned. OTP access is revoked for your account.',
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
      if (target.otpExpiresAtIso && Date.parse(target.otpExpiresAtIso) <= Date.now()) {
        return {
          verified: false,
          status: 'expired',
          message: 'Ride OTP has expired. Ask the customer to refresh their OTP screen.',
        };
      }

      const scheduledDateIso = target.scheduledAtIso?.slice(0, 10);
      if (target.isPassRide && scheduledDateIso && scheduledDateIso < getLocalDateIso()) {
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
        riderId: target.assignedRiderId ?? 'RIDER-SELF-01',
        bookingType: target.isPassRide ? 'route_pass' : 'standard',
        scheduledDateIso,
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
    [rides]
  );

  const completeRide = useCallback((rideId: string) => {
    setRides((prev) => {
      const target = prev.find((r) => r.id === rideId);
      if (target && target.status !== 'completed') {
        const netEarn = target.fareInr + target.bonusInr;
        const kmNum = Math.max(1, Math.round(parseFloat(target.distanceKm) || 4));
        setTodayEarningsInr((e) => e + netEarn);
        setCompletedCount((c) => c + 1);
        setTotalDistanceKm((d) => d + kmNum);
      }
      return prev.map((item) =>
        item.id === rideId
          ? {
              ...item,
              status: 'completed',
              dateLabel: 'Completed • Just now',
            }
          : item
      );
    });
  }, []);

  const cancelRide = useCallback((rideId: string) => {
    setRides((prev) =>
      prev.map((item) =>
        item.id === rideId
          ? {
              ...item,
              status: 'cancelled',
              dateLabel: 'Cancelled • Rider updated',
              otpExpiresAtIso: undefined,
              otpStatusMessage: 'Ride cancelled. OTP invalidated.',
            }
          : item
      )
    );
  }, []);

  const requestPassReassignment: RiderContextValue['requestPassReassignment'] =
    useCallback(
      ({ rideId, unavailableDate, reason, mode, targetRiderName, note }) => {
        const existing = rides.find((item) => item.id === rideId);
        if (
          !existing ||
          !existing.isPassRide ||
          existing.status === 'completed' ||
          existing.status === 'cancelled' ||
          existing.assignmentStatus === 'reassigned'
        ) {
          return null;
        }

        const assignedReplacement =
          mode === 'colleague' && targetRiderName?.trim()
            ? targetRiderName.trim()
            : `${ELIGIBLE_COLLEAGUE_RIDERS[0].name} (${ELIGIBLE_COLLEAGUE_RIDERS[0].vehicle})`;

        const requestTimestamp = `Requested for ${unavailableDate} • ${reason}`;
        const reassignedTimestamp = 'Dispatcher reassigned • Customer & new rider notified';

        const updatedRide: RiderRideItem = {
          ...existing,
          assignedRiderId: undefined,
          assignedRiderName: assignedReplacement,
          assignmentStatus: 'reassigned',
          otpExpiresAtIso: undefined,
          otpStatusMessage: 'OTP invalidated for previous rider after reassignment.',
          dateLabel: `Reassigned • ${assignedReplacement.split(' (')[0]}`,
          assignmentHistory: [
            ...(existing.assignmentHistory ?? []),
            {
              status: 'reassignment_requested',
              timestampLabel: requestTimestamp,
              note: note?.trim() || undefined,
            },
            {
              status: 'reassigned',
              timestampLabel: reassignedTimestamp,
              riderName: assignedReplacement,
            },
          ],
        };

        setRides((prev) =>
          prev.map((item) => (item.id === rideId ? updatedRide : item))
        );
        return updatedRide;
      },
      [rides]
    );

  const activeRide = rides.find(
    (r) =>
      (r.status === 'active' || r.status === 'in_progress') &&
      r.assignmentStatus !== 'reassigned'
  );

  return (
    <RiderContext.Provider
      value={{
        isOnline,
        setIsOnline,
        toggleOnline,
        zoneIndex,
        currentZone: RIDER_ZONE_HUBS[zoneIndex],
        cycleZone,
        todayEarningsInr,
        completedCount,
        totalDistanceKm,
        riderRating: 4.9,
        passesAcceptedToday,
        incomingRequests,
        rides,
        activeRide,
        acceptRequest,
        declineRequest,
        refreshRequests,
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
