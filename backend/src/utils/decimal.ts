import { Decimal as Dec } from 'decimal.js';

export type NumericInput = number | string | Dec | { toString(): string };

export function d(value: NumericInput | null | undefined): Dec {
  if (value === null || value === undefined || value === '') {
    return new Dec(0);
  }
  return new Dec(value.toString());
}

export function roundMoney(value: NumericInput): Dec {
  return d(value).toDecimalPlaces(2, Dec.ROUND_HALF_UP);
}

export function moneyNumber(value: NumericInput): number {
  return roundMoney(value).toNumber();
}

export function moneyString(value: NumericInput): string {
  return roundMoney(value).toFixed(2);
}

export function percentOf(amount: NumericInput, percent: NumericInput): Dec {
  return d(amount).mul(d(percent)).div(100).toDecimalPlaces(2, Dec.ROUND_HALF_UP);
}
