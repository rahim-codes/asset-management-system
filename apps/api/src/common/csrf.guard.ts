import { CSRF_HEADER } from '@ams/shared';
import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { env } from '../config/env.js';
import { AppException } from './app-exception.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Works together with SameSite cookies: a foreign site can neither set the header nor fake Origin. */
@Injectable()
export class CsrfGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.has(request.method)) return true;

    const origin = request.headers.origin;
    const originAllowed = origin === undefined || env.WEB_ORIGINS.includes(origin);
    if (!originAllowed || !request.headers[CSRF_HEADER]) throw new AppException('CSRF_REJECTED');
    return true;
  }
}
