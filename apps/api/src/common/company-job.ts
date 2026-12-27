import { Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { env } from '../config/env.js';
import type { DatabaseService } from '../database/database.service.js';

const EVERY_HOUR = 60 * 60_000;

/**
 * Work the API does by itself for every client company. Several API servers may run it at the same
 * time, so `runFor` must check again, in its transaction, that nobody else did the work.
 */
export abstract class CompanyJob implements OnApplicationBootstrap, OnModuleDestroy {
  protected readonly logger = new Logger(this.constructor.name);
  private timer?: NodeJS.Timeout;

  constructor(
    protected readonly db: DatabaseService,
    private readonly intervalMs = EVERY_HOUR,
  ) {}

  /** Returns a line for the log when something was done. */
  protected abstract runFor(companyId: string): Promise<string | undefined>;

  onApplicationBootstrap() {
    if (env.NODE_ENV === 'test') return;
    void this.run();
    this.timer = setInterval(() => void this.run(), this.intervalMs);
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  /** One company with a problem must not stop the others, or the API. */
  async run(): Promise<void> {
    try {
      for (const { id, code } of await this.db.listClientCompanies()) {
        try {
          const done = await this.runFor(id);
          if (done) this.logger.log(`${code}: ${done}`);
        } catch (error) {
          this.logger.error(`Failed for ${code}.`, error);
        }
      }
    } catch (error) {
      this.logger.error('Could not read the companies.', error);
    }
  }
}
