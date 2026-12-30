import { useSyncExternalStore } from 'react';
import { disk } from './disk';

/** A value in memory that is also in a file, so it is still there when the app opens again. */
export function savedValue<T>(name: string, empty: T) {
  let value = empty;
  let loading: Promise<void> | undefined;
  let last = Promise.resolve();
  let next: Promise<void> | undefined;
  const listeners = new Set<() => void>();
  const read = () => value;
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  };
  const show = (changed: T) => {
    value = changed;
    listeners.forEach((listener) => listener());
  };
  const write = () => {
    next = undefined;
    return disk.write(name, JSON.stringify(value));
  };
  return {
    read,
    use: () => useSyncExternalStore(subscribe, read, read),
    /** Before the first screen opens. A file that can not be read counts as empty. */
    load: () => {
      loading ??= disk
        .read(name)
        .then((text) => {
          if (text) show(JSON.parse(text) as T);
        })
        .catch(() => undefined);
      return loading;
    },
    /** Done when it is in the file. Changes that come during a write go together in the next one. */
    save: (changed: T): Promise<void> => {
      show(changed);
      if (!next) {
        next = last.then(write);
        last = next.catch(() => undefined);
      }
      return next;
    },
  };
}
