import type {
  ActivePass,
  AppNotification,
  ChatMessage,
  CustomerUser,
  PassPlan,
  SafePlaceOption,
  SupportIssueTopic,
  TripRecord,
  TrustedContact,
  VehicleId,
  WalletTransaction,
} from '@/types';

export const INITIAL_CUSTOMER_USER: CustomerUser = {
  id: 'usr-101',
  fullName: 'Raju',
  email: 'raju@ultrarapido.in',
  phone: '1234567890',
};

export interface PassVehicleCategory {
  id: VehicleId;
  name: string;
  tagline: string;
  startingPriceInr: number;
  maxDistanceKm: number;
}

export const PASS_VEHICLE_CATEGORIES: PassVehicleCategory[] = [
  {
    id: 'bike',
    name: 'Bike',
    tagline: 'Fastest solo city commute',
    startingPriceInr: 79,
    maxDistanceKm: 12,
  },
  {
    id: 'bike_lite',
    name: 'Bike Lite',
    tagline: 'Economical short-hop rides',
    startingPriceInr: 59,
    maxDistanceKm: 8,
  },
  {
    id: 'auto',
    name: 'Auto',
    tagline: 'Covered comfort for up to 3 riders',
    startingPriceInr: 149,
    maxDistanceKm: 15,
  },
  {
    id: 'car',
    name: 'Cab / Maxi',
    tagline: 'AC hatchback & sedan commutes',
    startingPriceInr: 249,
    maxDistanceKm: 20,
  },
];

export const PASS_PLANS_CATALOG: PassPlan[] = [
  {
    id: 'pass-daily-bike',
    tier: 'daily',
    title: 'Daily Commute Pass',
    subtitle: 'Up to 4 rides/day • Zero surge pricing',
    badgeLabel: '1 Day',
    durationDays: 1,
    vehicleId: 'bike',
    priceInr: 79,
    maxRides: 4,
    isMultiRide: true,
  },
  {
    id: 'pass-daily-auto',
    tier: 'daily',
    title: 'Daily Auto Saver',
    subtitle: '2 rides within 12 km • Instant pickup',
    badgeLabel: '1 Day',
    durationDays: 1,
    vehicleId: 'auto',
    priceInr: 149,
    maxRides: 2,
    isMultiRide: true,
  },
  {
    id: 'pass-weekly-bike',
    tier: 'weekly',
    title: 'Weekly Ultra Pass',
    subtitle: '14 rides/week • Priority captain match',
    badgeLabel: '7 Days',
    durationDays: 7,
    vehicleId: 'bike',
    priceInr: 299,
    maxRides: 14,
    isMultiRide: true,
  },
  {
    id: 'pass-weekly-auto',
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
    tier: 'monthly',
    title: 'Monthly Pro Pass',
    subtitle: '50 rides/month • Scheduled ride access',
    badgeLabel: '30 Days',
    durationDays: 30,
    vehicleId: 'bike',
    priceInr: 899,
    maxRides: 50,
    isMultiRide: true,
  },
  {
    id: 'pass-monthly-car',
    tier: 'monthly',
    title: 'Monthly Executive Cab',
    subtitle: '30 cab rides • Airport & office priority',
    badgeLabel: '30 Days',
    durationDays: 30,
    vehicleId: 'car',
    priceInr: 2499,
    maxRides: 30,
    isMultiRide: true,
  },
];

export const INITIAL_ACTIVE_PASSES: ActivePass[] = [
  {
    id: 'act-pass-1',
    planId: 'pass-monthly-bike',
    tier: 'monthly',
    vehicleId: 'bike',
    sourceLabel: 'A.P.H.B. Colony',
    destinationLabel: 'RTC Complex / Collectorate',
    ridesRemaining: 32,
    totalRides: 50,
    validUntilIso: '2026-12-30',
    savingsInr: 640,
  },
];

export interface PassBenefitUsageItem {
  id: string;
  title: string;
  dateLabel: string;
  routeLabel: string;
  savedInr: number;
  category: 'surge_waived' | 'flat_discount' | 'scheduled_perk' | 'cancel_protection';
}

export const PASS_BENEFITS_USED_LOG: PassBenefitUsageItem[] = [
  {
    id: 'ben-1',
    title: 'Morning Rush Surge Waived',
    dateLabel: 'Today, 09:15 AM',
    routeLabel: 'A.P.H.B. Colony → Municipal Complex',
    savedInr: 45,
    category: 'surge_waived',
  },
  {
    id: 'ben-2',
    title: 'Ultra Pass Flat Ride Fare',
    dateLabel: 'Yesterday, 06:40 PM',
    routeLabel: 'Collectorate → A.P.H.B. Colony',
    savedInr: 35,
    category: 'flat_discount',
  },
  {
    id: 'ben-3',
    title: 'Scheduled 10:30 AM Priority Pickup',
    dateLabel: '07 Dec, 10:30 AM',
    routeLabel: 'A.P.H.B. Colony → RTC Complex',
    savedInr: 25,
    category: 'scheduled_perk',
  },
  {
    id: 'ben-4',
    title: 'Free Cancellation Waiver',
    dateLabel: '05 Dec, 02:10 PM',
    routeLabel: 'Arasavilli Temple → Railway Station',
    savedInr: 30,
    category: 'cancel_protection',
  },
];

