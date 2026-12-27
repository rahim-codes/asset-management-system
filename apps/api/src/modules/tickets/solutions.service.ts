import type { EarlierSolution, SessionUser } from '@ams/shared';
import { Injectable } from '@nestjs/common';
import { AppException } from '../../common/app-exception.js';
import { dayInDhaka } from '../../common/day.js';
import { DatabaseService } from '../../database/database.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { ticketScope } from './ticket-scope.js';

const MAX_SAME_ASSET = 3;
const MAX_OTHERS = 40;
const MAX = 8;

const INCLUDE = {
  technician: { select: { name: true } },
  parts: {
    select: { description: true, part: { select: { name: true, nameBn: true } } },
    orderBy: { id: 'asc' },
  },
  ticket: {
    select: { ticketNo: true, asset: { select: { assetCode: true, name: true, model: true } } },
  },
} satisfies Prisma.ServiceReportInclude;

/**
 * FR-41: how others solved the same problem on the same kind of asset. The whole company can learn
 * from it, so it is not limited to the tickets of the user. It shows no cost.
 */
@Injectable()
export class SolutionsService {
  constructor(private readonly db: DatabaseService) {}

  find(user: SessionUser, ticketId: string): Promise<EarlierSolution[]> {
    const companyId = user.company.id;
    return this.db.forCompany(companyId, async (tx) => {
      const ticket = await tx.ticket.findFirst({
        where: { AND: [await ticketScope(tx, user), { id: ticketId }] },
        select: {
          problemTypeId: true,
          assetId: true,
          asset: { select: { categoryId: true, model: true } },
        },
      });
      if (!ticket) throw new AppException('NOT_FOUND');
      const { problemTypeId, assetId, asset } = ticket;
      const search = (where: Prisma.TicketWhereInput, take: number) =>
        tx.serviceReport.findMany({
          where: {
            companyId,
            finishedAt: { not: null },
            ticket: { AND: [{ problemTypeId, id: { not: ticketId } }, where] },
          },
          include: INCLUDE,
          orderBy: { finishedAt: 'desc' },
          take,
        });
      const same = await search({ assetId }, MAX_SAME_ASSET);
      const others = await search(
        { assetId: { not: assetId }, asset: { categoryId: asset.categoryId } },
        MAX_OTHERS,
      );
      const isSameModel = (row: (typeof others)[number]) =>
        asset.model !== null && row.ticket.asset.model === asset.model;
      return [...same, ...others.filter(isSameModel), ...others.filter((row) => !isSameModel(row))]
        .slice(0, MAX)
        .map((row) => ({
          id: row.id,
          ticketNo: row.ticket.ticketNo,
          finishedOn: dayInDhaka(row.finishedAt!),
          asset: row.ticket.asset,
          isSameAsset: same.includes(row),
          technician: row.technician.name,
          diagnosis: row.diagnosis,
          workDone: row.workDone,
          parts: row.parts.map(
            ({ part, description }) => part ?? { name: description ?? '', nameBn: null },
          ),
        }));
    });
  }
}
