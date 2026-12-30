import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AppException } from '../../common/app-exception.js';
import { ACCESS_RULE, type AccessRule, type AuthenticatedRequest } from './access.decorators.js';
import { readAccessToken } from './session-transport.js';
import { SessionUserService } from './session-user.service.js';
import { TokenService } from './token.service.js';

/** Global guard. Reads the user again on each request, so a changed permission works at once. */
@Injectable()
export class AccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: TokenService,
    private readonly sessionUsers: SessionUserService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const rule = this.reflector.getAllAndOverride<AccessRule | undefined>(ACCESS_RULE, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (rule?.kind === 'public') return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = readAccessToken(request);
    const claims = token ? await this.tokens.verifyAccessToken(token) : null;
    const user = claims && (await this.sessionUsers.find(claims.companyId, claims.userId));
    if (!user) throw new AppException('UNAUTHENTICATED');
    request.user = user;
    request.sessionId = claims.sessionId;

    if (rule?.kind === 'signed-in' && rule.beforePasswordChange) return true;
    if (user.mustChangePassword) throw new AppException('PASSWORD_CHANGE_REQUIRED');
    if (rule?.kind === 'signed-in') return true;
    if (rule?.kind === 'role' && rule.key === user.role.key) return true;
    if (rule?.kind === 'permission' && rule.anyOf.some((key) => user.permissions.includes(key))) {
      return true;
    }
    throw new AppException('FORBIDDEN');
  }
}