export const WALLET_QUICK_AMOUNTS = [100, 200, 500, 1000] as const;

export const INITIAL_WALLET_TRANSACTIONS: WalletTransaction[] = [
  {
    id: 'wt-1',
    title: 'Downtown Ride',
    timestampLabel: 'Today, 2:30 PM',
    amountInr: 350,
    direction: 'debit',
    category: 'ride',
  },
  {
    id: 'wt-2',
    title: 'Wallet Top-up',
    timestampLabel: 'Yesterday, 10:15 AM',
    amountInr: 1000,
    direction: 'credit',
    category: 'topup',
  },
  {
    id: 'wt-3',
    title: 'Weekly Pass Auto-renew',
    timestampLabel: 'Oct 24, 08:00 AM',
    amountInr: 800,
    direction: 'debit',
    category: 'pass',
  },
];

export const INITIAL_TRIPS: TripRecord[] = [
  {
    id: 'TRIP-8402',
    dateLabel: 'Today, 10:30 AM',
    pickupAddress: '215, A.P.H.B.Colony, Srikakulam',
    dropAddress: 'RTC Complex Area, Shanti Nagar Colony',
    vehicleName: 'Auto',
    vehicleId: 'auto',
    fareInr: 150,
    status: 'upcoming',
    bookingType: 'route_pass',
    passId: 'act-pass-1',
    scheduledDateIso: '2026-12-14',
    scheduledTimeLabel: '10:30 AM',
    journeySlot: 'single',
    driverName: 'Rajesh Kumar',
    assignedRiderId: 'cap-1',
    vehiclePlate: 'AP 30 UR 4829',
    otpStatus: 'unavailable',
    otpUnavailableReason:
      'Daily Route Pass OTP is issued by the backend per scheduled ride (EXPO_PUBLIC_API_BASE_URL is not configured).',
  },
  {
    id: 'TRIP-8394',
    dateLabel: 'Yesterday, 06:40 PM',
    pickupAddress: 'Municipal Complex, Main Road, Srikakulam',
    dropAddress: '215, A.P.H.B.Colony, Srikakulam',
    vehicleName: 'Bike',
    vehicleId: 'bike',
    fareInr: 34,
    status: 'completed',
    bookingType: 'standard',
    driverName: 'Suresh Babu',
    vehiclePlate: 'AP 30 BK 2914',
  },
  {
    id: 'TRIP-8371',
    dateLabel: '07 Dec, 01:15 PM',
    pickupAddress: 'Srikakulam Road Railway Station',
    dropAddress: 'Arasavilli Sun Temple Road',
    vehicleName: 'Maxi Cab',
    vehicleId: 'maxi_cab',
    fareInr: 220,
    status: 'completed',
    bookingType: 'standard',
    driverName: 'Vikram Rao',
    vehiclePlate: 'AP 30 TX 7741',
  },
  {
    id: 'TRIP-8350',
    dateLabel: '05 Dec, 04:10 PM',
    pickupAddress: '7 Road Junction, Srikakulam',
    dropAddress: 'Collectorate Office, Balaga',
    vehicleName: 'Bike Lite',
    vehicleId: 'bike_lite',
    fareInr: 22,
    status: 'cancelled',
    bookingType: 'standard',
  },
];

export const INITIAL_NOTIFICATIONS: AppNotification[] = [
  {
    id: 'notif-1',
    title: 'Ride completed',
    body: 'Your ride from Gachibowli to HITEC City has been completed.',
    timestampLabel: 'Today · 9:15 AM',
    read: false,
    category: 'ride',
    groupLabel: 'TODAY',
  },
  {
    id: 'notif-2',
    title: 'Payment successful',
    body: '₹145 was successfully charged for your ride.',
    timestampLabel: 'Today · 9:16 AM',
    read: true,
    category: 'payment',
    groupLabel: 'TODAY',
  },
  {
    id: 'notif-3',
    title: 'Wallet topped up',
    body: '₹500 has been added to your ULTRA RAPIDO wallet.',
    timestampLabel: 'Yesterday',
    read: true,
    category: 'payment',
    groupLabel: 'YESTERDAY',
  },
  {
    id: 'notif-4',
    title: '20% Student Discount',
    body: 'Enjoy 20% off eligible rides with your student benefit.',
    timestampLabel: 'Yesterday',
    read: true,
    category: 'promo',
    groupLabel: 'YESTERDAY',
  },
  {
    id: 'notif-5',
    title: 'Upcoming ride reminder',
    body: 'Your ride to HITEC City is scheduled for tomorrow at 9:30 AM.',
    timestampLabel: 'Dec 12',
    read: false,
    category: 'ride',
    groupLabel: 'EARLIER',
  },
];

