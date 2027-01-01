import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import {
  clearRecordedTestPushDispatches,
  getRecordedTestPushDispatches,
  setPushTransportForTest,
} from '../src/modules/notifications/pushNotifications.service.js';
import { createUnifiedTestDb, type UnifiedTestDbHandle } from './setupPrismaTestDb.js';

let testDb: UnifiedTestDbHandle;
let app: ReturnType<typeof createApp>;
let customerToken = '';
let driverToken = '';

beforeAll(async () => {
  testDb = await createUnifiedTestDb();
  app = createApp();

  const custLogin = await request(app).post('/api/v1/auth/login').send({
    identifier: 'raju@ultrarapido.in',
    password: 'rapido123',
    role: 'customer',
  });
  expect(custLogin.status, JSON.stringify(custLogin.body)).toBe(200);
  customerToken = custLogin.body.accessToken as string;

  const drvLogin = await request(app).post('/api/driver/auth/login').send({
    identifier: 'vikram@ultrarapido.in',
    password: 'rapido123',
    role: 'captain',
  });
  expect(drvLogin.status, JSON.stringify(drvLogin.body)).toBe(200);
  driverToken = drvLogin.body.accessToken as string;
});

beforeEach(() => {
  clearRecordedTestPushDispatches();
  setPushTransportForTest(null);
});

afterAll(async () => {
  setPushTransportForTest(null);
  await testDb?.close();
});

