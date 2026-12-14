import type { ActivePass, RideOtpStatus } from '../../types';
import {
  addDaysIso,
  buildDailyRoutePassScheduleInstances,
  getLocalDateIso,
  isOtpValidForScheduledRide,
  routePassDailyRideToTripRecord,
} from '../dailyOtp';

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`DailyOtp assertion failed: ${message}`);
  }
}

export function runDailyRoutePassOtpScenarios(): {
  passed: number;
  scenarios: string[];
} {
  const scenarios: string[] = [];
  const today = new Date('2026-12-14T07:30:00');
  const todayIso = getLocalDateIso(today);
  const tomorrowIso = addDaysIso(todayIso, 1);

  const routePass: ActivePass = {
    id: 'act-pass-1',
    planId: 'pass-monthly-bike',
    passType: 'route',
    tier: 'monthly',
    vehicleId: 'bike',
    sourceLabel: 'A.P.H.B. Colony',
    destinationLabel: 'RTC Complex',
    ridesRemaining: 32,
    totalRides: 50,
    validUntilIso: '2026-12-30',
    savingsInr: 640,
  };

  // Scenario 1, 2, 9: Two daily rides (morning & evening) + next day ride get distinct instances
  const twoRideSchedule = buildDailyRoutePassScheduleInstances(routePass, {
    pickupAddress: routePass.sourceLabel,
    dropAddress: routePass.destinationLabel,
    pickupTime: '08:30 AM',
    returnTime: '05:30 PM',
    rideCount: 2,
    vehicleName: 'Bike',
    baseDate: today,
  });

  assert(
    twoRideSchedule.length === 4,
    'Morning & evening rides across Today and Tomorrow produce 4 distinct ride instances'
  );
  const todayMorning = twoRideSchedule.find(
    (r) => r.scheduledDateIso === todayIso && r.journeySlot === 'morning'
  );
  const todayEvening = twoRideSchedule.find(
    (r) => r.scheduledDateIso === todayIso && r.journeySlot === 'evening'
  );
  const tomorrowMorning = twoRideSchedule.find(
    (r) => r.scheduledDateIso === tomorrowIso && r.journeySlot === 'morning'
  );
  assert(Boolean(todayMorning && todayEvening && tomorrowMorning), 'All slots created');
  assert(
    todayMorning!.id !== todayEvening!.id,
    'Morning and evening rides on the same day have separate booking IDs for independent OTPs'
  );
  assert(
    todayMorning!.id !== tomorrowMorning!.id,
    'Today and next day rides have separate booking IDs'
  );
  assert(
    !todayMorning!.pinCode && todayMorning!.otpStatus === 'unavailable',
    'Never pre-generates or hardcodes frontend OTPs'
  );
  scenarios.push(
    '1. Morning/evening same-day and next-day Route Pass rides get distinct instances with zero hardcoded OTP'
  );

  // Simulate distinct backend-issued OTP records per scheduled instance
  const morningOtpRecord = {
    rideId: todayMorning!.id,
    otpCode: '7391',
    status: 'active' as RideOtpStatus,
    tripStatus: 'upcoming' as const,
    scheduledDateIso: todayIso,
    assignedRiderId: 'cap-1',
    expiresAtIso: '2026-12-14T12:00:00',
  };
  const eveningOtpRecord = {
    rideId: todayEvening!.id,
    otpCode: '5842',
    status: 'active' as RideOtpStatus,
    tripStatus: 'upcoming' as const,
    scheduledDateIso: todayIso,
    assignedRiderId: 'cap-1',
    expiresAtIso: '2026-12-14T21:00:00',
  };

  // Scenario 3-7: Validating OTP strictly against booking ID, date, rider & completion status
  const morningCheck = isOtpValidForScheduledRide(morningOtpRecord, {
    targetRideId: todayMorning!.id,
    todayDateIso: todayIso,
    targetRiderId: 'cap-1',
    now: today,
  });
  assert(morningCheck.valid, 'Assigned rider verifies morning OTP for morning ride');

  const crossBookingCheck = isOtpValidForScheduledRide(morningOtpRecord, {
    targetRideId: todayEvening!.id,
    todayDateIso: todayIso,
    targetRiderId: 'cap-1',
    now: today,
  });
  assert(!crossBookingCheck.valid, 'Morning OTP cannot start evening ride');

  const eveningCheck = isOtpValidForScheduledRide(eveningOtpRecord, {
    targetRideId: todayEvening!.id,
    todayDateIso: todayIso,
    targetRiderId: 'cap-1',
    now: today,
  });
  assert(
    eveningCheck.valid && eveningOtpRecord.otpCode !== morningOtpRecord.otpCode,
    'Evening ride receives and validates a separate OTP on the same day'
  );
  scenarios.push(
    '2. Morning and evening rides on the same day validate separate OTPs and reject cross-booking reuse'
  );

  // Scenario 8: Yesterday OTP rejected on next day; new day ride needs its own OTP
  const yesterdayReuseCheck = isOtpValidForScheduledRide(morningOtpRecord, {
    targetRideId: todayMorning!.id,
    todayDateIso: tomorrowIso,
    targetRiderId: 'cap-1',
    now: new Date('2026-12-15T08:00:00'),
  });
  assert(!yesterdayReuseCheck.valid, 'Yesterday OTP cannot be reused on tomorrow');

  const tomorrowOtpRecord = {
    rideId: tomorrowMorning!.id,
    otpCode: '9104',
    status: 'active' as RideOtpStatus,
    tripStatus: 'upcoming' as const,
    scheduledDateIso: tomorrowIso,
    assignedRiderId: 'cap-1',
    expiresAtIso: '2026-12-15T12:00:00',
  };
  const nextDayCheck = isOtpValidForScheduledRide(tomorrowOtpRecord, {
    targetRideId: tomorrowMorning!.id,
    todayDateIso: tomorrowIso,
    targetRiderId: 'cap-1',
    now: new Date('2026-12-15T08:00:00'),
  });
  assert(nextDayCheck.valid, 'Next day ride gets and validates its own new daily OTP');
  scenarios.push('3. Next day receives a new OTP; yesterday OTP is blocked');

  // Completed ride OTP cannot be reused
  const completedReuse = isOtpValidForScheduledRide(
    { ...morningOtpRecord, status: 'verified', tripStatus: 'completed' },
    {
      targetRideId: todayMorning!.id,
      todayDateIso: todayIso,
      targetRiderId: 'cap-1',
      now: today,
    }
  );
  assert(!completedReuse.valid, 'Completed ride OTP cannot be reused');
  scenarios.push('4. Completed ride OTP cannot be reused');

  // Reassigned / unauthorized rider blocked
  const unauthorizedRider = isOtpValidForScheduledRide(morningOtpRecord, {
    targetRideId: todayMorning!.id,
    todayDateIso: todayIso,
    targetRiderId: 'cap-unauthorized',
    now: today,
  });
  assert(!unauthorizedRider.valid, 'Unauthorized rider blocked from verifying OTP');
  const mappedTrip = routePassDailyRideToTripRecord({
    ...todayMorning!,
    pinCode: morningOtpRecord.otpCode,
    otpStatus: 'active',
  });
  assert(
    mappedTrip.bookingType === 'route_pass' &&
      mappedTrip.scheduledDateIso === todayIso &&
      mappedTrip.scheduledTimeLabel === '08:30 AM',
    'Route Pass daily ride maps cleanly to TripRecord for TripCard & TripDetail'
  );
  scenarios.push(
    '5. Unauthorized riders blocked and Route Pass TripRecord preserves bookingType + date/time'
  );

  return { passed: scenarios.length, scenarios };
}