export interface LanguageOption {
  code: string;
  name: string;
  nativeName: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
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
];

export const INITIAL_TRUSTED_CONTACTS: TrustedContact[] = [
  {
    id: 'tc-1',
    name: 'Mom',
    phone: '+91 98765 43210',
    relationship: 'Family',
  },
  {
    id: 'tc-2',
    name: 'Rahul',
    phone: '+91 91234 56789',
    relationship: 'Friend',
  },
];

export const SAFE_PLACES_LIST: SafePlaceOption[] = [
  {
    id: 'sp-1',
    category: 'police',
    name: 'Srikakulam I Town Police Station',
    distanceLabel: '450 m away',
    address: 'GT Road, Near Seven Road Junction, Srikakulam',
  },
  {
    id: 'sp-2',
    category: 'petrol',
    name: 'IndianOil 24x7 Fuel Station',
    distanceLabel: '620 m away',
    address: 'Day & Night Junction, Collectorate Rd, Srikakulam',
  },
  {
    id: 'sp-3',
    category: 'coffee',
    name: 'Coffee Corner & 24h Plaza',
    distanceLabel: '800 m away',
    address: 'Main Road, RTC Complex Opposite, Srikakulam',
  },
];

export const SAFETY_TIPS_LIST = [
  {
    id: 'tip-1',
    title: 'Verify Ride PIN & Number Plate',
    description:
      'Always match the vehicle registration plate and share your 4-digit ride PIN only after sitting on or in the vehicle.',
    icon: 'shield-checkmark-outline' as const,
  },
  {
    id: 'tip-2',
    title: 'Add At Least Two Trusted Contacts',
    description:
      'Keep family or close friends saved in Trusted Contacts so ride details are ready whenever you need to check in.',
    icon: 'people-outline' as const,
  },
  {
    id: 'tip-3',
    title: 'Use Well-Lit Safe Drop Points',
    description:
      'If a route feels unfamiliar at night, select a nearby police station, fuel station, or open public store from Meet in Safe Place.',
    icon: 'location-outline' as const,
  },
  {
    id: 'tip-4',
    title: 'Keep Helmet & Seatbelt Fastened',
    description:
      'Captains carry a spare sanitized helmet for bike rides. Report missing safety gear immediately via Safety Center.',
    icon: 'checkmark-circle-outline' as const,
  },
] as const;

export const SUPPORT_TOPICS_META: Record<
  SupportIssueTopic,
  {
    title: string;
    subtitle: string;
    summary: string;
    checklist: string[];
  }
> = {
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
      'Request a route and fare audit when the trip deviated significantly from the selected path.',
    checklist: [
      'Verify pickup and drop-off addresses on your Trip Detail.',
      'Add notes describing where the detour occurred.',
    ],
  },
  fare_payment: {
    title: 'Fare, Wallet & Payment Issue',
    subtitle: 'Double charge, wallet deduction, or pass discount missing',
    summary:
      'Review fare breakdowns or report payment discrepancies for rides and Ultra Pass renewals.',
    checklist: [
      'Keep the payment mode (UPI, Wallet, Card, Cash) handy.',
      'Include expected vs charged amount in your report.',
    ],
  },
  ride_cancellation: {
    title: 'Cancellation Fee Dispute',
    subtitle: 'Charged a fee when captain asked to cancel or delayed',
    summary:
      'Dispute an unfair cancellation charge if the captain did not arrive or requested cancellation.',
    checklist: [
      'Mention how long the captain was delayed past ETA.',
      'Eligible waivers reflect in Ultra Wallet once backend syncs.',
    ],
  },
  safety_concern: {
    title: 'Urgent Safety Concern',
    subtitle: 'Harassment, accident, or threat during a trip',
    summary:
      'Priority escalation path for any physical, verbal, or route safety concern during or after a ride.',
    checklist: [
      'Move to a well-lit public place or Safe Place first.',
      'Trigger Emergency Alert if immediate help is needed.',
    ],
  },
};

export const INITIAL_CHAT_MESSAGES: ChatMessage[] = [
  {
    id: 'msg-1',
    sender: 'bot',
    text: 'Hello! 👋 I’m your Ultra Rapido support bot. How can I help you today?',
    timestampLabel: '10:24 AM',
  },
  {
    id: 'msg-2',
    sender: 'user',
    text: 'I want to track my ride',
    timestampLabel: '10:25 AM',
  },
  {
    id: 'msg-3',
    sender: 'bot',
    text: 'Sure! I can help you track your ride. Please share your booking ID or the pickup location.',
    timestampLabel: '10:25 AM',
  },
];
