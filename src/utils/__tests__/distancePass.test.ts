import type { DistancePassRecord, TripRecord } from '../../types';
import {
  applyCompletedRideDistanceDeduction,
  deriveDistancePassStatus,
  evaluateRidePassCoverage,
  findEligibleDistancePass,
  getDistancePassUsagePercent,
  normalizeDistancePass,
} from '../distancePass';

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`DistancePass assertion failed: ${message}`);
  }
}

export function runDistancePassScenarios(): {
  passed: number;
  scenarios: string[];
} {
  const now = new Date('2026-12-14T12:00:00Z');
  const scenarios: string[] = [];

  const initialPass: DistancePassRecord = normalizeDistancePass(
    {
      id: 'dist-pass-1',
      planId: 'pass-monthly-bike',
      passType: 'distance',
      passName: 'Monthly Distance Pass',
      tier: 'monthly',
      vehicleId: 'bike',
      sourceLabel: 'Citywide',
      destinationLabel: 'All Zones',
      ridesRemaining: 0,
      totalRides: 0,
      purchasedAtIso: '2026-12-01T08:00:00Z',
      activatedAtIso: '2026-12-01T08:05:00Z',
      validUntilIso: '2026-12-30',
      savingsInr: 0,
      totalKm: 100,
      usedKm: 0,
      remainingKm: 100,
      status: 'ACTIVE',
    },
    now
  );

  let currentPass = initialPass;
  let processedIds: string[] = [];

  // Scenario 1: Active 100 KM pass + 10 KM ride -> auto-covered & PASS COVERED
  const eligible1 = findEligibleDistancePass([currentPass], 'bike', now);
  assert(Boolean(eligible1), 'Scenario 1: Eligible active Distance Pass found');
  const cov1 = evaluateRidePassCoverage(eligible1, {
    vehicleId: 'bike',
    baseFareInr: 60,
    rideDistanceKm: 10,
    now,
  });
  assert(cov1?.coveredByDistancePass === true, 'Scenario 1: Ride marked covered');
  assert(cov1?.coverageStatus === 'covered_by_pass', 'Scenario 1: Full coverage');
  assert(cov1?.coveredDistanceKm === 10, 'Scenario 1: 10 KM covered');
  assert(cov1?.uncoveredDistanceKm === 0, 'Scenario 1: 0 KM uncovered');
  assert(cov1?.uncoveredFareInr === 0, 'Scenario 1: Extra fare is 0');
  scenarios.push('1. 100 KM active pass covers 10 KM ride automatically');

  // Scenario 2: Complete 10 KM ride -> deducts 10 KM cleanly + blocks duplicate completion
  const ded1 = applyCompletedRideDistanceDeduction(currentPass, processedIds, {
    tripId: 'TRIP-1',
    tripStatus: 'completed',
    actualDistanceKm: 10,
    now,
  });
  currentPass = ded1.pass;
  processedIds = ded1.processedTripIds;
  assert(ded1.applied && ded1.deductedDistanceKm === 10, 'Scenario 2: 10 KM deducted');
  assert(currentPass.usedKm === 10 && currentPass.remainingKm === 90, 'Scenario 2: 90 KM remaining');
  assert(getDistancePassUsagePercent(currentPass) === 10, 'Scenario 2: 10% used');

  const dupAttempt = applyCompletedRideDistanceDeduction(currentPass, processedIds, {
    tripId: 'TRIP-1',
    tripStatus: 'completed',
    actualDistanceKm: 10,
    now,
  });
  assert(dupAttempt.duplicatePrevented && dupAttempt.deductedDistanceKm === 0, 'Scenario 2: Duplicate deduction blocked');
  assert(dupAttempt.pass.remainingKm === 90, 'Scenario 2: Remaining stayed 90 KM');
  scenarios.push('2. Completed ride deducts 10 KM once & prevents duplicate deduction');

  // Scenario 3: Next eligible ride uses remaining balance (85 KM ride -> 5 KM left)
  const ded2 = applyCompletedRideDistanceDeduction(currentPass, processedIds, {
    tripId: 'TRIP-2',
    tripStatus: 'completed',
    actualDistanceKm: 85,
    now,
  });
  currentPass = ded2.pass;
  processedIds = ded2.processedTripIds;
  assert(currentPass.usedKm === 95 && currentPass.remainingKm === 5, 'Scenario 3: 5 KM remaining');
  assert(currentPass.status === 'ACTIVE', 'Scenario 3: Pass still ACTIVE');
  scenarios.push('3. Sequential ride deducts 85 KM leaving 5 KM remaining');

  // Scenario 6 check before exhaustion: Cancelled ride does NOT deduct KM
  const cancelledAttempt = applyCompletedRideDistanceDeduction(currentPass, processedIds, {
    tripId: 'TRIP-CANCEL',
    tripStatus: 'cancelled',
    actualDistanceKm: 12,
    now,
  });
  assert(!cancelledAttempt.applied && cancelledAttempt.deductedDistanceKm === 0, 'Scenario 6: Cancelled ride skips deduction');
  assert(cancelledAttempt.pass.remainingKm === 5, 'Scenario 6: Remaining untouched at 5 KM');
  scenarios.push('4. Cancelled ride does not deduct kilometers');

  // Scenario 4: Only 5 KM remaining & booking 12 KM -> partial coverage + uncovered portion
  const partialCov = evaluateRidePassCoverage(currentPass, {
    vehicleId: 'bike',
    baseFareInr: 120,
    rideDistanceKm: 12,
    now,
  });
  assert(partialCov?.coverageStatus === 'partially_covered', 'Scenario 4: Partial coverage detected');
  assert(partialCov?.coveredDistanceKm === 5, 'Scenario 4: 5 KM covered');
  assert(partialCov?.uncoveredDistanceKm === 7, 'Scenario 4: 7 KM uncovered');
  assert(partialCov?.uncoveredFareInr === 70, 'Scenario 4: Uncovered fare pro-rated from quote');
  assert(partialCov?.remainingPassKmAfterRide === 0, 'Scenario 4: Remaining balance 0 KM');

  const ded3 = applyCompletedRideDistanceDeduction(currentPass, processedIds, {
    tripId: 'TRIP-3',
    tripStatus: 'completed',
    actualDistanceKm: 12,
    now,
  });
  currentPass = ded3.pass;
  processedIds = ded3.processedTripIds;
  assert(ded3.deductedDistanceKm === 5 && ded3.uncoveredDistanceKm === 7, 'Scenario 4: Deducted 5 KM, uncovered 7 KM');
  assert(currentPass.remainingKm === 0 && currentPass.usedKm === 100, 'Scenario 4: Never goes negative');
  assert(currentPass.status === 'EXHAUSTED', 'Scenario 5: Status transitions to EXHAUSTED');
  scenarios.push('5. Partial coverage (5/12 KM) clamps at 0 KM & transitions to EXHAUSTED');

  // Scenario 5 & 8: Exhausted pass stops auto-applying; normal ride uses standard payment
  const eligibleAfterExhaustion = findEligibleDistancePass([currentPass], 'bike', now);
  assert(eligibleAfterExhaustion === undefined, 'Scenario 5: Exhausted pass excluded');
  const covAfterExhaustion = evaluateRidePassCoverage(eligibleAfterExhaustion, {
    vehicleId: 'bike',
    baseFareInr: 80,
    rideDistanceKm: 8,
    now,
  });
  assert(covAfterExhaustion === null, 'Scenario 8: Normal booking not marked pass-covered');
  scenarios.push('6. Exhausted pass stops applying & leaves normal bookings unaffected');

  // Scenario 7: Refresh / reload roundtrip preserves exact balance & coverage status
  const serializedPass = JSON.stringify(currentPass);
  const restoredPass = normalizeDistancePass(
    JSON.parse(serializedPass) as DistancePassRecord,
    now
  );
  assert(restoredPass.status === 'EXHAUSTED' && restoredPass.remainingKm === 0, 'Scenario 7: Reload preserves EXHAUSTED state');
  const sampleCoveredTrip: TripRecord = {
    id: 'TRIP-1',
    dateLabel: 'Today',
    pickupAddress: 'Pickup',
    dropAddress: 'Drop',
    vehicleName: 'Bike',
    vehicleId: 'bike',
    fareInr: 0,
    status: 'completed',
    coveredByDistancePass: true,
    passCoverage: cov1 ?? undefined,
  };
  const restoredTrip = JSON.parse(JSON.stringify(sampleCoveredTrip)) as TripRecord;
  assert(restoredTrip.passCoverage?.coverageStatus === 'covered_by_pass', 'Scenario 7: Reload preserves coverage metadata');
  scenarios.push('7. Serialized pass & covered booking survive refresh/reopen');

  // Bonus expiry status verification
  const expiredStatus = deriveDistancePassStatus(
    {
      ...initialPass,
      validUntilIso: '2026-12-10',
    },
    now
  );
  assert(expiredStatus === 'EXPIRED', 'Expired pass resolves to EXPIRED');
  scenarios.push('8. Expired pass date resolves to EXPIRED cleanly');

  return { passed: scenarios.length, scenarios };
}
