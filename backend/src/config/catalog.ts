export type VehicleId = 'bike' | 'bike_lite' | 'auto' | 'car' | 'maxi_cab' | 'travels_van';
export type PassTier = 'daily' | 'weekly' | 'monthly';

export interface VehiclePricingConfig {
  id: VehicleId;
  name: string;
  capacity: number;
  etaMinutes: number;
  baseFareInr: number;
  perKmRateInr: number;
  defaultFareInr: number;
  originalFareInr?: number;
}

export const VEHICLE_PRICING_CATALOG: Record<VehicleId, VehiclePricingConfig> = {
  bike: {
    id: 'bike',
    name: 'Bike',
    capacity: 1,
    etaMinutes: 3,
    baseFareInr: 14,
    perKmRateInr: 7,
    defaultFareInr: 24,
  },
  bike_lite: {
    id: 'bike_lite',
    name: 'Bike Lite',
    capacity: 1,
    etaMinutes: 4,
    baseFareInr: 10,
    perKmRateInr: 5.5,
    defaultFareInr: 18,
  },
  auto: {
    id: 'auto',
    name: 'Auto',
    capacity: 3,
    etaMinutes: 5,
    baseFareInr: 45,
    perKmRateInr: 16,
    defaultFareInr: 150,
    originalFareInr: 180,
  },
  car: {
    id: 'car',
    name: 'Car',
    capacity: 4,
    etaMinutes: 6,
    baseFareInr: 70,
    perKmRateInr: 22,
    defaultFareInr: 195,
  },
  maxi_cab: {
    id: 'maxi_cab',
    name: 'Maxi Cab',
    capacity: 4,
    etaMinutes: 8,
    baseFareInr: 85,
    perKmRateInr: 25,
    defaultFareInr: 220,
  },
  travels_van: {
    id: 'travels_van',
    name: 'Travels Van',
    capacity: 6,
    etaMinutes: 12,
    baseFareInr: 140,
    perKmRateInr: 32,
    defaultFareInr: 350,
  },
};

export const RIDER_ZONE_HUBS = [
  { id: 'hub-1', label: 'Hitech City, Madhapur • Hyderabad' },
  { id: 'hub-2', label: '215, A.P.H.B. Colony • Srikakulam' },
  { id: 'hub-3', label: 'RTC Complex Junction • Balaga' },
] as const;

export const PASS_PLANS_SEED = [
  {
    id: 'pass-daily-bike',
    passType: 'route',
    tier: 'daily',
    title: 'Daily Commute Pass',
    subtitle: 'Up to 4 rides/day • Zero surge pricing',
    badgeLabel: '1 Day',
    durationDays: 1,
    vehicleId: 'bike',
    priceInr: 79,
    maxRides: 4,
    isMultiRide: true,
    isShared: false,
  },
  {
    id: 'pass-daily-auto',
    passType: 'route',
    tier: 'daily',
    title: 'Daily Auto Saver',
    subtitle: '2 rides within 12 km • Instant pickup',
    badgeLabel: '1 Day',
    durationDays: 1,
    vehicleId: 'auto',
    priceInr: 149,
    maxRides: 2,
    isMultiRide: true,
    isShared: false,
  },
  {
    id: 'pass-weekly-bike',
    passType: 'route',
    tier: 'weekly',
    title: 'Weekly Ultra Pass',
    subtitle: '14 rides/week • Priority captain match',
    badgeLabel: '7 Days',
    durationDays: 7,
    vehicleId: 'bike',
    priceInr: 299,
    maxRides: 14,
    isMultiRide: true,
    isShared: false,
  },
  {
    id: 'pass-weekly-auto',
    passType: 'route',
    tier: 'weekly',
    title: 'Weekly Auto Flex',
    subtitle: '10 auto rides • Shareable with family',
    badgeLabel: '7 Days',
    durationDays: 7,
    vehicleId: 'auto',
    priceInr: 549,
    maxRides: 10,
    isMultiRide: true,
    isShared: true,
  },
  {
    id: 'pass-monthly-bike',
    passType: 'route',
    tier: 'monthly',
    title: 'Monthly Pro Pass',
    subtitle: '50 rides/month • Scheduled ride access',
    badgeLabel: '30 Days',
    durationDays: 30,
    vehicleId: 'bike',
    priceInr: 899,
    maxRides: 50,
    isMultiRide: true,
    isShared: false,
  },
  {
    id: 'pass-monthly-car',
    passType: 'route',
    tier: 'monthly',
    title: 'Monthly Executive Cab',
    subtitle: '30 cab rides • Airport & office priority',
    badgeLabel: '30 Days',
    durationDays: 30,
    vehicleId: 'car',
    priceInr: 2499,
    maxRides: 30,
    isMultiRide: true,
    isShared: false,
  },
] as const;

