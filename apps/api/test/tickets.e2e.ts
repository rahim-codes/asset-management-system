import { randomUUID } from 'node:crypto';
import type {
  AssetDetail,
  AssetList,
  AssetRepairs,
  AuditRow,
  Page,
  ServiceReportRow,
  TicketAsset,
  TicketAssetOption,
  TicketBoard,
  TicketDetail,
  TicketPerson,
  TicketRow,
} from '@ams/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Tx } from '../src/database/database.service.js';
import { TicketWorkflowService } from '../src/modules/tickets/ticket-workflow.service.js';
import { startApp, type TestApp } from './helpers.js';

type Agent = ReturnType<TestApp['agent']>;
type Company = Awaited<ReturnType<TestApp['createCompany']>>;

const HOUR = 3_600_000;
const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(40),
]);

let test: TestApp;
let company: Company;
let admin: Agent;
let manager: Agent;
let head: Agent;
let technician: Agent;
let user: Agent;
let store: Agent;
let stranger: Agent;
let ids: Record<
  'pump' | 'branch' | 'it' | 'dye' | 'leaking' | 'other' | 'slow' | 'part' | 'supplier',
  string
>;

const inCompany = <T>(work: (tx: Tx) => Promise<T>) => test.db.forCompany(company.id, work);

const newAsset = async (values: object = {}) =>
  (
    await manager
      .post('/api/assets')
      .send({
        name: 'Dye pump',
        categoryId: ids.pump,
        branchId: ids.branch,
        departmentId: ids.dye,
        status: 'ACTIVE',
        ...values,
      })
      .expect(201)
  ).body as { id: string; assetCode: string };

const raise = async (agent: Agent, assetId: string, values: object = {}) =>
  (
    await agent
      .post('/api/tickets')
      .send({ assetId, problemTypeId: ids.leaking, ...values })
      .expect(201)
  ).body as { id: string; ticketNo: string };

const read = async (agent: Agent, ticketNo: string) =>
  (await agent.get(`/api/tickets/${ticketNo}`).expect(200)).body as TicketDetail;
const assetStatus = async (code: string) =>
  ((await manager.get(`/api/assets/${code}`).expect(200)).body as AssetDetail).status;

const act = (agent: Agent, id: string, action: string, body: object = {}) =>
  agent.post(`/api/tickets/${id}/${action}`).send(body);
const assign = (id: string, priority = 'NORMAL') =>
  act(manager, id, 'assign', { technicianId: company.userIds.TECHNICIAN, priority }).expect(204);

const report = (values: object = {}) => ({
  diagnosis: 'The seal is worn.',
  workDone: 'Changed the seal.',
  labourCost: 300,
  otherCost: '0',
  parts: [{ partId: ids.part, quantity: 2, unitPrice: 150.5 }],
  ...values,
});
const saveReport = (agent: Agent, id: string, values: object = {}) =>
  agent.put(`/api/tickets/${id}/report`).send(report(values));

/** A ticket the technician works on. */
const startedTicket = async (assetValues: object = {}) => {
  const asset = await newAsset(assetValues);
  const ticket = await raise(user, asset.id);
  await assign(ticket.id);
  await act(technician, ticket.id, 'start').expect(204);
  return { ...ticket, asset };
};
const resolvedTicket = async (assetValues: object = {}) => {
  const ticket = await startedTicket(assetValues);
  await saveReport(technician, ticket.id).expect(204);
  await act(technician, ticket.id, 'resolve').expect(204);
  return ticket;
};

/** As if everything so far had happened earlier. */
const moveBack = (id: string, hours: number) =>
  inCompany(async (tx) => {
    const where = { companyId_id: { companyId: company.id, id } };
    const { dueAt, pausedAt, resolvedAt, createdAt } = await tx.ticket.findUniqueOrThrow({ where });
    const back = (date: Date | null) => date && new Date(date.getTime() - hours * HOUR);
    await tx.ticket.update({
      where,
      data: {
        dueAt: back(dueAt)!,
        pausedAt: back(pausedAt),
        resolvedAt: back(resolvedAt),
        createdAt: back(createdAt)!,
      },
    });
  });

