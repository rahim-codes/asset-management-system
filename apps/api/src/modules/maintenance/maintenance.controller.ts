import {
  scheduleQuerySchema,
  scheduleSchema,
  type ScheduleInput,
  type ScheduleQuery,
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
import { TicketsService } from '../tickets/tickets.service.js';
import { ExpiryService } from './expiry.service.js';
import { SchedulesService } from './schedules.service.js';

@ApiTags('Maintenance')
@Controller('maintenance')
export class MaintenanceController {
  constructor(
    private readonly schedules: SchedulesService,
    private readonly expiry: ExpiryService,
    private readonly tickets: TicketsService,
  ) {}

  @RequirePermission('maintenance.view')
  @Get('schedules')
  list(
    @CurrentUser() user: SessionUser,
    @Query(new ZodPipe(scheduleQuerySchema)) query: ScheduleQuery,
  ) {
    return this.schedules.list(user, query);
  }

  @RequirePermission('maintenance.view')
  @Get('expiring')
  expiring(@CurrentUser() user: SessionUser) {
    return this.expiry.list(user);
  }

  /** For the form. The list of the tickets module needs another permission. */
  @RequirePermission('maintenance.add', 'maintenance.edit')
  @Get('technicians')
  technicians(@CurrentUser() user: SessionUser) {
    return this.tickets.technicians(user.company.id);
  }

  @RequirePermission('maintenance.add')
  @Post('schedules')
  @ApiZodBody(scheduleSchema)
  create(@CurrentActor() actor: Actor, @Body(new ZodPipe(scheduleSchema)) input: ScheduleInput) {
    return this.schedules.create(actor, input);
  }

  @RequirePermission('maintenance.edit')
  @Put('schedules/:id')
  @HttpCode(204)
  @ApiZodBody(scheduleSchema)
  update(
    @CurrentActor() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(scheduleSchema)) input: ScheduleInput,
  ) {
    return this.schedules.update(actor, id, input);
  }
}
