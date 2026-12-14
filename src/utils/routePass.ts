import type { ActivePass, DistancePassStatus } from '../types';

export type PassLifecycleStatus = DistancePassStatus;

function parsePassExpiryMs(validUntilIso: string): number {
  if (!validUntilIso) return Number.POSITIVE_INFINITY;
  const trimmed = validUntilIso.trim();
  const normalized =
    /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? `${trimmed}T23:59:59.999Z` : trimmed;
  const parsed = Date.parse(normalized);
  return Number.isNaN(parsed) ? Number.POSITIVE_INFINITY : parsed;
}

/**
 * Returns true only for Route Passes. Strictly excludes Distance Passes
 * so Distance Pass balances never trigger Route Pass UI cards.
 */
export function isRoutePass(pass: ActivePass): boolean {
  if (pass.passType === 'distance') return false;
  if (typeof pass.totalKm === 'number' || typeof pass.remainingKm === 'number') {
    return false;
  }
  return true;
}

/**
 * Validates Route Pass lifecycle status: ACTIVE, EXPIRED, EXHAUSTED, or INACTIVE.
 */
export function deriveRoutePassStatus(
  pass: ActivePass,
  now: Date = new Date()
): PassLifecycleStatus {
  if (!isRoutePass(pass)) {
    return 'INACTIVE';
  }

  if (pass.status === 'INACTIVE') {
    return 'INACTIVE';
  }

  const expiryMs = parsePassExpiryMs(pass.validUntilIso);
  if (pass.status === 'EXPIRED' || expiryMs <= now.getTime()) {
    return 'EXPIRED';
  }

  if (
    pass.status === 'EXHAUSTED' ||
    (!pass.hasUnlimitedRides && pass.ridesRemaining <= 0)
  ) {
    return 'EXHAUSTED';
  }

  return 'ACTIVE';
}

export function formatRoutePassDisplayName(pass: ActivePass): string {
  if (pass.passName?.trim()) {
    return pass.passName.trim();
  }
  const tierLabel = pass.tier.charAt(0).toUpperCase() + pass.tier.slice(1);
  return `${tierLabel} Ultra Pass`;
}

/**
 * Identifies the currently valid ACTIVE Route Pass from a customer's passes.
 * Ignores Distance Passes as well as EXPIRED, EXHAUSTED, and INACTIVE passes.
 * If multiple ACTIVE Route Passes exist, selects the one with the latest validity.
 */
export function findActiveRoutePass(
  passes: ActivePass[],
  now: Date = new Date()
): ActivePass | undefined {
  const activeRoutePasses = passes.filter(
    (pass) => isRoutePass(pass) && deriveRoutePassStatus(pass, now) === 'ACTIVE'
  );

  if (activeRoutePasses.length === 0) {
    return undefined;
  }

  if (activeRoutePasses.length === 1) {
    return activeRoutePasses[0];
  }

  return [...activeRoutePasses].sort((a, b) => {
    const expiryDiff =
      parsePassExpiryMs(b.validUntilIso) - parsePassExpiryMs(a.validUntilIso);
    if (expiryDiff !== 0) return expiryDiff;
    return (b.ridesRemaining ?? 0) - (a.ridesRemaining ?? 0);
  })[0];
}
