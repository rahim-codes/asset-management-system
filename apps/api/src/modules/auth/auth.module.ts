import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AccessGuard } from './access.guard.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { PasswordService } from './password.service.js';
import { SessionUserService } from './session-user.service.js';
import { TokenService } from './token.service.js';
import { TwoFactorService } from './two-factor.service.js';

@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    PasswordService,
    SessionUserService,
    TokenService,
    TwoFactorService,
    { provide: APP_GUARD, useClass: AccessGuard },
  ],
  exports: [PasswordService, SessionUserService, TokenService],
})
export class AuthModule {}
