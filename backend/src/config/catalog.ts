export type VehicleCategory =
  | 'bike'
  | 'bike_lite'
  | 'auto'
  | 'car'
  | 'maxi_cab'
  | 'travels_van';

export interface VehiclePricingConfig {
  id: VehicleCategory;
  name: string;
  baseFare: number;
  baseDistanceKm: number;
  perKmRate: number;
  perMinRate: number;
  waitingChargePerMin: number;
  freeWaitingMins: number;
  minimumFare: number;
  surgeMin: number;
  surgeMax: number;
  nightChargePercent: number;
  nightStart: string;
  nightEnd: string;
  gstPercent: number;
  commissionPercent: number;
  cancellationFee: number;
  cancellationFreeWaitMins: number;
  accessPassFee: number;
  passRideIncentiveDefault: number;
  etaMins: number;
  baseMultiplier: number;
  capacityLabel: string;
  tagline: string;
  icon: string;
}

export const VEHICLE_PRICING_CATALOG: Record<VehicleCategory, VehiclePricingConfig> = {
  bike: {
    id: 'bike',
    name: 'Bike Taxi',
    baseFare: 30,
    baseDistanceKm: 1.5,
    perKmRate: 12,
    perMinRate: 1.5,
    waitingChargePerMin: 1,
    freeWaitingMins: 3,
    minimumFare: 35,
    surgeMin: 1.0,
    surgeMax: 2.5,
    nightChargePercent: 20,
    nightStart: '23:00',
    nightEnd: '05:00',
    gstPercent: 5,
    commissionPercent: 10,
    cancellationFee: 25,
    cancellationFreeWaitMins: 3,
    accessPassFee: 29,
    passRideIncentiveDefault: 15,
    etaMins: 3,
    baseMultiplier: 1.0,
    capacityLabel: '1 seat',
    tagline: 'Fastest solo commute through traffic',
    icon: 'motorbike',
  },
  bike_lite: {
    id: 'bike_lite',
    name: 'Bike Lite',
    baseFare: 25,
    baseDistanceKm: 1.5,
    perKmRate: 10,
    perMinRate: 1.25,
    waitingChargePerMin: 1,
    freeWaitingMins: 3,
    minimumFare: 29,
    surgeMin: 1.0,
    surgeMax: 2.0,
    nightChargePercent: 15,
    nightStart: '23:00',
    nightEnd: '05:00',
    gstPercent: 5,
    commissionPercent: 10,
    cancellationFee: 25,
    cancellationFreeWaitMins: 3,
    accessPassFee: 29,
    passRideIncentiveDefault: 12,
    etaMins: 4,
    baseMultiplier: 0.88,
    capacityLabel: '1 seat',
    tagline: 'Budget two-wheeler ride',
    icon: 'bicycle',
  },
  auto: {
    id: 'auto',
    name: 'Auto',
    baseFare: 35,
    baseDistanceKm: 1.8,
    perKmRate: 15,
    perMinRate: 2.0,
    waitingChargePerMin: 1.5,
    freeWaitingMins: 3,
    minimumFare: 45,
    surgeMin: 1.0,
    surgeMax: 2.5,
    nightChargePercent: 25,
    nightStart: '23:00',
    nightEnd: '05:00',
    gstPercent: 5,
    commissionPercent: 10,
    cancellationFee: 25,
    cancellationFreeWaitMins: 3,
    accessPassFee: 29,
    passRideIncentiveDefault: 20,
    etaMins: 4,
    baseMultiplier: 1.3,
    capacityLabel: '3 seats',
    tagline: 'Doorstep auto without bargaining',
    icon: 'rickshaw',
  },
  car: {
    id: 'car',
    name: 'Car / Cab',
    baseFare: 50,
    baseDistanceKm: 2.0,
    perKmRate: 18,
    perMinRate: 2.5,
    waitingChargePerMin: 2.0,
    freeWaitingMins: 3,
    minimumFare: 65,
    surgeMin: 1.0,
    surgeMax: 3.0,
    nightChargePercent: 25,
    nightStart: '23:00',
    nightEnd: '05:00',
    gstPercent: 5,
    commissionPercent: 10,
    cancellationFee: 25,
    cancellationFreeWaitMins: 3,
    accessPassFee: 29,
    passRideIncentiveDefault: 25,
    etaMins: 5,
    baseMultiplier: 1.7,
    capacityLabel: '4 seats',
    tagline: 'AC hatchbacks and comfortable sedans',
    icon: 'car-side',
  },
  maxi_cab: {
    id: 'maxi_cab',
    name: 'Maxi Cab',
    baseFare: 75,
    baseDistanceKm: 2.0,
    perKmRate: 22,
    perMinRate: 3.0,
    waitingChargePerMin: 2.5,
    freeWaitingMins: 4,
    minimumFare: 95,
    surgeMin: 1.0,
    surgeMax: 3.0,
    nightChargePercent: 25,
    nightStart: '23:00',
    nightEnd: '05:00',
    gstPercent: 5,
    commissionPercent: 10,
    cancellationFee: 25,
    cancellationFreeWaitMins: 3,
    accessPassFee: 29,
    passRideIncentiveDefault: 30,
    etaMins: 7,
    baseMultiplier: 2.1,
    capacityLabel: '6 seats',
    tagline: 'Spacious SUVs for airport & group rides',
    icon: 'car-estate',
  },
  travels_van: {
    id: 'travels_van',
    name: 'Travels Van',
    baseFare: 110,
    baseDistanceKm: 3.0,
    perKmRate: 28,
    perMinRate: 3.5,
    waitingChargePerMin: 3.0,
    freeWaitingMins: 5,
    minimumFare: 140,
    surgeMin: 1.0,
    surgeMax: 2.5,
    nightChargePercent: 25,
    nightStart: '23:00',
    nightEnd: '05:00',
    gstPercent: 5,
    commissionPercent: 10,
    cancellationFee: 25,
    cancellationFreeWaitMins: 3,
    accessPassFee: 29,
    passRideIncentiveDefault: 40,
    etaMins: 9,
    baseMultiplier: 2.6,
    capacityLabel: '12 seats',
    tagline: 'Tempo traveller for large groups & outstation',
    icon: 'van-passenger',
  },
};

