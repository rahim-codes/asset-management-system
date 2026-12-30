import { ACCESS_TOKEN_HEADER, CSRF_HEADER, MOBILE_CLIENT, REFRESH_TOKEN_HEADER } from '@ams/shared';
import type { CookieOptions, Request, Response } from 'express';
import { isProduction } from '../../config/env.js';
import { ACCESS_TOKEN_MS, type SessionTokens } from './token.service.js';

const ACCESS_COOKIE = 'ams_access';
const REFRESH_COOKIE = 'ams_refresh';

const BASE: CookieOptions = { httpOnly: true, sameSite: 'strict', secure: isProduction };
const ACCESS: CookieOptions = { ...BASE, path: '/api' };
const REFRESH: CookieOptions = { ...BASE, path: '/api/auth' };

const readCookie = (request: Request, name: string): string | undefined => {
  const value: unknown = request.cookies?.[name];
  return typeof value === 'string' ? value : undefined;
};

/**
 * The mobile app keeps its tokens itself. A browser always names its origin when it changes
 * something, so a script on a web page can not ask for tokens this way.
 */
const isMobile = ({ headers }: Request) =>
  headers[CSRF_HEADER] === MOBILE_CLIENT && headers.origin === undefined;

/** Web sends a cookie. The mobile app sends the same token as a Bearer header. */
export function readAccessToken(request: Request): string | undefined {
  const [scheme, token] = request.headers.authorization?.split(' ') ?? [];
  return scheme === 'Bearer' ? token : readCookie(request, ACCESS_COOKIE);
}

export const readRefreshToken = (request: Request) =>
  isMobile(request) ? request.get(REFRESH_TOKEN_HEADER) : readCookie(request, REFRESH_COOKIE);

export function sendSession(response: Response, tokens: SessionTokens) {
  response.setHeader('Cache-Control', 'no-store');
  if (isMobile(response.req)) {
    response.setHeader(ACCESS_TOKEN_HEADER, tokens.accessToken);
    response.setHeader(REFRESH_TOKEN_HEADER, tokens.refreshToken);
    return;
  }
  response.cookie(ACCESS_COOKIE, tokens.accessToken, { ...ACCESS, maxAge: ACCESS_TOKEN_MS });
  response.cookie(REFRESH_COOKIE, tokens.refreshToken, {
    ...REFRESH,
    ...(tokens.refreshMaxAgeMs !== null && { maxAge: tokens.refreshMaxAgeMs }),
  });
}

export function clearSession(response: Response) {
  if (isMobile(response.req)) return;
  response.clearCookie(ACCESS_COOKIE, ACCESS);
  response.clearCookie(REFRESH_COOKIE, REFRESH);
}
