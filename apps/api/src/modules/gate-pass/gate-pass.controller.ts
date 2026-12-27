import {
  gatePassQuerySchema,
  gatePassReturnSchema,
  gatePassSchema,
  sendToVendorSchema,
  vendorYearSchema,
  type GatePassInput,
  type GatePassQuery,
  type GatePassReturnInput,
  type SendToVendorInput,
  type SessionUser,
} from '@ams/shared';
import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBody, ApiTags } from '@nestjs/swagger';
import { ApiZodBody, ZodPipe } from '../../common/zod.js';
import type { Actor } from '../audit/audit.service.js';
import { CurrentActor, CurrentUser, RequirePermission } from '../auth/access.decorators.js';
import { MasterService } from '../master/master.service.js';
import { TicketsService } from '../tickets/tickets.service.js';
import { GatePassesService } from './gate-passes.service.js';
import { VendorRepairsService } from './vendor-repairs.service.js';

@ApiTags('Gate pass')
@Controller('gate-passes')
export class GatePassController {
  constructor(
    private readonly passes: GatePassesService,
    private readonly tickets: TicketsService,
  ) {}

  @RequirePermission('gate_pass.view')
  @Get()
  list(
    @CurrentUser() user: SessionUser,
    @Query(new ZodPipe(gatePassQuerySchema)) query: GatePassQuery,
  ) {
    return this.passes.list(user, query);
  }

  /** The Store has no permission for the asset list, but must choose what goes out. */
  @RequirePermission('gate_pass.add')
  @Get('assets')
  assets(@CurrentUser() user: SessionUser, @Query('search') search?: string) {
    return this.tickets.searchAssets(user, String(search ?? '').slice(0, 100));
  }

  @RequirePermission('gate_pass.view')
  @Get(':gatePassNo')
  find(@CurrentUser() user: SessionUser, @Param('gatePassNo') gatePassNo: string) {
    return this.passes.find(user, gatePassNo.toUpperCase());
  }

  @RequirePermission('gate_pass.add')
  @Post()
  @ApiZodBody(gatePassSchema)
  create(@CurrentActor() actor: Actor, @Body(new ZodPipe(gatePassSchema)) input: GatePassInput) {
    return this.passes.create(actor, input);
  }

  @RequirePermission('gate_pass.edit')
  @Post(':id/return')
  @HttpCode(204)
  @ApiZodBody(gatePassReturnSchema)
  takeBack(
    @CurrentActor() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(gatePassReturnSchema)) input: GatePassReturnInput,
  ) {
    return this.passes.takeBack(actor, id, input);
  }
}

@ApiTags('Vendor repair')
@Controller('vendor-repairs')
export class VendorRepairController {
  constructor(
    private readonly repairs: VendorRepairsService,
    private readonly passes: GatePassesService,
    private readonly master: MasterService,
  ) {}

  @RequirePermission('gate_pass.view')
  @Get()
  overview(
    @CurrentUser() user: SessionUser,
    @Query(new ZodPipe(vendorYearSchema)) { year }: { year?: number },
  ) {
    return this.repairs.overview(user, year);
  }

  @RequirePermission('gate_pass.add')
  @Get('tickets')
  tickets(@CurrentUser() user: SessionUser) {
    return this.repairs.tickets(user);
  }

  @RequirePermission('gate_pass.view')
  @Get('vendors/:id/jobs')
  jobs(@CurrentUser() user: SessionUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.repairs.jobs(user, id);
  }

  @RequirePermission('gate_pass.add')
  @Post()
  @ApiZodBody(sendToVendorSchema)
  send(
    @CurrentActor() actor: Actor,
    @Body(new ZodPipe(sendToVendorSchema)) input: SendToVendorInput,
  ) {
    return this.passes.sendToVendor(actor, input);
  }

  /** The same list as Suppliers in Setup. */
  @RequirePermission('gate_pass.add')
  @Post('vendors')
  @ApiBody({ description: 'See masterSchemas.suppliers.', schema: { type: 'object' } })
  addVendor(@CurrentActor() actor: Actor, @Body() body: Record<string, unknown>) {
    return this.master.create(actor, 'suppliers', { ...body, isVendor: true });
  }
}
