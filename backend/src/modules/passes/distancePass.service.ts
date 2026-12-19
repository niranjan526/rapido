import type { PoolClient } from 'pg';
import { query, withTransaction, forUpdateClause } from '../../config/db.js';
import type { PassTier, VehicleId } from '../../config/catalog.js';
import { generatePrefixedId } from '../../utils/crypto.js';
import { BadRequestError, NotFoundError } from '../../utils/errors.js';

export type DistancePassStatus = 'ACTIVE' | 'EXHAUSTED' | 'EXPIRED' | 'INACTIVE';
export type PassCoverageStatus = 'none' | 'covered_by_pass' | 'partially_covered';

export interface DistancePassRow {
  id: string;
  customer_id: string;
  plan_id: string;
  tier: PassTier;
  vehicle_id: VehicleId;
  total_km: string;
  used_km: string;
  remaining_km: string;
  status: DistancePassStatus;
  purchased_at_iso: string;
  expires_at_iso: string;
  price_paid_inr: string;
}

function roundKm(v: number): number {
  return Math.round(Math.max(0, v) * 100) / 100;
}

export function deriveDistancePassStatus(
  pass: { status: DistancePassStatus; remainingKm: number; expiresAtIso: string },
  now = new Date()
): DistancePassStatus {
  if (pass.status === 'INACTIVE') return 'INACTIVE';
  const expMs = new Date(pass.expiresAtIso).getTime();
  if (!Number.isNaN(expMs) && expMs <= now.getTime()) return 'EXPIRED';
  if (pass.remainingKm <= 0) return 'EXHAUSTED';
  return 'ACTIVE';
}

export function toDistancePassDto(row: DistancePassRow) {
  const totalKm = roundKm(Number(row.total_km));
  const usedKm = Math.min(totalKm, roundKm(Number(row.used_km)));
  const remainingKm = roundKm(Math.max(0, totalKm - usedKm));
  const status = deriveDistancePassStatus({
    status: row.status,
    remainingKm,
    expiresAtIso: row.expires_at_iso,
  });

  const tierLabel = row.tier.charAt(0).toUpperCase() + row.tier.slice(1);
  const validUntilIso = row.expires_at_iso.slice(0, 10);

  return {
    id: row.id,
    planId: row.plan_id,
    passType: 'distance' as const,
    passName: `${tierLabel} Distance Pass`,
    tier: row.tier,
    vehicleId: row.vehicle_id,
    sourceLabel: 'All City Zones',
    destinationLabel: `Up to ${totalKm} KM`,
    ridesRemaining: Math.max(0, Math.round(remainingKm)),
    totalRides: Math.max(1, Math.round(totalKm)),
    totalKm,
    usedKm,
    remainingKm,
    status,
    purchasedAtIso: row.purchased_at_iso,
    activatedAtIso: row.purchased_at_iso,
    validUntilIso,
    expiresAtIso: row.expires_at_iso,
    savingsInr: Math.max(0, Math.round(usedKm * 10)),
    pricePaidInr: Number(row.price_paid_inr),
  };
}

export async function listDistancePasses(customerId: string) {
  const res = await query<DistancePassRow>(
    'SELECT * FROM distance_passes WHERE customer_id = $1 ORDER BY created_at DESC',
    [customerId]
  );
  return res.rows.map(toDistancePassDto);
}

export async function purchaseDistancePass(
  customerId: string,
  input: {
    planId: string;
    tier: PassTier;
    vehicleId: VehicleId;
    kmLimit: number;
    paymentMethodId: string;
    pricePaidInr?: number;
  }
) {
  if (input.kmLimit < 1 || input.kmLimit > 200) {
    throw new BadRequestError('Distance Pass kmLimit must be between 1 and 200 km.');
  }

  const durationDays = input.tier === 'daily' ? 1 : input.tier === 'weekly' ? 7 : 30;
  const perKmRate =
    input.vehicleId === 'car' || input.vehicleId === 'maxi_cab'
      ? 16
      : input.vehicleId === 'auto'
        ? 11
        : 6;
  const computedPrice = input.pricePaidInr ?? Math.round(input.kmLimit * perKmRate);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000);
  const id = generatePrefixedId('DP');

  const row = await withTransaction(async (client) => {
    if (input.paymentMethodId === 'pm-wallet' || input.paymentMethodId === 'wallet') {
      const wal = await client.query<{ id: string; balance_inr: string }>(
        `SELECT id, balance_inr FROM wallet_accounts
         WHERE user_id = $1 AND account_scope = 'customer' ${forUpdateClause()}`,
        [customerId]
      );
      const wallet = wal.rows[0];
      if (!wallet || Number(wallet.balance_inr) < computedPrice) {
        throw new BadRequestError('Insufficient Ultra Wallet balance for Distance Pass checkout.');
      }
      await client.query(
        'UPDATE wallet_accounts SET balance_inr = balance_inr - $1, updated_at = NOW() WHERE id = $2',
        [computedPrice, wallet.id]
      );
      await client.query(
        `INSERT INTO wallet_transactions (id, wallet_id, tx_type, category, title, amount_inr, reference_id)
         VALUES ($1, $2, 'debit', 'pass', $3, $4, $5)`,
        [
          generatePrefixedId('TX'),
          wallet.id,
          `Distance Pass (${input.kmLimit} km • ${input.tier})`,
          computedPrice,
          id,
        ]
      );
    }

    const inserted = await client.query<DistancePassRow>(
      `INSERT INTO distance_passes (
        id, customer_id, plan_id, tier, vehicle_id, total_km, used_km, remaining_km,
        status, purchased_at_iso, expires_at_iso, price_paid_inr
      ) VALUES ($1, $2, $3, $4, $5, $6, 0, $6, 'ACTIVE', $7, $8, $9)
      RETURNING *`,
      [
        id,
        customerId,
        input.planId,
        input.tier,
        input.vehicleId,
        input.kmLimit,
        now.toISOString(),
        expiresAt.toISOString(),
        computedPrice,
      ]
    );
    return inserted.rows[0];
  });

  return toDistancePassDto(row);
}

