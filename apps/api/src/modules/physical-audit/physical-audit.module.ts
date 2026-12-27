import { Module } from '@nestjs/common';
import { PhysicalAuditController } from './physical-audit.controller.js';
import { PhysicalAuditsService } from './physical-audits.service.js';

@Module({ controllers: [PhysicalAuditController], providers: [PhysicalAuditsService] })
export class PhysicalAuditModule {}
