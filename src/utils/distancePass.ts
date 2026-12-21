import type {
  ActivePass,
  DistancePassRecord,
  DistancePassStatus,
  RidePassCoverage,
  TripStatus,
  VehicleId,
} from '../types';

function roundKm(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Number(Math.max(0, value).toFixed(2));
}

function parseExpiryTimestamp(validUntilIso: string): number {
  if (!validUntilIso) return Number.POSITIVE_INFINITY;
  const trimmed = validUntilIso.trim();
  const normalized =
    /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? `${trimmed}T23:59:59.999Z` : trimmed;
  const parsed = Date.parse(normalized);
  return Number.isNaN(parsed) ? Number.POSITIVE_INFINITY : parsed;
}

export function isDistancePass(pass: ActivePass): pass is DistancePassRecord {
  return (
    pass.passType === 'distance' ||
    typeof pass.totalKm === 'number' ||
    typeof pass.remainingKm === 'number'
  );
}

/**
 * Derives canonical pass lifecycle status (ACTIVE, EXHAUSTED, EXPIRED, INACTIVE)
 * while enforcing non-negative kilometer accounting.
 */
export function deriveDistancePassStatus(
  pass: Pick<
    DistancePassRecord,
    'totalKm' | 'usedKm' | 'remainingKm' | 'validUntilIso' | 'status' | 'activatedAtIso'
  >,
  now: Date = new Date()
): DistancePassStatus {
  if (pass.status === 'INACTIVE' || !pass.activatedAtIso) {
    return 'INACTIVE';
  }

  const totalKm = roundKm(pass.totalKm);
  const usedKm = Math.min(totalKm, roundKm(pass.usedKm));
  const remainingKm = roundKm(
    typeof pass.remainingKm === 'number'
      ? Math.min(pass.remainingKm, Math.max(0, totalKm - usedKm))
      : Math.max(0, totalKm - usedKm)
  );

  const expiryMs = parseExpiryTimestamp(pass.validUntilIso);
  if (expiryMs <= now.getTime()) {
    return 'EXPIRED';
  }

  if (totalKm <= 0 || remainingKm <= 0) {
    return 'EXHAUSTED';
  }

  return 'ACTIVE';
}

export function normalizeDistancePass(
  pass: DistancePassRecord & { expiresAtIso?: string; pricePaidInr?: number },
  now: Date = new Date()
): DistancePassRecord {
  const totalKm = roundKm(pass.totalKm);
  const usedKm = Math.min(totalKm, roundKm(pass.usedKm));
  const remainingKm = roundKm(Math.max(0, totalKm - usedKm));
  const purchasedAtIso = pass.purchasedAtIso ?? pass.activatedAtIso ?? '';
  const activatedAtIso = pass.activatedAtIso ?? pass.purchasedAtIso ?? '';
  const validUntilIso =
    pass.validUntilIso ||
    (pass.expiresAtIso ? pass.expiresAtIso.slice(0, 10) : '');
  const tierLabel = pass.tier
    ? `${pass.tier.charAt(0).toUpperCase()}${pass.tier.slice(1)}`
    : 'Distance';
  const passName = pass.passName || `${tierLabel} Distance Pass`;
  const status = deriveDistancePassStatus(
    {
      ...pass,
      activatedAtIso,
      validUntilIso,
      totalKm,
      usedKm,
      remainingKm,
    },
    now
  );

  return {
    ...pass,
    passType: 'distance',
    passName,
    purchasedAtIso,
    activatedAtIso,
    validUntilIso,
    sourceLabel: pass.sourceLabel || 'All City Zones',
    destinationLabel: pass.destinationLabel || `Up to ${totalKm} KM`,
    ridesRemaining:
      typeof pass.ridesRemaining === 'number'
        ? pass.ridesRemaining
        : Math.max(0, Math.round(remainingKm)),
    totalRides:
      typeof pass.totalRides === 'number'
        ? pass.totalRides
        : Math.max(1, Math.round(totalKm)),
    savingsInr:
      typeof pass.savingsInr === 'number'
        ? pass.savingsInr
        : Math.max(0, Math.round(usedKm * 10)),
    totalKm,
    usedKm,
    remainingKm,
    status,
  };
}

export function getDistancePassUsagePercent(
  pass: Pick<DistancePassRecord, 'totalKm' | 'usedKm'>
): number {
  if (pass.totalKm <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((pass.usedKm / pass.totalKm) * 100)));
}

/**
 * Selects an eligible ACTIVE Distance Pass with positive kilometer balance
 * for the requested vehicle. Never selects exhausted, expired, or inactive passes.
 */
export function findEligibleDistancePass(
  passes: ActivePass[],
  vehicleId?: VehicleId,
  now: Date = new Date()
): DistancePassRecord | undefined {
  for (const candidate of passes) {
    if (!isDistancePass(candidate)) continue;
    const normalized = normalizeDistancePass(
      {
        ...candidate,
        passType: 'distance',
        passName:
          candidate.passName ??
          `${candidate.tier.charAt(0).toUpperCase() + candidate.tier.slice(1)} Distance Pass`,
        purchasedAtIso: candidate.purchasedAtIso ?? candidate.activatedAtIso ?? '',
        activatedAtIso: candidate.activatedAtIso ?? candidate.purchasedAtIso ?? '',
        totalKm: candidate.totalKm ?? 0,
        usedKm: candidate.usedKm ?? 0,
        remainingKm:
          candidate.remainingKm ??
          Math.max(0, (candidate.totalKm ?? 0) - (candidate.usedKm ?? 0)),
        status: candidate.status ?? 'ACTIVE',
      },
      now
    );

    if (normalized.status !== 'ACTIVE' || normalized.remainingKm <= 0) {
      continue;
    }

    if (vehicleId && normalized.vehicleId && normalized.vehicleId !== vehicleId) {
      continue;
    }

    return normalized;
  }

  return undefined;
}

