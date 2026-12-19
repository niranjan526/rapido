import type { StyleProp, ViewStyle } from 'react-native';

import type { LatLngPoint } from '@/services/googleMapsService';

export interface GoogleMapMarkerSpec extends LatLngPoint {
  title?: string;
  variant?: 'pickup' | 'drop';
}

export interface GoogleMapViewProps {
  center: LatLngPoint;
  zoom?: number;
  selectedMarker?: GoogleMapMarkerSpec | null;
  pickupMarker?: LatLngPoint | null;
  dropMarker?: LatLngPoint | null;
  routeCoordinates?: LatLngPoint[];
  interactive?: boolean;
  showControls?: boolean;
  onSelectCoordinates?: (coords: LatLngPoint) => void;
  onRequestCurrentLocation?: () => void;
  currentLocationLoading?: boolean;
  style?: StyleProp<ViewStyle>;
}
