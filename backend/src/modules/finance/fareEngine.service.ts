import { Decimal as Dec } from 'decimal.js';
import type { PricingConfig } from '@prisma/client';
import { getPrisma } from '../../db/prisma.js';
import { d, moneyNumber, moneyString, percentOf, roundMoney } from '../../utils/decimal.js';
import { NotFoundError } from '../../utils/errors.js';

export interface FareCalculationInput {
  vehicleCategory: string;
  distanceKm: number;
  durationMins: number;
  waitingMinutes?: number;
  surgeMultiplier?: number;
  tollsInr?: number;
  discountInr?: number;
  isNightTrip?: boolean;
  tripTimestamp?: Date;
}

export interface FareCalculationResult {
  pricingConfigId: string;
  baseFareInr: string;
  distanceFareInr: string;
  timeFareInr: string;
  waitingFareInr: string;
  surgeExtraInr: string;
  nightChargeInr: string;
  tollsInr: string;
  discountInr: string;
  gstTaxInr: string;
  grossFareInr: string;
  appliedSurgeMultiplier: string;
}

export function isTimeInNightWindow(
  date: Date,
  startHHMM: string,
  endHHMM: string
): boolean {
  const [sh, sm] = startHHMM.split(':').map(Number);
  const [eh, em] = endHHMM.split(':').map(Number);
  if ([sh, sm, eh, em].some(Number.isNaN)) return false;

  const mins = date.getHours() * 60 + date.getMinutes();
  const start = sh * 60 + sm;
  const end = eh * 60 + em;

  if (start <= end) {
    return mins >= start && mins < end;
  }
  // Wraps past midnight (e.g. 23:00 to 05:00)
  return mins >= start || mins < end;
}

export function calculateFareFromConfig(
  cfg: PricingConfig,
  input: FareCalculationInput
): FareCalculationResult {
  const distanceKm = Dec.max(0, d(input.distanceKm));
  const durationMins = Dec.max(0, d(input.durationMins));
  const baseDistanceKm = d(cfg.baseDistanceKm);

  const baseFare = roundMoney(cfg.baseFareInr);
  const billableExtraKm = Dec.max(0, distanceKm.minus(baseDistanceKm));
  const distanceFare = roundMoney(billableExtraKm.mul(d(cfg.perKmRateInr)));
  const timeFare = roundMoney(durationMins.mul(d(cfg.perMinuteRateInr)));

  const billableWaitMins = Math.max(0, (input.waitingMinutes ?? 0) - cfg.freeWaitingMinutes);
  const waitingFare = roundMoney(d(billableWaitMins).mul(d(cfg.waitingChargePerMinInr)));

  const rawSubtotal = baseFare.plus(distanceFare).plus(timeFare).plus(waitingFare);
  const minApplied = Dec.max(rawSubtotal, d(cfg.minimumFareInr));

  const requestedSurge = d(input.surgeMultiplier ?? 1);
  const surgeMin = d(cfg.surgeMultiplierMin);
  const surgeMax = d(cfg.surgeMultiplierMax);
  const clampedSurge = Dec.min(surgeMax, Dec.max(surgeMin, requestedSurge));
  const surgeExtra = roundMoney(minApplied.mul(clampedSurge.minus(1)));

  const nightApplies =
    input.isNightTrip ??
    isTimeInNightWindow(input.tripTimestamp ?? new Date(), cfg.nightWindowStart, cfg.nightWindowEnd);
  const nightCharge = nightApplies ? percentOf(minApplied, cfg.nightChargePercent) : d(0);

  const tolls = roundMoney(Math.max(0, input.tollsInr ?? 0));
  const discount = roundMoney(Math.max(0, input.discountInr ?? 0));

  const preDiscount = minApplied.plus(surgeExtra).plus(nightCharge).plus(tolls);
  const taxableAmount = Dec.max(0, preDiscount.minus(discount));
  const gstTax = percentOf(taxableAmount, cfg.gstPercent);
  const grossFare = roundMoney(taxableAmount.plus(gstTax));

  return {
    pricingConfigId: cfg.id,
    baseFareInr: moneyString(baseFare),
    distanceFareInr: moneyString(distanceFare),
    timeFareInr: moneyString(timeFare),
    waitingFareInr: moneyString(waitingFare),
    surgeExtraInr: moneyString(surgeExtra),
    nightChargeInr: moneyString(nightCharge),
    tollsInr: moneyString(tolls),
    discountInr: moneyString(discount),
    gstTaxInr: moneyString(gstTax),
    grossFareInr: moneyString(grossFare),
    appliedSurgeMultiplier: clampedSurge.toFixed(2),
  };
}

