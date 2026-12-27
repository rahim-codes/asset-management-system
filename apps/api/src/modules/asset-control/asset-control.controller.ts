import {
  loanQuerySchema,
  loanReturnSchema,
  requestDecisionSchema,
  scrapQuerySchema,
  scrapSaleSchema,
  scrapSchema,
  standbySchema,
  takeBackSchema,
  transferQuerySchema,
  transferSchema,
  type LoanQuery,
  type LoanReturnInput,
  type RequestDecisionInput,
  type ScrapInput,
  type ScrapQuery,
  type ScrapSaleInput,
  type SessionUser,
  type StandbyInput,
  type TakeBackInput,
  type TransferInput,
  type TransferQuery,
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
import {
  CurrentActor,
  CurrentUser,
  RequirePermission,
  SignedIn,
} from '../auth/access.decorators.js';
import { ClearanceService } from './clearance.service.js';
import { LoansService } from './loans.service.js';
import { ScrapsService } from './scraps.service.js';
import { TransfersService } from './transfers.service.js';

@ApiTags('Transfer')
@Controller('transfers')
export class TransfersController {
  constructor(private readonly transfers: TransfersService) {}

  @RequirePermission('transfer.view')
  @Get()
  list(
    @CurrentUser() user: SessionUser,
    @Query(new ZodPipe(transferQuerySchema)) query: TransferQuery,
  ) {
    return this.transfers.list(user, query);
  }

  /** For everybody: an employee without other permissions confirms what they got. */
  @SignedIn()
  @Get('waiting')
  waiting(@CurrentUser() user: SessionUser) {
    return this.transfers.waiting(user);
  }

  @RequirePermission('transfer.view')
  @Get(':transferNo')
  find(@CurrentUser() user: SessionUser, @Param('transferNo') transferNo: string) {
    return this.transfers.find(user, transferNo.toUpperCase());
  }

  @RequirePermission('transfer.add')
  @Post()
  @ApiZodBody(transferSchema)
  create(@CurrentActor() actor: Actor, @Body(new ZodPipe(transferSchema)) input: TransferInput) {
    return this.transfers.create(actor, input);
  }

  @RequirePermission('transfer.approve')
  @Post(':id/decide')
  @HttpCode(204)
  @ApiZodBody(requestDecisionSchema)
  decide(
    @CurrentActor() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(requestDecisionSchema)) input: RequestDecisionInput,
  ) {
    return this.transfers.decide(actor, id, input);
  }

  /** The service checks who may: the new user, or the people of the new department. */
  @SignedIn()
  @Post(':id/receive')
  @HttpCode(204)
  receive(@CurrentActor() actor: Actor, @Param('id', ParseUUIDPipe) id: string) {
    return this.transfers.receive(actor, id);
  }

  @RequirePermission('transfer.add', 'transfer.edit')
  @Post(':id/cancel')
  @HttpCode(204)
  cancel(@CurrentActor() actor: Actor, @Param('id', ParseUUIDPipe) id: string) {
    return this.transfers.cancel(actor, id);
  }
}

@ApiTags('Transfer')
@Controller('clearance')
export class ClearanceController {
  constructor(private readonly clearance: ClearanceService) {}

  @RequirePermission('transfer.view')
  @Get(':employeeId')
  find(@CurrentUser() user: SessionUser, @Param('employeeId', ParseUUIDPipe) employeeId: string) {
    return this.clearance.find(user, employeeId);
  }

  @RequirePermission('transfer.add')
  @Post(':employeeId/take-back')
  @HttpCode(204)
  @ApiZodBody(takeBackSchema)
  takeBack(
    @CurrentActor() actor: Actor,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Body(new ZodPipe(takeBackSchema)) input: TakeBackInput,
  ) {
    return this.clearance.takeBack(actor, employeeId, input);
  }
}

@ApiTags('Standby')
@Controller('standby')
export class StandbyController {
  constructor(private readonly loans: LoansService) {}

  @RequirePermission('transfer.view', 'requisition.view')
  @Get()
  list(@CurrentUser() user: SessionUser, @Query(new ZodPipe(loanQuerySchema)) query: LoanQuery) {
    return this.loans.list(user, query);
  }

  @RequirePermission('transfer.add')
  @Get('assets')
  candidates(
    @CurrentUser() user: SessionUser,
    @Query('ticketId', ParseUUIDPipe) ticketId: string,
    @Query('search') search?: string,
  ) {
    return this.loans.candidates(user, ticketId, String(search ?? '').slice(0, 100));
  }

  @RequirePermission('transfer.add')
  @Post()
  @ApiZodBody(standbySchema)
  give(@CurrentActor() actor: Actor, @Body(new ZodPipe(standbySchema)) input: StandbyInput) {
    return this.loans.give(actor, input);
  }

  /** The store takes back what it handed out. */
  @RequirePermission('transfer.add', 'requisition.edit')
  @Post(':id/return')
  @HttpCode(204)
  @ApiZodBody(loanReturnSchema)
  takeBack(
    @CurrentActor() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(loanReturnSchema)) input: LoanReturnInput,
  ) {
    return this.loans.takeBack(actor, id, input);
  }
}

@ApiTags('Scrap')
@Controller('scraps')
export class ScrapsController {
  constructor(private readonly scraps: ScrapsService) {}

  @RequirePermission('scrap.view')
  @Get()
  list(@CurrentUser() user: SessionUser, @Query(new ZodPipe(scrapQuerySchema)) query: ScrapQuery) {
    return this.scraps.list(user, query);
  }

  @RequirePermission('scrap.add')
  @Post()
  @ApiZodBody(scrapSchema)
  create(@CurrentActor() actor: Actor, @Body(new ZodPipe(scrapSchema)) input: ScrapInput) {
    return this.scraps.create(actor, input);
  }

  @RequirePermission('scrap.approve')
  @Post(':id/decide')
  @HttpCode(204)
  @ApiZodBody(requestDecisionSchema)
  decide(
    @CurrentActor() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(requestDecisionSchema)) input: RequestDecisionInput,
  ) {
    return this.scraps.decide(actor, id, input);
  }

  @RequirePermission('scrap.add')
  @Post(':id/cancel')
  @HttpCode(204)
  cancel(@CurrentActor() actor: Actor, @Param('id', ParseUUIDPipe) id: string) {
    return this.scraps.cancel(actor, id);
  }

  @RequirePermission('scrap.add')
  @Put(':id/sale')
  @HttpCode(204)
  @ApiZodBody(scrapSaleSchema)
  sell(
    @CurrentActor() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(scrapSaleSchema)) input: ScrapSaleInput,
  ) {
    return this.scraps.sell(actor, id, input);
  }
}
