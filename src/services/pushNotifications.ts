import Constants from 'expo-constants';
import * as Device from 'expo-device';
import {
  AndroidImportance,
  IosAuthorizationStatus,
  addNotificationReceivedListener,
  addNotificationResponseReceivedListener,
  clearLastNotificationResponse,
  getDevicePushTokenAsync,
  getExpoPushTokenAsync,
  getLastNotificationResponse,
  getPermissionsAsync,
  requestPermissionsAsync,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
  type Notification,
  type NotificationResponse,
} from 'expo-notifications';
import { Platform } from 'react-native';

export type PushNotificationNavigationTarget = {
  screen?: string;
  rideId?: string;
  roleScope?: 'customer' | 'captain' | 'admin';
  ticketId?: string;
  alertId?: string;
  passId?: string;
  url?: string;
};

export interface PushRegistrationOutcome {
  ok: boolean;
  reason?:
    | 'web_unsupported'
    | 'device_required'
    | 'permission_denied'
    | 'missing_project_id'
    | 'token_error';
  message: string;
  expoPushToken?: string;
  devicePushToken?: string | null;
  platform: 'android' | 'ios' | 'web';
  deviceName?: string | null;
  appVersion?: string | null;
}

if (Platform.OS !== 'web') {
  setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });
}

export function resolveEasProjectId(): string | undefined {
  const fromExpoConfig = (
    Constants?.expoConfig?.extra as { eas?: { projectId?: string } } | undefined
  )?.eas?.projectId;
  const fromEasConfig = Constants?.easConfig?.projectId;
  const fromEnv = process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
  const candidate = (fromExpoConfig || fromEasConfig || fromEnv || '').trim();
  return candidate.length > 0 ? candidate : undefined;
}

export async function ensureAndroidPushChannelsAsync(): Promise<void> {
  if (Platform.OS !== 'android') {
    return;
  }

  const channels: {
    id: string;
    name: string;
    description: string;
    importance: AndroidImportance;
    lightColor: string;
  }[] = [
    {
      id: 'default',
      name: 'General Alerts',
      description: 'Account and general app updates',
      importance: AndroidImportance.HIGH,
      lightColor: '#FDCB2D',
    },
    {
      id: 'ride-updates',
      name: 'Ride Updates',
      description: 'Captain arrival, boarding OTP, and trip progress updates',
      importance: AndroidImportance.MAX,
      lightColor: '#FDCB2D',
    },
    {
      id: 'captain-requests',
      name: 'Captain Ride Requests',
      description: 'New ride requests and schedule updates for Captains',
      importance: AndroidImportance.MAX,
      lightColor: '#16A34A',
    },
    {
      id: 'safety-alerts',
      name: 'Safety & SOS Alerts',
      description: 'Urgent emergency and security alerts',
      importance: AndroidImportance.MAX,
      lightColor: '#DC2626',
    },
  ];

  await Promise.all(
    channels.map((ch) =>
      setNotificationChannelAsync(ch.id, {
        name: ch.name,
        description: ch.description,
        importance: ch.importance,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: ch.lightColor,
        sound: 'default',
      })
    )
  );
}

