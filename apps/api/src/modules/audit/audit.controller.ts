import { auditQuerySchema, type AuditQuery, type SessionUser } from '@ams/shared';
import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ZodPipe } from '../../common/zod.js';
import { CurrentUser, OnlyRole } from '../auth/access.decorators.js';
import { AuditReaderService } from './audit-reader.service.js';

@ApiTags('Audit log')
@Controller('audit-logs')
export class AuditController {
  constructor(private readonly reader: AuditReaderService) {}

  @OnlyRole('SUPER_ADMIN')
  @Get()
  list(@CurrentUser() user: SessionUser, @Query(new ZodPipe(auditQuerySchema)) query: AuditQuery) {
    return this.reader.list(user.company.id, query);
  }
}
