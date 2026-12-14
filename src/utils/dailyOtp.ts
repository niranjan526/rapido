import type {
  ActivePass,
  JourneySlot,
  RideOtpStatus,
  RoutePassDailyRide,
  TripRecord,
  TripStatus,
} from '../types';

/**
 * Formats a Date into local YYYY-MM-DD so daily OTP scopes align cleanly
 * with the customer's scheduled calendar day.
 */
export function getLocalDateIso(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysIso(dateIso: string, deltaDays: number): string {
  const base = /^\d{4}-\d{2}-\d{2}$/.test(dateIso)
    ? new Date(`${dateIso}T00:00:00`)
    : new Date();
  const next = new Date(base);
  next.setDate(next.getDate() + deltaDays);
  return getLocalDateIso(next);
}

/**
 * Deterministic ride-instance identifier scoped strictly to
 * (passId, scheduledDateIso, journeySlot). Ensures every daily ride
 * and every morning/evening leg has an independent OTP scope.
 */
export function buildRoutePassRideInstanceId(input: {
  passId: string;
  scheduledDateIso: string;
  journeySlot: JourneySlot;
}): string {
  return `RP-${input.passId}-${input.scheduledDateIso}-${input.journeySlot}`;
}

export function formatScheduledDateTimeLabel(input: {
  scheduledDateIso?: string;
  scheduledTimeLabel?: string;
  journeySlot?: JourneySlot;
  todayIso?: string;
}): string | null {
  const { scheduledDateIso, scheduledTimeLabel, journeySlot, todayIso } = input;
  if (!scheduledDateIso && !scheduledTimeLabel) return null;

  const refToday = todayIso ?? getLocalDateIso();
  const tomorrowIso = addDaysIso(refToday, 1);

  let datePart = scheduledDateIso ?? '';
  if (scheduledDateIso === refToday) {
    datePart = `Today (${scheduledDateIso})`;
  } else if (scheduledDateIso === tomorrowIso) {
    datePart = `Tomorrow (${scheduledDateIso})`;
  }

  const slotLabel =
    journeySlot === 'morning'
      ? 'Morning Ride'
      : journeySlot === 'evening'
        ? 'Evening Ride'
        : journeySlot === 'single'
          ? 'Daily Ride'
          : '';

  return [datePart, scheduledTimeLabel, slotLabel].filter(Boolean).join(' • ');
}

/**
 * Builds distinct daily Route Pass ride instances for Today and Tomorrow
 * without hardcoding or fabricating any OTP strings locally.
 */
export function buildDailyRoutePassScheduleInstances(
  pass: ActivePass,
  options: {
    pickupAddress: string;
    dropAddress: string;
    pickupTime: string;
    returnTime?: string;
    rideCount: 1 | 2;
    vehicleName: string;
    baseDate?: Date;
  }
): RoutePassDailyRide[] {
  const baseDate = options.baseDate ?? new Date();
  const todayIso = getLocalDateIso(baseDate);
  const tomorrowIso = addDaysIso(todayIso, 1);
  const passTitle = `${pass.tier.charAt(0).toUpperCase() + pass.tier.slice(1)} Route Pass`;

  const dates = [todayIso, tomorrowIso];
  const slots: { slot: JourneySlot; time: string; pickup: string; drop: string }[] =
    options.rideCount === 2
      ? [
          {
            slot: 'morning',
            time: options.pickupTime,
            pickup: options.pickupAddress,
            drop: options.dropAddress,
          },
          {
            slot: 'evening',
            time: options.returnTime || '05:30 PM',
            pickup: options.dropAddress,
            drop: options.pickupAddress,
          },
        ]
      : [
          {
            slot: 'single',
            time: options.pickupTime,
            pickup: options.pickupAddress,
            drop: options.dropAddress,
          },
        ];

  const instances: RoutePassDailyRide[] = [];
  for (const dateIso of dates) {
    for (const s of slots) {
      instances.push({
        id: buildRoutePassRideInstanceId({
          passId: pass.id,
          scheduledDateIso: dateIso,
          journeySlot: s.slot,
        }),
        passId: pass.id,
        passTitle,
        bookingType: 'route_pass',
        scheduledDateIso: dateIso,
        scheduledTimeLabel: s.time,
        journeySlot: s.slot,
        pickupAddress: s.pickup,
        dropAddress: s.drop,
        vehicleId: pass.vehicleId,
        vehicleName: options.vehicleName,
        driverName: 'Rajesh Kumar',
        assignedRiderId: 'cap-1',
        vehiclePlate: 'AP 30 UR 4829',
        status: 'upcoming',
        otpStatus: 'unavailable',
        otpUnavailableReason:
          'Daily ride OTP requires backend generation (EXPO_PUBLIC_API_BASE_URL is not configured).',
      });
    }
  }
  return instances;
}

/**
 * Validates whether a backend-issued OTP record is strictly valid for the
 * target booking, date, ride status, and currently assigned rider.
 */
export function isOtpValidForScheduledRide(
  record: {
    rideId: string;
    otpCode: string | null;
    status: RideOtpStatus;
    tripStatus?: TripStatus;
    scheduledDateIso?: string;
    assignedRiderId?: string;
    expiresAtIso?: string;
  },
  context: {
    targetRideId: string;
    todayDateIso: string;
    targetRiderId?: string;
    now?: Date;
  }
): { valid: boolean; reason?: string } {
  const now = context.now ?? new Date();

  if (!record.otpCode) {
    return { valid: false, reason: 'No active OTP issued for this ride.' };
  }
  if (record.rideId !== context.targetRideId) {
    return { valid: false, reason: 'OTP does not match this booking ID.' };
  }
  if (record.status === 'verified' || record.tripStatus === 'completed') {
    return {
      valid: false,
      reason: 'OTP already used for a completed ride and cannot be reused.',
    };
  }
  if (
    record.status === 'cancelled' ||
    record.tripStatus === 'cancelled'
  ) {
    return {
      valid: false,
      reason: 'Ride was cancelled; OTP is invalidated.',
    };
  }
  if (record.status === 'reassigned') {
    return {
      valid: false,
      reason: 'Ride was reassigned; OTP is restricted to the newly assigned rider.',
    };
  }
  if (
    record.assignedRiderId &&
    context.targetRiderId &&
    record.assignedRiderId !== context.targetRiderId
  ) {
    return {
      valid: false,
      reason: 'Unauthorized rider: OTP belongs to a different assigned rider.',
    };
  }
  if (
    record.scheduledDateIso &&
    record.scheduledDateIso !== context.todayDateIso
  ) {
    return {
      valid: false,
      reason: `OTP is scoped to ${record.scheduledDateIso} and cannot be used on ${context.todayDateIso}.`,
    };
  }
  if (record.expiresAtIso && Date.parse(record.expiresAtIso) <= now.getTime()) {
    return { valid: false, reason: 'Ride OTP has expired.' };
  }
  if (record.status !== 'active') {
    return { valid: false, reason: `OTP status is ${record.status}.` };
  }

  return { valid: true };
}

export function routePassDailyRideToTripRecord(
  ride: RoutePassDailyRide
): TripRecord {
  const formatted =
    formatScheduledDateTimeLabel({
      scheduledDateIso: ride.scheduledDateIso,
      scheduledTimeLabel: ride.scheduledTimeLabel,
      journeySlot: ride.journeySlot,
    }) ?? ride.scheduledTimeLabel;

  return {
    id: ride.id,
    dateLabel: formatted,
    pickupAddress: ride.pickupAddress,
    dropAddress: ride.dropAddress,
    vehicleName: ride.vehicleName,
    vehicleId: ride.vehicleId,
    fareInr: 0,
    status: ride.status,
    bookingType: 'route_pass',
    passId: ride.passId,
    scheduledDateIso: ride.scheduledDateIso,
    scheduledTimeLabel: ride.scheduledTimeLabel,
    journeySlot: ride.journeySlot,
    driverName: ride.driverName,
    assignedRiderId: ride.assignedRiderId,
    vehiclePlate: ride.vehiclePlate,
    pinCode: ride.pinCode,
    otpStatus: ride.otpStatus,
    otpExpiresAtIso: ride.otpExpiresAtIso,
    otpVerifiedAtIso: ride.otpVerifiedAtIso,
    otpUnavailableReason: ride.otpUnavailableReason,
    paymentLabel: ride.passTitle,
  };
}
