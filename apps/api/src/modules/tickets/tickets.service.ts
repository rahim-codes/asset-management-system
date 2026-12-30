import {
  BOARD_COLUMNS,
  UNFINISHED_TICKET_STATUSES,
  type BoardColumn,
  type BoardQuery,
  type ClosedTicketsQuery,
  type NewTicketInput,
  type Page,
  type SessionUser,
  type TicketAsset,
  type TicketAssetOption,
  type TicketBoard,
  type TicketDetail,
  type TicketPerson,
  type TicketRow,
} from '@ams/shared';
import { Injectable } from '@nestjs/common';
import { AppException } from '../../common/app-exception.js';
import { dayInDhaka } from '../../common/day.js';
import { DatabaseService, type Tx } from '../../database/database.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { assetScope, departmentIdsOf } from '../assets/asset-scope.js';
import type { Actor } from '../audit/audit.service.js';
import { nextCode } from '../master/code-counter.js';
import { SettingsService } from '../settings/settings.service.js';
import {
  TICKET_DETAIL_INCLUDE,
  TICKET_ROW_INCLUDE,
  toTicketDetail,
  toTicketRow,
} from './ticket-mapper.js';
import { addHours, hoursFor } from './ticket-rules.js';
import { TicketAlertsService } from './ticket-alerts.service.js';
import { overdueTickets, ticketScope } from './ticket-scope.js';

/** More cards than this do not fit on a board. The filters find the rest. */
const MAX_BOARD_CARDS = 300;

const toFilter = (user: SessionUser, { departmentId, technicianId, priority, mine }: BoardQuery) =>
  ({
    departmentId,
    assignedToId: technicianId,
    priority,
    raisedById: mine && user.id,
  }) satisfies Prisma.TicketWhereInput;

interface NewTicket {
  id: string;
  ticketNo: string;
}

/** Active users who can be given a repair. The Super Admin can do everything but is no technician. */
const technicianFilter = (companyId: string): Prisma.UserWhereInput => {
  const permissionId = 'service_reports.edit';
  return {
    companyId,
    isActive: true,
    role: { OR: [{ key: null }, { key: { not: 'SUPER_ADMIN' } }] },
    OR: [
      { role: { permissions: { some: { permissionId } } } },
      { permissions: { some: { permissionId, allowed: true } } },
    ],
    permissions: { none: { permissionId, allowed: false } },
  };
};

export type DueSchedule = Prisma.MaintenanceScheduleGetPayload<{ include: { asset: true } }>;

