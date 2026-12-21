# Ultra Rapido — Server-Side Financial Calculation Engine & Formulas

All monetary computations execute strictly on the backend using **`decimal.js`** (`ROUND_HALF_UP`, 2 decimal places) backed by PostgreSQL **`DECIMAL/NUMERIC`** columns and an append-only **`financial_ledger`**. Frontend-submitted fares, commissions, wallet balances, or pass balances are never trusted.

> **Important Note**: Pricing parameters stored in `pricing_configs` (provisional sample defaults below) are **database-configurable** via Admin operations (`PUT /api/admin/pricing-configs/:vehicleCategory`) and must not be treated as hardcoded commercial rules.

---

## 1. Ride Fare Calculation Formula

Given vehicle config $C$ from `pricing_configs`:

1. **Base + Extra Distance Fare**:
   $$\text{billableKm} = \max(0,\; \text{actualDistanceKm} - C_{\text{baseDistanceKm}})$$
   $$\text{distanceFare} = \text{round}_2(\text{billableKm} \times C_{\text{perKmRateInr}})$$
2. **Time & Waiting Fare**:
   $$\text{timeFare} = \text{round}_2(\text{actualDurationMins} \times C_{\text{perMinuteRateInr}})$$
   $$\text{billableWaitMins} = \max(0,\; \text{waitingMinutes} - C_{\text{freeWaitingMinutes}})$$
   $$\text{waitingFare} = \text{round}_2(\text{billableWaitMins} \times C_{\text{waitingChargePerMinInr}})$$
3. **Minimum Fare Guarantee**:
   $$\text{subtotal} = \max\left(C_{\text{baseFareInr}} + \text{distanceFare} + \text{timeFare} + \text{waitingFare},\; C_{\text{minimumFareInr}}\right)$$
4. **Surge & Night Charges**:
   $$\text{appliedSurge} = \text{clamp}(\text{surgeMultiplier},\; C_{\text{surgeMin}},\; C_{\text{surgeMax}})$$
   $$\text{surgeExtra} = \text{round}_2(\text{subtotal} \times (\text{appliedSurge} - 1))$$
   $$\text{nightCharge} = \text{inNightWindow} \;?\; \text{round}_2(\text{subtotal} \times C_{\text{nightChargePercent}} / 100) : 0$$
5. **Tolls, Discounts & Taxes (GST)**:
   $$\text{taxable} = \max(0,\; \text{subtotal} + \text{surgeExtra} + \text{nightCharge} + \text{tollsInr} - \text{discountInr})$$
   $$\text{gstTax} = \text{round}_2(\text{taxable} \times C_{\text{gstPercent}} / 100)$$
   $$\text{grossFare} = \text{round}_2(\text{taxable} + \text{gstTax})$$

### Example Calculation (Provisional `Bike Taxi`)
- `baseFare = ₹30.00` (first `1.5 km`), `perKm = ₹12.00`, `perMin = ₹1.50`, `wait = ₹1.00/min` (first `3 mins` free), `surge = 1.50x`, `GST = 5%`
- Trip: `5.5 km`, `10 mins`, `5 mins` wait, no tolls/discount:
  - `distanceFare = (5.5 - 1.5) * 12 = ₹48.00`
  - `timeFare = 10 * 1.50 = ₹15.00`
  - `waitingFare = (5 - 3) * 1.00 = ₹2.00`
  - `subtotal = 30 + 48 + 15 + 2 = ₹95.00`
  - `surgeExtra = 95 * (1.50 - 1) = ₹47.50`
  - `taxable = ₹142.50`, `gstTax = ₹7.13`, **`grossFare = ₹149.63`**

---

## 2. Driver Commission, Access Pass & Net Earnings

$$\text{commissionableFare} = \text{grossFare} - \text{gstTax}$$

- **Standard Ride (`bookingType = 'standard'`)**:
  - Default platform commission: `10%` (`90/10` partner split).
  - If driver holds an active **₹29 Access Pass** (`activeAccessPassExpiresAt > now`, duration `'rolling_24h'` or `'end_of_day'` 23:59): `platformCommission = ₹0.00` (`waivedByAccessPass = true`).
- **Pass Ride (`bookingType = 'route_pass' | 'distance_pass'`)**:
  - Zero-commission waiver respects configurable `accessPassAppliesToPassRides` boolean.
  - Credits pass trip fare plus configurable `passRideIncentiveDefaultInr` (`₹15.00` provisional default) to driver wallet.

$$\text{driverNetEarning} = \text{round}_2(\text{commissionableFare} - \text{platformCommission} + \text{bonus} + \text{incentive})$$

---

## 3. Cancellation Protection Rule

- Matches [`RiderEarningsGuideScreen.tsx`](../../src/screens/rider/RiderEarningsGuideScreen.tsx):
  - When customer cancels **after** driver arrival (`arrivedAt` recorded) AND verified wait time $\ge C_{\text{cancellationFreeWaitMins}}$ (`3 mins`), `₹25.00` (`C.cancellationFeeInr`) is credited atomically to `driver_earnings`, `wallets.balance_inr`, `wallet_transactions`, and `financial_ledger`.

---

## 4. Payout Lifecycle & Double-Entry Ledger Integrity

1. **Request (`POST /api/driver/payouts`)**: Minimum `₹100.00`, protected by unique `idempotencyKey`. Atomically debits `wallets.balance_inr`, increments `wallets.pending_balance_inr`, creates `payout_requests` (`status: 'pending'`) and `wallet_transactions` (`status: 'pending'`), and posts balanced `financial_ledger` entries.
2. **Settlement (`POST /api/admin/payouts/:id/process`)**:
   - `'complete'`: clears `pending_balance_inr` and marks transaction `'completed'`.
   - `'fail' | 'reject'`: returns funds from `pending_balance_inr` back to `balance_inr` and inserts a compensating `'refund'` transaction.