beforeAll(async () => {
  test = await startApp();
  company = await test.createCompany('TICKETS', [
    'SUPER_ADMIN',
    'ASSET_MANAGER',
    'DEPARTMENT_HEAD',
    'TECHNICIAN',
    'STORE',
    'GENERAL_USER',
  ]);
  await test.createCompany('TKRIVAL', ['ASSET_MANAGER']);
  const companyId = company.id;
  ids = await inCompany(async (tx) => {
    const pump = await tx.category.findFirstOrThrow({ where: { companyId, codePrefix: 'MC-PMP' } });
    const laptop = await tx.category.findFirstOrThrow({
      where: { companyId, codePrefix: 'IT-LAP' },
    });
    const it = await tx.department.create({ data: { companyId, code: 'IT', name: 'IT' } });
    const dye = await tx.department.create({ data: { companyId, code: 'DYE', name: 'Dyeing' } });
    await tx.userDepartment.create({
      data: { companyId, userId: company.userIds.DEPARTMENT_HEAD!, departmentId: dye.id },
    });
    const mitu = await tx.employee.create({
      data: { companyId, departmentId: dye.id, employeeNo: 'E-1', name: 'Mitu Rani' },
    });
    await tx.user.update({
      where: { companyId_id: { companyId, id: company.userIds.GENERAL_USER! } },
      data: { employeeId: mitu.id },
    });
    const problem = async (where: object) =>
      (await tx.problemType.findFirstOrThrow({ where: { companyId, ...where } })).id;
    return {
      pump: pump.id,
      branch: (await tx.branch.findFirstOrThrow({ where: { companyId } })).id,
      it: it.id,
      dye: dye.id,
      leaking: await problem({ categoryId: pump.id }),
      slow: await problem({ categoryId: laptop.id }),
      other: await problem({ isOther: true }),
      part: (await tx.part.findFirstOrThrow({ where: { companyId } })).id,
      supplier: (
        await tx.supplier.create({
          data: { companyId, name: 'City Electric', phone: '01711000000' },
        })
      ).id,
    };
  });
  admin = await test.signIn('TICKETS', 'SUPER_ADMIN');
  manager = await test.signIn('TICKETS', 'ASSET_MANAGER');
  head = await test.signIn('TICKETS', 'DEPARTMENT_HEAD');
  technician = await test.signIn('TICKETS', 'TECHNICIAN');
  user = await test.signIn('TICKETS', 'GENERAL_USER');
  store = await test.signIn('TICKETS', 'STORE');
  stranger = await test.signIn('TKRIVAL', 'ASSET_MANAGER');
  await store
    .post('/api/parts-stock/moves')
    .send({ type: 'IN', partId: ids.part, quantity: 1000, unitPrice: 150.5 })
    .expect(204);
});
afterAll(() => test.app.close());

