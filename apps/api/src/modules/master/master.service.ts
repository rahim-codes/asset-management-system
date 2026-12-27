import {
  masterSchemas,
  type ListQuery,
  type MasterOption,
  type MasterResource,
  type MasterRow,
  type Page,
} from '@ams/shared';
import { Injectable } from '@nestjs/common';
import { AppException } from '../../common/app-exception.js';
import { ZodPipe } from '../../common/zod.js';
import { DatabaseService } from '../../database/database.service.js';
import { AuditService, type Actor } from '../audit/audit.service.js';
import { MASTER_REGISTRY, masterDelegate } from './master.registry.js';

/** One service for all Setup lists. What differs between them is in MASTER_REGISTRY. */
@Injectable()
export class MasterService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
  ) {}

  list(companyId: string, resource: MasterResource, query: ListQuery): Promise<Page<MasterRow>> {
    const { search, include } = MASTER_REGISTRY[resource];
    const where = {
      companyId,
      ...(query.search && {
        OR: search.map((column) => ({
          [column]: { contains: query.search, mode: 'insensitive' },
        })),
      }),
    };
    return this.db.forCompany(companyId, async (tx) => {
      const table = masterDelegate(tx, resource);
      const items = await table.findMany({
        where,
        include,
        orderBy: [{ isActive: 'desc' }, { name: 'asc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      });
      return { items, total: await table.count({ where }) };
    });
  }

  options(companyId: string, resource: MasterResource): Promise<MasterOption[]> {
    const columns = ['id', 'name', ...MASTER_REGISTRY[resource].option];
    return this.db.forCompany(companyId, async (tx) => {
      const rows = await masterDelegate(tx, resource).findMany({
        where: { companyId, isActive: true },
        select: Object.fromEntries(columns.map((column) => [column, true])),
        orderBy: { name: 'asc' },
      });
      return rows as unknown as MasterOption[];
    });
  }

  create(actor: Actor, resource: MasterResource, body: unknown): Promise<MasterRow> {
    const input = this.validate(resource, body);
    const { companyId } = actor;
    return this.db.forCompany(companyId, async (tx) => {
      const extra = await MASTER_REGISTRY[resource].onCreate?.(tx, companyId);
      const after = await masterDelegate(tx, resource).create({
        data: { ...input, ...extra, companyId },
      });
      await this.audit.recordChange(tx, actor, {
        action: 'CREATE',
        entity: resource,
        entityId: after.id,
        after,
      });
      return after;
    });
  }

  update(actor: Actor, resource: MasterResource, id: string, body: unknown): Promise<MasterRow> {
    const input = this.validate(resource, body);
    const where = { companyId_id: { companyId: actor.companyId, id } };
    return this.db.forCompany(actor.companyId, async (tx) => {
      const table = masterDelegate(tx, resource);
      const before = await table.findUnique({ where });
      if (!before) throw new AppException('NOT_FOUND');
      // Rule 1 in the SRS depends on "Other", so it always stays available.
      if ((before.isOther || before.isService) && !input.isActive)
        throw new AppException('FORBIDDEN');
      if (before.isActive && !input.isActive) {
        await MASTER_REGISTRY[resource].onSwitchOff?.(tx, actor.companyId, id);
      }
      const after = await table.update({ where, data: input });
      await this.audit.recordChange(tx, actor, {
        action: 'UPDATE',
        entity: resource,
        entityId: id,
        before,
        after,
      });
      return after;
    });
  }

  private validate(resource: MasterResource, body: unknown) {
    return new ZodPipe(masterSchemas[resource]).transform(body) as { isActive: boolean };
  }
}
