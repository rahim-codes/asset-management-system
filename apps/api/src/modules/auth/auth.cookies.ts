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

/** Web sends a cookie. The mobile app will send the same token as a Bearer header. */
export function readAccessToken(request: Request): string | undefined {
  const [scheme, token] = request.headers.authorization?.split(' ') ?? [];
  return scheme === 'Bearer' ? token : readCookie(request, ACCESS_COOKIE);
}

export const readRefreshToken = (request: Request) => readCookie(request, REFRESH_COOKIE);

export function setSessionCookies(response: Response, tokens: SessionTokens) {
  response.cookie(ACCESS_COOKIE, tokens.accessToken, { ...ACCESS, maxAge: ACCESS_TOKEN_MS });
  response.cookie(REFRESH_COOKIE, tokens.refreshToken, {
    ...REFRESH,
    ...(tokens.refreshMaxAgeMs !== null && { maxAge: tokens.refreshMaxAgeMs }),
  });
}

export function clearSessionCookies(response: Response) {
  response.clearCookie(ACCESS_COOKIE, ACCESS);
  response.clearCookie(REFRESH_COOKIE, REFRESH);
}
