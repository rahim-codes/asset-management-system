import {
  CAME_BACK_DAYS,
  type SessionUser,
  type VendorJob,
  type VendorOverview,
  type VendorSummary,
  type VendorTicketOption,
} from '@ams/shared';
import { Injectable } from '@nestjs/common';
import { dayInDhaka, endOfDay, startOfDay } from '../../common/day.js';
import { DatabaseService, type Tx } from '../../database/database.service.js';
import { Prisma } from '../../generated/prisma/client.js';
import { assetScope } from '../assets/asset-scope.js';
import { ticketScope } from '../tickets/ticket-scope.js';
import { GATE_PASS_INCLUDE, toGatePassRow } from './gate-passes.service.js';

const DAY = 86_400_000;
const JOB_INCLUDE = {
  vendor: { select: { id: true, name: true } },
  gatePass: true,
  ticket: {
    select: {
      ticketNo: true,
      assetId: true,
      problemTypeId: true,
      asset: { select: { assetCode: true, name: true } },
      problemType: { select: { name: true, nameBn: true } },
    },
  },
} satisfies Prisma.VendorRepairInclude;
type JobSource = Prisma.VendorRepairGetPayload<{ include: typeof JOB_INCLUDE }>;
type Job = JobSource & { cameBack: boolean };

const daysOf = ({ gatePass: { outAt, returnedAt } }: JobSource) =>
  Math.max(1, Math.round(((returnedAt ?? new Date()).getTime() - outAt.getTime()) / DAY));

const costOf = (list: Job[]) =>
  list.reduce((sum, { cost }) => sum.plus(cost ?? 0), new Prisma.Decimal(0));

function summarize(jobs: Job[]): VendorSummary[] {
  const byVendor = Map.groupBy(jobs, (job) => job.vendor.id);
  return [...byVendor.values()]
    .map((list) => {
      const returned = list.filter(({ gatePass }) => gatePass.returnedAt);
      const count = returned.length;
      const totalCost = costOf(returned);
      const days = returned.reduce((sum, job) => sum + daysOf(job), 0);
      return {
        ...list[0]!.vendor,
        jobs: list.length,
        returned: count,
        averageDays: count ? Math.round(days / count) : null,
        totalCost: totalCost.toString(),
        costPerJob: count ? totalCost.dividedBy(count).toFixed(0) : null,
        cameBack: returned.filter((job) => job.cameBack).length,
      };
    })
    .sort((a, b) => Number(b.totalCost) - Number(a.totalCost));
}

/** FR-22: what each vendor costs, how long it takes, and whether the repair lasts. */
@Injectable()
export class VendorRepairsService {
  constructor(private readonly db: DatabaseService) {}

  overview(user: SessionUser, year = Number(dayInDhaka().slice(0, 4))): Promise<VendorOverview> {
    return this.db.forCompany(user.company.id, async (tx) => {
      const outside = await tx.gatePass.findMany({
        where: {
          companyId: user.company.id,
          asset: await assetScope(tx, user),
          returnedAt: null,
          vendorRepair: { isNot: null },
        },
        include: GATE_PASS_INCLUDE,
        orderBy: { returnBy: 'asc' },
      });
      const jobs = await this.findJobs(tx, user, {
        gatePass: {
          outAt: { gte: startOfDay(`${year}-01-01`), lte: endOfDay(`${year}-12-31`) },
        },
      });
      return {
        year,
        outside: outside.map(toGatePassRow),
        jobs: jobs.length,
        totalCost: costOf(jobs).toString(),
        vendors: summarize(jobs),
      };
    });
  }

  jobs(user: SessionUser, vendorId: string): Promise<VendorJob[]> {
    return this.db.forCompany(user.company.id, async (tx) => {
      const jobs = await this.findJobs(tx, user, { vendorId }, 20);
      return jobs.map((job) => ({
        id: job.id,
        gatePassNo: job.gatePass.gatePassNo,
        ticketNo: job.ticket.ticketNo,
        asset: job.ticket.asset,
        problem: job.ticket.problemType,
        sentAt: job.gatePass.outAt.toISOString(),
        returnedAt: job.gatePass.returnedAt?.toISOString() ?? null,
        days: daysOf(job),
        cost: job.cost?.toString() ?? null,
        cameBack: job.cameBack,
      }));
    });
  }

  /** For the vendor report, with its own filters. */
  async compare(
    tx: Tx,
    user: SessionUser,
    where: Prisma.VendorRepairWhereInput,
  ): Promise<VendorSummary[]> {
    return summarize(await this.findJobs(tx, user, where));
  }

  /** Only a repair that has begun can go to a vendor. */
  tickets(user: SessionUser): Promise<VendorTicketOption[]> {
    return this.db.forCompany(user.company.id, async (tx) => {
      const rows = await tx.ticket.findMany({
        where: { AND: [await ticketScope(tx, user), { status: 'IN_PROGRESS' }] },
        select: {
          id: true,
          ticketNo: true,
          asset: { select: { assetCode: true, name: true } },
          problemType: { select: { name: true, nameBn: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 200,
      });
      return rows.map(({ problemType, ...ticket }) => ({ ...ticket, problem: problemType }));
    });
  }

  private async findJobs(
    tx: Tx,
    user: SessionUser,
    where: Prisma.VendorRepairWhereInput,
    take?: number,
  ): Promise<Job[]> {
    const companyId = user.company.id;
    const jobs = await tx.vendorRepair.findMany({
      where: { AND: [{ companyId, ticket: { asset: await assetScope(tx, user) } }, where] },
      include: JOB_INCLUDE,
      orderBy: { id: 'desc' },
      take,
    });
    const later = await tx.ticket.findMany({
      where: { companyId, assetId: { in: jobs.map(({ ticket }) => ticket.assetId) } },
      select: { assetId: true, problemTypeId: true, createdAt: true },
    });
    return jobs.map((job) => {
      const returnedAt = job.gatePass.returnedAt?.getTime();
      return {
        ...job,
        cameBack:
          returnedAt !== undefined &&
          later.some(
            ({ assetId, problemTypeId, createdAt }) =>
              assetId === job.ticket.assetId &&
              problemTypeId === job.ticket.problemTypeId &&
              createdAt.getTime() > returnedAt &&
              createdAt.getTime() <= returnedAt + CAME_BACK_DAYS * DAY,
          ),
      };
    });
  }
}
