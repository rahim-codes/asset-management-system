import type { PermissionKey, SessionUser, SystemRole } from '@ams/shared';
import { createParamDecorator, SetMetadata, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { AppException } from '../../common/app-exception.js';
import type { Actor } from '../audit/audit.service.js';

export type AccessRule =
  | { kind: 'public' }
  | { kind: 'signed-in'; beforePasswordChange?: boolean }
  | { kind: 'role'; key: SystemRole }
  | { kind: 'permission'; anyOf: PermissionKey[] };

export const ACCESS_RULE = 'access-rule';

const setRule = (rule: AccessRule) => SetMetadata(ACCESS_RULE, rule);

// Every route needs exactly one of these four. AccessGuard refuses a route that has none.
export const Public = () => setRule({ kind: 'public' });
export const SignedIn = (options: { beforePasswordChange?: boolean } = {}) =>
  setRule({ kind: 'signed-in', ...options });
export const RequirePermission = (...anyOf: PermissionKey[]) =>
  setRule({ kind: 'permission', anyOf });
/** For what no permission can hand out: company setup, roles and the platform. */
export const OnlyRole = (key: SystemRole) => setRule({ kind: 'role', key });

export interface AuthenticatedRequest extends Request {
  user?: SessionUser;
  sessionId?: string | null;
}

const readRequest = (context: ExecutionContext) => {
  const { user, ip } = context.switchToHttp().getRequest<AuthenticatedRequest>();
  if (!user) throw new Error('The current user was asked for on a public route.');
  return { user, ip };
};

export const CurrentUser = createParamDecorator(
  (_: unknown, context: ExecutionContext): SessionUser => readRequest(context).user,
);

/** This one sign-in, on one device. */
export const CurrentSessionId = createParamDecorator((_: unknown, context: ExecutionContext) => {
  const { sessionId } = context.switchToHttp().getRequest<AuthenticatedRequest>();
  // An older access token does not know it. The client refreshes and tries again.
  if (!sessionId) throw new AppException('UNAUTHENTICATED');
  return sessionId;
});

/** The signed-in user with what the audit log needs. */
export const CurrentActor = createParamDecorator((_: unknown, context: ExecutionContext): Actor => {
  const { user, ip } = readRequest(context);
  return { user, companyId: user.company.id, ipAddress: ip };
});
