import { CSRF_HEADER, type ApiErrorBody, type ErrorCode } from '@ams/shared';

export class ApiError extends Error {
  readonly code: ErrorCode | 'NETWORK_ERROR';
  readonly fields: Record<string, string>;

  constructor(body: Omit<ApiErrorBody, 'code'> & { code: ApiError['code'] }) {
    super(body.message);
    this.name = 'ApiError';
    this.code = body.code;
    this.fields = body.fields ?? {};
  }
}

interface ApiOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  /** An object is sent as JSON, a FormData as a file upload. */
  body?: unknown;
}

async function send(path: string, { method = 'GET', body }: ApiOptions): Promise<Response> {
  const isUpload = body instanceof FormData;
  try {
    return await fetch(`/api${path}`, {
      method,
      headers: {
        [CSRF_HEADER]: 'web',
        ...(body !== undefined && !isUpload && { 'Content-Type': 'application/json' }),
      },
      body: body === undefined || isUpload ? body : JSON.stringify(body),
    });
  } catch {
    throw new ApiError({ code: 'NETWORK_ERROR', message: 'The server can not be reached.' });
  }
}

let refreshing: Promise<boolean> | null = null;

/** Many calls can fail together when the access token ends. They all wait for one refresh. */
function refreshSession(): Promise<boolean> {
  refreshing ??= send('/auth/refresh', { method: 'POST' })
    .then((response) => response.ok)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

async function toError(response: Response): Promise<ApiError> {
  const body = (await response.json().catch(() => null)) as ApiErrorBody | null;
  // No JSON means the proxy answered because the API is down.
  return new ApiError(body?.code ? body : { code: 'NETWORK_ERROR', message: response.statusText });
}

/** Tries once more after a refresh when the access token has ended. */
async function request(path: string, options: ApiOptions): Promise<Response> {
  let response = await send(path, options);
  if (response.status === 401) {
    const error = await toError(response);
    // Other 401 codes are wrong passwords and codes, which a refresh can not fix.
    if (error.code !== 'UNAUTHENTICATED' || !(await refreshSession())) throw error;
    response = await send(path, options);
  }
  if (!response.ok) throw await toError(response);
  return response;
}

/** Every API call of the web app goes through here. */
export async function api<T = void>(path: string, options: ApiOptions = {}): Promise<T> {
  const response = await request(path, options);
  return (response.status === 204 ? undefined : await response.json()) as T;
}

/** Saves a file under the name the API gave it. A plain link would fail after the token ended. */
export async function downloadFile(path: string): Promise<void> {
  const response = await request(path, {});
  const name = /filename="([^"]+)"/.exec(response.headers.get('Content-Disposition') ?? '')?.[1];
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = name ?? 'download';
  link.click();
  URL.revokeObjectURL(url);
}
