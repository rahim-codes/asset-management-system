import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { CommonModule } from './common/common.module.js';
import { CsrfGuard } from './common/csrf.guard.js';
import { ExceptionToResponseFilter } from './common/exception.filter.js';
import { env } from './config/env.js';
import { DatabaseModule } from './database/database.module.js';
import { AlertsModule } from './modules/alerts/alerts.module.js';
import { AssetControlModule } from './modules/asset-control/asset-control.module.js';
import { AssetsModule } from './modules/assets/assets.module.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { BudgetsModule } from './modules/budgets/budgets.module.js';
import { CompaniesModule } from './modules/companies/companies.module.js';
import { GatePassModule } from './modules/gate-pass/gate-pass.module.js';
import { HealthController } from './modules/health/health.controller.js';
import { LicensesModule } from './modules/licenses/licenses.module.js';
import { MaintenanceModule } from './modules/maintenance/maintenance.module.js';
import { MasterModule } from './modules/master/master.module.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';
import { PhysicalAuditModule } from './modules/physical-audit/physical-audit.module.js';
import { PlatformModule } from './modules/platform/platform.module.js';
import { ReportsModule } from './modules/reports/reports.module.js';
import { RequisitionsModule } from './modules/requisitions/requisitions.module.js';
import { SettingsModule } from './modules/settings/settings.module.js';
import { StockModule } from './modules/stock/stock.module.js';
import { TicketsModule } from './modules/tickets/tickets.module.js';
import { UsersModule } from './modules/users/users.module.js';

@Module({
  imports: [
    ThrottlerModule.forRoot({
      throttlers: [{ limit: 1000, ttl: 60_000 }],
      skipIf: () => env.NODE_ENV === 'test',
    }),
    CommonModule,
    DatabaseModule,
    AlertsModule,
    AssetControlModule,
    AssetsModule,
    AuditModule,
    AuthModule,
    BudgetsModule,
    CompaniesModule,
    GatePassModule,
    LicensesModule,
    MaintenanceModule,
    MasterModule,
    NotificationsModule,
    PhysicalAuditModule,
    PlatformModule,
    ReportsModule,
    RequisitionsModule,
    SettingsModule,
    StockModule,
    TicketsModule,
    UsersModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: CsrfGuard },
    { provide: APP_FILTER, useClass: ExceptionToResponseFilter },
  ],
})
export class AppModule {}
