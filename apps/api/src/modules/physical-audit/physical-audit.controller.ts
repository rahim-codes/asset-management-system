import {
  auditItemQuerySchema,
  auditScanSchema,
  physicalAuditQuerySchema,
  physicalAuditSchema,
  type AuditItemQuery,
  type AuditScanInput,
  type PhysicalAuditInput,
  type PhysicalAuditQuery,
  type SessionUser,
} from '@ams/shared';
import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ApiZodBody, ZodPipe } from '../../common/zod.js';
import type { Actor } from '../audit/audit.service.js';
import { CurrentActor, CurrentUser, RequirePermission } from '../auth/access.decorators.js';
import { PhysicalAuditsService } from './physical-audits.service.js';

@ApiTags('Physical audit')
@Controller('physical-audits')
export class PhysicalAuditController {
  constructor(private readonly audits: PhysicalAuditsService) {}

  @RequirePermission('physical_audit.view')
  @Get()
  list(
    @CurrentUser() user: SessionUser,
    @Query(new ZodPipe(physicalAuditQuerySchema)) query: PhysicalAuditQuery,
  ) {
    return this.audits.list(user, query);
  }

  @RequirePermission('physical_audit.view')
  @Get(':auditNo')
  find(@CurrentUser() user: SessionUser, @Param('auditNo') auditNo: string) {
    return this.audits.find(user, auditNo.toUpperCase());
  }

  @RequirePermission('physical_audit.view')
  @Get(':auditNo/items')
  items(
    @CurrentUser() user: SessionUser,
    @Param('auditNo') auditNo: string,
    @Query(new ZodPipe(auditItemQuerySchema)) query: AuditItemQuery,
  ) {
    return this.audits.items(user, auditNo.toUpperCase(), query);
  }

  @RequirePermission('physical_audit.add')
  @Post()
  @ApiZodBody(physicalAuditSchema)
  create(
    @CurrentActor() actor: Actor,
    @Body(new ZodPipe(physicalAuditSchema)) input: PhysicalAuditInput,
  ) {
    return this.audits.create(actor, input);
  }

  @RequirePermission('physical_audit.edit')
  @Post(':id/scan')
  @HttpCode(200)
  @ApiZodBody(auditScanSchema)
  scan(
    @CurrentActor() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(auditScanSchema)) input: AuditScanInput,
  ) {
    return this.audits.scan(actor, id, input);
  }

  @RequirePermission('physical_audit.edit')
  @Post(':id/close')
  @HttpCode(204)
  close(@CurrentActor() actor: Actor, @Param('id', ParseUUIDPipe) id: string) {
    return this.audits.close(actor, id);
  }

  @RequirePermission('physical_audit.add')
  @Post(':id/cancel')
  @HttpCode(204)
  cancel(@CurrentActor() actor: Actor, @Param('id', ParseUUIDPipe) id: string) {
    return this.audits.cancel(actor, id);
  }
}
