import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createUnifiedTestDb, type UnifiedTestDbHandle } from './setupPrismaTestDb.js';

let testDb: UnifiedTestDbHandle;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  testDb = await createUnifiedTestDb();
  app = createApp();
});

afterAll(async () => {
  await testDb.close();
});

async function loginAsSuperAdmin(): Promise<string> {
  const res = await request(app).post('/api/auth/login').send({
    identifier: 'admin@ultrarapido.in',
    password: 'admin123',
    preferredRole: 'SUPER_ADMIN',
  });
  expect(res.status).toBe(200);
  expect(res.body.data.role).toBe('SUPER_ADMIN');
  return res.body.data.token as string;
}

describe('Admin Full Operations & Super Admin Governance APIs', () => {
  it('supports customers, wallet credits, suspension login blocking, rides dispatch/disputes, and SOS/support triage', async () => {
    const adminToken = await loginAsSuperAdmin();

    // 1. Overview KPIs
    const ovRes = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(ovRes.status).toBe(200);
    expect(ovRes.body.ok).toBe(true);
    expect(ovRes.body.data.customersCount).toBeGreaterThanOrEqual(1);
    expect(ovRes.body.data.captainsTotal).toBeGreaterThanOrEqual(1);

    // 2. Customers list + wallet credit + suspension blocking login
    const custRes = await request(app)
      .get('/api/admin/customers')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(custRes.status).toBe(200);
    const raju = (custRes.body.customers as Record<string, any>[]).find((c) => c.id === 'usr-101');
    expect(raju).toBeTruthy();

    const creditRes = await request(app)
      .post('/api/admin/customers/usr-101/wallet-credit')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ amount: 150, reason: 'Goodwill refund' });
    expect(creditRes.status).toBe(200);
    expect(creditRes.body.data.customer.walletBalance).toBe(raju!.walletBalance + 150);

    const suspendCust = await request(app)
      .patch('/api/admin/customers/usr-101/status')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'Suspended' });
    expect(suspendCust.status).toBe(200);
    expect(suspendCust.body.data.status).toBe('Suspended');

    const blockedLogin = await request(app).post('/api/v1/auth/login').send({
      identifier: 'raju@ultrarapido.in',
      password: 'rapido123',
      role: 'customer',
    });
    expect(blockedLogin.status).toBe(403);
    expect(blockedLogin.body.error?.code).toBe('ACCOUNT_SUSPENDED');

    const restoreCust = await request(app)
      .patch('/api/admin/customers/usr-101/status')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'Active' });
    expect(restoreCust.status).toBe(200);
    expect(restoreCust.body.data.status).toBe('Active');

    // 3. Rides list + assign captain + dispute + cancel
    const ridesRes = await request(app)
      .get('/api/admin/rides')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(ridesRes.status).toBe(200);
    expect((ridesRes.body.rides as any[]).length).toBeGreaterThanOrEqual(2);

    const assignRes = await request(app)
      .patch('/api/admin/rides/ride-req-1/assign')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ captainId: 'cap-1', isReassignment: false });
    expect(assignRes.status).toBe(200);
    expect(assignRes.body.data.status).toBe('Captain Assigned');
    expect(assignRes.body.data.captainName).toBe('Vikram Singh');

    const disputeRes = await request(app)
      .patch('/api/admin/rides/ride-hist-1/dispute')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ disputeStatus: 'Resolved', reason: 'Verified fare calculation' });
    expect(disputeRes.status).toBe(200);
    expect(disputeRes.body.data.disputeStatus).toBe('Resolved');

    const cancelRideRes = await request(app)
      .patch('/api/admin/rides/ride-req-1/status')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'Cancelled', reason: 'Customer offline' });
    expect(cancelRideRes.status).toBe(200);
    expect(cancelRideRes.body.data.status).toBe('Cancelled');

    // 4. Customer triggers SOS -> Admin receives notification & resolves via /api/admin/safety
    const sosTrigger = await request(app).post('/api/v1/safety/sos').send({
      rideId: 'ride-hist-1',
      locationLabel: 'Madhapur Main Rd',
    });
    expect(sosTrigger.status).toBe(201);
    const alertId = sosTrigger.body.alert.id as string;

    const adminNotifs = await request(app)
      .get('/api/admin/notifications')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminNotifs.status).toBe(200);
    expect(
      (adminNotifs.body as Record<string, any>[]).some((n) => n.targetEntityId === alertId)
    ).toBe(true);

    const safetyList = await request(app)
      .get('/api/admin/safety')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(safetyList.status).toBe(200);
    expect((safetyList.body.tickets as Record<string, any>[]).some((t) => t.id === alertId)).toBe(
      true
    );

    const assignSos = await request(app)
      .patch(`/api/admin/safety/${alertId}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ assignedTo: 'Operations Admin' });
    expect(assignSos.status).toBe(200);
    expect(assignSos.body.data.status).toBe('Investigating');

    const resolveSos = await request(app)
      .patch(`/api/admin/safety/${alertId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'Resolved', resolutionNote: 'Confirmed passenger safe.' });
    expect(resolveSos.status).toBe(200);
    expect(resolveSos.body.data.status).toBe('Resolved');
  });

  it('supports passes lifecycle, fares/promos, penalties/refunds, and RBAC-guarded Super Admin governance', async () => {
    const adminToken = await loginAsSuperAdmin();

    // 1. Passes snapshot + create/update plan + /admin compat route + extend/bonus/schedule/overrun/refund
    const passSnap = await request(app)
      .get('/api/admin/passes')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(passSnap.status).toBe(200);
    expect(passSnap.body.data.passPlans.length).toBeGreaterThan(0);

    const createPlanRes = await request(app)
      .post('/api/admin/pass-plans')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Weekend 30KM',
        duration: 'Weekly',
        passType: 'Distance Pass',
        vehicleType: 'Bike',
        price: 199,
        validityDays: 7,
        kmLimit: 30,
      });
    expect(createPlanRes.status).toBe(201);
    const createdPlanId = createPlanRes.body.data.id as string;

    const patchPlanCompat = await request(app)
      .patch(`/admin/pass-plans/${createdPlanId}/`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ price: 219 });
    expect(patchPlanCompat.status).toBe(200);
    expect(patchPlanCompat.body.data.price).toBe(219);

    const createRouteCompat = await request(app)
      .post('/admin/pass-routes/')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        pointA: 'Ameerpet Metro',
        pointB: 'Kondapur X Roads',
        distanceKm: 10.5,
        city: 'Hyderabad',
      });
    expect(createRouteCompat.status).toBe(201);
    const createdRouteId = createRouteCompat.body.data.id as string;

    const toggleRouteRes = await request(app)
      .patch(`/api/admin/pass-routes/${createdRouteId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    expect(toggleRouteRes.status).toBe(200);
    expect(toggleRouteRes.body.data.active).toBe(false);

    const extendRes = await request(app)
      .post('/api/admin/pass-subscribers/pass-route-1/extend')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ extraDays: 5 });
    expect(extendRes.status).toBe(200);

    const bonusRes = await request(app)
      .post('/api/admin/pass-subscribers/pass-dist-1/bonus')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ bonusAmount: 15 });
    expect(bonusRes.status).toBe(200);

    const overrunRes = await request(app)
      .patch('/api/admin/pass-subscribers/pass-dist-1/overrun-policy')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    expect(overrunRes.status).toBe(200);
    expect(overrunRes.body.data.allowOverrunTopUp).toBe(false);

    const refundPassRes = await request(app)
      .post('/api/admin/pass-subscribers/pass-dist-1/refund')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ mode: 'pro-rata' });
    expect(refundPassRes.status).toBe(200);
    expect(refundPassRes.body.data.status).toBe('Refunded');

    // 2. Penalties, refunds, payments list & fares/promos
    const penaltyRes = await request(app)
      .post('/api/admin/penalties')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ driverId: 'cap-1', amount: 50, reason: 'Missed fixed pass pickup' });
    expect(penaltyRes.status).toBe(201);
    expect(penaltyRes.body.data.transaction.kind).toBe('Penalty Deduction');

    const paymentsRes = await request(app)
      .get('/api/admin/payments')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(paymentsRes.status).toBe(200);
    expect(paymentsRes.body.data.transactions.length).toBeGreaterThan(0);

    const faresRes = await request(app)
      .get('/api/admin/fares')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(faresRes.status).toBe(200);
    expect(faresRes.body.data.rateCards.length).toBeGreaterThan(0);

    const updateFareRes = await request(app)
      .patch('/api/admin/fares/Auto')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ baseFare: 30, perKmRate: 14, surgeMultiplier: 1.4 });
    expect(updateFareRes.status).toBe(200);
    expect(updateFareRes.body.data.baseFare).toBe(30);

    const addPromoRes = await request(app)
      .post('/api/admin/promos')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ code: 'ADMIN25', discountAmount: 25, minFare: 80 });
    expect(addPromoRes.status).toBe(201);
    expect(addPromoRes.body.data.code).toBe('ADMIN25');

    const togglePromoRes = await request(app)
      .patch('/api/admin/promos/ADMIN25')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    expect(togglePromoRes.status).toBe(200);
    expect(togglePromoRes.body.data.active).toBe(false);

    // 3. Super Admin governance + RBAC check for regular City Admin
    const superSnap = await request(app)
      .get('/api/admin/super/overview')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(superSnap.status).toBe(200);
    expect(superSnap.body.data.cities.length).toBeGreaterThanOrEqual(2);
    expect(superSnap.body.data.serviceHealth.length).toBeGreaterThanOrEqual(4);

    // Create a city-ops ADMIN user (without SUPER_ADMIN clearance)
    const createCityAdmin = await request(app)
      .post('/api/admin/super/admins')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'City Ops Vizag',
        email: 'vizag.ops@ultrarapido.in',
        password: 'CityPass123!',
        role: 'ADMIN',
        subRole: 'OPERATIONS_ADMIN',
        zone: 'Visakhapatnam',
        permissions: ['Live Rides', 'Captain KYC'],
      });
    expect(createCityAdmin.status).toBe(201);
    const cityAdminId = createCityAdmin.body.data.id as string;

    const cityAdminLogin = await request(app).post('/api/auth/login').send({
      identifier: 'vizag.ops@ultrarapido.in',
      password: 'CityPass123!',
      preferredRole: 'ADMIN',
    });
    expect(cityAdminLogin.status).toBe(200);
    const cityAdminToken = cityAdminLogin.body.data.token as string;

    // Regular ADMIN cannot perform Super Admin mutations
    const blockedSuperMutation = await request(app)
      .patch('/api/admin/super/settings')
      .set('Authorization', `Bearer ${cityAdminToken}`)
      .send({ featureFlags: { maintenanceMode: true } });
    expect(blockedSuperMutation.status).toBe(403);
    expect(blockedSuperMutation.body.error?.code).toBe('SUPER_ADMIN_REQUIRED');

    // Super Admin can manage cities, commissions, settings & toggle city admin status
    const addCityRes = await request(app)
      .post('/api/admin/super/cities')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Vijayawada',
        state: 'Andhra Pradesh',
        zones: ['Benz Circle', 'MG Road'],
      });
    expect(addCityRes.status).toBe(201);
    expect(addCityRes.body.data.name).toBe('Vijayawada');

    const addCommRes = await request(app)
      .post('/api/admin/super/commissions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        scope: 'City',
        target: 'Vijayawada',
        commissionPct: 14,
        passFixedPayoutPerRide: 40,
        passFixedPayoutPerKm: 8,
      });
    expect(addCommRes.status).toBe(201);

    const settingsRes = await request(app)
      .patch('/api/admin/super/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        featureFlags: { maintenanceMode: true },
        globalPolicies: { baseSurgeCap: 1.6 },
      });
    expect(settingsRes.status).toBe(200);
    expect(settingsRes.body.data.featureFlags.maintenanceMode).toBe(true);
    expect(settingsRes.body.data.globalPolicies.baseSurgeCap).toBe(1.6);

    const toggleCityAdminRes = await request(app)
      .patch(`/api/admin/super/admins/${cityAdminId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    expect(toggleCityAdminRes.status).toBe(200);
    expect(toggleCityAdminRes.body.data.status).toBe('Suspended');

    // Suspended admin cannot log back in
    const suspendedAdminLogin = await request(app).post('/api/auth/login').send({
      identifier: 'vizag.ops@ultrarapido.in',
      password: 'CityPass123!',
    });
    expect(suspendedAdminLogin.status).toBe(403);
  });
});
