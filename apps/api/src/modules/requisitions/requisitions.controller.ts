import {
  finishRequisitionSchema,
  issueSchema,
  requestDecisionSchema,
  requisitionQuerySchema,
  requisitionSchema,
  type FinishRequisitionInput,
  type IssueInput,
  type RequestDecisionInput,
  type RequisitionInput,
  type RequisitionQuery,
  type SessionUser,
} from '@ams/shared';
import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ApiZodBody, ZodPipe } from '../../common/zod.js';
import type { Actor } from '../audit/audit.service.js';
import { CurrentActor, CurrentUser, RequirePermission } from '../auth/access.decorators.js';
import { RequisitionsService } from './requisitions.service.js';

@ApiTags('Requisition')
@Controller('requisitions')
export class RequisitionsController {
  constructor(private readonly requisitions: RequisitionsService) {}

  @RequirePermission('requisition.view')
  @Get()
  list(
    @CurrentUser() user: SessionUser,
    @Query(new ZodPipe(requisitionQuerySchema)) query: RequisitionQuery,
  ) {
    return this.requisitions.list(user, query);
  }

  @RequirePermission('requisition.view')
  @Get(':requisitionNo')
  find(@CurrentUser() user: SessionUser, @Param('requisitionNo') requisitionNo: string) {
    return this.requisitions.find(user, requisitionNo.toUpperCase());
  }

  @RequirePermission('requisition.add')
  @Post()
  @ApiZodBody(requisitionSchema)
  create(
    @CurrentActor() actor: Actor,
    @Body(new ZodPipe(requisitionSchema)) input: RequisitionInput,
  ) {
    return this.requisitions.create(actor, input);
  }

  @RequirePermission('requisition.approve')
  @Post(':id/decide')
  @HttpCode(204)
  @ApiZodBody(requestDecisionSchema)
  decide(
    @CurrentActor() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(requestDecisionSchema)) input: RequestDecisionInput,
  ) {
    return this.requisitions.decide(actor, id, input);
  }

  @RequirePermission('requisition.add')
  @Post(':id/cancel')
  @HttpCode(204)
  cancel(@CurrentActor() actor: Actor, @Param('id', ParseUUIDPipe) id: string) {
    return this.requisitions.cancel(actor, id);
  }

  @RequirePermission('requisition.edit')
  @Get(':id/assets')
  options(@CurrentUser() user: SessionUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.requisitions.options(user, id);
  }

  @RequirePermission('requisition.edit')
  @Post(':id/issue')
  @HttpCode(204)
  @ApiZodBody(issueSchema)
  issue(
    @CurrentActor() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(issueSchema)) input: IssueInput,
  ) {
    return this.requisitions.issue(actor, id, input);
  }

  @RequirePermission('requisition.edit')
  @Post(':id/finish')
  @HttpCode(204)
  @ApiZodBody(finishRequisitionSchema)
  finish(
    @CurrentActor() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(finishRequisitionSchema)) input: FinishRequisitionInput,
  ) {
    return this.requisitions.finish(actor, id, input);
  }
}
