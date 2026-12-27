import { Module } from '@nestjs/common';
import { CompanyProvisioningService } from './company-provisioning.service.js';

@Module({ providers: [CompanyProvisioningService], exports: [CompanyProvisioningService] })
export class CompaniesModule {}
