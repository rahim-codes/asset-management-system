import { dehydrate, hydrate, type DehydratedState, type QueryClient } from '@tanstack/react-query';
import { disk } from '@/lib/disk';
import { PICTURE } from '@/lib/query';
import { readTokens } from '@/lib/tokens';

const FILE = 'cache.json';
const SAVE_AFTER_MS = 2000;
const DAY = 86_400_000;
/** Older than this it would mislead more than help. */
export const KEEP_MS = 7 * DAY;

/** Shows what was on the screen the last time, until the server answers. */
export async function restoreQueries(queryClient: QueryClient): Promise<void> {
  try {
    // Nobody is signed in, so there is nobody to show it to.
    if (!(await readTokens())) return await forgetQueries();
    const text = await disk.read(FILE);
    if (text) hydrate(queryClient, JSON.parse(text) as DehydratedState);
  } catch {
    // Without it the app only needs the internet to start.
  }
}

export const forgetQueries = () => disk.remove(FILE);

function readState(queryClient: QueryClient): DehydratedState {
  const oldest = Date.now() - KEEP_MS;
  const { queries } = dehydrate(queryClient, {
    shouldDehydrateMutation: () => false,
    shouldDehydrateQuery: ({ state, queryKey }) =>
      state.data !== undefined && state.dataUpdatedAt > oldest && queryKey[0] !== PICTURE,
  });
  return {
    mutations: [],
    // A failed try to load it again says nothing about the data.
    queries: queries.map((query) => ({
      ...query,
      state: {
        ...query.state,
        status: 'success',
        error: null,
        fetchStatus: 'idle',
        fetchFailureCount: 0,
        fetchFailureReason: null,
      },
    })),
  };
}

/** Keeps the file up to date. Returns what stops it. */
export function keepQueries(queryClient: QueryClient): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const save = () => {
    timer = undefined;
    disk.write(FILE, JSON.stringify(readState(queryClient))).catch(() => undefined);
  };
  const stop = queryClient.getQueryCache().subscribe(({ type }) => {
    if (type === 'updated' || type === 'removed') timer ??= setTimeout(save, SAVE_AFTER_MS);
  });
  return () => {
    stop();
    clearTimeout(timer);
  };
}
