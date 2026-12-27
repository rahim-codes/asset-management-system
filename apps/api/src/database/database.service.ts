import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { env } from '../config/env.js';
import { PrismaClient, type Prisma } from '../generated/prisma/client.js';

export type Tx = Prisma.TransactionClient;

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  // Private on purpose: company data must be reached through forCompany().
  private readonly prisma = new PrismaClient({
    // Opening a connection is slow, most of all on Windows. Keep them for the next request.
    adapter: new PrismaPg({ connectionString: env.DATABASE_URL, idleTimeoutMillis: 5 * 60_000 }),
    transactionOptions: { maxWait: 10_000, timeout: 10_000 },
  });

  /**
   * Runs `work` in one transaction that can only see rows of `companyId` (Row Level Security).
   * Queries must still filter by companyId themselves: RLS is the second lock, not the only one.
   */
  forCompany<T>(
    companyId: string,
    work: (tx: Tx) => Promise<T>,
    { timeoutMs }: { timeoutMs?: number } = {},
  ): Promise<T> {
    return this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT set_config('app.company_id', ${companyId}, true)`;
        return work(tx);
      },
      { timeout: timeoutMs },
    );
  }

  /** The companies table is the only shared one, because sign-in starts from a company code. */
  findCompanyByCode(code: string) {
    return this.prisma.company.findUnique({ where: { code } });
  }

  listClientCompanies() {
    return this.prisma.company.findMany({ where: { isPlatform: false }, orderBy: { name: 'asc' } });
  }

  /** Backups cover the whole server. The API can only read this list. */
  listBackups() {
    return this.prisma.backupLog.findMany({ orderBy: { startedAt: 'desc' }, take: 60 });
  }

  async isReachable(): Promise<boolean> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return true;
    } catch {
      return false;
    }
  }

  async onModuleDestroy() {
    await this.prisma.$disconnect();
  }
}
