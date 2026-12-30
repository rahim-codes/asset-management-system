import {
  alertSettingsSchema,
  mobileDeviceSchema,
  type AlertSettingsInput,
  type AppAlerts,
  type MobileDeviceInput,
  type MyAlerts,
  type SessionUser,
  type TelegramLink,
} from '@ams/shared';
import { Body, Controller, Get, HttpCode, Patch, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ApiZodBody, ZodPipe } from '../../common/zod.js';
import { CurrentSessionId, CurrentUser, SignedIn } from '../auth/access.decorators.js';
import { MyAlertsService } from './my-alerts.service.js';

const FEW = { default: { limit: 10, ttl: 60_000 } };

@ApiTags('Alerts')
@SignedIn()
@Controller('my-alerts')
export class MyAlertsController {
  constructor(private readonly alerts: MyAlertsService) {}

  @Get()
  find(@CurrentUser() user: SessionUser): Promise<MyAlerts> {
    return this.alerts.find(user);
  }

  @Get('app')
  findForApp(@CurrentUser() user: SessionUser): Promise<AppAlerts> {
    return this.alerts.findForApp(user);
  }

  @Post('app/read')
  @HttpCode(204)
  markRead(@CurrentUser() user: SessionUser): Promise<void> {
    return this.alerts.markRead(user);
  }

  @Post('devices')
  @HttpCode(204)
  @ApiZodBody(mobileDeviceSchema)
  saveDevice(
    @CurrentUser() user: SessionUser,
    @CurrentSessionId() sessionId: string,
    @Body(new ZodPipe(mobileDeviceSchema)) { pushToken }: MobileDeviceInput,
  ): Promise<void> {
    return this.alerts.saveDevice(user, sessionId, pushToken);
  }

  @Patch()
  @HttpCode(204)
  @ApiZodBody(alertSettingsSchema)
  update(
    @CurrentUser() user: SessionUser,
    @Body(new ZodPipe(alertSettingsSchema)) input: AlertSettingsInput,
  ): Promise<void> {
    return this.alerts.update(user, input);
  }

  @Throttle(FEW)
  @Post('telegram')
  connect(@CurrentUser() user: SessionUser): Promise<TelegramLink> {
    return this.alerts.createTelegramLink(user);
  }

  @Post('telegram/disconnect')
  @HttpCode(204)
  disconnect(@CurrentUser() user: SessionUser): Promise<void> {
    return this.alerts.disconnectTelegram(user);
  }

  @Throttle(FEW)
  @Post('test')
  @HttpCode(204)
  sendTest(@CurrentUser() user: SessionUser): Promise<void> {
    return this.alerts.sendTest(user);
  }
}
