import { Platform } from 'react-native';

const DEFAULT_HOST = Platform.select({
  android: 'http://10.0.2.2:4000',
  default: 'http://localhost:4000',
});

export const API_HOST =
  (process.env.EXPO_PUBLIC_API_URL || DEFAULT_HOST || 'http://localhost:4000').replace(
    /\/+$/,
    ''
  );

export const CUSTOMER_API_BASE_URL = (
  process.env.EXPO_PUBLIC_CUSTOMER_API_URL || `${API_HOST}/api/v1`
).replace(/\/+$/, '');

export const DRIVER_API_BASE_URL = (
  process.env.EXPO_PUBLIC_DRIVER_API_URL || `${API_HOST}/api/driver`
).replace(/\/+$/, '');

export const GOOGLE_OAUTH_CONFIG = {
  webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || '',
  iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || '',
  androidClientId: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID || '',
};

export function hasGoogleOAuthClientId(): boolean {
  if (Platform.OS === 'ios') {
    return Boolean(GOOGLE_OAUTH_CONFIG.iosClientId || GOOGLE_OAUTH_CONFIG.webClientId);
  }
  if (Platform.OS === 'android') {
    return Boolean(GOOGLE_OAUTH_CONFIG.androidClientId || GOOGLE_OAUTH_CONFIG.webClientId);
  }
  return Boolean(GOOGLE_OAUTH_CONFIG.webClientId);
}

export const ALLOW_DEV_OAUTH_FALLBACK =
  __DEV__ && process.env.EXPO_PUBLIC_ALLOW_DEV_OAUTH !== 'false';

/**
 * Google Maps Platform browser/SDK key injected via Expo public env vars.
 * Never hardcode an API key in source; keep server-only secrets outside EXPO_PUBLIC_.
 */
export const GOOGLE_MAPS_API_KEY = (
  process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY || ''
).trim();

export function hasGoogleMapsApiKey(): boolean {
  return Boolean(GOOGLE_MAPS_API_KEY);
}