/** Reading tickets and raising a new one. Everything after that is in TicketWorkflowService. */
@Injectable()
export class TicketsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly settings: SettingsService,
    private readonly alerts: TicketAlertsService,
  ) {}

  board(user: SessionUser, query: BoardQuery): Promise<TicketBoard> {
    return this.db.forCompany(user.company.id, async (tx) => {
      const where: Prisma.TicketWhereInput = {
        AND: [await ticketScope(tx, user), toFilter(user, query), { status: { not: 'CLOSED' } }],
      };
      const items = await tx.ticket.findMany({
        where,
        include: TICKET_ROW_INCLUDE,
        orderBy: [{ dueAt: 'asc' }, { id: 'asc' }],
        take: MAX_BOARD_CARDS,
      });
      const byStatus = await tx.ticket.groupBy({ by: ['status'], where, _count: true });
      const overdue = await tx.ticket.count({
        where: { AND: [where, overdueTickets(tx)] },
      });

      const count = (statuses: readonly string[]) =>
        byStatus
          .filter((row) => statuses.includes(row.status))
          .reduce((sum, row) => sum + row._count, 0);
      const counts = Object.fromEntries(
        Object.entries(BOARD_COLUMNS).map(([column, statuses]) => [column, count(statuses)]),
      ) as Record<BoardColumn, number>;
      return {
        items: items.map(toTicketRow),
        counts,
        unfinished: count(UNFINISHED_TICKET_STATUSES),
        overdue,
      };
    });
  }

  closed(user: SessionUser, query: ClosedTicketsQuery): Promise<Page<TicketRow>> {
    const contains = { contains: query.search, mode: 'insensitive' } as const;
    return this.db.forCompany(user.company.id, async (tx) => {
      const where: Prisma.TicketWhereInput = {
        AND: [
          await ticketScope(tx, user),
          toFilter(user, query),
          { status: 'CLOSED' },
          query.search
            ? {
                OR: [
                  { ticketNo: contains },
                  { asset: { name: contains } },
                  { asset: { assetCode: contains } },
                  { problemType: { name: contains } },
                ],
              }
            : {},
        ],
      };
      const items = await tx.ticket.findMany({
        where,
        include: TICKET_ROW_INCLUDE,
        orderBy: [{ closedAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      });
      return { items: items.map(toTicketRow), total: await tx.ticket.count({ where }) };
    });
  }

  find(user: SessionUser, where: Prisma.TicketWhereInput): Promise<TicketDetail> {
    return this.db.forCompany(user.company.id, async (tx) => {
      const ticket = await tx.ticket.findFirst({
        where: { AND: [await ticketScope(tx, user), where] },
        include: TICKET_DETAIL_INCLUDE,
      });
      if (!ticket) throw new AppException('NOT_FOUND');
      return toTicketDetail(ticket, user, await this.settings.getInTx(tx, user.company.id));
    });
  }

  technicians(companyId: string): Promise<TicketPerson[]> {
    return this.db.forCompany(companyId, async (tx) => {
      const users = await tx.user.findMany({
        where: technicianFilter(companyId),
        select: {
          id: true,
          name: true,
          role: { select: { name: true } },
          employee: { select: { designation: true } },
        },
        orderBy: { name: 'asc' },
      });
      return users.map(({ id, name, role, employee }) => ({
        id,
        name,
        title: employee?.designation ?? role.name,
      }));
    });
  }

  async findTechnician(tx: Tx, companyId: string, id: string) {
    const user = await tx.user.findFirst({ where: { AND: [technicianFilter(companyId), { id }] } });
    if (!user) throw new AppException('VALIDATION_FAILED', { technicianId: 'not a technician' });
    return user;
  }

  /** Machines near the user: their own and those of their departments. */
  searchAssets(user: SessionUser, search: string): Promise<TicketAssetOption[]> {
    const contains = { contains: search, mode: 'insensitive' } as const;
    return this.db.forCompany(user.company.id, async (tx) => {
      const near: Prisma.AssetWhereInput[] = [await assetScope(tx, user)];
      if (user.role.dataScope !== 'ALL') {
        const employee = await tx.employee.findFirst({
          where: { companyId: user.company.id, users: { some: { id: user.id } } },
          select: { departmentId: true },
        });
        const departmentIds = await departmentIdsOf(tx, user);
        if (employee) departmentIds.push(employee.departmentId);
        near.push({ departmentId: { in: departmentIds } });
      }
      return tx.asset.findMany({
        where: {
          companyId: user.company.id,
          status: { not: 'SCRAPPED' },
          AND: [{ OR: near }, { OR: [{ name: contains }, { assetCode: contains }] }],
        },
        select: { id: true, assetCode: true, name: true },
        orderBy: { assetCode: 'asc' },
        take: 20,
      });
    });
  }

  /**
   * After a scan. Anybody who may raise a ticket can do it for a machine they stand in front of,
   * so this looks in the whole company and tells no more than is needed.
   */
  findAsset(user: SessionUser, assetCode: string): Promise<TicketAsset> {
    const companyId = user.company.id;
    return this.db.forCompany(companyId, async (tx) => {
      const asset = await tx.asset.findUnique({
        where: { companyId_assetCode: { companyId, assetCode } },
        include: {
          department: { select: { name: true } },
          location: { select: { name: true } },
          supplier: { select: { name: true, phone: true } },
          tickets: {
            where: { status: { not: 'CLOSED' } },
            include: { problemType: { select: { name: true, nameBn: true } } },
            orderBy: { createdAt: 'desc' },
          },
        },
      });
      if (!asset) throw new AppException('NOT_FOUND');
      const warrantyEnd = asset.warrantyEnd?.toISOString().slice(0, 10);
      return {
        id: asset.id,
        assetCode: asset.assetCode,
        name: asset.name,
        status: asset.status,
        categoryId: asset.categoryId,
        department: asset.department.name,
        location: asset.location?.name ?? null,
        openTickets: asset.tickets.map(({ ticketNo, problemType, createdAt }) => ({
          ticketNo,
          problem: problemType,
          createdAt: createdAt.toISOString(),
        })),
        // The last day still counts. Days are those of Dhaka.
        warranty:
          warrantyEnd && warrantyEnd >= dayInDhaka()
            ? { end: warrantyEnd, supplier: asset.supplier }
            : null,
      };
    });
  }

  /**
   * FR-27: the turn of a maintenance schedule. The system opens it in the name of the person who made
   * the schedule. A technician who left, or lost the permission, gets nothing: the ticket waits.
   */
  async openForSchedule(tx: Tx, schedule: DueSchedule): Promise<string> {
    const { companyId, asset, technicianId } = schedule;
    const technician =
      technicianId &&
      (await tx.user.findFirst({
        where: { AND: [technicianFilter(companyId), { id: technicianId }] },
      }));
    const priority = 'NORMAL';
    const hours = hoursFor(priority, await this.settings.getInTx(tx, companyId));
    const now = new Date();
    const ticketNo = await nextCode(tx, companyId, 'TKT');
    const ticket = await tx.ticket.create({
      data: {
        companyId,
        ticketNo,
        assetId: asset.id,
        departmentId: asset.departmentId,
        problemTypeId: await this.serviceProblemId(tx, companyId),
        priority,
        description: [schedule.title, schedule.instructions].filter(Boolean).join('\n'),
        raisedById: schedule.createdById,
        scheduleId: schedule.id,
        createdAt: now,
        dueAt: addHours(now, hours),
        ...(technician && { assignedToId: technician.id, status: 'ASSIGNED' }),
      },
    });
    const log = { companyId, ticketId: ticket.id };
    await tx.ticketLog.create({
      data: { ...log, event: 'OPENED', note: schedule.title, details: { priority, hours } },
    });
    if (technician) {
      const details = { technician: technician.name, priority, hours };
      await tx.ticketLog.create({ data: { ...log, event: 'ASSIGNED', details } });
    }
    // Work that has a technician already needs nobody else.
    await this.alerts.tell(tx, companyId, ticket.id, {
      event: technician ? 'ASSIGNED' : 'OPENED',
      userId: null,
    });
    return ticketNo;
  }

  private async serviceProblemId(tx: Tx, companyId: string): Promise<string> {
    const found = await tx.problemType.findFirst({ where: { companyId, isService: true } });
    const problem =
      found ??
      (await tx.problemType.create({
        data: { companyId, name: 'Regular servicing', nameBn: 'নিয়মিত সার্ভিসিং', isService: true },
      }));
    return problem.id;
  }

  async create(actor: Actor, input: NewTicketInput): Promise<NewTicket> {
    const sentBefore = await this.findSent(actor, input);
    if (sentBefore) return sentBefore;
    try {
      return await this.open(actor, input);
    } catch (error) {
      // The same ticket came twice at the same moment, and the other one was faster.
      const sentNow = await this.findSent(actor, input);
      if (sentNow) return sentNow;
      throw error;
    }
  }

  /** The answer to the first try got lost, so the phone sends the same ticket again. */
  private async findSent({ companyId, user }: Actor, { clientKey }: NewTicketInput) {
    if (!clientKey) return null;
    return this.db.forCompany(companyId, (tx) =>
      tx.ticket.findFirst({
        where: { companyId, raisedById: user.id, clientKey },
        select: { id: true, ticketNo: true },
      }),
    );
  }

  private open({ companyId, user }: Actor, input: NewTicketInput): Promise<NewTicket> {
    return this.db.forCompany(companyId, async (tx) => {
      const asset = await tx.asset.findUnique({
        where: { companyId_id: { companyId, id: input.assetId } },
      });
      if (!asset) throw new AppException('VALIDATION_FAILED', { assetId: 'unknown' });
      if (asset.status === 'SCRAPPED') throw new AppException('ASSET_IS_SCRAPPED');

      const problem = await tx.problemType.findFirst({
        where: {
          companyId,
          id: input.problemTypeId,
          isActive: true,
          OR: [{ categoryId: null }, { categoryId: asset.categoryId }],
        },
      });
      if (!problem) throw new AppException('VALIDATION_FAILED', { problemTypeId: 'unknown' });
      if (problem.isOther && !input.description) {
        throw new AppException('VALIDATION_FAILED', { description: 'needed for Other' });
      }

      const hours = hoursFor(input.priority, await this.settings.getInTx(tx, companyId));
      const now = new Date();
      const ticket = await tx.ticket.create({
        data: {
          ...input,
          companyId,
          ticketNo: await nextCode(tx, companyId, 'TKT'),
          departmentId: asset.departmentId,
          raisedById: user.id,
          createdAt: now,
          dueAt: addHours(now, hours),
        },
      });
      await tx.ticketLog.create({
        data: {
          companyId,
          ticketId: ticket.id,
          event: 'OPENED',
          userId: user.id,
          details: { priority: input.priority, hours },
        },
      });
      await this.alerts.tell(tx, companyId, ticket.id, { event: 'OPENED', userId: user.id });
      return { id: ticket.id, ticketNo: ticket.ticketNo };
    });
  }
}