describe('raising a ticket', () => {
  it('goes from open to closed, and the asset follows', async () => {
    const asset = await newAsset();
    const ticket = await raise(user, asset.id, { priority: 'URGENT', description: 'Water inside' });
    expect(ticket.ticketNo).toMatch(/^TKT-\d{5}$/);
    const opened = await read(user, ticket.ticketNo);
    expect(opened).toMatchObject({
      status: 'OPEN',
      actions: ['CANCEL'],
      description: 'Water inside',
    });
    expect(Date.parse(opened.dueAt) - Date.parse(opened.createdAt)).toBe(4 * HOUR);

    // Nobody but the assigned technician may start, and the ticket is hidden until then.
    await act(technician, ticket.id, 'start').expect(404);
    await act(manager, ticket.id, 'start').expect(403);
    await assign(ticket.id, 'URGENT');
    expect((await read(technician, ticket.ticketNo)).actions).toEqual(['START']);
    expect(await assetStatus(asset.assetCode)).toBe('ACTIVE');
    await act(technician, ticket.id, 'start').expect(204);
    expect(await assetStatus(asset.assetCode)).toBe('UNDER_REPAIR');

    const empty = await act(technician, ticket.id, 'resolve').expect(400);
    expect(Object.keys(empty.body.fields)).toEqual(['diagnosis', 'workDone']);
    await saveReport(technician, ticket.id).expect(204);
    await act(technician, ticket.id, 'resolve').expect(204);
    await act(technician, ticket.id, 'confirm').expect(409);
    expect(await assetStatus(asset.assetCode)).toBe('UNDER_REPAIR');

    expect((await read(user, ticket.ticketNo)).actions).toEqual(['CONFIRM', 'REOPEN']);
    await act(user, ticket.id, 'confirm').expect(204);
    expect(await assetStatus(asset.assetCode)).toBe('ACTIVE');

    const closed = await read(manager, ticket.ticketNo);
    expect(closed).toMatchObject({ status: 'CLOSED', actions: [] });
    expect(closed.report).toMatchObject({ totalCost: '601', labourCost: '300' });
    expect(closed.report!.parts[0]).toMatchObject({
      quantity: '2',
      unitPrice: '150.5',
      total: '301',
    });
    expect(closed.logs.map((log) => log.event)).toEqual([
      'OPENED',
      'ASSIGNED',
      'STARTED',
      'RESOLVED',
      'CLOSED',
    ]);
    // The person who raised it sees the work, not the money.
    const forUser = await read(user, ticket.ticketNo);
    expect(forUser.report).toBeNull();
    expect(forUser.logs.find((log) => log.event === 'RESOLVED')?.note).toBe('Changed the seal.');
  });

  it('checks the problem', async () => {
    const asset = await newAsset();
    const send = (values: object) =>
      user.post('/api/tickets').send({ assetId: asset.id, problemTypeId: ids.other, ...values });
    expect((await send({}).expect(400)).body.fields).toHaveProperty('description');
    await send({ description: 'Strange smell' }).expect(201);
    // A laptop problem is not possible on a pump.
    expect((await send({ problemTypeId: ids.slow }).expect(400)).body.fields).toHaveProperty(
      'problemTypeId',
    );
  });

  it('refuses a scrapped asset', async () => {
    const asset = await newAsset();
    await inCompany((tx) =>
      tx.asset.update({
        where: { companyId_id: { companyId: company.id, id: asset.id } },
        data: { status: 'SCRAPPED' },
      }),
    );
    const { body } = await user
      .post('/api/tickets')
      .send({ assetId: asset.id, problemTypeId: ids.leaking })
      .expect(409);
    expect(body.code).toBe('ASSET_IS_SCRAPPED');
  });

  it('warns about an open ticket and a running warranty after a scan', async () => {
    const asset = await newAsset({
      departmentId: ids.it,
      warrantyEnd: '2099-01-01',
      supplierId: ids.supplier,
      purchasePrice: 5000,
    });
    const ticket = await raise(manager, asset.id);
    const { body } = await user
      .get(`/api/tickets/assets/${asset.assetCode.toLowerCase()}`)
      .expect(200);
    const found = body as TicketAsset;
    expect(found.openTickets.map((row) => row.ticketNo)).toEqual([ticket.ticketNo]);
    expect(found.warranty).toEqual({
      end: '2099-01-01',
      supplier: { name: 'City Electric', phone: '01711000000' },
    });
    expect(JSON.stringify(found)).not.toContain('5000');
    await stranger.get(`/api/tickets/assets/${asset.assetCode}`).expect(404);
  });

  it('suggests only machines near the user', async () => {
    const near = await newAsset({ name: 'Near pump' });
    const far = await newAsset({ name: 'Near nothing', departmentId: ids.it });
    const { body } = await user.get('/api/tickets/assets?search=near').expect(200);
    const codes = (body as TicketAssetOption[]).map((row) => row.assetCode);
    expect(codes).toContain(near.assetCode);
    expect(codes).not.toContain(far.assetCode);
  });

  it('can be cancelled before the work starts', async () => {
    const asset = await newAsset();
    const ticket = await raise(user, asset.id);
    await act(user, ticket.id, 'cancel').expect(400);
    await act(user, ticket.id, 'cancel', { note: 'Wrong machine' }).expect(204);
    expect((await read(user, ticket.ticketNo)).status).toBe('CLOSED');
    const started = await startedTicket();
    await act(manager, started.id, 'cancel', { note: 'Late' }).expect(409);
  });
});

