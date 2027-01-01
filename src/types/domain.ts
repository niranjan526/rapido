export type VehicleId =
  | 'bike'
  | 'bike_lite'
  | 'auto'
  | 'car'
  | 'travels_van'
  | 'maxi_cab';

export type PassTier = 'daily' | 'weekly' | 'monthly';

export type BookingType = 'standard' | 'distance_pass' | 'route_pass';

export type JourneySlot = 'morning' | 'evening' | 'single';

export type RideOtpStatus =
  | 'active'
  | 'verified'
  | 'expired'
  | 'locked'
  | 'cancelled'
  | 'reassigned'
  | 'unavailable';

export type DistancePassStatus = 'ACTIVE' | 'EXHAUSTED' | 'EXPIRED' | 'INACTIVE';

export type PassCoverageStatus =
  | 'covered_by_pass'
  | 'partially_covered'
  | 'not_covered';

export type TripStatus = 'upcoming' | 'completed' | 'cancelled' | 'pending';

export type PaymentMethodType = 'wallet' | 'upi' | 'card' | 'pass' | 'cash';

export type LocationSelectionType = 'pickup' | 'drop';

export interface SelectedLocationData {
  placeId?: string;
  locationName: string;
  address: string;
  latitude: number;
  longitude: number;
  locationType: LocationSelectionType;
}

export interface GeoLocation {
  id: string;
  title: string;
  address: string;
  placeId?: string;
  latitude?: number;
  longitude?: number;
  label?: 'Home' | 'Work' | 'Other';
}

export interface CustomerUser {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  avatarUri?: string;
  emergencyContactPhone?: string;
}

export interface VehicleOption {
  id: VehicleId;
  name: string;
  capacity: number;
  etaMinutes: number;
  dropTimeLabel: string;
  fareInr: number;
  description?: string;
}

export interface PassPlan {
  id: string;
  tier: PassTier;
  title: string;
  subtitle: string;
  badgeLabel: string;
  durationDays: number;
  vehicleId?: VehicleId;
  priceInr: number;
  maxRides?: number;
  isMultiRide?: boolean;
  isShared?: boolean;
}

export interface ActivePass {
  id: string;
  planId: string;
  passType?: 'route' | 'distance';
  passName?: string;
  tier: PassTier;
  vehicleId: VehicleId;
  sourceLabel: string;
  destinationLabel: string;
  ridesRemaining: number;
  totalRides: number;
  purchasedAtIso?: string;
  activatedAtIso?: string;
  validUntilIso: string;
  savingsInr: number;
  benefitsSummary?: string;
  scheduledTimeLabel?: string;
  hasUnlimitedRides?: boolean;
  totalKm?: number;
  usedKm?: number;
  remainingKm?: number;
  status?: DistancePassStatus;
}

export interface DistancePassRecord extends ActivePass {
  passType: 'distance';
  passName: string;
  purchasedAtIso: string;
  activatedAtIso: string;
  totalKm: number;
  usedKm: number;
  remainingKm: number;
  status: DistancePassStatus;
}

export interface RidePassCoverage {
  passId: string;
  passName: string;
  coverageStatus: PassCoverageStatus;
  coveredByDistancePass: boolean;
  bookingTypeLabel: 'Distance Pass Ride' | 'Standard Ride';
  rideDistanceKm?: number;
  coveredDistanceKm?: number;
  deductedDistanceKm: number;
  uncoveredDistanceKm?: number;
  coveredFareInr?: number;
  uncoveredFareInr?: number | null;
  remainingPassKmAfterRide?: number;
  deductionIdempotencyKey?: string;
  deductedAtIso?: string;
}

export interface PaymentMethodItem {
  id: string;
  type: PaymentMethodType;
  label: string;
  subtitle: string;
  isDefault: boolean;
}

export interface WalletTransaction {
  id: string;
  title: string;
  timestampLabel: string;
  amountInr: number;
  direction: 'credit' | 'debit';
  category: 'ride' | 'topup' | 'pass' | 'refund';
}

export type BackendRideStatus =
  | 'requested'
  | 'searching'
  | 'accepted'
  | 'arrived'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

export interface DriverLiveLocation {
  latitude: number;
  longitude: number;
  heading?: number | null;
  recordedAtIso?: string;
}

export interface TripRecord {
  id: string;
  dateLabel: string;
  pickupAddress: string;
  dropAddress: string;
  pickupLocation?: SelectedLocationData;
  dropLocation?: SelectedLocationData;
  vehicleName: string;
  vehicleId: VehicleId;
  fareInr: number;
  status: TripStatus;
  backendStatus?: BackendRideStatus;
  bookingType?: BookingType;
  passId?: string;
  scheduledDateIso?: string;
  scheduledTimeLabel?: string;
  journeySlot?: JourneySlot;
  driverName?: string;
  driverRating?: number;
  driverTotalTrips?: number;
  vehicleModel?: string;
  assignedRiderId?: string;
  vehiclePlate?: string;
  driverLocation?: DriverLiveLocation;
  pinCode?: string;
  otpStatus?: RideOtpStatus;
  otpExpiresAtIso?: string;
  otpVerifiedAtIso?: string;
  otpUnavailableReason?: string;
  distanceKm?: number;
  paymentLabel?: string;
  coveredByDistancePass?: boolean;
  passCoverage?: RidePassCoverage;
  customerRatingSubmitted?: number;
}

export interface RoutePassDailyRide {
  id: string;
  passId: string;
  passTitle: string;
  bookingType: 'route_pass';
  scheduledDateIso: string;
  scheduledTimeLabel: string;
  journeySlot: JourneySlot;
  pickupAddress: string;
  dropAddress: string;
  vehicleId: VehicleId;
  vehicleName: string;
  driverName?: string;
  assignedRiderId?: string;
  vehiclePlate?: string;
  status: TripStatus;
  pinCode?: string;
  otpStatus: RideOtpStatus;
  otpExpiresAtIso?: string;
  otpVerifiedAtIso?: string;
  otpUnavailableReason?: string;
}

export interface TrustedContact {
  id: string;
  name: string;
  phone: string;
  relationship?: string;
}

export interface SafePlaceOption {
  id: string;
  category: 'police' | 'petrol' | 'coffee';
  name: string;
  distanceLabel: string;
  address: string;
}

export type SupportIssueTopic =
  | 'driver_issue'
  | 'vehicle_issue'
  | 'pickup_drop'
  | 'fare_payment'
  | 'ride_cancellation'
  | 'safety_concern';

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  timestampLabel: string;
  read: boolean;
  category: 'ride' | 'pass' | 'promo' | 'safety' | 'payment';
  groupLabel?: 'TODAY' | 'YESTERDAY' | 'EARLIER';
}

export interface NotificationPrefs {
  pushNotifications: boolean;
  rideUpdates: boolean;
  upcomingReminders: boolean;
  driverUpdates: boolean;
  paymentUpdates: boolean;
  walletUpdates: boolean;
  passAlerts: boolean;
  promoOffers: boolean;
  safetyAlerts: boolean;
  channelPush: boolean;
  emailNotifications: boolean;
  smsNotifications: boolean;
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'bot';
  text: string;
  timestampLabel: string;
}