export const PRICING_DEFAULTS = Object.values(VEHICLE_PRICING_CATALOG);

export const PASS_PLANS_SEED = [
  {
    id: 'pass-weekly-bike',
    passKind: 'route_pass' as const,
    title: '7-Day Bike Route Pass',
    badge: 'Try it',
    priceInr: 149,
    validityDays: 7,
    totalKm: null,
    defaultVehicleCategory: 'bike',
    features: [
      'Up to 14 fixed-route bike commutes',
      'Zero peak-hour surge on your route',
      'Guaranteed morning & evening pickup window',
    ],
  },
  {
    id: 'route-weekly',
    passKind: 'route_pass' as const,
    title: '7-Day Route Pass',
    badge: 'Try it',
    priceInr: 149,
    validityDays: 7,
    totalKm: null,
    defaultVehicleCategory: 'bike',
    features: [
      'Up to 14 fixed-route commutes',
      'Zero peak-hour surge on your route',
      'Guaranteed morning & evening pickup window',
    ],
  },
  {
    id: 'route-monthly',
    passKind: 'route_pass' as const,
    title: '30-Day Office Commute Pass',
    badge: 'Most Popular',
    priceInr: 499,
    validityDays: 30,
    totalKm: null,
    defaultVehicleCategory: 'bike',
    features: [
      'Up to 60 fixed-route commutes per month',
      'Priority Captain matching during peak hours',
      'One-tap morning/evening schedule edits',
    ],
  },
  {
    id: 'dist-weekly-car-10',
    passKind: 'distance_pass' as const,
    title: '10 km Weekly Cab Saver',
    badge: 'Quick Pack',
    priceInr: 179,
    validityDays: 7,
    totalKm: 10,
    defaultVehicleCategory: 'car',
    features: [
      '10 km prepaid city cab bundle valid 7 days',
      'Partial trip coverage supported automatically',
      'Zero deduction on ride cancellation',
    ],
  },
  {
    id: 'dist-50',
    passKind: 'distance_pass' as const,
    title: '50 km City Saver Pack',
    badge: 'Starter',
    priceInr: 349,
    validityDays: 30,
    totalKm: 50,
    defaultVehicleCategory: 'bike',
    features: [
      'Valid across all bikes & autos city-wide',
      'Pay flat rate per km with zero surge',
      'Partial distance cover supported on longer rides',
    ],
  },
  {
    id: 'dist-100',
    passKind: 'distance_pass' as const,
    title: '100 km Pro Mobility Pass',
    badge: 'Best Value',
    priceInr: 649,
    validityDays: 30,
    totalKm: 100,
    defaultVehicleCategory: 'auto',
    features: [
      '100 km anywhere in city limits for 30 days',
      'Works for Bikes, Autos & Cabs',
      'Real-time leftover km balance after each ride',
    ],
  },
  {
    id: 'dist-250',
    passKind: 'distance_pass' as const,
    title: '250 km Unlimited Commuter',
    badge: 'Heavy Rider',
    priceInr: 1499,
    validityDays: 45,
    totalKm: 250,
    defaultVehicleCategory: 'car',
    features: [
      '250 km flex balance valid 45 days',
      'Transfer between office, errands & weekend rides',
      'Priority support & zero cancellation fee',
    ],
  },
];