describe('who may see and do what', () => {
  it('shows each role its own tickets', async () => {
    const ofIt = await raise(manager, (await newAsset({ departmentId: ids.it })).id);
    const ofDye = await raise(manager, (await newAsset()).id);
    await read(head, ofDye.ticketNo);
    await read(store, ofIt.ticketNo);
    await head.get(`/api/tickets/${ofIt.ticketNo}`).expect(404);
    await user.get(`/api/tickets/${ofDye.ticketNo}`).expect(404);
    await technician.get(`/api/tickets/${ofDye.ticketNo}`).expect(404);
    await stranger.get(`/api/tickets/${ofDye.ticketNo}`).expect(404);
    await act(stranger, ofDye.id, 'cancel', { note: 'x' }).expect(404);
    const board = (await user.get('/api/tickets/board').expect(200)).body as TicketBoard;
    expect(board.items.map((row) => row.ticketNo)).not.toContain(ofDye.ticketNo);
  });

  it('can show a manager only what they raised', async () => {
    const own = await raise(manager, (await newAsset()).id);
    const other = await raise(user, (await newAsset()).id);
    const numbers = async (query: string) =>
      ((await manager.get(`/api/tickets/board${query}`).expect(200)).body as TicketBoard).items.map(
        (row) => row.ticketNo,
      );
    expect(await numbers('')).toEqual(expect.arrayContaining([own.ticketNo, other.ticketNo]));
    expect(await numbers('?mine=true')).toContain(own.ticketNo);
    expect(await numbers('?mine=true')).not.toContain(other.ticketNo);
    await manager.get('/api/tickets/board?mine=maybe').expect(400);
  });

  it('shows a technician the assets of their own tickets, and no others', async () => {
    const mine = await newAsset();
    const other = await newAsset();
    const codes = async (agent: Agent) =>
      ((await agent.get('/api/assets?pageSize=100').expect(200)).body as AssetList).items.map(
        (row) => row.assetCode,
      );
    const ticket = await raise(user, mine.id);
    await raise(user, other.id);
    await technician.get(`/api/assets/${mine.assetCode}`).expect(404);

    await assign(ticket.id);
    await technician.get(`/api/assets/${mine.assetCode}`).expect(200);
    await technician.get(`/api/assets/${mine.id}/repairs`).expect(200);
    await technician.get(`/api/assets/${other.assetCode}`).expect(404);
    await technician.get(`/api/assets/${other.id}/repairs`).expect(404);
    expect(await codes(technician)).toContain(mine.assetCode);
    expect(await codes(technician)).not.toContain(other.assetCode);
    // Seeing it is not changing it, and raising a ticket shows nobody the asset.
    await technician.put(`/api/assets/${mine.id}`).send({}).expect(403);
    await user.get(`/api/assets/${mine.assetCode}`).expect(404);

    // Still there after the work, like the ticket itself.
    await act(technician, ticket.id, 'start').expect(204);
    await saveReport(technician, ticket.id).expect(204);
    await act(technician, ticket.id, 'resolve').expect(204);
    await act(user, ticket.id, 'confirm').expect(204);
    await technician.get(`/api/assets/${mine.assetCode}`).expect(200);
  });

  it('lists technicians without the Super Admin and refuses anybody else', async () => {
    const { body } = await manager.get('/api/tickets/technicians').expect(200);
    expect((body as TicketPerson[]).map((row) => row.name)).toEqual(['TECHNICIAN']);
    const ticket = await raise(user, (await newAsset()).id);
    const wrong = { technicianId: company.userIds.GENERAL_USER, priority: 'NORMAL' };
    await act(manager, ticket.id, 'assign', wrong).expect(400);
    // A technician can not give work to others, not even their own.
    await assign(ticket.id);
    await act(technician, ticket.id, 'assign', {
      ...wrong,
      technicianId: company.userIds.TECHNICIAN,
    }).expect(409);
  });

  it('lets only one of two managers win when both act at once', async () => {
    const ticket = await resolvedTicket();
    const answers = await Promise.all([
      act(user, ticket.id, 'confirm'),
      act(manager, ticket.id, 'reopen', { note: 'Still leaking' }),
    ]);
    expect(answers.map((answer) => answer.status).sort()).toEqual([204, 409]);
  });
});

