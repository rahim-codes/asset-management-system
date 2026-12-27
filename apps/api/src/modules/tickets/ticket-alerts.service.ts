import type { TicketEvent } from '@ams/shared';
import { Injectable } from '@nestjs/common';
import type { Tx } from '../../database/database.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';

interface TicketNews {
  event: TicketEvent;
  /** Null when the system did it. */
  userId: string | null;
  note?: string | null;
}

/** Tells the right people what happened to a ticket. Nobody hears about what they did themselves. */
@Injectable()
export class TicketAlertsService {
  constructor(private readonly notifications: NotificationsService) {}

  async tell(tx: Tx, companyId: string, id: string, { event, userId, note }: TicketNews) {
    if (!this.notifications.isReady) return;
    const name = { select: { name: true } } as const;
    const ticket = await tx.ticket.findUniqueOrThrow({
      where: { companyId_id: { companyId, id } },
      include: {
        asset: { select: { assetCode: true, name: true } },
        department: name,
        problemType: { select: { name: true, nameBn: true } },
        raisedBy: name,
        report: { select: { technicianId: true } },
        approvals: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
    const actor = userId ? await tx.user.findFirst({ where: { companyId, id: userId } }) : null;
    const facts = {
      ticketNo: ticket.ticketNo,
      asset: `${ticket.asset.name} (${ticket.asset.assetCode})`,
      department: ticket.department.name,
      problem: ticket.problemType,
      isUrgent: ticket.priority === 'URGENT',
      dueAt: ticket.dueAt,
      by: actor?.name ?? ticket.raisedBy.name,
      note,
    };
    const others = (ids: (string | null | undefined)[]) => ids.filter((item) => item !== userId);
    const extra = { path: `/tickets/${ticket.ticketNo}` };
    const technician = ticket.assignedToId ?? ticket.report?.technicianId;
    const whoMay = (permission: 'tickets.edit' | 'service_reports.approve') =>
      this.notifications.whoMay(tx, companyId, permission, [ticket.departmentId]);

    switch (event) {
      case 'OPENED':
        await this.notifications.tell(
          tx,
          companyId,
          others(await whoMay('tickets.edit')),
          'TICKET_OPENED',
          { ...facts, note: ticket.description },
          extra,
        );
        break;
      case 'ASSIGNED':
        await this.notifications.tell(
          tx,
          companyId,
          others([ticket.assignedToId]),
          'TICKET_ASSIGNED',
          { ...facts, note: ticket.description },
          extra,
        );
        break;
      case 'APPROVAL_ASKED':
        await this.notifications.tell(
          tx,
          companyId,
          others(await whoMay('service_reports.approve')),
          'APPROVAL_ASKED',
          { ...facts, amount: ticket.approvals[0]!.amount.toString() },
          extra,
        );
        break;
      case 'APPROVED':
      case 'REJECTED':
      case 'REOPENED':
        await this.notifications.tell(tx, companyId, others([technician]), event, facts, extra);
        break;
      case 'RESOLVED':
        await this.notifications.tell(
          tx,
          companyId,
          others([ticket.raisedById]),
          event,
          facts,
          extra,
        );
        break;
      default:
    }
  }
}