export const RIDER_ZONE_HUBS = [
  { id: 'zone-1', name: 'Madhapur Hub', demandLevel: 'Very High', multiplier: 1.35, lat: 17.4486, lng: 78.3908 },
  { id: 'zone-2', name: 'Hitech City IT Park', demandLevel: 'High', multiplier: 1.25, lat: 17.4435, lng: 78.3772 },
  { id: 'zone-3', name: 'Gachibowli Financial Dist', demandLevel: 'High', multiplier: 1.20, lat: 17.4401, lng: 78.3489 },
  { id: 'zone-4', name: 'Jubilee Hills Checkpost', demandLevel: 'Medium', multiplier: 1.10, lat: 17.4285, lng: 78.4126 },
  { id: 'zone-5', name: 'Banjara Hills Rd 12', demandLevel: 'Medium', multiplier: 1.10, lat: 17.4123, lng: 78.4392 },
  { id: 'zone-6', name: 'Secunderabad Railway Stn', demandLevel: 'Very High', multiplier: 1.30, lat: 17.4344, lng: 78.5013 },
];

export const SUPPORTED_SERVICES = [
  { code: 'bike_taxi', label: 'Bike Taxi', category: 'bike', description: 'Quick single-passenger bike rides' },
  { code: 'bike_lite', label: 'Bike Lite', category: 'bike_lite', description: 'Economy lightweight scooter/bike rides' },
  { code: 'auto', label: 'Auto Rickshaw', category: 'auto', description: 'Three-wheeler short & medium trips' },
  { code: 'car_cab', label: 'City Cab', category: 'car', description: 'AC hatchback & sedan passenger rides' },
  { code: 'maxi_cab', label: 'Maxi Cab / SUV', category: 'maxi_cab', description: '6-seater airport & group trips' },
  { code: 'parcel', label: 'Parcel Delivery', category: 'bike', description: 'Point-to-point intra-city package drop' },
  { code: 'pass_commute', label: 'Route & Distance Pass', category: 'bike', description: 'Fixed-route & km-pack daily commuter rides' },
];

export const SUPPORTED_LANGUAGES = [
  { code: 'en', name: 'English', nativeName: 'English' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी' },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు' },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்' },
  { code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ' },
  { code: 'mr', name: 'Marathi', nativeName: 'मराठी' },
  { code: 'bn', name: 'Bengali', nativeName: 'বাংলা' },
];

export const SUPPORT_TOPICS_META = [
  {
    id: 'fare_issue',
    title: 'Fare / Payment Issue',
    subtitle: 'Overcharged fare, wallet deduction, or promo code dispute',
  },
  {
    id: 'pass_issue',
    title: 'Route / Distance Pass Help',
    subtitle: 'Pass activation, km balance, or schedule change queries',
  },
  {
    id: 'safety_incident',
    title: 'Safety & Captain Feedback',
    subtitle: 'Report unsafe driving, route deviation, or lost item',
  },
  {
    id: 'payout_settlement',
    title: 'Captain Wallet & Payout Delay',
    subtitle: 'Pending bank transfer, UPI payout failure, or incentive query',
  },
  {
    id: 'kyc_documents',
    title: 'KYC / Vehicle Verification',
    subtitle: 'Document upload review, license expiry, or vehicle approval',
  },
  {
    id: 'app_bug',
    title: 'App / Account Issue',
    subtitle: 'Login OTP, GPS accuracy, or technical problem',
  },
];
