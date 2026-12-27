import type { AlertCounts, SessionUser } from '@ams/shared';
import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { DatabaseService } from '../../database/database.service.js';
import { CurrentUser, SignedIn } from '../auth/access.decorators.js';
import { AlertsService } from './alerts.service.js';

@ApiTags('Alerts')
@Controller('alerts')
export class AlertsController {
  constructor(
    private readonly db: DatabaseService,
    private readonly alerts: AlertsService,
  ) {}

  /** For the numbers next to the menu. */
  @SignedIn()
  @Get()
  counts(@CurrentUser() user: SessionUser): Promise<AlertCounts> {
    return this.db.forCompany(user.company.id, (tx) => this.alerts.counts(tx, user));
  }
}