export async function registerForPushNotificationsAsync(): Promise<PushRegistrationOutcome> {
  const platform: 'android' | 'ios' | 'web' =
    Platform.OS === 'ios' ? 'ios' : Platform.OS === 'web' ? 'web' : 'android';
  const appVersion = Constants?.expoConfig?.version ?? null;
  const deviceName = Device.modelName || Device.deviceName || null;

  if (Platform.OS === 'web') {
    return {
      ok: false,
      reason: 'web_unsupported',
      message:
        'Web browser sessions receive instant notifications over Socket.IO; native push tokens require Android or iOS.',
      platform,
      deviceName,
      appVersion,
    };
  }

  try {
    await ensureAndroidPushChannelsAsync();

    if (!Device.isDevice) {
      return {
        ok: false,
        reason: 'device_required',
        message: 'A physical Android/iOS device is required for remote push tokens.',
        platform,
        deviceName,
        appVersion,
      };
    }

    const perms = await getPermissionsAsync();
    let granted =
      perms.status === 'granted' ||
      perms.ios?.status === IosAuthorizationStatus.PROVISIONAL ||
      perms.ios?.status === IosAuthorizationStatus.AUTHORIZED;

    if (!granted) {
      const requested = await requestPermissionsAsync({
        ios: {
          allowAlert: true,
          allowBadge: true,
          allowSound: true,
        },
      });
      granted =
        requested.status === 'granted' ||
        requested.ios?.status === IosAuthorizationStatus.PROVISIONAL ||
        requested.ios?.status === IosAuthorizationStatus.AUTHORIZED;
    }

    if (!granted) {
      return {
        ok: false,
        reason: 'permission_denied',
        message: 'Notification permission was declined on this device.',
        platform,
        deviceName,
        appVersion,
      };
    }

    const projectId = resolveEasProjectId();
    if (!projectId) {
      return {
        ok: false,
        reason: 'missing_project_id',
        message:
          'Set EXPO_PUBLIC_EAS_PROJECT_ID (or link an EAS projectId in app.json) to register Expo push tokens.',
        platform,
        deviceName,
        appVersion,
      };
    }

    const tokenRes = await getExpoPushTokenAsync({ projectId });
    let devicePushToken: string | null = null;
    try {
      const nativeTokenRes = await getDevicePushTokenAsync();
      if (typeof nativeTokenRes?.data === 'string') {
        devicePushToken = nativeTokenRes.data;
      }
    } catch {
      // Optional native token lookup; Expo Push Token is sufficient
    }

    return {
      ok: true,
      message: 'Device registered for push notifications.',
      expoPushToken: tokenRes.data,
      devicePushToken,
      platform,
      deviceName,
      appVersion,
    };
  } catch (err) {
    return {
      ok: false,
      reason: 'token_error',
      message:
        err instanceof Error
          ? err.message
          : 'Unable to register device for push notifications.',
      platform,
      deviceName,
      appVersion,
    };
  }
}

export async function presentLocalNotificationAsync(input: {
  title: string;
  body: string;
  data?: Record<string, unknown>;
  channelId?: string;
}): Promise<void> {
  if (Platform.OS === 'web') {
    if (
      typeof window !== 'undefined' &&
      'Notification' in window &&
      window.Notification.permission === 'granted'
    ) {
      try {
        new window.Notification(input.title, { body: input.body });
      } catch {
        // Ignore browser notification restrictions
      }
    }
    return;
  }

  try {
    await scheduleNotificationAsync({
      content: {
        title: input.title,
        body: input.body,
        sound: 'default',
        data: input.data ?? {},
      },
      trigger: null,
    });
  } catch {
    // Ignore local notification presentation failures cleanly
  }
}

export function extractNotificationNavigationTarget(
  response: NotificationResponse | null | undefined
): PushNotificationNavigationTarget | null {
  if (!response?.notification?.request?.content?.data) {
    return null;
  }
  const raw = response.notification.request.content.data as Record<string, unknown>;
  return {
    screen: typeof raw.screen === 'string' ? raw.screen : undefined,
    rideId: typeof raw.rideId === 'string' ? raw.rideId : undefined,
    roleScope:
      raw.roleScope === 'captain' || raw.roleScope === 'customer' || raw.roleScope === 'admin'
        ? raw.roleScope
        : undefined,
    ticketId: typeof raw.ticketId === 'string' ? raw.ticketId : undefined,
    alertId: typeof raw.alertId === 'string' ? raw.alertId : undefined,
    passId: typeof raw.passId === 'string' ? raw.passId : undefined,
    url: typeof raw.url === 'string' ? raw.url : undefined,
  };
}

export function subscribePushNotificationEvents(handlers: {
  onForegroundReceive?: (notification: Notification) => void;
  onNotificationTap?: (target: PushNotificationNavigationTarget) => void;
}): () => void {
  if (Platform.OS === 'web') {
    return () => {};
  }

  const initialResponse = getLastNotificationResponse();
  const initialTarget = extractNotificationNavigationTarget(initialResponse);
  if (initialTarget) {
    handlers.onNotificationTap?.(initialTarget);
    clearLastNotificationResponse();
  }

  const receiveSub = addNotificationReceivedListener((notification) => {
    handlers.onForegroundReceive?.(notification);
  });

  const responseSub = addNotificationResponseReceivedListener((response) => {
    const target = extractNotificationNavigationTarget(response);
    if (target) {
      handlers.onNotificationTap?.(target);
      clearLastNotificationResponse();
    }
  });

  return () => {
    receiveSub.remove();
    responseSub.remove();
  };
}
