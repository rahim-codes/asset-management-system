import {
  companySchema,
  newCompanySchema,
  type CompanyInput,
  type NewCompanyInput,
} from '@ams/shared';
import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ApiZodBody, ZodPipe } from '../../common/zod.js';
import type { Actor } from '../audit/audit.service.js';
import { CurrentActor, OnlyRole } from '../auth/access.decorators.js';
import { PlatformService } from './platform.service.js';

@ApiTags('Platform')
@OnlyRole('PLATFORM_ADMIN')
@Controller('platform/companies')
export class PlatformController {
  constructor(private readonly platform: PlatformService) {}

  @Get()
  list() {
    return this.platform.list();
  }

  @Post()
  @ApiZodBody(newCompanySchema)
  create(
    @CurrentActor() actor: Actor,
    @Body(new ZodPipe(newCompanySchema)) input: NewCompanyInput,
  ) {
    return this.platform.create(actor, input);
  }

  @Put(':id')
  @ApiZodBody(companySchema)
  update(
    @CurrentActor() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(companySchema)) input: CompanyInput,
  ) {
    return this.platform.update(actor, id, input);
  }
}
