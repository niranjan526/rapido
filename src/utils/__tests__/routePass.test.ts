import type { ActivePass } from '../../types';
import {
  deriveRoutePassStatus,
  findActiveRoutePass,
  formatRoutePassDisplayName,
  isRoutePass,
} from '../routePass';

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`RoutePass assertion failed: ${message}`);
  }
}

export function runRoutePassVisibilityScenarios(): {
  passed: number;
  scenarios: string[];
} {
  const scenarios: string[] = [];
  const now = new Date('2026-12-14T12:00:00Z');

  const activeRoutePass: ActivePass = {
    id: 'rp-active-1',
    planId: 'pass-monthly-bike',
    passType: 'route',
    passName: 'Monthly Ultra Pass',
    tier: 'monthly',
    vehicleId: 'bike',
    sourceLabel: 'A.P.H.B. Colony',
    destinationLabel: 'RTC Complex',
    ridesRemaining: 18,
    totalRides: 50,
    validUntilIso: '2026-12-30',
    savingsInr: 450,
  };

  const distancePass: ActivePass = {
    id: 'dp-100km',
    planId: 'pass-distance-bike',
    passType: 'distance',
    passName: 'Distance Pass 100 KM',
    tier: 'monthly',
    vehicleId: 'bike',
    sourceLabel: 'Citywide',
    destinationLabel: 'All Zones',
    ridesRemaining: 0,
    totalRides: 0,
    validUntilIso: '2026-12-30',
    savingsInr: 0,
    totalKm: 100,
    usedKm: 20,
    remainingKm: 80,
    status: 'ACTIVE',
  };

  // 1. ACTIVE Route Pass displays active card with real pass name
  assert(
    deriveRoutePassStatus(activeRoutePass, now) === 'ACTIVE',
    'Valid Route Pass derives ACTIVE'
  );
  const pickedActive = findActiveRoutePass([activeRoutePass], now);
  assert(
    pickedActive?.id === 'rp-active-1' &&
      formatRoutePassDisplayName(pickedActive) === 'Monthly Ultra Pass',
    'ACTIVE Route Pass selected with actual name'
  );
  scenarios.push('1. ACTIVE Route Pass displays card with real pass name');

  // 2. EXPIRED / EXHAUSTED / INACTIVE / None hide active card -> Choose Route Pass CTA
  const expiredPass: ActivePass = {
    ...activeRoutePass,
    id: 'rp-expired',
    validUntilIso: '2026-12-10',
  };
  const exhaustedPass: ActivePass = {
    ...activeRoutePass,
    id: 'rp-exhausted',
    ridesRemaining: 0,
  };
  const inactivePass: ActivePass = {
    ...activeRoutePass,
    id: 'rp-inactive',
    status: 'INACTIVE',
  };

  assert(deriveRoutePassStatus(expiredPass, now) === 'EXPIRED', 'Expired check');
  assert(deriveRoutePassStatus(exhaustedPass, now) === 'EXHAUSTED', 'Exhausted check');
  assert(deriveRoutePassStatus(inactivePass, now) === 'INACTIVE', 'Inactive check');
  assert(
    findActiveRoutePass([expiredPass, exhaustedPass, inactivePass], now) === undefined,
    'Expired, exhausted, and inactive passes do not display as active'
  );
  assert(findActiveRoutePass([], now) === undefined, 'Empty list shows Choose Route Pass');
  scenarios.push(
    '2. EXPIRED, EXHAUSTED, INACTIVE, and empty passes hide active card and show Choose Route Pass'
  );

  // 3. Distance Pass is NEVER treated as a Route Pass
  assert(!isRoutePass(distancePass), 'Distance Pass excluded by isRoutePass');
  assert(
    findActiveRoutePass([distancePass], now) === undefined,
    'Customer with only Distance Pass does NOT see Route Pass card'
  );
  scenarios.push('3. Distance Pass is strictly excluded from Route Pass selection');

  // 4. Multiple passes -> picks valid ACTIVE Route Pass (ignoring invalid ones & Distance Pass)
  const newerActiveRoutePass: ActivePass = {
    ...activeRoutePass,
    id: 'rp-active-newer',
    passName: 'Weekly Express Route Pass',
    validUntilIso: '2027-01-15',
  };
  const multiSelected = findActiveRoutePass(
    [expiredPass, distancePass, activeRoutePass, newerActiveRoutePass],
    now
  );
  assert(
    multiSelected?.id === 'rp-active-newer',
    'Multiple passes pick the active valid Route Pass'
  );
  scenarios.push('4. Multiple passes select currently valid ACTIVE Route Pass cleanly');

  return { passed: scenarios.length, scenarios };
}
