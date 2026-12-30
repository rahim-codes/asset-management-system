import { ApiError } from '@ams/shared';
import { useSyncExternalStore } from 'react';

let isOnline = true;
const listeners = new Set<() => void>();

/** Every call to the API tells how it went. That says more than the Wi-Fi sign of the phone. */
export function reportConnection(reached: boolean) {
  if (reached === isOnline) return;
  isOnline = reached;
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useIsOnline = () => useSyncExternalStore(subscribe, () => isOnline);

export const isNoConnection = (error: unknown) =>
  error instanceof ApiError && error.code === 'NETWORK_ERROR';