export const SUPPORTED_LANGUAGES = [
  { code: 'en', name: 'English', nativeName: 'English' },
  { code: 'te', name: 'తెలుగు', nativeName: 'తెలుగు' },
  { code: 'hi', name: 'हिन्दी', nativeName: 'हिन्दी' },
  { code: 'ta', name: 'தமிழ்', nativeName: 'தமிழ்' },
  { code: 'kn', name: 'ಕನ್ನಡ', nativeName: 'ಕನ್ನಡ' },
  { code: 'ml', name: 'മലയാളം', nativeName: 'മലയാളം' },
  { code: 'mr', name: 'मराठी', nativeName: 'मराठी' },
  { code: 'bn', name: 'বাংলা', nativeName: 'বাংলা' },
  { code: 'gu', name: 'ગુજરાતી', nativeName: 'ગુજરાતી' },
  { code: 'pa', name: 'ਪੰਜਾਬੀ', nativeName: 'ਪੰਜਾਬੀ' },
  { code: 'ur', name: 'اردو', nativeName: 'اردو' },
  { code: 'or', name: 'ଓଡ଼ିଆ', nativeName: 'ଓଡ଼ିଆ' },
  { code: 'as', name: 'অসমীয়া', nativeName: 'অসমীয়া' },
  { code: 'bn_std', name: 'বাংলা (মান)', nativeName: 'বাংলা (মান)' },
  { code: 'ne', name: 'नेपाली', nativeName: 'नेपाली' },
  { code: 'kok', name: 'कोंकणी', nativeName: 'कोंकणी' },
  { code: 'sa', name: 'संस्कृतम्', nativeName: 'संस्कृतम्' },
  { code: 'es', name: 'Español', nativeName: 'Español' },
  { code: 'fr', name: 'Français', nativeName: 'Français' },
  { code: 'de', name: 'Deutsch', nativeName: 'Deutsch' },
  { code: 'pt', name: 'Português', nativeName: 'Português' },
  { code: 'it', name: 'Italiano', nativeName: 'Italiano' },
  { code: 'ja', name: '日本語', nativeName: '日本語' },
  { code: 'ko', name: '한국어', nativeName: '한국어' },
  { code: 'ar', name: 'العربية', nativeName: 'العربية' },
] as const;

export const SUPPORT_TOPICS_META = {
  driver_issue: {
    title: 'Captain Behavior or Conduct',
    subtitle: 'Unsafe driving, rude behavior, or wrong captain',
    summary:
      'Report unsafe riding, unverified captain identity, or conduct concerns for immediate team review.',
    checklist: [
      'Include the Trip ID and approximate time of the incident.',
      'Mention whether the vehicle plate matched the app.',
      'Use Emergency Alert if you are in immediate danger.',
    ],
  },
  vehicle_issue: {
    title: 'Vehicle Condition & Helmet',
    subtitle: 'Missing helmet, damaged seat, or mechanical problem',
    summary:
      'Let us know if the assigned vehicle or safety gear did not meet Ultra Rapido quality standards.',
    checklist: [
      'Specify missing helmet, faulty brakes, or cleanliness issue.',
      'You can request a free ride cancellation before boarding.',
    ],
  },
  pickup_drop: {
    title: 'Pickup or Drop Route Mismatch',
    subtitle: 'Captain took a longer detour or wrong drop point',
    summary:
      'Submit route variance reports so our operations team can verify GPS logs and adjust any extra fare.',
    checklist: [
      'Confirm both intended pickup and drop addresses.',
      'Review fare receipt before submitting adjustment.',
    ],
  },
  fare_issue: {
    title: 'Fare, Pass & Payment Issue',
    subtitle: 'Overcharged ride, pass not applied, or wallet debit error',
    summary:
      'Get instant review on double charges, promo code failures, or Route/Distance pass billing disputes.',
    checklist: [
      'Specify payment method (Cash, UPI, Wallet, or Pass).',
      'Pass refunds are credited back to your Ultra Wallet.',
    ],
  },
  lost_item: {
    title: 'Lost & Found Item',
    subtitle: 'Left phone, bag, keys, or wallet in a ride',
    summary:
      'We connect you directly with your trip captain and prioritize retrieval support.',
    checklist: [
      'Describe the item color, size, and where it was placed.',
      'Share an active callback phone number.',
    ],
  },
  safety_concern: {
    title: 'Safety & Harassment Concern',
    subtitle: 'Urgent safety escalation or uncomfortable trip experience',
    summary:
      'High-priority trust & safety escalation reviewed by a dedicated safety officer.',
    checklist: [
      'If currently in danger, open Emergency Alert (112) immediately.',
      'Trusted contacts can also view live trip shares from Safety Center.',
    ],
  },
  other: {
    title: 'Other Ride Feedback',
    subtitle: 'App issue, captain commendation, or general query',
    summary: 'Share general feedback or app bugs with the Ultra Rapido support desk.',
    checklist: ['Attach screenshots or details if reporting an app bug.'],
  },
} as const;
