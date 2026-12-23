import type { PricingConfig } from '@prisma/client';
import { Decimal as Dec } from 'decimal.js';
import { d, moneyString, percentOf, roundMoney } from '../../utils/decimal.js';

export interface FareCalculationInput {
  vehicleCategory: string;
  distanceKm: number;
  durationMins: number;
  waitingMinutes?: number;
  surgeMultiplier?: number;
  tollsInr?: number;
  discountInr?: number;
  isNightTrip?: boolean;
  tripAt?: Date;
}

export interface FareCalculationResult {
  vehicleCategory: string;
  baseFareInr: string;
  distanceFareInr: string;
  timeFareInr: string;
  waitingFareInr: string;
  appliedSurgeMultiplier: string;
  surgeExtraInr: string;
  nightChargeInr: string;
  tollsInr: string;
  discountInr: string;
  gstTaxInr: string;
  exGstFareInr: string;
  grossFareInr: string;
  formulaNotes: string;
}

function parseHHMMToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr ?? 0);
  const m = Number(mStr ?? 0);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

export function isTimeInNightWindow(date: Date, startHHMM: string, endHHMM: string): boolean {
  const mins = date.getHours() * 60 + date.getMinutes();
  const start = parseHHMMToMinutes(startHHMM);
  const end = parseHHMMToMinutes(endHHMM);
  if (start <= end) {
    return mins >= start && mins < end;
  }
  return mins >= start || mins < end;
}

export function calculateFareFromConfig(
  cfg: PricingConfig,
  input: FareCalculationInput
): FareCalculationResult {
  const baseFare = roundMoney(cfg.baseFareInr);
  const baseDist = d(cfg.baseDistanceKm);
  const dist = Dec.max(d(input.distanceKm), d(0));
  const extraDist = Dec.max(dist.minus(baseDist), d(0));
  const distanceFare = roundMoney(extraDist.mul(d(cfg.perKmRateInr)));

  const dur = Dec.max(d(input.durationMins), d(0));
  const timeFare = roundMoney(dur.mul(d(cfg.perMinuteRateInr)));

  const waitTotal = Math.max(0, input.waitingMinutes ?? 0);
  const billableWait = Math.max(0, waitTotal - cfg.freeWaitingMinutes);
  const waitingFare = roundMoney(d(billableWait).mul(d(cfg.waitingChargePerMinInr)));

  const rawSubtotal = baseFare.plus(distanceFare).plus(timeFare).plus(waitingFare);
  const minFare = roundMoney(cfg.minimumFareInr);
  const subtotal = Dec.max(rawSubtotal, minFare);

  const requestedSurge = d(input.surgeMultiplier ?? 1);
  const surgeMin = d(cfg.surgeMultiplierMin);
  const surgeMax = d(cfg.surgeMultiplierMax);
  const appliedSurge = Dec.min(Dec.max(requestedSurge, surgeMin), surgeMax).toDecimalPlaces(
    2,
    Dec.ROUND_HALF_UP
  );
  const surgeExtra = roundMoney(subtotal.mul(appliedSurge.minus(1)));

  const isNight =
    input.isNightTrip !== undefined
      ? input.isNightTrip
      : isTimeInNightWindow(input.tripAt ?? new Date(), cfg.nightWindowStart, cfg.nightWindowEnd);
  const nightCharge = isNight ? percentOf(subtotal, cfg.nightChargePercent) : d(0);

  const tolls = roundMoney(Math.max(0, input.tollsInr ?? 0));
  const discount = roundMoney(Math.max(0, input.discountInr ?? 0));

  const taxable = Dec.max(
    subtotal.plus(surgeExtra).plus(nightCharge).plus(tolls).minus(discount),
    d(0)
  );
  const gstTax = percentOf(taxable, cfg.gstPercent);
  const grossFare = roundMoney(taxable.plus(gstTax));

  const formulaNotes = `base(${moneyString(baseFare)}) + dist(${moneyString(distanceFare)}) + time(${moneyString(timeFare)}) + wait(${moneyString(waitingFare)}) -> minFloor(${moneyString(minFare)}) -> surge(${appliedSurge.toFixed(2)}x:+${moneyString(surgeExtra)}) + night(${moneyString(nightCharge)}) + tolls(${moneyString(tolls)}) - disc(${moneyString(discount)}) + gst(${moneyString(gstTax)})`;

  return {
    vehicleCategory: cfg.vehicleCategory,
    baseFareInr: moneyString(baseFare),
    distanceFareInr: moneyString(distanceFare),
    timeFareInr: moneyString(timeFare),
    waitingFareInr: moneyString(waitingFare),
    appliedSurgeMultiplier: appliedSurge.toFixed(2),
    surgeExtraInr: moneyString(surgeExtra),
    nightChargeInr: moneyString(nightCharge),
    tollsInr: moneyString(tolls),
    discountInr: moneyString(discount),
    gstTaxInr: moneyString(gstTax),
    exGstFareInr: moneyString(taxable),
    grossFareInr: moneyString(grossFare),
    formulaNotes,
  };
}

export interface DriverEarningsCalculationInput {
  cfg: PricingConfig;
  grossFareInr: string | number | Dec;
  gstTaxInr: string | number | Dec;
  bookingType: string;
  accessPassActive: boolean;
  bonusInr?: string | number | Dec;
  adjustmentInr?: string | number | Dec;
  overrideIncentiveInr?: string | number | Dec;
}

export interface DriverEarningsCalculationResult {
  grossFareInr: string;
  exGstFareInr: string;
  commissionPercent: string;
  platformCommissionInr: string;
  incentiveInr: string;
  bonusInr: string;
  adjustmentInr: string;
  netEarningInr: string;
  waivedByAccessPass: boolean;
}

export function calculateDriverEarningsFromFare(
  input: DriverEarningsCalculationInput
): DriverEarningsCalculationResult {
  const gross = roundMoney(input.grossFareInr);
  const gst = roundMoney(input.gstTaxInr);
  const exGst = Dec.max(roundMoney(gross.minus(gst)), d(0));

  const isPassRide =
    input.bookingType === 'route_pass' || input.bookingType === 'distance_pass';
  const waivedByAccessPass =
    input.accessPassActive && (!isPassRide || input.cfg.accessPassAppliesToPassRides);

  const commissionPercent = waivedByAccessPass ? d(0) : d(input.cfg.commissionPercent);
  const platformCommission = waivedByAccessPass
    ? d(0)
    : percentOf(exGst, input.cfg.commissionPercent);

  const incentive =
    input.overrideIncentiveInr !== undefined
      ? roundMoney(input.overrideIncentiveInr)
      : isPassRide
        ? roundMoney(input.cfg.passRideIncentiveDefaultInr)
        : d(0);
  const bonus = roundMoney(input.bonusInr ?? 0);
  const adjustment = roundMoney(input.adjustmentInr ?? 0);

  const net = roundMoney(
    exGst.minus(platformCommission).plus(incentive).plus(bonus).plus(adjustment)
  );

  return {
    grossFareInr: moneyString(gross),
    exGstFareInr: moneyString(exGst),
    commissionPercent: commissionPercent.toFixed(2),
    platformCommissionInr: moneyString(platformCommission),
    incentiveInr: moneyString(incentive),
    bonusInr: moneyString(bonus),
    adjustmentInr: moneyString(adjustment),
    netEarningInr: moneyString(net),
    waivedByAccessPass,
  };
}
