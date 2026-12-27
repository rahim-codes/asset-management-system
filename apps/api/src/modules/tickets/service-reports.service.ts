import type {
  Page,
  ServiceReportInput,
  ServiceReportRow,
  ServiceReportsQuery,
  SessionUser,
} from '@ams/shared';
import { Injectable } from '@nestjs/common';
import { AppException } from '../../common/app-exception.js';
import { endOfDay, startOfDay } from '../../common/day.js';
import { DatabaseService, type Tx } from '../../database/database.service.js';
import { Prisma } from '../../generated/prisma/client.js';
import { AuditService, type Actor } from '../audit/audit.service.js';
import { StockService } from '../stock/stock.service.js';
import { needsApproval } from './ticket-rules.js';
import { lineTotal, REPORT_ROW_INCLUDE, toReportRow } from './ticket-mapper.js';
import { ticketScope } from './ticket-scope.js';
import { TicketWorkflowService } from './ticket-workflow.service.js';

const REPORT_WITH_PARTS = {
  parts: { include: { part: { select: { name: true } } }, orderBy: { id: 'asc' } },
} satisfies Prisma.ServiceReportInclude;
type ReportWithParts = Prisma.ServiceReportGetPayload<{ include: typeof REPORT_WITH_PARTS }>;

/** Readable in the audit log, without ids. */
const describe = (report: ReportWithParts) => ({
  name: report.reportNo,
  diagnosis: report.diagnosis,
  workDone: report.workDone,
  labourCost: report.labourCost,
  otherCost: report.otherCost,
  otherCostNote: report.otherCostNote,
  totalCost: report.totalCost,
  parts: report.parts.map(
    ({ part, description, quantity, unitPrice }) =>
      `${part?.name ?? description} ${quantity} x ${unitPrice}`,
  ),
});

@Injectable()
export class ServiceReportsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
    private readonly workflow: TicketWorkflowService,
    private readonly stock: StockService,
  ) {}

  list(user: SessionUser, query: ServiceReportsQuery): Promise<Page<ServiceReportRow>> {
    const contains = { contains: query.search, mode: 'insensitive' } as const;
    return this.db.forCompany(user.company.id, async (tx) => {
      const where: Prisma.ServiceReportWhereInput = {
        companyId: user.company.id,
        technicianId: query.technicianId,
        ticket: { AND: [await ticketScope(tx, user), { departmentId: query.departmentId }] },
        startedAt: {
          gte: query.from && startOfDay(query.from),
          lte: query.to && endOfDay(query.to),
        },
        ...(query.search && {
          OR: [
            { reportNo: contains },
            { ticket: { ticketNo: contains } },
            { ticket: { asset: { name: contains } } },
            { ticket: { asset: { assetCode: contains } } },
          ],
        }),
      };
      const items = await tx.serviceReport.findMany({
        where,
        include: REPORT_ROW_INCLUDE,
        orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      });
      return { items: items.map(toReportRow), total: await tx.serviceReport.count({ where }) };
    });
  }

  /** FR-17. Can be saved many times while the work goes on. */
  save(actor: Actor, ticketId: string, { parts, ...input }: ServiceReportInput): Promise<void> {
    const { companyId } = actor;
    return this.db.forCompany(companyId, async (tx) => {
      const { ticket, settings } = await this.workflow.claim(tx, actor, ticketId, 'EDIT_REPORT');
      const where = { companyId_id: { companyId, id: ticket.report!.id } };
      const before = await tx.serviceReport.findUniqueOrThrow({
        where,
        include: REPORT_WITH_PARTS,
      });
      await this.assertParts(tx, companyId, parts, before);

      const totalCost = parts.reduce(
        (sum, { quantity, unitPrice }) =>
          sum.plus(lineTotal(new Prisma.Decimal(quantity), new Prisma.Decimal(unitPrice))),
        new Prisma.Decimal(input.labourCost).plus(input.otherCost).plus(before.vendorCost),
      );
      if (totalCost.greaterThanOrEqualTo(1e12)) {
        throw new AppException('VALIDATION_FAILED', { labourCost: 'the total is too large' });
      }

      await tx.servicePart.deleteMany({ where: { companyId, serviceReportId: before.id } });
      // One by one: their ids are in time order and keep the order of the form.
      for (const part of parts) {
        await tx.servicePart.create({
          data: {
            ...part,
            // The list has the name already.
            description: part.partId ? null : part.description,
            companyId,
            serviceReportId: before.id,
          },
        });
      }
      const after = await tx.serviceReport.update({
        where,
        data: { ...input, totalCost },
        include: REPORT_WITH_PARTS,
      });
      // SRS section 6, rule 4: no part leaves the store before the cost is approved.
      const mayTake = !needsApproval({ ...ticket, report: after }, settings);
      await this.stock.syncReport(tx, actor, before.id, mayTake);
      await this.audit.recordChange(tx, actor, {
        action: 'UPDATE',
        entity: 'service-report',
        entityId: before.id,
        before: describe(before),
        after: describe(after),
      });
    });
  }

  /** A part that was switched off later may stay in a report that has it already. */
  private async assertParts(
    tx: Tx,
    companyId: string,
    parts: ServiceReportInput['parts'],
    before: ReportWithParts,
  ): Promise<void> {
    const ids = [...new Set(parts.flatMap(({ partId }) => partId ?? []))];
    const known = await tx.part.findMany({
      where: {
        companyId,
        id: { in: ids },
        OR: [{ isActive: true }, { id: { in: before.parts.flatMap((row) => row.partId ?? []) } }],
      },
      select: { id: true },
    });
    if (known.length !== ids.length) {
      const index = parts.findIndex(
        ({ partId }) => partId && !known.some((part) => part.id === partId),
      );
      throw new AppException('VALIDATION_FAILED', { [`parts.${index}.partId`]: 'unknown' });
    }
  }
}
