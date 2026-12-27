import {
  licenseQuerySchema,
  licenseSchema,
  licenseSeatSchema,
  type LicenseInput,
  type LicenseQuery,
  type LicenseSeatInput,
  type SessionUser,
} from '@ams/shared';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ApiZodBody, ZodPipe } from '../../common/zod.js';
import type { Actor } from '../audit/audit.service.js';
import { CurrentActor, CurrentUser, RequirePermission } from '../auth/access.decorators.js';
import { LicensesService } from './licenses.service.js';

@ApiTags('Software licenses')
@Controller('licenses')
export class LicensesController {
  constructor(private readonly licenses: LicensesService) {}

  @RequirePermission('licenses.view')
  @Get()
  list(
    @CurrentUser() user: SessionUser,
    @Query(new ZodPipe(licenseQuerySchema)) query: LicenseQuery,
  ) {
    return this.licenses.list(user, query);
  }

  @RequirePermission('licenses.view')
  @Get(':id')
  find(@CurrentUser() user: SessionUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.licenses.find(user.company.id, id);
  }

  /** POST, because it writes to the audit log. */
  @RequirePermission('licenses.edit')
  @Post(':id/show-key')
  @HttpCode(200)
  readKey(@CurrentActor() actor: Actor, @Param('id', ParseUUIDPipe) id: string) {
    return this.licenses.readKey(actor, id);
  }

  @RequirePermission('licenses.add')
  @Post()
  @ApiZodBody(licenseSchema)
  create(@CurrentActor() actor: Actor, @Body(new ZodPipe(licenseSchema)) input: LicenseInput) {
    return this.licenses.create(actor, input);
  }

  @RequirePermission('licenses.edit')
  @Put(':id')
  @HttpCode(204)
  @ApiZodBody(licenseSchema)
  update(
    @CurrentActor() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(licenseSchema)) input: LicenseInput,
  ) {
    return this.licenses.update(actor, id, input);
  }

  @RequirePermission('licenses.edit')
  @Post(':id/users')
  @HttpCode(204)
  @ApiZodBody(licenseSeatSchema)
  give(
    @CurrentActor() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(licenseSeatSchema)) input: LicenseSeatInput,
  ) {
    return this.licenses.give(actor, id, input);
  }

  @RequirePermission('licenses.edit')
  @Post('users/:seatId/end')
  @HttpCode(204)
  takeBack(@CurrentActor() actor: Actor, @Param('seatId', ParseUUIDPipe) seatId: string) {
    return this.licenses.takeBack(actor, seatId);
  }
}
