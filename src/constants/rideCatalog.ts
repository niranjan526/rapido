import type { ImageSourcePropType } from 'react-native';

import type { GeoLocation, PaymentMethodItem, VehicleId } from '@/types';

export interface VehicleCatalogItem {
  id: VehicleId;
  name: string;
  capacity: number;
  etaMinutes: number;
  dropTimeLabel: string;
  fareInr: number;
  originalFareInr?: number;
  image: ImageSourcePropType;
}

export interface ExploreCategoryItem {
  id: string;
  label: string;
  vehicleId: VehicleId;
  image: ImageSourcePropType;
}

export interface PopularPlaceItem {
  id: string;
  title: string;
  address: string;
  image: ImageSourcePropType;
}

export const DEFAULT_PICKUP_ADDRESS =
  '215, A.P.H.B.Colony, Srikakulam, Andhra Pradesh';

export const DASHBOARD_MAP_LANDMARKS = [
  'Srikakulam Junction',
  'RTC Complex',
  '7 Road Junction',
] as const;

export const RECENT_LOCATIONS: GeoLocation[] = [
  {
    id: 'rec-1',
    title: 'Municipal Complex',
    address: 'Main Road, Railway Station Rd, Amadalavalasa, AP',
  },
  {
    id: 'rec-2',
    title: 'RTC Complex',
    address: 'RTC Complex Area, Shanti Nagar Colony, Balaga, AP',
  },
  {
    id: 'rec-3',
    title: 'Arasavilli',
    address: 'Srikakulam, Andhra Pradesh, India',
  },
];

export const INITIAL_SAVED_PLACES: GeoLocation[] = [
  {
    id: 'sav-home',
    title: 'Home',
    address: '13-16-22/1, Desella St, Radhakrishna Nagar, Aphb Colony, Srikakulam',
    label: 'Home',
  },
  {
    id: 'sav-work',
    title: 'Office',
    address: 'Tech Park Rd, Collectorate Junction, Srikakulam, AP',
    label: 'Work',
  },
];

export const POPULAR_PLACES: PopularPlaceItem[] = [
  {
    id: 'pop-bus',
    title: 'Bus Stand',
    address: 'RTC Bus Stand, Srikakulam, Andhra Pradesh',
    image: require('../../assets/images/place-bus-stand.png'),
  },
  {
    id: 'pop-rail',
    title: 'Railway station',
    address: 'Srikakulam Road Railway Station, Amadalavalasa',
    image: require('../../assets/images/place-railway-station.png'),
  },
];

export const VEHICLE_IMAGES: Record<VehicleId, ImageSourcePropType> = {
  bike: require('../../assets/images/vehicle-bike.png'),
  bike_lite: require('../../assets/images/vehicle-bike-lite.png'),
  auto: require('../../assets/images/vehicle-auto.png'),
  car: require('../../assets/images/vehicle-car.png'),
  maxi_cab: require('../../assets/images/vehicle-maxi-cab.png'),
  travels_van: require('../../assets/images/vehicle-travels-van.png'),
};

export const EXPLORE_CATEGORIES: ExploreCategoryItem[] = [
  {
    id: 'exp-parcel',
    label: 'Parcel on\nBike',
    vehicleId: 'bike',
    image: VEHICLE_IMAGES.bike,
  },
  {
    id: 'exp-auto',
    label: 'Auto',
    vehicleId: 'auto',
    image: VEHICLE_IMAGES.auto,
  },
  {
    id: 'exp-bike',
    label: 'Bike',
    vehicleId: 'bike',
    image: VEHICLE_IMAGES.bike,
  },
  {
    id: 'exp-bikelite',
    label: 'Bike Lite',
    vehicleId: 'bike_lite',
    image: VEHICLE_IMAGES.bike_lite,
  },
  {
    id: 'exp-maxicab',
    label: 'Maxi Cab',
    vehicleId: 'maxi_cab',
    image: VEHICLE_IMAGES.maxi_cab,
  },
  {
    id: 'exp-van',
    label: 'Travels\nVan',
    vehicleId: 'travels_van',
    image: VEHICLE_IMAGES.travels_van,
  },
];

export const VEHICLE_CATALOG: VehicleCatalogItem[] = [
  {
    id: 'bike',
    name: 'Bike',
    capacity: 1,
    etaMinutes: 3,
    dropTimeLabel: '12:45 PM',
    fareInr: 24,
    image: VEHICLE_IMAGES.bike,
  },
  {
    id: 'bike_lite',
    name: 'Bike Lite',
    capacity: 1,
    etaMinutes: 4,
    dropTimeLabel: '12:46 PM',
    fareInr: 18,
    image: VEHICLE_IMAGES.bike_lite,
  },
  {
    id: 'auto',
    name: 'Auto',
    capacity: 3,
    etaMinutes: 5,
    dropTimeLabel: '12:47 PM',
    fareInr: 150,
    originalFareInr: 180,
    image: VEHICLE_IMAGES.auto,
  },
  {
    id: 'car',
    name: 'Car',
    capacity: 4,
    etaMinutes: 6,
    dropTimeLabel: '12:48 PM',
    fareInr: 195,
    image: VEHICLE_IMAGES.car,
  },
  {
    id: 'maxi_cab',
    name: 'Maxi Cab',
    capacity: 4,
    etaMinutes: 8,
    dropTimeLabel: '12:50 PM',
    fareInr: 220,
    image: VEHICLE_IMAGES.maxi_cab,
  },
  {
    id: 'travels_van',
    name: 'Travels Van',
    capacity: 6,
    etaMinutes: 12,
    dropTimeLabel: '12:54 PM',
    fareInr: 350,
    image: VEHICLE_IMAGES.travels_van,
  },
];

export const RIDE_PAYMENT_METHODS: PaymentMethodItem[] = [
  {
    id: 'pm-cash',
    type: 'cash',
    label: 'Cash',
    subtitle: 'Pay directly to captain after ride',
    isDefault: true,
  },
  {
    id: 'pm-wallet',
    type: 'wallet',
    label: 'Ultra Wallet',
    subtitle: 'Balance: ₹1,250.00',
    isDefault: false,
  },
  {
    id: 'pm-card',
    type: 'card',
    label: 'HDFC Bank Debit',
    subtitle: '**** 4242',
    isDefault: false,
  },
  {
    id: 'pm-upi',
    type: 'upi',
    label: 'Google Pay UPI',
    subtitle: 'user@okicici',
    isDefault: false,
  },
];

export const NEARBY_CAPTAINS = [
  { id: 'cap-1', name: 'Raj', eta: '2 min', rating: '4.9' },
  { id: 'cap-2', name: 'Suresh', eta: '4 min', rating: '4.8' },
  { id: 'cap-3', name: 'Vikram', eta: '5 min', rating: '4.7' },
] as const;

export const LIVE_RIDE_ISSUE_CHIPS = [
  'Route deviation',
  'Driver delayed',
  'Vehicle condition',
  'Fare mismatch',
  'Other',
] as const;

export const CANCEL_REASONS = [
  'Driver is taking too long',
  'Changed my travel plans',
  'Booked by mistake',
  'Found another ride',
  'Pickup location issue',
] as const;
