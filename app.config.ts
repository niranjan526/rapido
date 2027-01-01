import fs from 'node:fs';
import type { ConfigContext, ExpoConfig } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => {
  const googleMapsApiKey = (
    process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY ||
    process.env.GOOGLE_MAPS_API_KEY ||
    ''
  ).trim();

  const easProjectId = (
    (config.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ||
    process.env.EXPO_PUBLIC_EAS_PROJECT_ID ||
    ''
  ).trim();

  const envAndroidGoogleServices = process.env.GOOGLE_SERVICES_JSON?.trim();
  const localAndroidGoogleServices = './google-services.json';
  const androidGoogleServicesFile =
    envAndroidGoogleServices ||
    (fs.existsSync(localAndroidGoogleServices) ? localAndroidGoogleServices : undefined);

  const envIosGoogleServices = process.env.GOOGLE_SERVICE_INFO_PLIST?.trim();
  const localIosGoogleServices = './GoogleService-Info.plist';
  const iosGoogleServicesFile =
    envIosGoogleServices ||
    (fs.existsSync(localIosGoogleServices) ? localIosGoogleServices : undefined);

  const existingPlugins = Array.isArray(config.plugins) ? config.plugins : [];
  const pluginsWithoutMaps = existingPlugins.filter((entry) => {
    const pluginName = Array.isArray(entry) ? entry[0] : entry;
    return pluginName !== 'react-native-maps';
  });

  const mapsPlugin: NonNullable<ExpoConfig['plugins']>[number] = googleMapsApiKey
    ? [
        'react-native-maps',
        {
          androidGoogleMapsApiKey: googleMapsApiKey,
          iosGoogleMapsApiKey: googleMapsApiKey,
        },
      ]
    : 'react-native-maps';

  return {
    ...config,
    name: config.name ?? 'Ultra Rapido',
    slug: config.slug ?? 'ultra-rapido',
    android: {
      ...config.android,
      ...(androidGoogleServicesFile ? { googleServicesFile: androidGoogleServicesFile } : {}),
    },
    ios: {
      ...config.ios,
      ...(iosGoogleServicesFile ? { googleServicesFile: iosGoogleServicesFile } : {}),
    },
    plugins: [...pluginsWithoutMaps, mapsPlugin],
    ...(easProjectId
      ? {
          extra: {
            ...(config.extra ?? {}),
            eas: {
              ...((config.extra as { eas?: Record<string, unknown> } | undefined)?.eas ?? {}),
              projectId: easProjectId,
            },
          },
        }
      : config.extra
        ? { extra: config.extra }
        : {}),
  };
};
