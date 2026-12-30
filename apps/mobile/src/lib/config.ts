import Constants from 'expo-constants';

const LIVE_URL = 'https://rahimvi-assets.vercel.app';

/** During development the API runs on the computer that also serves the app code. */
function developmentUrl(): string | undefined {
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  return __DEV__ && host ? `http://${host}:4000` : undefined;
}

export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? developmentUrl() ?? LIVE_URL;
