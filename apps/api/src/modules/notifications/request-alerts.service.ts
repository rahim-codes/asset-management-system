import type { PermissionKey } from '@ams/shared';
import { Injectable } from '@nestjs/common';
import type { Tx } from '../../database/database.service.js';
import type { Actor } from '../audit/audit.service.js';
import type { RequestFacts } from './alert-texts.js';
import { NotificationsService } from './notifications.service.js';

type Request = Omit<RequestFacts, 'by'>;

const PAGES: Record<RequestFacts['kind'], (no: string) => string> = {
  requisition: (no) => `/requisition/${no}`,
  transfer: (no) => `/transfer/${no}`,
  scrap: () => '/scrap',
};

/** The two alerts of everything that needs a yes: the question, and the answer. */
@Injectable()
export class RequestAlertsService {
  constructor(private readonly notifications: NotificationsService) {}

  /** Asks everybody who may decide for one of these departments, but not the person who asks. */
  async ask(tx: Tx, { companyId, user }: Actor, request: Request, departmentIds: string[]) {
    const deciders = await this.whoElse(tx, companyId, `${request.kind}.approve`, departmentIds, [
      user.id,
    ]);
    await this.tell(tx, companyId, deciders, 'REQUEST_ASKED', { ...request, by: user.name });
  }

  async answer(
    tx: Tx,
    { companyId, user }: Actor,
    request: Request,
    { requestedById, isApproved }: { requestedById: string; isApproved: boolean },
  ) {
    const event = isApproved ? 'REQUEST_APPROVED' : 'REQUEST_REJECTED';
    await this.tell(tx, companyId, [requestedById], event, { ...request, by: user.name });
  }

  /** It can be handed out now. Who asked for it has heard that already. */
  async toStore(
    tx: Tx,
    { companyId, user }: Actor,
    request: Request,
    { requestedById, departmentIds }: { requestedById: string; departmentIds: string[] },
  ) {
    const store = await this.whoElse(tx, companyId, `${request.kind}.edit`, departmentIds, [
      user.id,
      requestedById,
    ]);
    await this.tell(tx, companyId, store, 'REQUEST_TO_ISSUE', { ...request, by: user.name });
  }

  private async whoElse(
    tx: Tx,
    companyId: string,
    permission: PermissionKey,
    departmentIds: string[],
    except: string[],
  ): Promise<string[]> {
    const found = await this.notifications.whoMay(tx, companyId, permission, departmentIds);
    return found.filter((id) => !except.includes(id));
  }

  private tell(
    tx: Tx,
    companyId: string,
    userIds: string[],
    event: 'REQUEST_ASKED' | 'REQUEST_APPROVED' | 'REQUEST_REJECTED' | 'REQUEST_TO_ISSUE',
    facts: RequestFacts,
  ) {
    const path = PAGES[facts.kind](facts.no);
    return this.notifications.tell(tx, companyId, userIds, event, facts, { path });
  }
}
