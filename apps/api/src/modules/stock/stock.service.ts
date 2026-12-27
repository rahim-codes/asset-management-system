import {
  STOCK_LEVELS,
  stockLevelOf,
  type StockLevel,
  type StockList,
  type StockMoveInput,
  type StockMoveRow,
  type StockOption,
  type StockQuery,
  type StockRow,
} from '@ams/shared';
import { Injectable } from '@nestjs/common';
import { AppException } from '../../common/app-exception.js';
import { dayInDhaka, startOfDay } from '../../common/day.js';
import { DatabaseService, type Tx } from '../../database/database.service.js';
import { Prisma, type Part } from '../../generated/prisma/client.js';
import type { Actor } from '../audit/audit.service.js';

const DAYS_30 = 30 * 86_400_000;
const MAX_MOVES = 100;
const ZERO = new Prisma.Decimal(0);

type PartWithStock = Part & { stock: { quantity: Prisma.Decimal } | null };
type Move = Omit<Prisma.StockMoveUncheckedCreateInput, 'companyId' | 'quantity'> & {
  quantity: Prisma.Decimal;
};

const quantityOf = (part: PartWithStock) => part.stock?.quantity ?? ZERO;
const levelOf = (part: PartWithStock) =>
  stockLevelOf(quantityOf(part).toNumber(), part.minimumStock);
/** FR-20. A part without a minimum is bought when it is needed, so it never warns. */
const isRunningLow = (part: PartWithStock) => quantityOf(part).lessThan(part.minimumStock);
/** 0 is empty, 1 is exactly the minimum. */
const fullness = (part: PartWithStock) => quantityOf(part).toNumber() / part.minimumStock;

/** FR-19: what is in the store, and every part that came in or went out. */
@Injectable()
export class StockService {
  constructor(private readonly db: DatabaseService) {}

  list(companyId: string, query: StockQuery): Promise<StockList> {
    return this.db.forCompany(companyId, async (tx) => {
      // The counts and the value need every part, and a store has hundreds, not millions.
      const all = await tx.part.findMany({
        where: { companyId, OR: [{ isActive: true }, { stock: { quantity: { gt: 0 } } }] },
        include: { stock: { select: { quantity: true } } },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
      });
      const search = query.search.toLowerCase();
      const found = all.filter(({ name, nameBn, partNo }) =>
        [name, nameBn, partNo].some((text) => text?.toLowerCase().includes(search)),
      );
      const chosen = query.level ? found.filter((part) => levelOf(part) === query.level) : found;
      const page = chosen.slice((query.page - 1) * query.pageSize, query.page * query.pageSize);
      const low = all
        .filter((part) => part.isActive && isRunningLow(part))
        .sort((a, b) => fullness(a) - fullness(b));

      const used = await this.usedSince(
        tx,
        companyId,
        [...page, ...low].map(({ id }) => id),
      );
      const toRow = (part: PartWithStock): StockRow => ({
        id: part.id,
        partNo: part.partNo,
        name: part.name,
        nameBn: part.nameBn,
        unit: part.unit,
        quantity: quantityOf(part).toString(),
        minimumStock: part.minimumStock,
        lastPrice: part.lastPrice?.toString() ?? null,
        usedLast30Days: (used.get(part.id) ?? ZERO).toString(),
        isActive: part.isActive,
        level: levelOf(part),
      });
      return {
        items: page.map(toRow),
        total: chosen.length,
        counts: Object.fromEntries(
          STOCK_LEVELS.map((level) => [
            level,
            found.filter((part) => levelOf(part) === level).length,
          ]),
        ) as Record<StockLevel, number>,
        value: all
          .reduce((sum, part) => sum.plus(quantityOf(part).times(part.lastPrice ?? 0)), ZERO)
          .toDecimalPlaces(2)
          .toString(),
        runningLow: low.map(toRow),
      };
    });
  }

  /** The newest moves of one part, or of today. */
  moves(companyId: string, partId?: string): Promise<StockMoveRow[]> {
    return this.db.forCompany(companyId, async (tx) => {
      const rows = await tx.stockMove.findMany({
        where: partId
          ? { companyId, partId }
          : { companyId, createdAt: { gte: startOfDay(dayInDhaka()) } },
        include: {
          part: { select: { name: true, nameBn: true, unit: true } },
          supplier: { select: { name: true } },
          user: { select: { name: true } },
          serviceReport: { select: { ticket: { select: { ticketNo: true } } } },
        },
        orderBy: { id: 'desc' },
        take: MAX_MOVES,
      });
      return rows.map(
        ({ id, type, part, quantity, serviceReport, supplier, note, user, createdAt }) => ({
          id,
          type,
          part,
          quantity: quantity.toString(),
          ticketNo: serviceReport?.ticket.ticketNo ?? null,
          supplier: supplier?.name ?? null,
          note,
          user: user?.name ?? null,
          createdAt: createdAt.toISOString(),
        }),
      );
    });
  }

