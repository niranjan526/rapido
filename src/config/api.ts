import { NativeModules, Platform } from 'react-native';

function isLocalOrLanHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '10.0.2.2' ||
    lower.startsWith('192.168.') ||
    lower.startsWith('10.')
  );
}

function detectLocalHost(): string {
  const loc = (
    globalThis as { location?: { hostname?: string; protocol?: string } }
  ).location;
  const webHostname = loc?.hostname;

  if (Platform.OS === 'web' && webHostname) {
    if (isLocalOrLanHostname(webHostname) || loc?.protocol === 'http:') {
      return `http://${webHostname}:4000`;
    }
    return `https://${webHostname}`;
  }

  const scriptUrl = (
    NativeModules as { SourceCode?: { scriptURL?: string } }
  )?.SourceCode?.scriptURL;

  if (typeof scriptUrl === 'string') {
    const match = scriptUrl.match(/^https?:\/\/([^/:]+)(?::\d+)?\//i);
    if (match?.[1]) {
      return `http://${match[1]}:4000`;
    }
  }

  return (
    Platform.select({
      android: 'http://10.0.2.2:4000',
      default: 'http://localhost:4000',
    }) || 'http://localhost:4000'
  );
}

const DEFAULT_HOST = detectLocalHost();

export const API_HOST = (
  process.env.EXPO_PUBLIC_API_URL || DEFAULT_HOST
).replace(/\/+$/, '');

export const CUSTOMER_API_BASE_URL = (
  process.env.EXPO_PUBLIC_CUSTOMER_API_URL || `${API_HOST}/api/v1`
).replace(/\/+$/, '');

export const DRIVER_API_BASE_URL = (
  process.env.EXPO_PUBLIC_DRIVER_API_URL || `${API_HOST}/api/driver`
).replace(/\/+$/, '');

const DEFAULT_GOOGLE_WEB_CLIENT_ID =
  '773263489880-00kbaaa45hj4vpuae4j5v1jnughu8q9a.apps.googleusercontent.com';
const DEFAULT_GOOGLE_IOS_CLIENT_ID =
  '773263489880-bfc9tc2dg9i7v99cpp0qh0rptecsaa5g.apps.googleusercontent.com';
const DEFAULT_GOOGLE_ANDROID_CLIENT_ID =
  '773263489880-ge5k111bf5lirh12t43pm82ott4qahv2.apps.googleusercontent.com';

export const GOOGLE_OAUTH_CONFIG = {
  webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || DEFAULT_GOOGLE_WEB_CLIENT_ID,
  iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || DEFAULT_GOOGLE_IOS_CLIENT_ID,
  androidClientId:
    process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID || DEFAULT_GOOGLE_ANDROID_CLIENT_ID,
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

const resolvedHostname =
  API_HOST.match(/^https?:\/\/([^/:]+)/i)?.[1]?.toLowerCase() ?? '';
const isLocalTarget = isLocalOrLanHostname(resolvedHostname);

const resolvedDriverHostname =
  DRIVER_API_BASE_URL.match(/^https?:\/\/([^/:]+)/i)?.[1]?.toLowerCase() ?? '';

export const IS_DRIVER_API_CONFIGURED = Boolean(
  process.env.EXPO_PUBLIC_DRIVER_API_URL ||
    process.env.EXPO_PUBLIC_API_URL ||
    isLocalOrLanHostname(resolvedDriverHostname)
);

export const ALLOW_DEV_OAUTH_FALLBACK =
  process.env.EXPO_PUBLIC_ALLOW_DEV_OAUTH !== 'false' &&
  (__DEV__ ||
    process.env.EXPO_PUBLIC_ALLOW_DEV_OAUTH === 'true' ||
    isLocalTarget);

/**
 * Mappls World Platform publishable key (`mpk_...`) injected via Expo public env vars.
 */
export const MAPPLS_API_KEY = (
  process.env.EXPO_PUBLIC_MAPPLS_API_KEY || ''
).trim();

export function hasMapplsApiKey(): boolean {
  return Boolean(MAPPLS_API_KEY);
}

/**
 * Google Maps Platform browser/SDK key injected via Expo public env vars.
 * Never hardcode an API key in source; keep server-only secrets outside EXPO_PUBLIC_.
 */
export const GOOGLE_MAPS_API_KEY = (
  process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY || ''
).trim();

/**
 * Returns true when either Mappls (preferred when configured) or Google Maps is configured.
 */
export function hasGoogleMapsApiKey(): boolean {
  return Boolean(MAPPLS_API_KEY || GOOGLE_MAPS_API_KEY);
}
