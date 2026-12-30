/** Stable codes the API returns. Clients translate the code, never the English message. */
export const ERROR_CODES = [
  'VALIDATION_FAILED',
  'UNAUTHENTICATED',
  'INVALID_CREDENTIALS',
  'ACCOUNT_LOCKED',
  'INVALID_TWO_FACTOR_CODE',
  'CHALLENGE_EXPIRED',
  'FORBIDDEN',
  'PASSWORD_CHANGE_REQUIRED',
  'WRONG_PASSWORD',
  'LAST_SUPER_ADMIN',
  'ROLE_IN_USE',
  'CSRF_REJECTED',
  'FILE_NOT_ALLOWED',
  'WRONG_EXCEL_FILE',
  'NOT_POSSIBLE_NOW',
  'NOT_ENOUGH_STOCK',
  'ASSET_IS_OUTSIDE',
  'COST_NEEDS_APPROVAL',
  'ASSET_IS_SCRAPPED',
  'ASSET_HAS_OPEN_TICKET',
  'ASSET_NEEDS_TRANSFER',
  'ASSET_IS_LENT',
  'ASSET_HAS_REQUEST',
  'SERIAL_NUMBER_EXISTS',
  'LICENSE_IS_FULL',
  'EMPLOYEE_HAS_ASSETS',
  'OWN_REQUEST',
  'NOT_FOUND',
  'CONFLICT',
  'TOO_MANY_REQUESTS',
  'INTERNAL_ERROR',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export interface ApiErrorBody {
  code: ErrorCode;
  message: string;
  /** Field path to message, only for VALIDATION_FAILED. */
  fields?: Record<string, string>;
}

/** Browsers cannot send this header cross-site without a CORS preflight, so it blocks CSRF. */
export const CSRF_HEADER = 'x-ams-client';

/** Value of CSRF_HEADER that asks for tokens in the headers below instead of in cookies. */
export const MOBILE_CLIENT = 'mobile';
export const ACCESS_TOKEN_HEADER = 'x-ams-access-token';
/** The phone also sends this one, to refresh or to sign out. */
export const REFRESH_TOKEN_HEADER = 'x-ams-refresh-token';