describe('Expo Push Notification Registration & Live Triggers', () => {
  it('rejects malformed push tokens and registers valid customer and captain Expo tokens', async () => {
    const invalidRes = await request(app)
      .post('/api/v1/users/me/push-token')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        expoPushToken: 'invalid-token-string',
        platform: 'android',
      });
    expect(invalidRes.status).toBe(400);
    expect(invalidRes.body.error?.code).toBe('INVALID_PUSH_TOKEN');

    const custReg = await request(app)
      .post('/api/v1/users/me/push-token')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        expoPushToken: 'ExponentPushToken[customer-device-token-1]',
        devicePushToken: 'fcm-native-token-1',
        platform: 'android',
        deviceName: 'Pixel 8',
        appVersion: '1.0.0',
      });
    expect(custReg.status, JSON.stringify(custReg.body)).toBe(201);
    expect(custReg.body.registered).toBe(true);
    expect(custReg.body.roleScope).toBe('customer');

    const drvReg = await request(app)
      .post('/api/driver/notifications/push-token')
      .set('Authorization', `Bearer ${driverToken}`)
      .send({
        expoPushToken: 'ExponentPushToken[captain-device-token-1]',
        platform: 'ios',
        deviceName: 'iPhone 15',
      });
    expect(drvReg.status, JSON.stringify(drvReg.body)).toBe(201);
    expect(drvReg.body.registered).toBe(true);
    expect(drvReg.body.roleScope).toBe('captain');

    const statusRes = await request(app)
      .get('/api/v1/users/me/push-status')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.registered).toBe(true);
    expect(statusRes.body.activeDeviceCount).toBe(1);
  });

  it('dispatches push notifications on ride booking, captain accept/arrived/start, and self-test', async () => {
    const testCust = await request(app)
      .post('/api/v1/users/me/notifications/test')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({});
    expect(testCust.status, JSON.stringify(testCust.body)).toBe(201);
    expect(testCust.body.sent).toBe(true);

    const testDrv = await request(app)
      .post('/api/driver/notifications/test')
      .set('Authorization', `Bearer ${driverToken}`)
      .send({});
    expect(testDrv.status, JSON.stringify(testDrv.body)).toBe(201);
    expect(testDrv.body.sent).toBe(true);

    // Ensure captain is online before customer books ride
    const availRes = await request(app)
      .patch('/api/driver/availability')
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ isOnline: true });
    expect(availRes.status).toBe(200);

    clearRecordedTestPushDispatches();

    const bookRes = await request(app)
      .post('/api/v1/rides/book')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        pickupAddress: 'Madhapur Hub, Hyderabad',
        dropAddress: 'Cyber Towers, Hitech City',
        pickupLat: 17.4486,
        pickupLng: 78.3908,
        dropLat: 17.4504,
        dropLng: 78.3812,
        vehicleId: 'bike',
        paymentMethodId: 'pm-wallet',
        quotedFareInr: 65,
      });
    expect(bookRes.status).toBe(201);
    const rideId = bookRes.body.id as string;

    // Wait brief tick for non-blocking push dispatch
    await new Promise((r) => setTimeout(r, 80));
    const reqDispatches = getRecordedTestPushDispatches();
    expect(reqDispatches.some((d) => d.kind === 'ride_request' && d.roleScope === 'captain')).toBe(
      true
    );

    clearRecordedTestPushDispatches();

    const acceptRes = await request(app)
      .post(`/api/driver/rides/${rideId}/accept`)
      .set('Authorization', `Bearer ${driverToken}`);
    expect(acceptRes.status).toBe(200);

    await request(app)
      .post(`/api/driver/rides/${rideId}/arrived`)
      .set('Authorization', `Bearer ${driverToken}`)
      .expect(200);

    await request(app)
      .post(`/api/driver/rides/${rideId}/verify-otp`)
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ otp: bookRes.body.otpCode })
      .expect(200);

    await new Promise((r) => setTimeout(r, 80));
    const lifecycleDispatches = getRecordedTestPushDispatches();
    expect(lifecycleDispatches.some((d) => d.kind === 'ride_accepted')).toBe(true);
    expect(lifecycleDispatches.some((d) => d.kind === 'ride_arrived')).toBe(true);
    expect(lifecycleDispatches.some((d) => d.kind === 'ride_started')).toBe(true);

    const custNotifs = await request(app)
      .get('/api/v1/users/me/notifications')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(custNotifs.status).toBe(200);
    expect(custNotifs.body.items.length).toBeGreaterThanOrEqual(4);
  });

  it('respects user push mute preferences while still sending critical SOS pushes and deactivating DeviceNotRegistered tokens', async () => {
    await request(app)
      .patch('/api/v1/users/me/settings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        notificationPrefs: {
          pushNotifications: false,
          rideUpdates: false,
          channelPush: false,
        },
      })
      .expect(200);

    clearRecordedTestPushDispatches();

    // Non-critical SOS still sends due to bypassPrefs / safety category
    const sosRes = await request(app)
      .post('/api/v1/safety/sos')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        locationLabel: 'Hitech City Junction',
        latitude: 17.445,
        longitude: 78.38,
      });
    expect(sosRes.status).toBe(201);
    await new Promise((r) => setTimeout(r, 60));
    expect(getRecordedTestPushDispatches().some((d) => d.kind === 'sos')).toBe(true);

    // Re-enable prefs & test DeviceNotRegistered cleanup
    await request(app)
      .patch('/api/v1/users/me/settings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        notificationPrefs: {
          pushNotifications: true,
          rideUpdates: true,
          channelPush: true,
        },
      })
      .expect(200);

    setPushTransportForTest(async (messages) =>
      messages.map(() => ({
        status: 'error',
        message: 'Not registered',
        details: { error: 'DeviceNotRegistered' },
      }))
    );

    const deadRes = await request(app)
      .post('/api/v1/users/me/notifications/test')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({});
    expect(deadRes.status).toBe(201);
    expect(deadRes.body.pushResult.deactivatedTokens).toContain(
      'ExponentPushToken[customer-device-token-1]'
    );

    const statusAfter = await request(app)
      .get('/api/v1/users/me/push-status')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(statusAfter.status).toBe(200);
    expect(statusAfter.body.activeDeviceCount).toBe(0);
  });

  it('unregisters active captain token cleanly on DELETE /push-token', async () => {
    const delRes = await request(app)
      .delete('/api/driver/notifications/push-token')
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ expoPushToken: 'ExponentPushToken[captain-device-token-1]' });
    expect(delRes.status).toBe(200);
    expect(delRes.body.unregistered).toBe(true);
    expect(delRes.body.deactivatedCount).toBe(1);

    const drvStatus = await request(app)
      .get('/api/driver/notifications/push-status')
      .set('Authorization', `Bearer ${driverToken}`);
    expect(drvStatus.status).toBe(200);
    expect(drvStatus.body.activeDeviceCount).toBe(0);
  });
});