describe('approval', () => {
  it('is needed over the limit, and never from the one who asked', async () => {
    const ticket = await startedTicket();
    await saveReport(technician, ticket.id, { labourCost: 5000 }).expect(204);
    const over = await read(technician, ticket.ticketNo);
    expect(over.needsApproval).toBe(true);
    expect(over.actions).toEqual(['EDIT_REPORT', 'ASK_APPROVAL']);
    await act(technician, ticket.id, 'resolve').expect(409);
    await act(technician, ticket.id, 'wait', { note: 'Seal' }).expect(409);

    await act(technician, ticket.id, 'ask-approval', { note: 'Original part' }).expect(204);
    await act(technician, ticket.id, 'decide', { isApproved: true }).expect(403);
    await saveReport(technician, ticket.id).expect(409);
    await act(head, ticket.id, 'decide', { isApproved: false }).expect(400);
    await act(head, ticket.id, 'decide', { isApproved: false, reason: 'Too much' }).expect(204);
    expect((await read(technician, ticket.ticketNo)).approval).toMatchObject({
      status: 'REJECTED',
      reason: 'Too much',
      amount: '5301',
    });

    await act(technician, ticket.id, 'ask-approval').expect(204);
    await act(manager, ticket.id, 'decide', { isApproved: true }).expect(204);
    expect((await read(technician, ticket.ticketNo)).actions).toEqual([
      'EDIT_REPORT',
      'WAIT',
      'RESOLVE',
    ]);
    // An approval covers its amount and no more.
    await saveReport(technician, ticket.id, { labourCost: 5000.01 }).expect(204);
    await act(technician, ticket.id, 'resolve').expect(409);
  });

  it('refuses a Super Admin who asked for it', async () => {
    const ticket = await startedTicket();
    await saveReport(admin, ticket.id, { labourCost: 9000 }).expect(204);
    await act(admin, ticket.id, 'ask-approval').expect(204);
    await act(admin, ticket.id, 'decide', { isApproved: true }).expect(409);
    await act(manager, ticket.id, 'decide', { isApproved: true }).expect(204);
  });

  it('is not needed for exactly the limit', async () => {
    const ticket = await startedTicket();
    await saveReport(technician, ticket.id, { labourCost: 5000, parts: [] }).expect(204);
    await act(technician, ticket.id, 'resolve').expect(204);
  });
});

describe('time limit', () => {
  it('stands still while waiting for parts or a vendor', async () => {
    const ticket = await startedTicket();
    const before = await read(technician, ticket.ticketNo);
    const wait = { note: 'Seal', until: '2099-01-01' };
    await act(technician, ticket.id, 'wait', wait).expect(204);
    await moveBack(ticket.id, 100);
    const waiting = await read(manager, ticket.ticketNo);
    expect(waiting).toMatchObject({ waitingNote: 'Seal', waitingUntil: '2099-01-01' });
    const { overdue } = (await manager.get('/api/tickets/board').expect(200)).body as TicketBoard;

    await act(technician, ticket.id, 'resume').expect(204);
    const after = await read(technician, ticket.ticketNo);
    expect(after).toMatchObject({ status: 'IN_PROGRESS', waitingMinutes: 6000, pausedAt: null });
    // 100 hours earlier, then 100 hours of waiting added again.
    expect(Math.abs(Date.parse(after.dueAt) - Date.parse(before.dueAt))).toBeLessThan(60_000);

    await moveBack(ticket.id, 60);
    const late = (await manager.get('/api/tickets/board').expect(200)).body as TicketBoard;
    expect(late.overdue).toBe(overdue + 1);
    await saveReport(technician, ticket.id).expect(204);
    await act(technician, ticket.id, 'resolve').expect(204);
    const { logs } = await read(manager, ticket.ticketNo);
    expect(logs.at(-1)!.details.lateMinutes).toBeGreaterThan(11 * 60);
  });

  it('follows the priority', async () => {
    const ticket = await raise(user, (await newAsset()).id);
    const hours = ({ dueAt, createdAt }: TicketRow) =>
      (Date.parse(dueAt) - Date.parse(createdAt)) / HOUR;
    expect(hours(await read(manager, ticket.ticketNo))).toBe(48);
    await assign(ticket.id, 'URGENT');
    expect(hours(await read(manager, ticket.ticketNo))).toBe(4);
  });
});

