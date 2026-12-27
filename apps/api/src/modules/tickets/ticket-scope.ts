import { UNFINISHED_TICKET_STATUSES, type SessionUser } from '@ams/shared';
import type { Tx } from '../../database/database.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { departmentIdsOf } from '../assets/asset-scope.js';

/** Work that is not done and over the time limit, also while the clock stands still. */
export const overdueTickets = (tx: Tx): Prisma.TicketWhereInput => ({
  status: { in: [...UNFINISHED_TICKET_STATUSES] },
  OR: [{ pausedAt: null, dueAt: { lt: new Date() } }, { pausedAt: { gt: tx.ticket.fields.dueAt } }],
});

/** Which tickets a user may see. Every ticket query must include it. */
export async function ticketScope(tx: Tx, user: SessionUser): Promise<Prisma.TicketWhereInput> {
  const companyId = user.company.id;
  if (user.role.dataScope === 'ALL') return { companyId };
  const own: Prisma.TicketWhereInput[] = [{ raisedById: user.id }, { assignedToId: user.id }];
  if (user.role.dataScope === 'DEPARTMENT') {
    own.push({ departmentId: { in: await departmentIdsOf(tx, user) } });
  }
  return { companyId, OR: own };
}