export function calculateDriverEarningsFromFare(params: {
  cfg: PricingConfig;
  grossFareInr: string;
  gstTaxInr: string;
  bookingType: string;
  accessPassActive: boolean;
  bonusInr?: number;
  incentiveInr?: number;
}) {
  const gross = d(params.grossFareInr);
  const gst = d(params.gstTaxInr);
  const commissionableFare = Dec.max(0, gross.minus(gst));

  const isPassRide = params.bookingType === 'route_pass' || params.bookingType === 'distance_pass';
  const accessPassWaivesCommission =
    params.accessPassActive && (!isPassRide || params.cfg.accessPassAppliesToPassRides);

  const platformCommission = accessPassWaivesCommission
    ? d(0)
    : percentOf(commissionableFare, params.cfg.commissionPercent);

  const bonus = roundMoney(params.bonusInr ?? 0);
  const passIncentive = isPassRide
    ? roundMoney(params.incentiveInr ?? Number(params.cfg.passRideIncentiveDefaultInr))
    : roundMoney(params.incentiveInr ?? 0);

  const netEarning = roundMoney(
    Dec.max(0, commissionableFare.minus(platformCommission).plus(bonus).plus(passIncentive))
  );

  return {
    grossFareInr: moneyString(commissionableFare),
    gstTaxInr: moneyString(gst),
    commissionPercent: accessPassWaivesCommission ? '0.00' : d(params.cfg.commissionPercent).toFixed(2),
    platformCommissionInr: moneyString(platformCommission),
    bonusInr: moneyString(bonus),
    incentiveInr: moneyString(passIncentive),
    netEarningInr: moneyString(netEarning),
    waivedByAccessPass: accessPassWaivesCommission,
  };
}

export const fareEngineService = {
  async getPricingConfig(vehicleCategory: string): Promise<PricingConfig> {
    const cfg = await getPrisma().pricingConfig.findUnique({
      where: { vehicleCategory },
    });
    if (!cfg) {
      throw new NotFoundError(`Pricing configuration not found for '${vehicleCategory}'.`);
    }
    return cfg;
  },

  async listAllPricingConfigs() {
    const rows = await getPrisma().pricingConfig.findMany({
      where: { isActive: true },
      orderBy: { minimumFareInr: 'asc' },
    });
    return rows.map((r) => ({
      ...r,
      baseFareInr: moneyNumber(r.baseFareInr),
      baseDistanceKm: moneyNumber(r.baseDistanceKm),
      perKmRateInr: moneyNumber(r.perKmRateInr),
      perMinuteRateInr: moneyNumber(r.perMinuteRateInr),
      waitingChargePerMinInr: moneyNumber(r.waitingChargePerMinInr),
      minimumFareInr: moneyNumber(r.minimumFareInr),
      commissionPercent: moneyNumber(r.commissionPercent),
      cancellationFeeInr: moneyNumber(r.cancellationFeeInr),
      accessPassFeeInr: moneyNumber(r.accessPassFeeInr),
      gstPercent: moneyNumber(r.gstPercent),
      nightChargePercent: moneyNumber(r.nightChargePercent),
      surgeMultiplierMin: moneyNumber(r.surgeMultiplierMin),
      surgeMultiplierMax: moneyNumber(r.surgeMultiplierMax),
    }));
  },

  async estimateRateCard(input: FareCalculationInput & { accessPassActive?: boolean }) {
    const cfg = await this.getPricingConfig(input.vehicleCategory);
    const fare = calculateFareFromConfig(cfg, input);
    const earnings = calculateDriverEarningsFromFare({
      cfg,
      grossFareInr: fare.grossFareInr,
      gstTaxInr: fare.gstTaxInr,
      bookingType: 'standard',
      accessPassActive: input.accessPassActive ?? false,
    });
    return { fare, earnings };
  },
};
