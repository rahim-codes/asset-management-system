import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CompaniesModule } from '../companies/companies.module.js';
import { BackupsController } from './backups.controller.js';
import { PlatformController } from './platform.controller.js';
import { PlatformService } from './platform.service.js';

@Module({
  imports: [AuthModule, CompaniesModule],
  controllers: [PlatformController, BackupsController],
  providers: [PlatformService],
})
export class PlatformModule {}
