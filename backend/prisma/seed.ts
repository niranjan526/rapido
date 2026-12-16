import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { PrismaClient } from '@prisma/client';
import { disconnectPrisma, getPrisma } from '../src/db/prisma.js';
import { hashPassword, sha256 } from '../src/utils/crypto.js';

const __filename = fileURLToPath(import.meta.url);

export async function seedDriverDatabase(prisma: PrismaClient = getPrisma()): Promise<void> {
  // 1. Provisional DB-backed Pricing Configs across all 6 vehicle categories
  const pricingSeed = [
    {
      vehicleCategory: 'bike',
      baseFareInr: '30.00',
      baseDistanceKm: '1.50',
      perKmRateInr: '12.00',
      perMinuteRateInr: '1.50',
      waitingChargePerMinInr: '1.00',
      freeWaitingMinutes: 3,
      minimumFareInr: '35.00',
    },
    {
      vehicleCategory: 'bike_lite',
      baseFareInr: '22.00',
      baseDistanceKm: '1.50',
      perKmRateInr: '9.00',
      perMinuteRateInr: '1.00',
      waitingChargePerMinInr: '1.00',
      freeWaitingMinutes: 3,
      minimumFareInr: '25.00',
    },
    {
      vehicleCategory: 'auto',
      baseFareInr: '40.00',
      baseDistanceKm: '1.50',
      perKmRateInr: '16.00',
      perMinuteRateInr: '2.00',
      waitingChargePerMinInr: '1.50',
      freeWaitingMinutes: 3,
      minimumFareInr: '50.00',
    },
    {
      vehicleCategory: 'car',
      baseFareInr: '65.00',
      baseDistanceKm: '1.50',
      perKmRateInr: '22.00',
      perMinuteRateInr: '2.50',
      waitingChargePerMinInr: '2.00',
      freeWaitingMinutes: 3,
      minimumFareInr: '85.00',
    },
    {
      vehicleCategory: 'maxi_cab',
      baseFareInr: '85.00',
      baseDistanceKm: '1.50',
      perKmRateInr: '25.00',
      perMinuteRateInr: '3.00',
      waitingChargePerMinInr: '2.50',
      freeWaitingMinutes: 3,
      minimumFareInr: '110.00',
    },
    {
      vehicleCategory: 'travels_van',
      baseFareInr: '140.00',
      baseDistanceKm: '1.50',
      perKmRateInr: '32.00',
      perMinuteRateInr: '3.50',
      waitingChargePerMinInr: '3.00',
      freeWaitingMinutes: 3,
      minimumFareInr: '180.00',
    },
  ];

  for (const cfg of pricingSeed) {
    await prisma.pricingConfig.upsert({
      where: { vehicleCategory: cfg.vehicleCategory },
      update: {},
      create: {
        ...cfg,
        cityCode: 'HYD',
        commissionPercent: '10.00',
        cancellationFeeInr: '25.00',
        cancellationFreeWaitMins: 3,
        accessPassFeeInr: '29.00',
        accessPassDurationMode: 'end_of_day',
        accessPassAppliesToPassRides: false,
        passRideIncentiveDefaultInr: '15.00',
      },
    });
  }

  // 2. Pass Types
  await prisma.passType.upsert({
    where: { code: 'route' },
    update: {},
    create: {
      id: 'pt-route',
      code: 'route',
      name: 'Route Pass',
      description: 'Fixed-corridor daily/weekly/monthly scheduled commute passes',
    },
  });
  await prisma.passType.upsert({
    where: { code: 'distance' },
    update: {},
    create: {
      id: 'pt-distance',
      code: 'distance',
      name: 'Distance Pass',
      description: 'Prepaid kilometer bundle valid across city zones',
    },
  });

  // 3. Users (Admin, Customer, Captains)
  const captainPassHash = await hashPassword('rapido123');
  const adminPassHash = await hashPassword('admin123');

  await prisma.user.upsert({
    where: { id: 'admin-1' },
    update: {},
    create: {
      id: 'admin-1',
      fullName: 'Ultra Rapido Ops Admin',
      firstName: 'Ops',
      lastName: 'Admin',
      email: 'admin@ultrarapido.in',
      phone: '9000000001',
      passwordHash: adminPassHash,
      role: 'admin',
      isPhoneVerified: true,
      isEmailVerified: true,
    },
  });

  await prisma.user.upsert({
    where: { id: 'usr-101' },
    update: {},
    create: {
      id: 'usr-101',
      fullName: 'Ananya Rao',
      firstName: 'Ananya',
      lastName: 'Rao',
      email: 'raju@ultrarapido.in',
      phone: '9876548104',
      passwordHash: captainPassHash,
      role: 'customer',
      isPhoneVerified: true,
      isEmailVerified: true,
      ratingAvg: '4.90',
    },
  });

  const demoCaptains = [
    {
      id: 'cap-1',
      fullName: 'Vikram Singh',
      firstName: 'Vikram',
      lastName: 'Singh',
      email: 'vikram@ultrarapido.in',
      phone: '9876500001',
      captainCode: 'UR-CAP-9948',
      applicationId: 'UR-CAP-2026-9948',
      referralCode: 'URCAP9948',
      vehicleId: 'veh-cap-1',
      plate: 'TS 09 AB 1234',
      make: 'Honda',
      model: 'Activa 6G',
      lat: '17.443500',
      lng: '78.377200',
      balance: '2450.00',
    },
    {
      id: 'col-1',
      fullName: 'Ramesh Yadav',
      firstName: 'Ramesh',
      lastName: 'Yadav',
      email: 'ramesh@ultrarapido.in',
      phone: '9876500002',
      captainCode: 'UR-CAP-3319',
      applicationId: 'UR-CAP-2026-3319',
      referralCode: 'RAMESH3319',
      vehicleId: 'veh-col-1',
      plate: 'TS 09 CD 3319',
      make: 'Honda',
      model: 'Activa 6G',
      lat: '17.448000',
      lng: '78.382000',
      balance: '1200.00',
    },
    {
      id: 'col-2',
      fullName: 'Suresh Babu',
      firstName: 'Suresh',
      lastName: 'Babu',
      email: 'suresh@ultrarapido.in',
      phone: '9876500003',
      captainCode: 'UR-CAP-7742',
      applicationId: 'UR-CAP-2026-7742',
      referralCode: 'SURESH7742',
      vehicleId: 'veh-col-2',
      plate: 'TS 09 EF 7742',
      make: 'TVS',
      model: 'Jupiter',
      lat: '17.441000',
      lng: '78.391000',
      balance: '950.00',
    },
  ];

  for (const cap of demoCaptains) {
    await prisma.user.upsert({
      where: { id: cap.id },
      update: {},
      create: {
        id: cap.id,
        fullName: cap.fullName,
        firstName: cap.firstName,
        lastName: cap.lastName,
        email: cap.email,
        phone: cap.phone,
        passwordHash: captainPassHash,
        role: 'captain',
        isPhoneVerified: true,
        isEmailVerified: true,
      },
    });

    await prisma.driver.upsert({
      where: { userId: cap.id },
      update: {},
      create: {
        userId: cap.id,
        captainCode: cap.captainCode,
        applicationId: cap.applicationId,
        dob: '12/05/1996',
        gender: 'Male',
        languagesSpoken: 'English, Telugu, Hindi',
        emergencyContact: '+91 98480 11223',
        bloodGroup: 'O+ve',
        validUpto: '31 DEC 2026',
        city: 'Hyderabad',
        accountStatus: 'active',
        availabilityStatus: 'online',
        currentHubId: 'hub-1',
        operatingZone: 'Hitech City, Madhapur • Hyderabad',
        lastLatitude: cap.lat,
        lastLongitude: cap.lng,
        lastLocationAt: new Date(),
        lastOnlineAt: new Date(),
        referralCode: cap.referralCode,
        ratingAvg: '4.92',
        totalTrips: 342,
        totalDistanceKm: '1184.00',
        profileCompletionPct: 100,
        verifiedAt: new Date(),
      },
    });

    await prisma.vehicle.upsert({
      where: { id: cap.vehicleId },
      update: {},
      create: {
        id: cap.vehicleId,
        vehicleCategory: 'bike',
        make: cap.make,
        model: cap.model,
        plateNumber: cap.plate,
        color: 'Matte Black',
        manufactureYear: 2024,
        seatingCapacity: '1 Pillion',
        operatingZone: 'Hyderabad • Hitech City Hub',
        insurancePolicy: 'ICICI-MOT-883921',
        insuranceValidUntil: new Date('2026-12-31T23:59:59Z'),
        permitNumber: 'TS-PERMIT-2026',
        permitValidUntil: new Date('2028-12-31T23:59:59Z'),
        approvalStatus: 'approved',
        approvedAt: new Date(),
      },
    });

    await prisma.driverVehicle.upsert({
      where: { driverId_vehicleId: { driverId: cap.id, vehicleId: cap.vehicleId } },
      update: {},
      create: {
        driverId: cap.id,
        vehicleId: cap.vehicleId,
        isPrimary: true,
        isActive: true,
      },
    });

    const wallet = await prisma.wallet.upsert({
      where: { driverId: cap.id },
      update: {},
      create: {
        id: `wal-${cap.id}`,
        driverId: cap.id,
        balanceInr: cap.balance,
        pendingBalanceInr: '0.00',
        currency: 'INR',
      },
    });

    await prisma.payoutAccount.upsert({
      where: { id: `pa-bank-${cap.id}` },
      update: {},
      create: {
        id: `pa-bank-${cap.id}`,
        driverId: cap.id,
        accountType: 'bank',
        label: 'HDFC Bank ••4821',
        accountHolderName: cap.fullName,
        bankName: 'HDFC Bank',
        accountNumberMasked: '••••••4821',
        accountNumberHash: sha256(`5010004821-${cap.id}`),
        ifscCode: 'HDFC0001234',
        isDefault: true,
        verificationStatus: 'verified',
      },
    });

    const docs = [
      { docType: 'drivingLicence', num: 'TS09 ••••••49281' },
      { docType: 'vehicleRc', num: cap.plate },
      { docType: 'insurance', num: 'ICICI-MOT-••••21' },
      { docType: 'aadhaarCard', num: 'XXXX XXXX 9421' },
      { docType: 'panCard', num: 'ABCDE••••F' },
    ];
    for (const d of docs) {
      await prisma.driverDocument.upsert({
        where: { driverId_docType: { driverId: cap.id, docType: d.docType } },
        update: {},
        create: {
          driverId: cap.id,
          docType: d.docType,
          documentNumberMasked: d.num,
          fileUrl: `http://localhost:4000/uploads/seed/${cap.id}-${d.docType}.pdf`,
          fileName: `${d.docType}.pdf`,
          mimeType: 'application/pdf',
          fileSizeBytes: 245760,
          expiryDate: new Date('2030-12-31T23:59:59Z'),
          verificationStatus: 'verified',
          verifiedAt: new Date(),
        },
      });
    }

    const services = [
      { key: 'svc-bike', name: 'Bike Taxi', desc: 'Standard commuter rides in your operating zone', enabled: true, locked: false },
      { key: 'svc-pass', name: 'Ultra Pass Commutes', desc: 'Scheduled daily/weekly/monthly pass bookings', enabled: true, locked: false },
      { key: 'svc-parcel', name: 'Parcel Delivery', desc: 'Local package & document drop-offs up to 5 kg', enabled: true, locked: false },
      { key: 'svc-auto', name: 'Auto / Cab Upgrades', desc: 'Requires 3-wheeler or 4-wheeler RC verification', enabled: false, locked: true },
    ];
    for (const svc of services) {
      await prisma.driverService.upsert({
        where: { driverId_serviceKey: { driverId: cap.id, serviceKey: svc.key } },
        update: {},
        create: {
          driverId: cap.id,
          serviceKey: svc.key,
          name: svc.name,
          description: svc.desc,
          enabled: svc.enabled,
          locked: svc.locked,
        },
      });
    }

    await prisma.walletTransaction.upsert({
      where: { id: `wtx-seed-${cap.id}` },
      update: {},
      create: {
        id: `wtx-seed-${cap.id}`,
        walletId: wallet.id,
        driverId: cap.id,
        txType: 'credit',
        category: 'ride_earning',
        title: 'Opening Verified Partner Balance',
        subtitle: 'Seeded ledger credit',
        amountInr: cap.balance,
        balanceBeforeInr: '0.00',
        balanceAfterInr: cap.balance,
        status: 'completed',
      },
    });
  }

  // 4. Customer Passes (Route Pass + Distance Pass)
  const futureDate = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
  await prisma.pass.upsert({
    where: { id: 'pass-route-1' },
    update: {},
    create: {
      id: 'pass-route-1',
      passTypeId: 'pt-route',
      customerId: 'usr-101',
      tier: 'monthly',
      vehicleCategory: 'bike',
      title: 'Monthly Pro Pass',
      status: 'active',
      validUntil: futureDate,
      pricePaidInr: '899.00',
    },
  });
  await prisma.routePassDetail.upsert({
    where: { passId: 'pass-route-1' },
    update: {},
    create: {
      passId: 'pass-route-1',
      originLabel: 'Madhapur Image Hospital',
      originLat: '17.441200',
      originLng: '78.391400',
      destinationLabel: 'Mindspace IT Park Gate 4',
      destinationLat: '17.443900',
      destinationLng: '78.377500',
      totalRides: 50,
      remainingRides: 32,
      dailyRideLimit: 2,
      scheduledTimeLabel: '06:15 PM',
      commutePreference: 'self',
    },
  });
  await prisma.driverPass.upsert({
    where: { passId_driverId: { passId: 'pass-route-1', driverId: 'cap-1' } },
    update: {},
    create: {
      id: 'dp-assign-1',
      passId: 'pass-route-1',
      driverId: 'cap-1',
      assignmentStatus: 'accepted',
      acceptedAt: new Date(),
      activatedAt: new Date(),
      expiresAt: futureDate,
    },
  });

  await prisma.pass.upsert({
    where: { id: 'pass-dist-1' },
    update: {},
    create: {
      id: 'pass-dist-1',
      passTypeId: 'pt-distance',
      customerId: 'usr-101',
      tier: 'weekly',
      vehicleCategory: 'bike',
      title: 'Weekly Distance Saver 25 km',
      status: 'active',
      validUntil: futureDate,
      pricePaidInr: '199.00',
    },
  });
  await prisma.distancePassDetail.upsert({
    where: { passId: 'pass-dist-1' },
    update: {},
    create: {
      passId: 'pass-dist-1',
      entitledKm: '25.00',
      consumedKm: '5.00',
      remainingKm: '20.00',
      renewalChargeInr: '199.00',
      refundEligible: false,
    },
  });

  // 5. Sample Ride Requests (Nearby Standard + Pass Ride)
  await prisma.ride.upsert({
    where: { id: 'ride-req-1' },
    update: {},
    create: {
      id: 'ride-req-1',
      orderCode: 'URR-9041',
      customerId: 'usr-101',
      vehicleCategory: 'bike',
      bookingType: 'standard',
      pickupAddress: 'Hitech City Metro Station',
      pickupLat: '17.448400',
      pickupLng: '78.380600',
      dropAddress: 'Inorbit Mall Road, Mindspace',
      dropLat: '17.434800',
      dropLng: '78.386600',
      estimatedDistanceKm: '5.60',
      estimatedDurationMins: 14,
      estimatedFareInr: '100.20',
      paymentMode: 'UPI',
      status: 'requested',
      requestExpiresAt: new Date(Date.now() + 60 * 60 * 1000),
      notes: 'Gate 2 pickup near metro escalator',
    },
  });

  await prisma.ride.upsert({
    where: { id: 'ride-req-pass-1' },
    update: {},
    create: {
      id: 'ride-req-pass-1',
      orderCode: 'URR-9042',
      customerId: 'usr-101',
      vehicleCategory: 'bike',
      bookingType: 'route_pass',
      pickupAddress: 'Madhapur Image Hospital',
      pickupLat: '17.441200',
      pickupLng: '78.391400',
      dropAddress: 'Mindspace IT Park Gate 4',
      dropLat: '17.443900',
      dropLng: '78.377500',
      estimatedDistanceKm: '3.80',
      estimatedDurationMins: 11,
      estimatedFareInr: '74.10',
      paymentMode: 'Ultra Pass',
      status: 'requested',
      passId: 'pass-route-1',
      scheduledDateIso: new Date().toISOString().slice(0, 10),
      journeySlot: 'evening',
      requestExpiresAt: new Date(Date.now() + 60 * 60 * 1000),
      notes: 'Monthly Route Pass commute trip',
    },
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  seedDriverDatabase()
    .then(() => {
      console.log('Ultra Rapido Driver PostgreSQL database seeded successfully.');
      return disconnectPrisma();
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
