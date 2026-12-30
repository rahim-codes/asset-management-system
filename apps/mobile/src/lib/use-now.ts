import { useSyncExternalStore } from 'react';

const MINUTE = 60_000;

function subscribe(onChange: () => void) {
  const timer = setInterval(onChange, MINUTE / 2);
  return () => clearInterval(timer);
}
const readMinute = () => Math.floor(Date.now() / MINUTE) * MINUTE;

/** The current time, to the minute. Screens that show it change by themselves. */
export const useNow = () => useSyncExternalStore(subscribe, readMinute, readMinute);