  options(companyId: string): Promise<StockOption[]> {
    return this.db.forCompany(companyId, async (tx) => {
      const parts = await tx.part.findMany({
        where: { companyId, isActive: true },
        include: { stock: { select: { quantity: true } } },
        orderBy: { name: 'asc' },
      });
      return parts.map((part) => ({
        id: part.id,
        name: part.name,
        nameBn: part.nameBn,
        unit: part.unit,
        quantity: quantityOf(part).toString(),
        lastPrice: part.lastPrice?.toString() ?? null,
      }));
    });
  }

  /** Stock in and stock out by hand. Parts of a service report move in syncReport(). */
  record({ companyId, user }: Actor, input: StockMoveInput): Promise<void> {
    const { type, partId, unitPrice, supplierId, note } = input;
    return this.db.forCompany(companyId, async (tx) => {
      const part = await tx.part.findUnique({ where: { companyId_id: { companyId, id: partId } } });
      if (!part) throw new AppException('VALIDATION_FAILED', { partId: 'unknown' });
      const isIn = type === 'IN';
      const quantity = new Prisma.Decimal(input.quantity);
      const isMoved = await this.move(tx, companyId, {
        type,
        partId,
        quantity: isIn ? quantity : quantity.negated(),
        unitPrice: isIn ? unitPrice : part.lastPrice,
        supplierId: isIn ? supplierId : null,
        note,
        userId: user.id,
      });
      if (!isMoved) throw new AppException('NOT_ENOUGH_STOCK', { quantity: 'not enough' });
      if (isIn && unitPrice !== null) {
        await tx.part.update({
          where: { companyId_id: { companyId, id: partId } },
          data: { lastPrice: unitPrice },
        });
      }
    });
  }

  /**
   * Makes the store agree with the parts of a service report: takes what is new and gives back
   * what was removed. With `mayTake` false (the cost still needs an approval) it only gives back.
   */
  async syncReport(
    tx: Tx,
    { companyId, user }: Actor,
    serviceReportId: string,
    mayTake: boolean,
  ): Promise<void> {
    const rows = await tx.servicePart.findMany({
      where: { companyId, serviceReportId, partId: { not: null } },
      orderBy: { id: 'asc' },
    });
    const wanted = new Map<string, Prisma.Decimal>();
    for (const { partId, quantity } of rows) {
      wanted.set(partId!, (wanted.get(partId!) ?? ZERO).plus(quantity));
    }
    const moved = await tx.stockMove.groupBy({
      by: ['partId'],
      where: { companyId, serviceReportId },
      _sum: { quantity: true },
    });
    const taken = new Map(moved.map((row) => [row.partId, (row._sum.quantity ?? ZERO).negated()]));

    // Always in the same order, so two reports can not wait for each other for ever.
    for (const partId of [...new Set([...wanted.keys(), ...taken.keys()])].sort()) {
      const has = taken.get(partId) ?? ZERO;
      const target = wanted.get(partId) ?? ZERO;
      const change = (mayTake ? target : Prisma.Decimal.min(target, has)).minus(has);
      if (change.isZero()) continue;
      const isMoved = await this.move(tx, companyId, {
        type: 'SERVICE',
        partId,
        quantity: change.negated(),
        unitPrice: rows.find((row) => row.partId === partId)?.unitPrice,
        serviceReportId,
        userId: user.id,
      });
      if (!isMoved) throw new AppException('NOT_ENOUGH_STOCK', { partId });
    }
  }

  async countRunningLow(tx: Tx, companyId: string): Promise<number> {
    const [row] = await tx.$queryRaw<{ count: number }[]>`
      SELECT count(*)::int AS count
      FROM parts p
      LEFT JOIN parts_stock s ON s.company_id = p.company_id AND s.part_id = p.id
      WHERE p.company_id = ${companyId}::uuid AND p.is_active
        AND coalesce(s.quantity, 0) < p.minimum_stock`;
    return row?.count ?? 0;
  }

  /** False when there is not enough. The check and the change are one statement. */
  private async move(tx: Tx, companyId: string, move: Move): Promise<boolean> {
    const { partId, quantity } = move;
    if (quantity.isNegative()) {
      const { count } = await tx.partStock.updateMany({
        where: { companyId, partId, quantity: { gte: quantity.negated() } },
        data: { quantity: { increment: quantity } },
      });
      if (count === 0) return false;
    } else {
      await tx.partStock.upsert({
        where: { companyId_partId: { companyId, partId } },
        create: { companyId, partId, quantity },
        update: { quantity: { increment: quantity } },
      });
    }
    await tx.stockMove.create({ data: { ...move, companyId } });
    return true;
  }

  private async usedSince(tx: Tx, companyId: string, partIds: string[]) {
    const rows = await tx.stockMove.groupBy({
      by: ['partId'],
      where: {
        companyId,
        partId: { in: partIds },
        type: { in: ['OUT', 'SERVICE'] },
        createdAt: { gte: new Date(Date.now() - DAYS_30) },
      },
      _sum: { quantity: true },
    });
    return new Map(rows.map((row) => [row.partId, (row._sum.quantity ?? ZERO).negated()]));
  }
}
