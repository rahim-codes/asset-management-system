import type { BackupOverview } from '@ams/shared';
import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { DatabaseService } from '../../database/database.service.js';
import { OnlyRole } from '../auth/access.decorators.js';

/** A daily backup plus two hours for a slow one. */
const LATE_AFTER_MS = 26 * 60 * 60 * 1000;

/** The backup runs in its own process (src/backup). The API only shows how it went. */
@ApiTags('Platform')
@Controller('platform/backups')
export class BackupsController {
  constructor(private readonly db: DatabaseService) {}

  @OnlyRole('PLATFORM_ADMIN')
  @Get()
  async overview(): Promise<BackupOverview> {
    const logs = await this.db.listBackups();
    const lastGood = logs.find((log) => log.status === 'SUCCESS');
    return {
      isLate: !lastGood || Date.now() - lastGood.startedAt.getTime() > LATE_AFTER_MS,
      items: logs.map((log) => ({
        id: log.id,
        status: log.status,
        sizeBytes: log.sizeBytes === null ? null : Number(log.sizeBytes),
        errorMessage: log.errorMessage,
        startedAt: log.startedAt.toISOString(),
        finishedAt: log.finishedAt?.toISOString() ?? null,
      })),
    };
  }
}
