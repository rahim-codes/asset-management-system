import {
  nextTurn,
  type ScheduleInput,
  type ScheduleList,
  type ScheduleQuery,
  type ScheduleRow,
  type SessionUser,
} from '@ams/shared';
import { Injectable } from '@nestjs/common';
import { AppException } from '../../common/app-exception.js';
import { dayInDhaka, toDay } from '../../common/day.js';
import { DatabaseService, type Tx } from '../../database/database.service.js';
import type { MaintenanceSchedule, Prisma } from '../../generated/prisma/client.js';
import { assetScope } from '../assets/asset-scope.js';
import { AssetsService } from '../assets/assets.service.js';
import { AuditService, type Actor } from '../audit/audit.service.js';
import { TicketsService } from '../tickets/tickets.service.js';

const SCHEDULE_INCLUDE = {
  asset: {
    select: { id: true, assetCode: true, name: true, department: { select: { name: true } } },
  },
  technician: { select: { id: true, name: true } },
  tickets: {
    select: { ticketNo: true, createdAt: true, status: true },
    orderBy: { createdAt: 'desc' },
    take: 1,
  },
} satisfies Prisma.MaintenanceScheduleInclude;
type ScheduleSource = Prisma.MaintenanceScheduleGetPayload<{ include: typeof SCHEDULE_INCLUDE }>;

const toRow = ({ asset, tickets: [last], ...row }: ScheduleSource): ScheduleRow => ({
  id: row.id,
  asset: { id: asset.id, assetCode: asset.assetCode, name: asset.name },
  department: asset.department.name,
  title: row.title,
  instructions: row.instructions,
  every: row.every,
  unit: row.unit,
  nextOn: toDay(row.nextOn),
  technician: row.technician,
  isActive: row.isActive,
  lastTicket: last
    ? {
        ticketNo: last.ticketNo,
        createdAt: last.createdAt.toISOString(),
        isDone: last.status === 'RESOLVED' || last.status === 'CLOSED',
      }
    : null,
});

/** FR-27: servicing that comes back, and the tickets for it. */
@Injectable()
export class SchedulesService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
    private readonly assets: AssetsService,
    private readonly tickets: TicketsService,
  ) {}

  list(user: SessionUser, query: ScheduleQuery): Promise<ScheduleList> {
    const contains = { contains: query.search, mode: 'insensitive' } as const;
    return this.db.forCompany(user.company.id, async (tx) => {
      const where: Prisma.MaintenanceScheduleWhereInput = {
        companyId: user.company.id,
        isActive: query.isActive,
        asset: await assetScope(tx, user),
        ...(query.search && {
          OR: [
            { title: contains },
            { asset: { name: contains } },
            { asset: { assetCode: contains } },
          ],
        }),
      };
      const items = await tx.maintenanceSchedule.findMany({
        where,
        include: SCHEDULE_INCLUDE,
        orderBy: [{ isActive: 'desc' }, { nextOn: 'asc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      });
      return {
        items: items.map(toRow),
        total: await tx.maintenanceSchedule.count({ where }),
      };
    });
  }

  create(actor: Actor, input: ScheduleInput): Promise<{ id: string }> {
    const { companyId, user } = actor;
    return this.db.forCompany(companyId, async (tx) => {
      const asset = await this.check(tx, actor, input);
      const nextOn = new Date(input.nextOn);
      const schedule = await tx.maintenanceSchedule.create({
        data: { ...input, companyId, nextOn, startOn: nextOn, createdById: user.id },
      });
      await this.audit.recordChange(tx, actor, {
        action: 'CREATE',
        entity: 'maintenance-schedule',
        entityId: schedule.id,
        after: { ...this.toAudit(schedule), assetCode: asset.assetCode },
      });
      return { id: schedule.id };
    });
  }

  update(actor: Actor, id: string, input: ScheduleInput): Promise<void> {
    const { companyId, user } = actor;
    return this.db.forCompany(companyId, async (tx) => {
      const before = await tx.maintenanceSchedule.findFirst({
        where: { companyId, id, asset: await assetScope(tx, user) },
      });
      if (!before) throw new AppException('NOT_FOUND');
      if (input.assetId !== before.assetId) {
        // The history of one machine must not go on with another.
        throw new AppException('VALIDATION_FAILED', { assetId: 'can not change' });
      }
      const asset = await this.check(tx, actor, input, toDay(before.nextOn));
      const nextOn = new Date(input.nextOn);
      const isMoved = +nextOn !== +before.nextOn;
      const after = await tx.maintenanceSchedule.update({
        where: { companyId_id: { companyId, id } },
        data: { ...input, nextOn, startOn: isMoved ? nextOn : before.startOn },
      });
      const code = { assetCode: asset.assetCode };
      await this.audit.recordChange(tx, actor, {
        action: 'UPDATE',
        entity: 'maintenance-schedule',
        entityId: id,
        before: { ...this.toAudit(before), ...code },
        after: { ...this.toAudit(after), ...code },
      });
    });
  }

  /** Opens the tickets of today, and of days the server was off. Returns their numbers. */
  async openDueTickets(companyId: string): Promise<string[]> {
    const today = dayInDhaka();
    const due = await this.db.forCompany(companyId, (tx) =>
      tx.maintenanceSchedule.findMany({
        where: {
          companyId,
          isActive: true,
          nextOn: { lte: new Date(today) },
          asset: { status: { notIn: ['SCRAPPED', 'LOST'] } },
        },
        include: { asset: true },
        orderBy: { nextOn: 'asc' },
      }),
    );
    const opened: string[] = [];
    for (const schedule of due) {
      const ticketNo = await this.db.forCompany(companyId, async (tx) => {
        const nextOn = nextTurn(toDay(schedule.startOn), schedule.every, schedule.unit, today);
        // Another API server may have been faster. Then this changes no row.
        const { count } = await tx.maintenanceSchedule.updateMany({
          where: { companyId, id: schedule.id, nextOn: schedule.nextOn, isActive: true },
          data: { nextOn: new Date(nextOn) },
        });
        if (count === 0) return null;
        // One servicing that is still open is enough.
        const open = await tx.ticket.count({
          where: { companyId, scheduleId: schedule.id, status: { not: 'CLOSED' } },
        });
        return open > 0 ? null : this.tickets.openForSchedule(tx, schedule);
      });
      if (ticketNo) opened.push(ticketNo);
    }
    return opened;
  }

  private async check(tx: Tx, actor: Actor, input: ScheduleInput, savedDay?: string) {
    const asset = await this.assets.findVisible(tx, actor.user, input.assetId);
    if (asset.status === 'SCRAPPED') throw new AppException('ASSET_IS_SCRAPPED');
    if (input.nextOn !== savedDay && input.nextOn < dayInDhaka()) {
      throw new AppException('VALIDATION_FAILED', { nextOn: 'in the past' });
    }
    if (input.technicianId) {
      await this.tickets.findTechnician(tx, actor.companyId, input.technicianId);
    }
    return asset;
  }

  private toAudit({ title, every, unit, nextOn, isActive, instructions }: MaintenanceSchedule) {
    return {
      name: title,
      instructions,
      every: `${every} ${unit.toLowerCase()}`,
      nextOn: toDay(nextOn),
      isActive,
    };
  }
}
