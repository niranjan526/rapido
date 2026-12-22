import * as AppleAuthentication from 'expo-apple-authentication';
import * as AuthSession from 'expo-auth-session';
import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import { GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import { useCallback, useRef } from 'react';
import { Platform } from 'react-native';

import {
  ALLOW_DEV_OAUTH_FALLBACK,
  GOOGLE_OAUTH_CONFIG,
  hasGoogleOAuthClientId,
} from '@/config/api';
import { getFirebaseAuth, isFirebaseConfigured } from '@/config/firebase';

WebBrowser.maybeCompleteAuthSession();

export interface OAuthCredentialResult {
  provider: 'google' | 'apple';
  idToken: string;
  firebaseIdToken?: string;
  authorizationCode?: string;
  email?: string;
  fullName?: string;
  firstName?: string;
  lastName?: string;
}

/**
 * Shared Google & Apple OAuth hook compatible with Expo SDK 58 and Firebase Auth.
 */
export function useOAuthAuth() {
  const isGoogleConfigured = hasGoogleOAuthClientId();
  const inFlightRef = useRef(false);

  const [request, , promptGoogleAsync] = Google.useIdTokenAuthRequest({
    shouldAutoExchangeCode: false,
    webClientId:
      GOOGLE_OAUTH_CONFIG.webClientId || 'unconfigured-web.apps.googleusercontent.com',
    iosClientId:
      GOOGLE_OAUTH_CONFIG.iosClientId ||
      GOOGLE_OAUTH_CONFIG.webClientId ||
      'unconfigured-ios.apps.googleusercontent.com',
    androidClientId:
      GOOGLE_OAUTH_CONFIG.androidClientId ||
      GOOGLE_OAUTH_CONFIG.webClientId ||
      'unconfigured-android.apps.googleusercontent.com',
  });

  const requestGoogleCredential = useCallback(
    async (role: 'customer' | 'captain'): Promise<OAuthCredentialResult | null> => {
      if (inFlightRef.current) return null;
      inFlightRef.current = true;
      try {
        if (Platform.OS === 'web' && isFirebaseConfigured()) {
          const auth = getFirebaseAuth();
          if (auth) {
            try {
              const provider = new GoogleAuthProvider();
              const result = await signInWithPopup(auth, provider);
              const firebaseIdToken = await result.user.getIdToken();
              const displayName = result.user.displayName ?? undefined;
              const email = result.user.email ?? undefined;
              await signOut(auth).catch(() => undefined);
              return {
                provider: 'google',
                idToken: firebaseIdToken,
                firebaseIdToken,
                email,
                fullName: displayName,
              };
            } catch (err: unknown) {
              const code =
                typeof err === 'object' && err !== null && 'code' in err
                  ? String((err as { code?: unknown }).code)
                  : '';
              if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
                return null;
              }
              if (code === 'auth/unauthorized-domain' || code === 'auth/operation-not-allowed') {
                throw err;
              }
              // If popup blocked on web or offline, fall through to AuthSession / dev fallback
              if (!isGoogleConfigured && !ALLOW_DEV_OAUTH_FALLBACK) {
                throw err;
              }
            }
          }
        }

        if (!isGoogleConfigured) {
          if (!ALLOW_DEV_OAUTH_FALLBACK) {
            throw new Error(
              'Google OAuth client IDs are not configured. Set EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID / IOS_CLIENT_ID / ANDROID_CLIENT_ID.'
            );
          }
          return {
            provider: 'google',
            idToken: `dev-google:${role}-oauth-user`,
            email: `${role}.google@ultrarapido.in`,
            fullName: role === 'captain' ? 'Vikram Google Captain' : 'Ananya Google',
          };
        }

        if (!request) {
          throw new Error('Google Sign-In is still initializing. Please try again in a moment.');
        }

        const result = await promptGoogleAsync();
        if (result.type === 'cancel' || result.type === 'dismiss') {
          return null;
        }
        if (result.type !== 'success') {
          throw new Error('Google Sign-In did not complete. Please try again.');
        }

        let idToken =
          result.params?.id_token || result.authentication?.idToken;
        if (!idToken && result.params?.code && request.codeVerifier) {
          const nativeClientId = Platform.select({
            ios: GOOGLE_OAUTH_CONFIG.iosClientId || GOOGLE_OAUTH_CONFIG.webClientId,
            android: GOOGLE_OAUTH_CONFIG.androidClientId || GOOGLE_OAUTH_CONFIG.webClientId,
            default: GOOGLE_OAUTH_CONFIG.webClientId,
          });
          if (nativeClientId) {
            const exchanged = await AuthSession.exchangeCodeAsync(
              {
                clientId: nativeClientId,
                code: result.params.code,
                redirectUri: request.redirectUri,
                extraParams: { code_verifier: request.codeVerifier },
              },
              Google.discovery
            );
            idToken = exchanged.idToken ?? undefined;
          }
        }
        if (!idToken) {
          throw new Error('Google Sign-In succeeded but no ID token was returned.');
        }

        return {
          provider: 'google',
          idToken,
        };
      } finally {
        inFlightRef.current = false;
      }
    },
    [isGoogleConfigured, promptGoogleAsync, request]
  );

  const requestAppleCredential = useCallback(
    async (role: 'customer' | 'captain'): Promise<OAuthCredentialResult | null> => {
      if (inFlightRef.current) return null;
      inFlightRef.current = true;
      try {
        const appleAvailable =
          Platform.OS === 'ios' && (await AppleAuthentication.isAvailableAsync());

        if (!appleAvailable) {
          if (!ALLOW_DEV_OAUTH_FALLBACK) {
            throw new Error('Sign in with Apple is only supported on iOS devices.');
          }
          return {
            provider: 'apple',
            idToken: `dev-apple:${role}-apple-user`,
            email: `${role}.apple@ultrarapido.in`,
            fullName: role === 'captain' ? 'Neha Apple Captain' : 'Riya Apple',
          };
        }

        const credential = await AppleAuthentication.signInAsync({
          requestedScopes: [
            AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
            AppleAuthentication.AppleAuthenticationScope.EMAIL,
          ],
        });

        if (!credential.identityToken) {
          throw new Error('Apple Sign-In did not return an identity token.');
        }

        const firstName = credential.fullName?.givenName ?? undefined;
        const lastName = credential.fullName?.familyName ?? undefined;
        const combinedName = [firstName, lastName].filter(Boolean).join(' ').trim();

        return {
          provider: 'apple',
          idToken: credential.identityToken,
          authorizationCode: credential.authorizationCode ?? undefined,
          email: credential.email ?? undefined,
          fullName: combinedName || undefined,
          firstName,
          lastName,
        };
      } catch (error: unknown) {
        const errCode =
          typeof error === 'object' && error !== null && 'code' in error
            ? (error as { code?: string }).code
            : undefined;
        if (errCode === 'ERR_REQUEST_CANCELED') {
          return null;
        }
        throw error;
      } finally {
        inFlightRef.current = false;
      }
    },
    []
  );

  return {
    requestGoogleCredential,
    requestAppleCredential,
    isGoogleConfigured,
  };
}
