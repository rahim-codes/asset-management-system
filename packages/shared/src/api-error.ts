import type { ApiErrorBody, ErrorCode } from './constants/errors.js';

/** What every client throws when a call to the API fails. */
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

export async function toApiError(response: {
  json(): Promise<unknown>;
  statusText: string;
}): Promise<ApiError> {
  const body = (await response.json().catch(() => null)) as ApiErrorBody | null;
  // No JSON means the proxy answered because the API is down.
  return new ApiError(body?.code ? body : { code: 'NETWORK_ERROR', message: response.statusText });
}
