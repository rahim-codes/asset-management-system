import { adviseReplacement, type AssetRepairs, type SessionUser } from '@ams/shared';
import { Injectable } from '@nestjs/common';
import { DOWNTIME_SELECT, downtimeMinutes, toHours } from '../../common/downtime.js';
import { DatabaseService } from '../../database/database.service.js';
import { Prisma } from '../../generated/prisma/client.js';
import { AssetsService } from '../assets/assets.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { ticketScope } from './ticket-scope.js';

const toProblem = ({ id, name, nameBn }: { id: string; name: string; nameBn: string | null }) => ({
  id,
  name,
  nameBn,
});

/** What happened to one asset, what it cost, and whether a new one would be cheaper. */
@Injectable()
export class AssetRepairsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly assets: AssetsService,
    private readonly settings: SettingsService,
  ) {}

  find(user: SessionUser, assetId: string): Promise<AssetRepairs> {
    const companyId = user.company.id;
    return this.db.forCompany(companyId, async (tx) => {
      const { purchasePrice } = await this.assets.findVisible(tx, user, assetId);
      // Only tickets this user can open.
      const openTickets = await tx.ticket.findMany({
        where: { AND: [await ticketScope(tx, user), { assetId, status: { not: 'CLOSED' } }] },
        select: { ticketNo: true },
        orderBy: { createdAt: 'desc' },
      });
      const reports = await tx.serviceReport.findMany({
        where: { companyId, finishedAt: { not: null }, ticket: { assetId } },
        include: {
          technician: { select: { name: true } },
          ticket: {
            select: {
              ticketNo: true,
              problemType: { select: { id: true, name: true, nameBn: true, isService: true } },
            },
          },
        },
        orderBy: { finishedAt: 'desc' },
      });

      const yearAgo = new Date();
      yearAgo.setFullYear(yearAgo.getFullYear() - 1);
      const repairCost = reports.reduce(
        (sum, report) => sum.plus(report.totalCost),
        new Prisma.Decimal(0),
      );
      // Planned servicing is no sign of a bad machine.
      const repairsLastYear = reports.filter(
        ({ finishedAt, ticket }) => finishedAt! >= yearAgo && !ticket.problemType.isService,
      ).length;
      const tickets = await tx.ticket.findMany({
        where: { companyId, assetId, OR: [{ closedAt: null }, { closedAt: { gte: yearAgo } }] },
        select: DOWNTIME_SELECT,
      });
      return {
        openTickets: openTickets.map(({ ticketNo }) => ticketNo),
        repairs: reports.map((report) => ({
          id: report.id,
          ticketNo: report.ticket.ticketNo,
          reportNo: report.reportNo,
          finishedAt: report.finishedAt!.toISOString(),
          problem: toProblem(report.ticket.problemType),
          workDone: report.workDone,
          technician: report.technician.name,
          cost: report.totalCost.toString(),
        })),
        repairCost: repairCost.toString(),
        repairsLastYear,
        downtimeHours: toHours(downtimeMinutes(tickets, yearAgo, new Date())),
        advice: adviseReplacement(
          purchasePrice?.toNumber() ?? null,
          repairCost.toNumber(),
          repairsLastYear,
          await this.settings.getInTx(tx, companyId),
        ),
      };
    });
  }
}
