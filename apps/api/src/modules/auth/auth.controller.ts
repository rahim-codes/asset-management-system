import {
  changePasswordSchema,
  loginSchema,
  preferencesSchema,
  twoFactorEnableSchema,
  twoFactorSetupSchema,
  twoFactorVerifySchema,
  type ChangePasswordInput,
  type LoginInput,
  type LoginResult,
  type PreferencesInput,
  type SessionUser,
  type TwoFactorEnabled,
  type TwoFactorEnableInput,
  type TwoFactorSetup,
  type TwoFactorSetupInput,
  type TwoFactorVerifyInput,
} from '@ams/shared';
import { Body, Controller, Get, HttpCode, Ip, Patch, Post, Req, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AppException } from '../../common/app-exception.js';
import { ApiZodBody, ZodPipe } from '../../common/zod.js';
import type { Actor } from '../audit/audit.service.js';
import { CurrentActor, CurrentUser, Public, SignedIn } from './access.decorators.js';
import { clearSessionCookies, readRefreshToken, setSessionCookies } from './auth.cookies.js';
import { AuthService } from './auth.service.js';
import { TokenService } from './token.service.js';

/** Per IP address. One office often shares one address, so this must not be too low. */
const LoginThrottle = () => Throttle({ default: { limit: 30, ttl: 60_000 } });

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly tokens: TokenService,
  ) {}

  @Public()
  @LoginThrottle()
  @Post('login')
  @HttpCode(200)
  @ApiZodBody(loginSchema)
  async login(
    @Body(new ZodPipe(loginSchema)) input: LoginInput,
    @Ip() ip: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<LoginResult> {
    const result = await this.auth.login(input, ip);
    if (result.status !== 'AUTHENTICATED') return result;
    setSessionCookies(response, result.tokens);
    return { status: result.status, user: result.user };
  }

  @Public()
  @LoginThrottle()
  @Post('two-factor/setup')
  @HttpCode(200)
  @ApiZodBody(twoFactorSetupSchema)
  setupTwoFactor(
    @Body(new ZodPipe(twoFactorSetupSchema)) input: TwoFactorSetupInput,
  ): Promise<TwoFactorSetup> {
    return this.auth.setupTwoFactor(input.challengeToken);
  }

  @Public()
  @LoginThrottle()
  @Post('two-factor/enable')
  @HttpCode(200)
  @ApiZodBody(twoFactorEnableSchema)
  async enableTwoFactor(
    @Body(new ZodPipe(twoFactorEnableSchema)) input: TwoFactorEnableInput,
    @Ip() ip: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<TwoFactorEnabled> {
    const { tokens, user, recoveryCodes } = await this.auth.enableTwoFactor(input, ip);
    setSessionCookies(response, tokens);
    return { user, recoveryCodes };
  }

  @Public()
  @LoginThrottle()
  @Post('two-factor/verify')
  @HttpCode(200)
  @ApiZodBody(twoFactorVerifySchema)
  async verifyTwoFactor(
    @Body(new ZodPipe(twoFactorVerifySchema)) input: TwoFactorVerifyInput,
    @Ip() ip: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<LoginResult> {
    const { tokens, user } = await this.auth.verifyTwoFactor(input, ip);
    setSessionCookies(response, tokens);
    return { status: 'AUTHENTICATED', user };
  }

  @Public()
  @Post('refresh')
  @HttpCode(204)
  async refresh(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const refreshToken = readRefreshToken(request);
    const tokens = refreshToken ? await this.tokens.rotate(refreshToken) : null;
    if (!tokens) {
      clearSessionCookies(response);
      throw new AppException('UNAUTHENTICATED');
    }
    setSessionCookies(response, tokens);
  }

  /** Public, so signing out also works after the session has expired. */
  @Public()
  @Post('logout')
  @HttpCode(204)
  async logout(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const refreshToken = readRefreshToken(request);
    if (refreshToken) await this.tokens.endSession(refreshToken);
    clearSessionCookies(response);
  }

  @SignedIn({ beforePasswordChange: true })
  @Get('me')
  me(@CurrentUser() user: SessionUser): SessionUser {
    return user;
  }

  @SignedIn({ beforePasswordChange: true })
  @LoginThrottle()
  @Post('change-password')
  @HttpCode(204)
  @ApiZodBody(changePasswordSchema)
  async changePassword(
    @CurrentActor() actor: Actor,
    @Body(new ZodPipe(changePasswordSchema)) input: ChangePasswordInput,
    @Res({ passthrough: true }) response: Response,
  ) {
    setSessionCookies(response, await this.auth.changePassword(actor, input));
  }

  @SignedIn({ beforePasswordChange: true })
  @Patch('me/preferences')
  @HttpCode(204)
  @ApiZodBody(preferencesSchema)
  updatePreferences(
    @CurrentUser() user: SessionUser,
    @Body(new ZodPipe(preferencesSchema)) input: PreferencesInput,
  ): Promise<void> {
    return this.auth.updatePreferences(user, input);
  }
}