export async function evaluateDistanceCoverage(
  customerId: string,
  input: {
    vehicleId: VehicleId;
    quotedFareInr: number;
    routeDistanceKm?: number;
  }
) {
  const routeDistanceKm = roundKm(input.routeDistanceKm ?? 5);
  const res = await query<DistancePassRow>(
    `SELECT * FROM distance_passes
     WHERE customer_id = $1 AND vehicle_id = $2
     ORDER BY created_at DESC`,
    [customerId, input.vehicleId]
  );

  const candidates = res.rows
    .map(toDistancePassDto)
    .filter((p) => p.status === 'ACTIVE' && p.remainingKm > 0)
    .sort((a, b) => new Date(a.expiresAtIso).getTime() - new Date(b.expiresAtIso).getTime());

  const pass = candidates[0];
  if (!pass) return null;

  if (pass.remainingKm >= routeDistanceKm) {
    return {
      passId: pass.id,
      coverageStatus: 'covered_by_pass' as PassCoverageStatus,
      routeDistanceKm,
      coveredDistanceKm: routeDistanceKm,
      uncoveredDistanceKm: 0,
      uncoveredFareInr: 0,
      remainingKmAfterRide: roundKm(pass.remainingKm - routeDistanceKm),
    };
  }

  const coveredDistanceKm = pass.remainingKm;
  const uncoveredDistanceKm = roundKm(routeDistanceKm - coveredDistanceKm);
  const ratio = routeDistanceKm > 0 ? uncoveredDistanceKm / routeDistanceKm : 0;
  const uncoveredFareInr = Math.max(1, Math.round(input.quotedFareInr * ratio));

  return {
    passId: pass.id,
    coverageStatus: 'partially_covered' as PassCoverageStatus,
    routeDistanceKm,
    coveredDistanceKm,
    uncoveredDistanceKm,
    uncoveredFareInr,
    remainingKmAfterRide: 0,
  };
}

export async function applyDistancePassDeductionInTx(
  client: PoolClient,
  params: {
    tripId: string;
    passId: string;
    actualDistanceKm: number;
    idempotencyKey: string;
  }
) {
  // Strictly idempotent check via idempotency_key or trip_id
  const existing = await client.query<{
    deducted_km: string;
  }>(
    `SELECT deducted_km FROM distance_pass_deductions
     WHERE idempotency_key = $1 OR trip_id = $2 LIMIT 1`,
    [params.idempotencyKey, params.tripId]
  );

  if (existing.rowCount && existing.rowCount > 0) {
    const passRes = await client.query<DistancePassRow>(
      'SELECT * FROM distance_passes WHERE id = $1',
      [params.passId]
    );
    return {
      duplicatePrevented: true,
      deductedDistanceKm: Number(existing.rows[0].deducted_km),
      updatedPass: passRes.rows[0] ? toDistancePassDto(passRes.rows[0]) : null,
    };
  }

  const passRes = await client.query<DistancePassRow>(
    `SELECT * FROM distance_passes WHERE id = $1 ${forUpdateClause()}`,
    [params.passId]
  );
  const row = passRes.rows[0];
  if (!row) {
    throw new NotFoundError('Associated Distance Pass not found.');
  }

  const currentDto = toDistancePassDto(row);
  if (currentDto.status !== 'ACTIVE' && currentDto.remainingKm <= 0) {
    return {
      duplicatePrevented: false,
      deductedDistanceKm: 0,
      updatedPass: currentDto,
    };
  }

  const deductedKm = roundKm(Math.min(currentDto.remainingKm, Math.max(0, params.actualDistanceKm)));
  const newUsedKm = roundKm(currentDto.usedKm + deductedKm);
  const newRemainingKm = roundKm(Math.max(0, currentDto.totalKm - newUsedKm));
  const nextStatus = deriveDistancePassStatus({
    status: row.status,
    remainingKm: newRemainingKm,
    expiresAtIso: row.expires_at_iso,
  });

  const updatedRes = await client.query<DistancePassRow>(
    `UPDATE distance_passes
     SET used_km = $1, remaining_km = $2, status = $3, updated_at = NOW()
     WHERE id = $4
     RETURNING *`,
    [newUsedKm, newRemainingKm, nextStatus, params.passId]
  );

  await client.query(
    `INSERT INTO distance_pass_deductions (
      id, distance_pass_id, trip_id, idempotency_key, deducted_km, remaining_before_km, remaining_after_km
    ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      generatePrefixedId('DPD'),
      params.passId,
      params.tripId,
      params.idempotencyKey,
      deductedKm,
      currentDto.remainingKm,
      newRemainingKm,
    ]
  );

  return {
    duplicatePrevented: false,
    deductedDistanceKm: deductedKm,
    updatedPass: toDistancePassDto(updatedRes.rows[0]),
  };
}