/**
 * Computes pass coverage preview for an eligible booking without mutating balance.
 * If rideDistanceKm is unknown (pending live distance calculation), marks pass eligibility
 * cleanly without deducting or inventing kilometers.
 */
export function evaluateRidePassCoverage(
  pass: DistancePassRecord | undefined,
  options: {
    vehicleId: VehicleId;
    baseFareInr: number;
    rideDistanceKm?: number;
    now?: Date;
  }
): RidePassCoverage | null {
  if (!pass) return null;

  const normalized = normalizeDistancePass(pass, options.now);
  if (normalized.status !== 'ACTIVE' || normalized.remainingKm <= 0) {
    return null;
  }

  if (
    options.vehicleId &&
    normalized.vehicleId &&
    normalized.vehicleId !== options.vehicleId
  ) {
    return null;
  }

  const rideKm =
    typeof options.rideDistanceKm === 'number' && options.rideDistanceKm > 0
      ? roundKm(options.rideDistanceKm)
      : undefined;

  if (typeof rideKm !== 'number') {
    return {
      passId: normalized.id,
      passName: normalized.passName,
      coverageStatus: 'covered_by_pass',
      coveredByDistancePass: true,
      bookingTypeLabel: 'Distance Pass Ride',
      deductedDistanceKm: 0,
      coveredFareInr: options.baseFareInr,
      uncoveredFareInr: 0,
      remainingPassKmAfterRide: normalized.remainingKm,
    };
  }

  const coveredKm = roundKm(Math.min(normalized.remainingKm, rideKm));
  const uncoveredKm = roundKm(Math.max(0, rideKm - coveredKm));
  const isFullCoverage = uncoveredKm === 0;
  const uncoveredFareInr = isFullCoverage
    ? 0
    : Math.max(0, Math.round(options.baseFareInr * (uncoveredKm / rideKm)));
  const coveredFareInr = Math.max(0, options.baseFareInr - uncoveredFareInr);

  return {
    passId: normalized.id,
    passName: normalized.passName,
    coverageStatus: isFullCoverage ? 'covered_by_pass' : 'partially_covered',
    coveredByDistancePass: coveredKm > 0,
    bookingTypeLabel: 'Distance Pass Ride',
    rideDistanceKm: rideKm,
    coveredDistanceKm: coveredKm,
    deductedDistanceKm: 0,
    uncoveredDistanceKm: uncoveredKm,
    coveredFareInr,
    uncoveredFareInr,
    remainingPassKmAfterRide: roundKm(normalized.remainingKm - coveredKm),
  };
}

/**
 * Applies kilometer deduction strictly on completed rides with idempotency protection.
 * Cancelled or non-completed rides never deduct kilometers, and duplicate calls for
 * the same tripId are no-ops.
 */
export function applyCompletedRideDistanceDeduction(
  pass: DistancePassRecord,
  processedTripIds: readonly string[],
  input: {
    tripId: string;
    tripStatus: TripStatus;
    actualDistanceKm: number;
    now?: Date;
  }
): {
  pass: DistancePassRecord;
  deductedDistanceKm: number;
  uncoveredDistanceKm: number;
  applied: boolean;
  duplicatePrevented: boolean;
  processedTripIds: string[];
} {
  const normalized = normalizeDistancePass(pass, input.now);

  if (input.tripStatus !== 'completed') {
    return {
      pass: normalized,
      deductedDistanceKm: 0,
      uncoveredDistanceKm: roundKm(input.actualDistanceKm),
      applied: false,
      duplicatePrevented: false,
      processedTripIds: [...processedTripIds],
    };
  }

  if (processedTripIds.includes(input.tripId)) {
    return {
      pass: normalized,
      deductedDistanceKm: 0,
      uncoveredDistanceKm: 0,
      applied: false,
      duplicatePrevented: true,
      processedTripIds: [...processedTripIds],
    };
  }

  if (normalized.status !== 'ACTIVE' || normalized.remainingKm <= 0) {
    return {
      pass: normalized,
      deductedDistanceKm: 0,
      uncoveredDistanceKm: roundKm(input.actualDistanceKm),
      applied: false,
      duplicatePrevented: false,
      processedTripIds: [...processedTripIds],
    };
  }

  const actualKm = roundKm(input.actualDistanceKm);
  const deductedDistanceKm = roundKm(Math.min(normalized.remainingKm, actualKm));
  const uncoveredDistanceKm = roundKm(Math.max(0, actualKm - deductedDistanceKm));
  const nextUsedKm = roundKm(Math.min(normalized.totalKm, normalized.usedKm + deductedDistanceKm));
  const nextRemainingKm = roundKm(Math.max(0, normalized.totalKm - nextUsedKm));

  const nextPass = normalizeDistancePass(
    {
      ...normalized,
      usedKm: nextUsedKm,
      remainingKm: nextRemainingKm,
      status: nextRemainingKm === 0 ? 'EXHAUSTED' : normalized.status,
    },
    input.now
  );

  return {
    pass: nextPass,
    deductedDistanceKm,
    uncoveredDistanceKm,
    applied: deductedDistanceKm > 0,
    duplicatePrevented: false,
    processedTripIds: [...processedTripIds, input.tripId],
  };
}
