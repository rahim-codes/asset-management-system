import { settingsSchema, type CompanySettings, type SessionUser } from '@ams/shared';
import { Body, Controller, Get, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ApiZodBody, ZodPipe } from '../../common/zod.js';
import type { Actor } from '../audit/audit.service.js';
import { CurrentActor, CurrentUser, OnlyRole } from '../auth/access.decorators.js';
import { SettingsService } from './settings.service.js';

@ApiTags('Setup')
@OnlyRole('SUPER_ADMIN')
@Controller('settings')
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  get(@CurrentUser() user: SessionUser): Promise<CompanySettings> {
    return this.settings.get(user.company.id);
  }

  @Put()
  @ApiZodBody(settingsSchema)
  update(
    @CurrentActor() actor: Actor,
    @Body(new ZodPipe(settingsSchema)) input: CompanySettings,
  ): Promise<CompanySettings> {
    return this.settings.update(actor, input);
  }
}
