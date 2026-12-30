import {
  ACCESS_TOKEN_HEADER,
  ApiError,
  CSRF_HEADER,
  MOBILE_CLIENT,
  REFRESH_TOKEN_HEADER,
  toApiError,
} from '@ams/shared';
import { API_URL } from './config';
import { reportConnection } from './connection';
import { storage } from './storage';
import { clearTokens, readTokens, saveTokens } from './tokens';

/** A free server may need most of a minute to wake up. */
const TIMEOUT_MS = 70_000;

interface ApiOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  /** An object is sent as JSON, a FormData as a file upload. */
  body?: unknown;
}

async function send(
  path: string,
  { method = 'GET', body }: ApiOptions,
  credentials: Record<string, string> = {},
): Promise<Response> {
  const isUpload = body instanceof FormData;
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(`${API_URL}/api${path}`, {
      method,
      credentials: 'omit',
      signal: timeout.signal,
      headers: {
        [CSRF_HEADER]: MOBILE_CLIENT,
        ...credentials,
        ...(body !== undefined && !isUpload && { 'Content-Type': 'application/json' }),
      },
      body: body === undefined || isUpload ? body : JSON.stringify(body),
    });
    reportConnection(true);
    const access = response.headers.get(ACCESS_TOKEN_HEADER);
    const refresh = response.headers.get(REFRESH_TOKEN_HEADER);
    if (access && refresh) await saveTokens({ access, refresh });
    return response;
  } catch {
    reportConnection(false);
    throw new ApiError({ code: 'NETWORK_ERROR', message: 'The server can not be reached.' });
  } finally {
    clearTimeout(timer);
  }
}

async function sendSignedIn(path: string, options: ApiOptions): Promise<Response> {
  const tokens = await readTokens();
  return send(path, options, tokens ? { Authorization: `Bearer ${tokens.access}` } : {});
}

let onSessionEnd = () => {};
/** The one listener that takes the user back to the sign-in screen. */
export function listenForSessionEnd(listener: () => void) {
  onSessionEnd = listener;
}

/** False: the server refused, so the user must sign in again. No internet throws instead. */
async function refresh(): Promise<boolean> {
  const tokens = await readTokens();
  if (!tokens) return false;
  const response = await send(
    '/auth/refresh',
    { method: 'POST' },
    { [REFRESH_TOKEN_HEADER]: tokens.refresh },
  );
  if (response.ok) return true;
  const error = await toApiError(response);
  if (error.code !== 'UNAUTHENTICATED') throw error;
  await clearTokens();
  onSessionEnd();
  return false;
}

let refreshing: Promise<boolean> | null = null;
/** Many calls can fail together when the access token ends. They all wait for one refresh. */
function refreshOnce(): Promise<boolean> {
  refreshing ??= refresh().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

async function request(path: string, options: ApiOptions): Promise<Response> {
  let response = await sendSignedIn(path, options);
  if (response.status === 401) {
    const error = await toApiError(response);
    // Other 401 codes are wrong passwords and codes, which a refresh can not fix.
    if (error.code !== 'UNAUTHENTICATED' || !(await refreshOnce())) throw error;
    response = await sendSignedIn(path, options);
  }
  if (!response.ok) throw await toApiError(response);
  return response;
}

/** Every API call of the mobile app goes through here. */
export async function api<T = void>(path: string, options: ApiOptions = {}): Promise<T> {
  const response = await request(path, options);
  return (response.status === 204 ? undefined : await response.json()) as T;
}

/** A private picture, in a form an Image can show. */
export async function apiPicture(path: string): Promise<string> {
  const response = await request(path, {});
  const bytes = new Uint8Array(await response.arrayBuffer());
  let text = '';
  // In pieces: a function takes only so many arguments.
  for (let i = 0; i < bytes.length; i += 8192) {
    text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return `data:${response.headers.get('Content-Type') ?? 'image/jpeg'};base64,${btoa(text)}`;
}

const OLD_SESSION = 'ams.old-session';

/** Always signs out on this phone. Without internet the server hears it the next time. */
export async function endSession(): Promise<void> {
  await refreshing?.catch(() => undefined);
  const tokens = await readTokens();
  await clearTokens();
  if (!tokens) return;
  await storage.set(OLD_SESSION, tokens.refresh).catch(() => undefined);
  await endOldSession();
}

/** Until the server knows it, it would still send messages for the old user to this phone. */
export async function endOldSession(): Promise<void> {
  try {
    const token = await storage.get(OLD_SESSION);
    if (!token) return;
    await send('/auth/logout', { method: 'POST' }, { [REFRESH_TOKEN_HEADER]: token });
    await storage.remove(OLD_SESSION);
  } catch {
    // The app calls this again when it starts.
  }
}
