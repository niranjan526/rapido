import { PrismaClient } from '@prisma/client';
import {
  PASS_PLANS_SEED,
  PRICING_DEFAULTS,
  SUPPORTED_SERVICES,
} from '../src/config/catalog.js';
import { encryptOtpCode, hashPassword, sha256 } from '../src/utils/crypto.js';

export async function runSeed(prismaClient?: PrismaClient): Promise<void> {
  const prisma = prismaClient ?? new PrismaClient();
  const shouldDisconnect = !prismaClient;

  try {
    const customerPw = await hashPassword('rapido123');
    const captainPw = await hashPassword('rapido123');
    const adminPw = await hashPassword('admin123');
    const now = new Date();
    const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    const in15Mins = new Date(now.getTime() + 15 * 60 * 1000);
    const todayIso = now.toISOString().slice(0, 10);

    // 1. Seed Users (Customer, Admin, Primary Captain & Colleague Captains)
    await prisma.user.upsert({
      where: { id: 'usr-101' },
      update: {},
      create: {
        id: 'usr-101',
        fullName: 'Raju Sharma',
        firstName: 'Raju',
        lastName: 'Sharma',
        email: 'raju@ultrarapido.in',
        countryCode: '+91',
        phone: '1234567890',
        passwordHash: customerPw,
        authProvider: 'password',
        role: 'customer',
        isPhoneVerified: true,
        isEmailVerified: true,
        emergencyContactPhone: '9876543210',
        ratingAvg: '4.92',
        totalRides: 14,
      },
    });

    await prisma.userSettings.upsert({
      where: { userId: 'usr-101' },
      update: {},
      create: {
        userId: 'usr-101',
        appLanguageCode: 'en',
        riderAppLanguage: 'English',
        riderVoiceLanguage: 'English',
      },
    });

    await prisma.user.upsert({
      where: { id: 'admin-1' },
      update: {},
      create: {
        id: 'admin-1',
        fullName: 'Operations Admin',
        firstName: 'Operations',
        lastName: 'Admin',
        email: 'admin@ultrarapido.in',
        countryCode: '+91',
        phone: '9000000001',
        passwordHash: adminPw,
        authProvider: 'password',
        role: 'admin',
        isPhoneVerified: true,
        isEmailVerified: true,
      },
    });

    const captainsSeed = [
      {
        id: 'cap-1',
        fullName: 'Vikram Singh',
        firstName: 'Vikram',
        lastName: 'Singh',
        email: 'vikram@ultrarapido.in',
        phone: '9876500001',
        captainCode: 'UR-CAP-9948',
        zoneId: 'zone-1',
        zoneName: 'Madhapur Hub',
        lat: 17.4486,
        lng: 78.3908,
        walletBalance: '2450.00',
        lifetimeEarned: '8450.00',
        ratingAvg: '4.92',
        totalTrips: 248,
      },
      {
        id: 'col-1',
        fullName: 'Ramesh Rao',
        firstName: 'Ramesh',
        lastName: 'Rao',
        email: 'ramesh@ultrarapido.in',
        phone: '9876500002',
        captainCode: 'UR-CAP-8821',
        zoneId: 'zone-1',
        zoneName: 'Madhapur Hub',
        lat: 17.445,
        lng: 78.387,
        walletBalance: '1200.00',
        lifetimeEarned: '4200.00',
        ratingAvg: '4.85',
        totalTrips: 112,
      },
      {
        id: 'col-2',
        fullName: 'Suresh Kumar',
        firstName: 'Suresh',
        lastName: 'Kumar',
        email: 'suresh@ultrarapido.in',
        phone: '9876500003',
        captainCode: 'UR-CAP-7734',
        zoneId: 'zone-2',
        zoneName: 'Hitech City IT Park',
        lat: 17.4435,
        lng: 78.3772,
        walletBalance: '950.00',
        lifetimeEarned: '2950.00',
        ratingAvg: '4.78',
        totalTrips: 64,
      },
    ];

    for (const c of captainsSeed) {
      await prisma.user.upsert({
        where: { id: c.id },
        update: {},
        create: {
          id: c.id,
          fullName: c.fullName,
          firstName: c.firstName,
          lastName: c.lastName,
          email: c.email,
          countryCode: '+91',
          phone: c.phone,
          passwordHash: captainPw,
          authProvider: 'password',
          role: 'captain',
          isPhoneVerified: true,
          isEmailVerified: true,
          ratingAvg: c.ratingAvg,
          totalRides: c.totalTrips,
        },
      });

      await prisma.userSettings.upsert({
        where: { userId: c.id },
        update: {},
        create: { userId: c.id },
      });

      await prisma.driver.upsert({
        where: { id: c.id },
        update: {},
        create: {
          id: c.id,
          userId: c.id,
          captainCode: c.captainCode,
          dob: '12/05/1995',
          gender: 'Male',
          city: 'Hyderabad',
          state: 'Telangana',
          postalCode: '500081',
          addressLine: 'Madhapur Main Road, Hyderabad',
          emergencyContact: '9876509999',
          bloodGroup: 'O+',
          accountStatus: 'verified',
          availabilityStatus: 'online',
          isOnline: true,
          activeZoneId: c.zoneId,
          activeZoneName: c.zoneName,
          currentLat: c.lat,
          currentLng: c.lng,
          lastLocationAt: now,
          onlineStartedAt: now,
          lastActiveAt: now,
          profileCompletionPct: 100,
          ratingAvg: c.ratingAvg,
          totalTrips: c.totalTrips,
        },
      });

      for (const svc of SUPPORTED_SERVICES) {
        await prisma.driverService.upsert({
          where: {
            driverId_serviceCode: {
              driverId: c.id,
              serviceCode: svc.code,
            },
          },
          update: {},
          create: {
            id: `dsvc-${c.id}-${svc.code}`,
            driverId: c.id,
            serviceCode: svc.code,
            label: svc.label,
            isEnabled: true,
          },
        });
      }

      await prisma.wallet.upsert({
        where: {
          userId_accountScope: {
            userId: c.id,
            accountScope: 'captain',
          },
        },
        update: {},
        create: {
          id: `wlt-cap-${c.id}`,
          userId: c.id,
          accountScope: 'captain',
          balanceInr: c.walletBalance,
          pendingInr: '0.00',
          lifetimeEarnedInr: c.lifetimeEarned,
          lifetimeWithdrawnInr: '0.00',
          dailyTransferLimit: 3,
          transfersUsedToday: 0,
        },
      });
    }

    // 2. Seed Vehicles, Documents & Payout Account for Primary & Colleague Captains
    await prisma.vehicle.upsert({
      where: { id: 'veh-1' },
      update: {},
      create: {
        id: 'veh-1',
        registrationNumber: 'TS 09 AB 1234',
        vehicleCategory: 'bike',
        brand: 'Honda',
        model: 'Activa 6G',
        color: 'Matte Grey',
        manufactureYear: 2024,
        insurancePolicyNo: 'POL-HYD-994812',
        insuranceExpiry: in30Days,
        permitNumber: 'PRM-TS-9948',
        permitExpiry: in30Days,
        approvalStatus: 'verified',
      },
    });
    await prisma.driverVehicle.upsert({
      where: { driverId_vehicleId: { driverId: 'cap-1', vehicleId: 'veh-1' } },
      update: {},
      create: { id: 'dv-1', driverId: 'cap-1', vehicleId: 'veh-1', isPrimary: true },
    });

    await prisma.vehicle.upsert({
      where: { id: 'veh-2' },
      update: {},
      create: {
        id: 'veh-2',
        registrationNumber: 'TS 08 CD 4821',
        vehicleCategory: 'bike',
        brand: 'Bajaj',
        model: 'Pulsar 125',
        color: 'Black',
        manufactureYear: 2023,
        approvalStatus: 'verified',
      },
    });
    await prisma.driverVehicle.upsert({
      where: { driverId_vehicleId: { driverId: 'col-1', vehicleId: 'veh-2' } },
      update: {},
      create: { id: 'dv-2', driverId: 'col-1', vehicleId: 'veh-2', isPrimary: true },
    });

    await prisma.vehicle.upsert({
      where: { id: 'veh-3' },
      update: {},
      create: {
        id: 'veh-3',
        registrationNumber: 'TS 07 EF 7734',
        vehicleCategory: 'auto',
        brand: 'Bajaj',
        model: 'RE Compact',
        color: 'Yellow',
        manufactureYear: 2023,
        approvalStatus: 'verified',
      },
    });
    await prisma.driverVehicle.upsert({
      where: { driverId_vehicleId: { driverId: 'col-2', vehicleId: 'veh-3' } },
      update: {},
      create: { id: 'dv-3', driverId: 'col-2', vehicleId: 'veh-3', isPrimary: true },
    });

    const docsSeed = [
      { id: 'doc-cap1-dl', type: 'driving_license', number: 'TS0920200012345' },
      { id: 'doc-cap1-id', type: 'identity_aadhaar_pan', number: 'ABCDE1234F' },
      { id: 'doc-cap1-rc', type: 'vehicle_rc', number: 'TS09AB1234' },
    ];
    for (const d of docsSeed) {
      await prisma.driverDocument.upsert({
        where: { id: d.id },
        update: {},
        create: {
          id: d.id,
          driverId: 'cap-1',
          documentType: d.type,
          documentNumber: d.number,
          frontFileUrl: `/uploads/seed/${d.id}.jpg`,
          status: 'verified',
          expiryDate: in30Days,
          reviewedByUserId: 'admin-1',
          reviewedAt: now,
        },
      });
    }

    await prisma.payoutAccount.upsert({
      where: { id: 'pa-1' },
      update: {},
      create: {
        id: 'pa-1',
        driverId: 'cap-1',
        accountType: 'bank',
        accountLabel: 'HDFC Bank •••• 4821',
        holderName: 'Vikram Singh',
        accountNumber: '50100048214821',
        ifscCode: 'HDFC0001234',
        isPrimary: true,
        isVerified: true,
      },
    });

    // 3. Customer Wallet, Payment Methods, Saved Places, Safe Places, Promos, Trusted Contacts
    await prisma.wallet.upsert({
      where: {
        userId_accountScope: {
          userId: 'usr-101',
          accountScope: 'customer',
        },
      },
      update: {},
      create: {
        id: 'wlt-cust-usr-101',
        userId: 'usr-101',
        accountScope: 'customer',
        balanceInr: '1250.00',
        pendingInr: '0.00',
        lifetimeEarnedInr: '1250.00',
        lifetimeWithdrawnInr: '0.00',
      },
    });

    const existingCustTx = await prisma.walletTransaction.findUnique({
      where: { id: 'wtx-seed-cust-1' },
    });
    if (!existingCustTx) {
      await prisma.walletTransaction.create({
        data: {
          id: 'wtx-seed-cust-1',
          walletId: 'wlt-cust-usr-101',
          userId: 'usr-101',
          roleScope: 'customer',
          txType: 'credit',
          category: 'topup',
          title: 'Added Money to Wallet',
          subtitle: 'UPI • Instant Top-up',
          amountInr: '1250.00',
          balanceBeforeInr: '0.00',
          balanceAfterInr: '1250.00',
          status: 'completed',
        },
      });
    }

    const paymentMethodsSeed = [
      { id: 'pm-cash', methodType: 'cash', label: 'Cash', subtitle: 'Pay after ride', isDefault: true },
      { id: 'pm-upi', methodType: 'upi', label: 'UPI (GPay / PhonePe)', subtitle: 'raju@okicici', isDefault: false },
      { id: 'pm-wallet', methodType: 'wallet', label: 'Rapido Wallet', subtitle: 'Instant one-tap pay', isDefault: false },
    ];
    for (const pm of paymentMethodsSeed) {
      await prisma.paymentMethod.upsert({
        where: { id: pm.id },
        update: {},
        create: { id: pm.id, userId: 'usr-101', ...pm },
      });
    }

    await prisma.savedPlace.upsert({
      where: { id: 'sav-home' },
      update: {},
      create: {
        id: 'sav-home',
        userId: 'usr-101',
        label: 'Home',
        address: 'Plot 42, Madhapur Kavuri Hills, Hyderabad',
        latitude: 17.4486,
        longitude: 78.3908,
        placeType: 'home',
      },
    });
    await prisma.savedPlace.upsert({
      where: { id: 'sav-work' },
      update: {},
      create: {
        id: 'sav-work',
        userId: 'usr-101',
        label: 'Work',
        address: 'Mindspace Building 9, Hitech City, Hyderabad',
        latitude: 17.4435,
        longitude: 78.3772,
        placeType: 'work',
      },
    });

    const safePlacesSeed = [
      { id: 'sp-1', name: 'Madhapur Metro Police Help Desk', area: 'Madhapur', lat: 17.4486, lng: 78.3908, category: 'Police Post' },
      { id: 'sp-2', name: 'Hitech City Cyber Towers Security Hub', area: 'Hitech City', lat: 17.4435, lng: 78.3772, category: 'Security Hub' },
      { id: 'sp-3', name: 'Apollo Spectra Emergency Gate', area: 'Ameerpet', lat: 17.4375, lng: 78.4483, category: 'Hospital' },
      { id: 'sp-4', name: 'Jubilee Hills Checkpost Metro Desk', area: 'Jubilee Hills', lat: 17.4285, lng: 78.4126, category: 'Metro Safe Zone' },
    ];
    for (const sp of safePlacesSeed) {
      await prisma.safePlace.upsert({
        where: { id: sp.id },
        update: {},
        create: {
          id: sp.id,
          name: sp.name,
          area: sp.area,
          city: 'Hyderabad',
          latitude: sp.lat,
          longitude: sp.lng,
          category: sp.category,
          openStatus: 'Open 24 Hours',
          is24x7: true,
        },
      });
    }

    const promosSeed = [
      { code: 'FREERIDE', title: '25% off up to ₹60', discountPercent: 25, maxDiscountInr: '60.00', minFareInr: '30.00' },
      { code: 'RAPIDO20', title: '20% off up to ₹50', discountPercent: 20, maxDiscountInr: '50.00', minFareInr: '30.00' },
      { code: 'WELCOME30', title: '30% off up to ₹60', discountPercent: 30, maxDiscountInr: '60.00', minFareInr: '40.00' },
      { code: 'SAVE50', title: 'Flat ₹50 discount on Cabs', discountPercent: 50, maxDiscountInr: '50.00', minFareInr: '100.00' },
    ];
    for (const pr of promosSeed) {
      await prisma.promoCode.upsert({
        where: { code: pr.code },
        update: {},
        create: { ...pr, isActive: true, expiresAt: in30Days },
      });
    }

    await prisma.trustedContact.upsert({
      where: { id: 'tc-1' },
      update: {},
      create: {
        id: 'tc-1',
        userId: 'usr-101',
        name: 'Anita Sharma',
        phone: '9876543210',
        relation: 'Family',
        notifyOnSos: true,
      },
    });
    await prisma.trustedContact.upsert({
      where: { id: 'tc-2' },
      update: {},
      create: {
        id: 'tc-2',
        userId: 'usr-101',
        name: 'Karthik Verma',
        phone: '9876511122',
        relation: 'Friend',
        notifyOnSos: true,
      },
    });

    // 4. Pricing Configs (All 6 Vehicle Categories)
    for (const cfg of PRICING_DEFAULTS) {
      await prisma.pricingConfig.upsert({
        where: { vehicleCategory: cfg.id },
        update: {},
        create: {
          id: `cfg-${cfg.id}`,
          vehicleCategory: cfg.id,
          cityCode: 'HYD',
          baseFareInr: cfg.baseFare.toFixed(2),
          baseDistanceKm: cfg.baseDistanceKm.toFixed(2),
          perKmRateInr: cfg.perKmRate.toFixed(2),
          perMinuteRateInr: cfg.perMinRate.toFixed(2),
          waitingChargePerMinInr: cfg.waitingChargePerMin.toFixed(2),
          freeWaitingMinutes: cfg.freeWaitingMins,
          minimumFareInr: cfg.minimumFare.toFixed(2),
          surgeMultiplierMin: cfg.surgeMin.toFixed(2),
          surgeMultiplierMax: cfg.surgeMax.toFixed(2),
          nightChargePercent: cfg.nightChargePercent.toFixed(2),
          nightWindowStart: cfg.nightStart,
          nightWindowEnd: cfg.nightEnd,
          gstPercent: cfg.gstPercent.toFixed(2),
          commissionPercent: cfg.commissionPercent.toFixed(2),
          cancellationFeeInr: cfg.cancellationFee.toFixed(2),
          cancellationFreeWaitMins: cfg.cancellationFreeWaitMins,
          accessPassFeeInr: cfg.accessPassFee.toFixed(2),
          accessPassDurationMode: 'end_of_day',
          accessPassAppliesToPassRides: false,
          passRideIncentiveDefaultInr: cfg.passRideIncentiveDefault.toFixed(2),
          isActive: true,
          updatedByAdminId: 'admin-1',
        },
      });
    }

    // 5. Pass Plans, Pass Types, and Seeded Route/Distance Passes
    for (let i = 0; i < PASS_PLANS_SEED.length; i++) {
      const plan = PASS_PLANS_SEED[i];
      await prisma.passPlan.upsert({
        where: { id: plan.id },
        update: {},
        create: {
          id: plan.id,
          passKind: plan.passKind,
          title: plan.title,
          badge: plan.badge,
          priceInr: plan.priceInr.toFixed(2),
          validityDays: plan.validityDays,
          totalKm: plan.totalKm !== null ? plan.totalKm.toFixed(2) : null,
          defaultVehicleCategory: plan.defaultVehicleCategory,
          features: plan.features,
          isActive: true,
          sortOrder: i,
        },
      });
    }

    await prisma.passType.upsert({
      where: { code: 'route_pass' },
      update: {},
      create: {
        id: 'pt-route',
        code: 'route_pass',
        name: 'Route Pass',
        description: 'Fixed pickup-to-destination daily commute subscription pass',
        defaultValidityDays: 30,
      },
    });
    await prisma.passType.upsert({
      where: { code: 'distance_pass' },
      update: {},
      create: {
        id: 'pt-distance',
        code: 'distance_pass',
        name: 'Distance Pass',
        description: 'Prepaid kilometer bundle for city commutes',
        defaultValidityDays: 30,
      },
    });
    await prisma.passType.upsert({
      where: { code: 'access_pass' },
      update: {},
      create: {
        id: 'pt-access',
        code: 'access_pass',
        name: 'Captain Zero-Commission Access Pass',
        description: 'Daily ₹29 pass waiving standard ride platform commission',
        defaultValidityDays: 1,
      },
    });

    // Seed Customer Active Route Pass (act-pass-1)
    await prisma.pass.upsert({
      where: { id: 'act-pass-1' },
      update: {},
      create: {
        id: 'act-pass-1',
        passTypeId: 'pt-route',
        planId: 'route-monthly',
        passKind: 'route_pass',
        customerId: 'usr-101',
        customerName: 'Raju Sharma',
        customerPhone: '1234567890',
        title: 'Madhapur -> Hitech City Office Pass',
        vehicleCategory: 'bike',
        priceInr: '499.00',
        savingsInr: '280.00',
        status: 'active',
        assignedDriverId: 'cap-1',
        driverAcceptanceStatus: 'accepted',
        startsAt: now,
        expiresAt: in30Days,
      },
    });
    await prisma.routePassDetail.upsert({
      where: { passId: 'act-pass-1' },
      update: {},
      create: {
        id: 'rpd-act-pass-1',
        passId: 'act-pass-1',
        routeName: 'Madhapur <-> Hitech City',
        pickupStop: 'Madhapur Metro Gate 2',
        dropStop: 'Mindspace Gate 9',
        originAddress: 'Madhapur Metro Gate 2, Hyderabad',
        destinationAddress: 'Mindspace Gate 9, Hitech City',
        originLat: 17.4486,
        originLng: 78.3908,
        destinationLat: 17.4435,
        destinationLng: 78.3772,
        permittedRadiusKm: '2.00',
        totalPermittedRides: 60,
        ridesUsed: 8,
        totalDays: 30,
        daysRemaining: 22,
        maxRideDistanceKm: '12.00',
        morningSlotLabel: '09:00 AM',
        eveningSlotLabel: '06:30 PM',
      },
    });
    await prisma.routePassDailyRide.upsert({
      where: { passId_rideDateIso: { passId: 'act-pass-1', rideDateIso: todayIso } },
      update: {},
      create: {
        id: 'rpdr-act-1',
        passId: 'act-pass-1',
        rideDateIso: todayIso,
        morningStatus: 'scheduled',
        eveningStatus: 'scheduled',
      },
    });

    // Seed Customer Active Distance Pass (dp-seed-1)
    await prisma.pass.upsert({
      where: { id: 'dp-seed-1' },
      update: {},
      create: {
        id: 'dp-seed-1',
        passTypeId: 'pt-distance',
        planId: 'dist-100',
        passKind: 'distance_pass',
        customerId: 'usr-101',
        customerName: 'Raju Sharma',
        customerPhone: '1234567890',
        title: '100 km Pro Mobility Pass',
        vehicleCategory: 'auto',
        priceInr: '649.00',
        savingsInr: '220.00',
        status: 'active',
        driverAcceptanceStatus: 'accepted',
        startsAt: now,
        expiresAt: in30Days,
      },
    });
    await prisma.distancePassDetail.upsert({
      where: { passId: 'dp-seed-1' },
      update: {},
      create: {
        id: 'dpd-seed-1',
        passId: 'dp-seed-1',
        planTitle: '100 km Pro Mobility Pass',
        totalKm: '100.00',
        usedKm: '27.50',
        remainingKm: '72.50',
        totalDays: 30,
        daysRemaining: 24,
        maxDistancePerRideKm: '25.00',
        validFrom: now,
        validUntil: in30Days,
      },
    });

    // Seed Route Pass for Driver Fulfillment / Reassignment (pre-accepted by cap-1) & Open Distance Pass Offer
    await prisma.pass.upsert({
      where: { id: 'pass-route-1' },
      update: {},
      create: {
        id: 'pass-route-1',
        passTypeId: 'pt-route',
        planId: 'route-monthly',
        passKind: 'route_pass',
        customerId: 'usr-101',
        customerName: 'Raju Sharma',
        customerPhone: '1234567890',
        title: 'Madhapur to Hitech City Corridor Pass',
        vehicleCategory: 'bike',
        priceInr: '499.00',
        savingsInr: '140.00',
        status: 'active',
        assignedDriverId: 'cap-1',
        driverAcceptanceStatus: 'accepted',
        startsAt: now,
        expiresAt: in30Days,
      },
    });
    await prisma.driverPass.upsert({
      where: { driverId_passId: { driverId: 'cap-1', passId: 'pass-route-1' } },
      update: {},
      create: {
        id: 'dpa-seed-route-1',
        driverId: 'cap-1',
        passId: 'pass-route-1',
        passCategory: 'route_pass',
        assignmentStatus: 'accepted',
        acceptedAt: now,
      },
    });
    await prisma.routePassDetail.upsert({
      where: { passId: 'pass-route-1' },
      update: {},
      create: {
        id: 'rpd-route-1',
        passId: 'pass-route-1',
        routeName: 'Madhapur -> Hitech City',
        pickupStop: 'Madhapur Metro Station',
        dropStop: 'Cyber Towers Gate 1',
        originAddress: 'Madhapur Metro Station, Hyderabad',
        destinationAddress: 'Cyber Towers, Hitech City, Hyderabad',
        originLat: 17.4486,
        originLng: 78.3908,
        destinationLat: 17.4435,
        destinationLng: 78.3772,
        permittedRadiusKm: '2.50',
        totalPermittedRides: 60,
        ridesUsed: 2,
        totalDays: 30,
        daysRemaining: 28,
        maxRideDistanceKm: '12.00',
        morningSlotLabel: '09:00 AM',
        eveningSlotLabel: '06:30 PM',
      },
    });

    await prisma.pass.upsert({
      where: { id: 'pass-dist-1' },
      update: {},
      create: {
        id: 'pass-dist-1',
        passTypeId: 'pt-distance',
        planId: 'dist-50',
        passKind: 'distance_pass',
        customerId: 'usr-101',
        customerName: 'Raju Sharma',
        customerPhone: '1234567890',
        title: '50 km City Saver Pack',
        vehicleCategory: 'bike',
        priceInr: '349.00',
        savingsInr: '90.00',
        status: 'active',
        driverAcceptanceStatus: 'pending',
        startsAt: now,
        expiresAt: in30Days,
      },
    });
    await prisma.distancePassDetail.upsert({
      where: { passId: 'pass-dist-1' },
      update: {},
      create: {
        id: 'dpd-dist-1',
        passId: 'pass-dist-1',
        planTitle: '50 km City Saver Pack',
        totalKm: '50.00',
        usedKm: '12.00',
        remainingKm: '38.00',
        totalDays: 30,
        daysRemaining: 26,
        maxDistancePerRideKm: '15.00',
        validFrom: now,
        validUntil: in30Days,
      },
    });

    // 6. Seed Rides & Encrypted Boarding OTPs
    await prisma.ride.upsert({
      where: { id: 'ride-hist-1' },
      update: {},
      create: {
        id: 'ride-hist-1',
        orderCode: 'UR-HIST-1001',
        customerId: 'usr-101',
        driverId: 'cap-1',
        vehicleId: 'veh-1',
        bookingType: 'standard',
        vehicleCategory: 'bike',
        vehicleLabel: 'Bike Taxi',
        pickupAddress: 'Madhapur Metro Station, Hyderabad',
        pickupLat: 17.4486,
        pickupLng: 78.3908,
        dropAddress: 'IKEA Mindspace, Hitech City',
        dropLat: 17.439,
        dropLng: 78.374,
        pickupZone: 'Madhapur Hub',
        dropZone: 'Hitech City IT Park',
        paymentMethodId: 'pm-upi',
        paymentMethodType: 'upi',
        quotedFareInr: '78.00',
        estimatedDistanceKm: '4.20',
        actualDistanceKm: '4.20',
        estimatedDurationMins: 14,
        actualDurationMins: 13,
        estimatedFareInr: '78.00',
        finalFareInr: '78.00',
        captainName: 'Vikram Singh',
        captainRating: '4.92',
        vehicleModelLabel: 'Honda Activa 6G',
        vehiclePlateNumber: 'TS 09 AB 1234',
        customerRating: 5,
        customerFeedback: 'Fast pickup and smooth ride!',
        status: 'completed',
        acceptedAt: now,
        startedAt: now,
        completedAt: now,
      },
    });

    await prisma.ride.upsert({
      where: { id: 'ride-req-1' },
      update: {},
      create: {
        id: 'ride-req-1',
        orderCode: 'UR-REQ-2001',
        customerId: 'usr-101',
        vehicleCategory: 'bike',
        vehicleLabel: 'Bike Taxi',
        bookingType: 'standard',
        pickupAddress: 'Madhapur Metro Station, Hyderabad',
        pickupLat: 17.4486,
        pickupLng: 78.3908,
        dropAddress: 'DLF Cyber City, Gachibowli',
        dropLat: 17.4435,
        dropLng: 78.352,
        pickupZone: 'Madhapur Hub',
        dropZone: 'Gachibowli Financial Dist',
        paymentMethodId: 'pm-cash',
        paymentMethodType: 'cash',
        quotedFareInr: '65.00',
        estimatedDistanceKm: '5.10',
        estimatedDurationMins: 16,
        estimatedFareInr: '65.00',
        status: 'requested',
        requestExpiresAt: in15Mins,
      },
    });

    await prisma.otpVerification.upsert({
      where: { id: 'otp-ride-req-1' },
      update: {},
      create: {
        id: 'otp-ride-req-1',
        userId: 'usr-101',
        target: 'ride:ride-req-1',
        channel: 'ride_start',
        purpose: 'ride_start',
        rideId: 'ride-req-1',
        bookingType: 'standard',
        scheduledDateIso: todayIso,
        journeySlot: 'single',
        codeHash: sha256('1234'),
        codeEncrypted: encryptOtpCode('1234'),
        expiresAt: in30Days,
        status: 'pending',
      },
    });

    await prisma.ride.upsert({
      where: { id: 'ride-req-pass-1' },
      update: {},
      create: {
        id: 'ride-req-pass-1',
        orderCode: 'UR-PASS-2002',
        customerId: 'usr-101',
        bookingType: 'route_pass',
        passId: 'pass-route-1',
        journeySlot: 'morning',
        vehicleCategory: 'bike',
        vehicleLabel: 'Bike Taxi',
        pickupAddress: 'Madhapur Metro Station, Hyderabad',
        pickupLat: 17.4486,
        pickupLng: 78.3908,
        dropAddress: 'Cyber Towers, Hitech City, Hyderabad',
        dropLat: 17.4435,
        dropLng: 78.3772,
        pickupZone: 'Madhapur Hub',
        dropZone: 'Hitech City IT Park',
        paymentMethodId: 'pm-wallet',
        paymentMethodType: 'wallet',
        quotedFareInr: '72.00',
        estimatedDistanceKm: '3.60',
        estimatedDurationMins: 12,
        estimatedFareInr: '72.00',
        passCoverageStatus: 'covered_by_route_pass',
        coveredDistanceKm: '3.60',
        scheduledDateIso: todayIso,
        scheduledTimeLabel: '09:00 AM',
        status: 'requested',
        requestExpiresAt: in15Mins,
      },
    });

    await prisma.otpVerification.upsert({
      where: { id: 'otp-ride-req-pass-1' },
      update: {},
      create: {
        id: 'otp-ride-req-pass-1',
        userId: 'usr-101',
        target: 'ride:ride-req-pass-1',
        channel: 'ride_start',
        purpose: 'ride_start',
        rideId: 'ride-req-pass-1',
        bookingType: 'route_pass',
        passId: 'pass-route-1',
        scheduledDateIso: todayIso,
        journeySlot: 'morning',
        codeHash: sha256('1234'),
        codeEncrypted: encryptOtpCode('1234'),
        expiresAt: in30Days,
        status: 'pending',
      },
    });

    await prisma.driverEarning.upsert({
      where: { id: 'earn-seed-1' },
      update: {},
      create: {
        id: 'earn-seed-1',
        driverId: 'cap-1',
        rideId: 'ride-hist-1',
        earningKind: 'ride',
        grossFareInr: '78.00',
        platformCommissionInr: '7.80',
        commissionPercent: '10.00',
        incentiveInr: '0.00',
        bonusInr: '0.00',
        netEarningInr: '70.20',
      },
    });

    await prisma.rating.upsert({
      where: { id: 'rat-seed-1' },
      update: {},
      create: {
        id: 'rat-seed-1',
        rideId: 'ride-hist-1',
        driverId: 'cap-1',
        customerId: 'usr-101',
        score: 5,
        feedback: 'Fast pickup and polite captain.',
        tags: ['Punctual', 'Safe Ride'],
      },
    });

    await prisma.notification.upsert({
      where: { id: 'notif-seed-1' },
      update: {},
      create: {
        id: 'notif-seed-1',
        userId: 'cap-1',
        roleScope: 'captain',
        kind: 'earnings',
        title: 'Welcome Captain Vikram',
        body: 'Your account is verified and ready for rides in Madhapur Hub.',
        isRead: false,
      },
    });

    await prisma.notification.upsert({
      where: { id: 'notif-cust-seed-1' },
      update: {},
      create: {
        id: 'notif-cust-seed-1',
        userId: 'usr-101',
        roleScope: 'customer',
        kind: 'ride_accepted',
        title: 'Active Commute Pass Ready',
        body: 'Your Madhapur -> Hitech City Office Pass is active for bookings.',
        isRead: false,
      },
    });
  } finally {
    if (shouldDisconnect) {
      await prisma.$disconnect();
    }
  }
}

const isDirectExecution =
  process.argv[1] &&
  (process.argv[1].endsWith('seed.ts') || process.argv[1].endsWith('seed.js'));

if (isDirectExecution) {
  runSeed()
    .then(() => {
      console.log('Unified database seed completed.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
