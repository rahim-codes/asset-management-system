import type { SessionUser } from '@ams/shared';
import { Injectable } from '@nestjs/common';
import type { Tx } from '../../database/database.service.js';
import type { Prisma } from '../../generated/prisma/client.js';

export interface AuditEntry {
  companyId: string;
  userId: string | null;
  action: string;
  entity: string;
  entityId?: string;
  before?: Prisma.InputJsonValue;
  after?: Prisma.InputJsonValue;
  ipAddress?: string;
}

/** Who is doing it. Get it in a controller with @CurrentActor(). */
export interface Actor {
  user: SessionUser;
  companyId: string;
  ipAddress?: string;
}

export interface Change {
  action: 'CREATE' | 'UPDATE' | 'DELETE' | (string & {});
  entity: string;
  entityId?: string;
  before?: unknown;
  after?: unknown;
}

// Dates and decimals become plain JSON values.
const toJson = (value: unknown): Prisma.InputJsonValue | undefined =>
  value === undefined ? undefined : JSON.parse(JSON.stringify(value));

@Injectable()
export class AuditService {
  /** Uses the caller's transaction, so a change and its log entry are saved together or not at all. */
  async record(tx: Tx, entry: AuditEntry): Promise<void> {
    await tx.auditLog.create({ data: entry });
  }

  /** One entry for each record of a big change, such as an import. */
  async recordMany(
    tx: Tx,
    shared: Pick<AuditEntry, 'companyId' | 'userId' | 'ipAddress' | 'action' | 'entity'>,
    records: { entityId: string; after: unknown }[],
  ): Promise<void> {
    await tx.auditLog.createMany({
      data: records.map(({ entityId, after }) => ({ ...shared, entityId, after: toJson(after) })),
    });
  }

  /** Never pass a row with a password hash or a 2-step secret. */
  recordChange(tx: Tx, actor: Actor, { before, after, ...change }: Change): Promise<void> {
    return this.record(tx, {
      ...change,
      companyId: actor.companyId,
      userId: actor.user.id,
      ipAddress: actor.ipAddress,
      before: toJson(before),
      after: toJson(after),
    });
  }
}