describe('after the repair', () => {
  it('goes on when the problem is still there', async () => {
    const ticket = await resolvedTicket();
    await act(user, ticket.id, 'reopen').expect(400);
    await act(user, ticket.id, 'reopen', { note: 'Still leaking' }).expect(204);
    const again = await read(technician, ticket.ticketNo);
    expect(again).toMatchObject({ status: 'IN_PROGRESS', resolvedAt: null, waitingMinutes: 0 });
    expect(again.report?.finishedAt).toBeNull();
  });

  it('closes by itself after three days', async () => {
    const old = await resolvedTicket();
    const fresh = await resolvedTicket();
    await moveBack(old.id, 73);
    await moveBack(fresh.id, 71);
    const workflow = test.app.get(TicketWorkflowService);
    expect(await workflow.autoClose(company.id)).toBe(1);
    expect(await workflow.autoClose(company.id)).toBe(0);
    const closed = await read(user, old.ticketNo);
    expect(closed.status).toBe('CLOSED');
    expect(closed.logs.at(-1)).toMatchObject({ event: 'AUTO_CLOSED', user: null });
    expect(await assetStatus(old.asset.assetCode)).toBe('ACTIVE');
    expect((await read(user, fresh.ticketNo)).status).toBe('RESOLVED');
  });

  it('puts a spare asset back in stock, after the last repair of two', async () => {
    const first = await startedTicket({ status: 'IN_STOCK' });
    const second = await raise(user, first.asset.id);
    await assign(second.id);
    await act(technician, second.id, 'start').expect(204);
    for (const { id } of [first, second]) {
      expect(await assetStatus(first.asset.assetCode)).toBe('UNDER_REPAIR');
      await saveReport(technician, id).expect(204);
      await act(technician, id, 'resolve').expect(204);
      await act(user, id, 'confirm').expect(204);
    }
    expect(await assetStatus(first.asset.assetCode)).toBe('IN_STOCK');
  });

  it('does not let the asset move to another department before', async () => {
    const { asset } = await startedTicket();
    const move = (departmentId: string) =>
      manager.put(`/api/assets/${asset.id}`).send({
        name: 'Renamed pump',
        categoryId: ids.pump,
        branchId: ids.branch,
        departmentId,
        status: 'ACTIVE',
      });
    // Another department needs a transfer, and that waits for the ticket.
    expect((await move(ids.it).expect(409)).body.code).toBe('ASSET_NEEDS_TRANSFER');
    await move(ids.dye).expect(200);
    expect(await assetStatus(asset.assetCode)).toBe('UNDER_REPAIR');
  });

  it('shows the repairs of the asset and advises a new one', async () => {
    const ticket = await resolvedTicket({ purchasePrice: 1000 });
    const { body } = await manager.get(`/api/assets/${ticket.asset.id}/repairs`).expect(200);
    const repairs = body as AssetRepairs;
    expect(repairs).toMatchObject({
      openTickets: [ticket.ticketNo],
      repairCost: '601',
      repairsLastYear: 1,
      advice: { costPercent: 60, isCostHigh: true, isRepairedOften: false },
    });
    expect(repairs.repairs[0]).toMatchObject({ workDone: 'Changed the seal.', cost: '601' });
    await stranger.get(`/api/assets/${ticket.asset.id}/repairs`).expect(404);
  });
});

