import type { PricingConfig } from '@prisma/client';
import { Decimal } from 'decimal.js';
import { describe, expect, it } from 'vitest';
import {
  calculateDriverEarningsFromFare,
  calculateFareFromConfig,
  isTimeInNightWindow,
} from '../src/modules/finance/fareEngine.service.js';

function makeConfig(overrides: Partial<Record<keyof PricingConfig, unknown>> = {}): PricingConfig {
  return {
    id: 'cfg-bike',
    vehicleCategory: 'bike',
    cityCode: 'HYD',
    baseFareInr: new Decimal('30.00'),
    baseDistanceKm: new Decimal('1.50'),
    perKmRateInr: new Decimal('12.00'),
    perMinuteRateInr: new Decimal('1.50'),
    waitingChargePerMinInr: new Decimal('1.00'),
    freeWaitingMinutes: 3,
    minimumFareInr: new Decimal('35.00'),
    surgeMultiplierMin: new Decimal('1.00'),
    surgeMultiplierMax: new Decimal('2.50'),
    nightChargePercent: new Decimal('20.00'),
    nightWindowStart: '23:00',
    nightWindowEnd: '05:00',
    gstPercent: new Decimal('5.00'),
    commissionPercent: new Decimal('10.00'),
    cancellationFeeInr: new Decimal('25.00'),
    cancellationFreeWaitMins: 3,
    accessPassFeeInr: new Decimal('29.00'),
    accessPassDurationMode: 'end_of_day',
    accessPassAppliesToPassRides: false,
    passRideIncentiveDefaultInr: new Decimal('15.00'),
    isActive: true,
    updatedByAdminId: null,
    updatedAt: new Date(),
    ...(overrides as Partial<PricingConfig>),
  };
}

describe('Decimal-Safe Financial Calculation Engine', () => {
  it('calculates normal fare, time, waiting charge beyond 3 free mins, surge clamping, tolls, discount & GST accurately', () => {
    const cfg = makeConfig();
    // 5.5 km total => 4.0 extra km * 12 = 48.00
    // 10 mins * 1.5 = 15.00
    // 5 mins wait => 2 billable * 1 = 2.00
    // rawSubtotal = 30 + 48 + 15 + 2 = 95.00
    // surge 4.00 clamped to max 2.50 => surgeExtra = 95 * 1.5 = 142.50
    // tolls 10.00, discount 17.50 => taxable = 95 + 142.50 + 10 - 17.50 = 230.00
    // GST 5% of 230.00 = 11.50 => gross = 241.50
    const res = calculateFareFromConfig(cfg, {
      vehicleCategory: 'bike',
      distanceKm: 5.5,
      durationMins: 10,
      waitingMinutes: 5,
      surgeMultiplier: 4.0,
      tollsInr: 10,
      discountInr: 17.5,
      isNightTrip: false,
    });

    expect(res.baseFareInr).toBe('30.00');
    expect(res.distanceFareInr).toBe('48.00');
    expect(res.timeFareInr).toBe('15.00');
    expect(res.waitingFareInr).toBe('2.00');
    expect(res.appliedSurgeMultiplier).toBe('2.50');
    expect(res.surgeExtraInr).toBe('142.50');
    expect(res.gstTaxInr).toBe('11.50');
    expect(res.grossFareInr).toBe('241.50');
  });

  it('enforces minimum fare when computed subtotal is lower than minimumFareInr', () => {
    const cfg = makeConfig({ gstPercent: new Decimal('0.00') });
    const res = calculateFareFromConfig(cfg, {
      vehicleCategory: 'bike',
      distanceKm: 0.5,
      durationMins: 1,
      waitingMinutes: 0,
      isNightTrip: false,
    });
    expect(res.grossFareInr).toBe('35.00');
  });

  it('detects midnight-wrapping night windows and applies night charge cleanly', () => {
    expect(isTimeInNightWindow(new Date('2026-12-16T23:30:00'), '23:00', '05:00')).toBe(true);
    expect(isTimeInNightWindow(new Date('2026-12-16T03:15:00'), '23:00', '05:00')).toBe(true);
    expect(isTimeInNightWindow(new Date('2026-12-16T14:00:00'), '23:00', '05:00')).toBe(false);

    const cfg = makeConfig({ gstPercent: new Decimal('0.00') });
    const res = calculateFareFromConfig(cfg, {
      vehicleCategory: 'bike',
      distanceKm: 1.5,
      durationMins: 4, // 30 + 0 + 6 = 36
      isNightTrip: true, // +20% of 36 = 7.20 => 43.20
    });
    expect(res.nightChargeInr).toBe('7.20');
    expect(res.grossFareInr).toBe('43.20');
  });

  it('computes 90/10 commission split vs Access Pass waiver for standard and pass rides with Decimal precision', () => {
    const cfg = makeConfig({ accessPassAppliesToPassRides: false });

    // Standard ride without access pass => 10% commission on ex-GST fare (100.00)
    const stdNoPass = calculateDriverEarningsFromFare({
      cfg,
      grossFareInr: '105.00',
      gstTaxInr: '5.00',
      bookingType: 'standard',
      accessPassActive: false,
    });
    expect(stdNoPass.platformCommissionInr).toBe('10.00');
    expect(stdNoPass.netEarningInr).toBe('90.00');

    // Standard ride with active access pass => ₹0 commission
    const stdWithPass = calculateDriverEarningsFromFare({
      cfg,
      grossFareInr: '105.00',
      gstTaxInr: '5.00',
      bookingType: 'standard',
      accessPassActive: true,
    });
    expect(stdWithPass.platformCommissionInr).toBe('0.00');
    expect(stdWithPass.waivedByAccessPass).toBe(true);
    expect(stdWithPass.netEarningInr).toBe('100.00');

    // Pass ride when accessPassAppliesToPassRides=false => still 10% commission + ₹15 pass incentive
    const passRide = calculateDriverEarningsFromFare({
      cfg,
      grossFareInr: '100.00',
      gstTaxInr: '0.00',
      bookingType: 'route_pass',
      accessPassActive: true,
    });
    expect(passRide.platformCommissionInr).toBe('10.00');
    expect(passRide.incentiveInr).toBe('15.00');
    expect(passRide.netEarningInr).toBe('105.00');
  });
});