describe('service report', () => {
  it('keeps the price of a part, its order, and a note in the audit log', async () => {
    const ticket = await startedTicket();
    const parts = [
      { description: 'Special ring', quantity: 1.5, unitPrice: 33.33 },
      { partId: ids.part, quantity: 1, unitPrice: 100 },
    ];
    await saveReport(technician, ticket.id, { parts, labourCost: 0 }).expect(204);
    const saved = (await read(technician, ticket.ticketNo)).report!;
    expect(saved.parts.map((row) => row.total)).toEqual(['50', '100']);
    expect(saved.parts[0]!.name).toBe('Special ring');
    expect(saved.totalCost).toBe('150');

    const wrong = [{ quantity: 1, unitPrice: 5 }];
    await saveReport(technician, ticket.id, { parts: wrong }).expect(400);
    await saveReport(technician, ticket.id, { labourCost: -1 }).expect(400);
    const unknown = [{ partId: ids.leaking, quantity: 1, unitPrice: 5 }];
    const { body } = await saveReport(technician, ticket.id, { parts: unknown }).expect(400);
    expect(body.fields).toHaveProperty(['parts.0.partId']);
    const audit = (await admin.get('/api/audit-logs?entity=service-report').expect(200))
      .body as Page<AuditRow>;
    expect(audit.items[0]!.label).toBe(saved.reportNo);
  });

  it('is found by number and in the list', async () => {
    const ticket = await resolvedTicket();
    const { reportNo } = (await read(manager, ticket.ticketNo)).report!;
    const found = (await head.get(`/api/service-reports/${reportNo}`).expect(200))
      .body as TicketDetail;
    expect(found.ticketNo).toBe(ticket.ticketNo);
    await user.get(`/api/service-reports/${reportNo}`).expect(403);
    await stranger.get(`/api/service-reports/${reportNo}`).expect(404);
    const { body } = await manager.get(`/api/service-reports?search=${reportNo}`).expect(200);
    expect((body as Page<ServiceReportRow>).items).toMatchObject([{ reportNo, totalCost: '601' }]);
  });

  it('has photos that only people of the ticket can open', async () => {
    const ticket = await startedTicket();
    const send = (agent: Agent, type: string, content = PNG) =>
      agent
        .post(`/api/tickets/${ticket.id}/photos`)
        .field('type', type)
        .attach('file', content, 'pump.png');
    await send(user, 'PROBLEM').expect(201);
    await send(technician, 'PROBLEM').expect(404);
    await send(user, 'AFTER').expect(409);
    await send(technician, 'BEFORE', Buffer.from('<svg onload=alert(1)>')).expect(400);
    const { id } = (await send(technician, 'BEFORE').expect(201)).body as { id: string };
    const url = `/api/tickets/${ticket.id}/photos/${id}`;
    await user.get(url).expect(200).expect('content-type', 'image/png');
    await stranger.get(url).expect(404);
    await user.delete(url).expect(403);
    await technician.delete(url).expect(204);
    const { photos } = await read(user, ticket.ticketNo);
    expect(photos.map((photo) => photo.type)).toEqual(['PROBLEM']);
    await technician.delete(`/api/tickets/${ticket.id}/photos/${photos[0]!.id}`).expect(404);
  });
});

it('keeps closed tickets in a list that can be searched', async () => {
  const ticket = await resolvedTicket({ name: 'Unusual compressor' });
  await act(manager, ticket.id, 'confirm').expect(204);
  const { body } = await user.get('/api/tickets/closed?search=unusual').expect(200);
  expect((body as Page<TicketRow>).items.map((row) => row.ticketNo)).toEqual([ticket.ticketNo]);
});

it('never lets the API delete a ticket or change its history', async () => {
  const ticket = await raise(user, (await newAsset()).id);
  const where = { companyId: company.id, ticketId: ticket.id };
  await expect(inCompany((tx) => tx.ticketLog.deleteMany({ where }))).rejects.toThrow();
  await expect(
    inCompany((tx) => tx.ticketLog.updateMany({ where, data: { note: 'x' } })),
  ).rejects.toThrow();
  await expect(
    inCompany((tx) => tx.ticket.deleteMany({ where: { id: ticket.id } })),
  ).rejects.toThrow();
});

describe('sent again by a phone that got no answer', () => {
  it('saves a ticket and its photo once, for one user', async () => {
    const pump = await newAsset();
    const clientKey = randomUUID();
    const body = { assetId: pump.id, problemTypeId: ids.leaking, clientKey };
    const answers = await Promise.all([1, 2, 3].map(() => user.post('/api/tickets').send(body)));
    expect(answers.map(({ status }) => status)).toEqual([201, 201, 201]);
    const { id, ticketNo } = answers[0]!.body as TicketRow;
    const again = (await user.post('/api/tickets').send(body).expect(201)).body as TicketRow;
    expect([...answers.map(({ body }) => body as TicketRow), again].map((row) => row.id)).toEqual(
      Array(4).fill(id),
    );
    // The key of somebody else means nothing.
    const other = (await manager.post('/api/tickets').send(body).expect(201)).body as TicketRow;
    expect(other.id).not.toBe(id);

    const photoKey = randomUUID();
    const sendPhoto = () =>
      user
        .post(`/api/tickets/${id}/photos`)
        .field('type', 'PROBLEM')
        .field('clientKey', photoKey)
        .attach('file', PNG, 'problem.png');
    const photos = await Promise.all([sendPhoto(), sendPhoto()]);
    photos.push(await sendPhoto());
    expect(photos.map(({ status }) => status)).toEqual([201, 201, 201]);
    const ticket = (await user.get(`/api/tickets/${ticketNo}`).expect(200)).body as TicketDetail;
    expect(ticket.photos).toHaveLength(1);
    expect(ticket.logs.filter(({ event }) => event === 'OPENED')).toHaveLength(1);
  });
});
