import type {
  AlertCounts,
  AssetDetail,
  GatePassList,
  GatePassRow,
  StockList,
  StockMoveRow,
  TicketDetail,
  VendorJob,
  VendorOverview,
  VendorTicketOption,
} from '@ams/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './helpers.js';

type Agent = ReturnType<TestApp['agent']>;

const DAY = 86_400_000;
const inDays = (days: number) => new Date(Date.now() + days * DAY).toISOString().slice(0, 10);

let test: TestApp;
let companyId: string;
let technicianId: string;
let manager: Agent;
let technician: Agent;
let store: Agent;
let user: Agent;
let stranger: Agent;
let ids: Record<'pump' | 'branch' | 'dye' | 'problem' | 'vendor' | 'shop', string>;

const newPart = async (name: string, values: object = {}) =>
  (
    await store
      .post('/api/parts-stock/parts')
      .send({ name, unit: 'pcs', minimumStock: 4, lastPrice: 100, ...values })
      .expect(201)
  ).body.id as string;
const move = (type: 'IN' | 'OUT', partId: string, quantity: number, values: object = {}) =>
  store.post('/api/parts-stock/moves').send({ type, partId, quantity, ...values });
const stockOf = async (partId: string) => {
  const { body } = await store.get('/api/parts-stock/options').expect(200);
  return Number(
    (body as { id: string; quantity: string }[]).find(({ id }) => id === partId)!.quantity,
  );
};

const newAsset = async () =>
  (
    await manager
      .post('/api/assets')
      .send({
        name: 'Dye pump',
        categoryId: ids.pump,
        branchId: ids.branch,
        departmentId: ids.dye,
        status: 'ACTIVE',
      })
      .expect(201)
  ).body as { id: string; assetCode: string };
const act = (agent: Agent, id: string, action: string, body: object = {}) =>
  agent.post(`/api/tickets/${id}/${action}`).send(body);
const read = async (ticketNo: string) =>
  (await technician.get(`/api/tickets/${ticketNo}`).expect(200)).body as TicketDetail;
const startedTicket = async (assetId?: string) => {
  const asset = assetId ?? (await newAsset()).id;
  const { body } = await manager
    .post('/api/tickets')
    .send({ assetId: asset, problemTypeId: ids.problem })
    .expect(201);
  const ticket = body as { id: string; ticketNo: string };
  await act(manager, ticket.id, 'assign', { technicianId, priority: 'NORMAL' }).expect(204);
  await act(technician, ticket.id, 'start').expect(204);
  return { ...ticket, assetId: asset };
};
const saveReport = (id: string, parts: object[], values: object = {}) =>
  technician.put(`/api/tickets/${id}/report`).send({
    diagnosis: 'Worn',
    workDone: 'Changed',
    labourCost: 0,
    otherCost: 0,
    parts,
    ...values,
  });

const send = (agent: Agent, ticketId: string, values: object = {}) =>
  agent.post('/api/vendor-repairs').send({
    ticketId,
    supplierId: ids.vendor,
    quotedCost: 3000,
    carriedBy: 'Sumon Mia',
    returnBy: inDays(2),
    ...values,
  });
const pass = async (gatePassNo: string) =>
  (await store.get(`/api/gate-passes/${gatePassNo}`).expect(200)).body as GatePassRow;
const passes = async (query = '') =>
  (await store.get(`/api/gate-passes?${query}`).expect(200)).body as GatePassList;
const takeBack = (agent: Agent, id: string, cost?: number) =>
  agent.post(`/api/gate-passes/${id}/return`).send({ cost });

beforeAll(async () => {
  test = await startApp();
  const company = await test.createCompany('STORE', [
    'ASSET_MANAGER',
    'TECHNICIAN',
    'STORE',
    'GENERAL_USER',
  ]);
  await test.createCompany('STRIVAL', ['STORE']);
  companyId = company.id;
  technicianId = company.userIds.TECHNICIAN!;
  ids = await test.db.forCompany(companyId, async (tx) => {
    const pump = await tx.category.findFirstOrThrow({ where: { companyId, codePrefix: 'MC-PMP' } });
    const supplier = async (name: string, isVendor: boolean) =>
      (await tx.supplier.create({ data: { companyId, name, isVendor } })).id;
    return {
      pump: pump.id,
      branch: (await tx.branch.findFirstOrThrow({ where: { companyId } })).id,
      dye: (await tx.department.create({ data: { companyId, code: 'DYE', name: 'Dyeing' } })).id,
      problem: (
        await tx.problemType.findFirstOrThrow({ where: { companyId, categoryId: pump.id } })
      ).id,
      vendor: await supplier('City Electric', true),
      shop: await supplier('Office Mart', false),
    };
  });
  manager = await test.signIn('STORE', 'ASSET_MANAGER');
  technician = await test.signIn('STORE', 'TECHNICIAN');
  store = await test.signIn('STORE', 'STORE');
  user = await test.signIn('STORE', 'GENERAL_USER');
  stranger = await test.signIn('STRIVAL', 'STORE');
});
afterAll(() => test.app.close());

describe('parts stock', () => {
  it('counts what comes in and goes out', async () => {
    const part = await newPart('Seal A');
    await move('IN', part, 10, { unitPrice: 250, supplierId: ids.shop }).expect(204);
    await move('OUT', part, 7.5).expect(400);
    await move('OUT', part, 7.5, { note: 'Rafiq Islam' }).expect(204);
    const { body } = await store.get('/api/parts-stock?search=seal a').expect(200);
    const list = body as StockList;
    expect(list.items).toMatchObject([
      { quantity: '2.5', lastPrice: '250', usedLast30Days: '7.5', level: 'LOW' },
    ]);
    expect(list.runningLow.map(({ id }) => id)).toContain(part);

    const refused = await move('OUT', part, 2.51, { note: 'x' }).expect(409);
    expect(refused.body.code).toBe('NOT_ENOUGH_STOCK');
    await move('OUT', part, 2.5, { note: 'x' }).expect(204);
    const finished = await store.get('/api/parts-stock?level=FINISHED&search=seal a').expect(200);
    expect((finished.body as StockList).total).toBe(1);
    const moves = (await store.get(`/api/parts-stock/parts/${part}/moves`).expect(200))
      .body as StockMoveRow[];
    expect(moves.map(({ quantity }) => quantity)).toEqual(['-2.5', '-7.5', '10']);
    expect(moves[2]!.supplier).toBe('Office Mart');
  });

  it('never goes below zero when two people take the last ones', async () => {
    const part = await newPart('Seal B');
    await move('IN', part, 5).expect(204);
    const answers = await Promise.all([
      move('OUT', part, 4, { note: 'a' }),
      move('OUT', part, 4, { note: 'b' }),
    ]);
    expect(answers.map(({ status }) => status).sort()).toEqual([204, 409]);
    expect(await stockOf(part)).toBe(1);
  });

  it('belongs to the store and to one company', async () => {
    const part = await newPart('Seal C');
    await technician.get('/api/parts-stock').expect(403);
    await technician.get('/api/parts-stock/options').expect(200);
    await user.get('/api/parts-stock/options').expect(403);
    const values = { type: 'IN', partId: part, quantity: 1 };
    await manager.post('/api/parts-stock/moves').send(values).expect(403);
    await stranger.post('/api/parts-stock/moves').send(values).expect(400);
  });

  it('follows the service report', async () => {
    const part = await newPart('Seal D');
    await move('IN', part, 10).expect(204);
    const ticket = await startedTicket();
    const use = (quantity: number, unitPrice = 100) => [{ partId: part, quantity, unitPrice }];
    await saveReport(ticket.id, use(3)).expect(204);
    expect(await stockOf(part)).toBe(7);
    // Saving the same again takes nothing, less gives back, and two lines are one part.
    await saveReport(ticket.id, use(3)).expect(204);
    expect(await stockOf(part)).toBe(7);
    await saveReport(ticket.id, [...use(1), ...use(1)]).expect(204);
    expect(await stockOf(part)).toBe(8);

    const refused = await saveReport(ticket.id, use(11)).expect(409);
    expect(refused.body).toMatchObject({ code: 'NOT_ENOUGH_STOCK', fields: { partId: part } });
    expect((await read(ticket.ticketNo)).report!.totalCost).toBe('200');
    await saveReport(ticket.id, []).expect(204);
    expect(await stockOf(part)).toBe(10);
  });

  it('keeps parts back until the cost is approved', async () => {
    const part = await newPart('Seal E');
    await move('IN', part, 10).expect(204);
    const ticket = await startedTicket();
    await saveReport(ticket.id, [{ partId: part, quantity: 2, unitPrice: 4000 }]).expect(204);
    expect(await stockOf(part)).toBe(10);
    await act(technician, ticket.id, 'ask-approval').expect(204);
    await act(manager, ticket.id, 'decide', { isApproved: true }).expect(204);
    await act(technician, ticket.id, 'resolve').expect(204);
    expect(await stockOf(part)).toBe(8);
    const today = (await store.get('/api/parts-stock/moves').expect(200)).body as StockMoveRow[];
    expect(today[0]).toMatchObject({ type: 'SERVICE', quantity: '-2', ticketNo: ticket.ticketNo });
  });
});

describe('gate pass', () => {
  it('lets an asset out once and back once', async () => {
    const asset = await newAsset();
    const input = {
      assetId: asset.id,
      supplierId: ids.shop,
      reason: 'Exhibition',
      carriedBy: 'Mitu',
      returnBy: inDays(3),
    };
    const post = (values: object = {}) =>
      store.post('/api/gate-passes').send({ ...input, ...values });
    await post({ returnBy: inDays(-2) }).expect(400);
    await user.post('/api/gate-passes').send(input).expect(403);
    await stranger.post('/api/gate-passes').send(input).expect(400);
    const { gatePassNo } = (await post().expect(201)).body as GatePassRow;
    expect(gatePassNo).toMatch(/^GP-\d{5}$/);
    expect((await post().expect(409)).body.code).toBe('ASSET_IS_OUTSIDE');

    const out = await pass(gatePassNo);
    expect(out).toMatchObject({ status: 'OUTSIDE', isRepair: false, ticketNo: null });
    await stranger.get(`/api/gate-passes/${gatePassNo}`).expect(404);
    await stranger.post(`/api/gate-passes/${out.id}/return`).send({}).expect(404);
    await takeBack(store, out.id).expect(204);
    await takeBack(store, out.id).expect(409);
    expect((await pass(gatePassNo)).status).toBe('RETURNED');
    await post().expect(201);
  });

  it('warns when the day has passed', async () => {
    const asset = await newAsset();
    const { body } = await store
      .post('/api/gate-passes')
      .send({
        assetId: asset.id,
        supplierId: ids.shop,
        reason: 'Loan',
        carriedBy: 'Mitu',
        returnBy: inDays(1),
      })
      .expect(201);
    const alerts = async (agent: Agent) =>
      (await agent.get('/api/alerts').expect(200)).body as AlertCounts;
    const before = await alerts(store);
    await test.db.forCompany(companyId, (tx) =>
      tx.gatePass.updateMany({
        where: { companyId, gatePassNo: body.gatePassNo },
        data: { returnBy: new Date(inDays(-2)) },
      }),
    );
    expect((await alerts(store)).lateGatePasses).toBe(before.lateGatePasses + 1);
    expect((await alerts(manager)).lateGatePasses).toBe(before.lateGatePasses + 1);
    expect((await alerts(store)).lowStock).toBeGreaterThan(0);
    expect(await alerts(user)).toEqual({
      lowStock: 0,
      lateGatePasses: 0,
      transfers: 0,
      dueStandby: 0,
      scraps: 0,
      expiring: 0,
      requisitions: 0,
      dueLoans: 0,
      licenses: 0,
    });
    const late = await passes('status=LATE');
    expect(late.items.map((row) => row.gatePassNo)).toEqual([body.gatePassNo]);
    expect(late.counts.OUTSIDE).toBeGreaterThanOrEqual(late.counts.LATE);
  });
});

describe('vendor repair', () => {
  it('pauses the ticket, and brings the cost into the report', async () => {
    const ticket = await startedTicket();
    await saveReport(ticket.id, [], { labourCost: 500 }).expect(204);
    const options = (await store.get('/api/vendor-repairs/tickets').expect(200))
      .body as VendorTicketOption[];
    expect(options.map(({ ticketNo }) => ticketNo)).toContain(ticket.ticketNo);

    await send(store, ticket.id, { supplierId: ids.shop }).expect(400);
    await send(technician, ticket.id).expect(403);
    const { gatePassNo } = (await send(store, ticket.id).expect(201)).body as GatePassRow;
    await send(store, ticket.id).expect(409);
    const away = await read(ticket.ticketNo);
    expect(away).toMatchObject({ status: 'AT_VENDOR', waitingNote: 'City Electric', actions: [] });
    expect(away.pausedAt).not.toBeNull();
    expect(away.report).toMatchObject({ vendorCost: '3000', totalCost: '3500' });

    const { id, isRepair, ticketNo } = await pass(gatePassNo);
    expect({ isRepair, ticketNo }).toEqual({ isRepair: true, ticketNo: ticket.ticketNo });
    await takeBack(store, id).expect(400);
    await takeBack(store, id, 3200).expect(204);
    await takeBack(store, id, 3200).expect(409);
    const back = await read(ticket.ticketNo);
    expect(back).toMatchObject({ status: 'IN_PROGRESS', pausedAt: null, waitingNote: null });
    expect(back.report).toMatchObject({ vendorCost: '3200', totalCost: '3700' });
    // The technician saves again, and the vendor cost stays.
    await saveReport(ticket.id, [], { labourCost: 600 }).expect(204);
    expect((await read(ticket.ticketNo)).report!.totalCost).toBe('3800');
  });

  it('needs somebody who may approve when the quote is over the limit', async () => {
    const ticket = await startedTicket();
    const refused = await send(store, ticket.id, { quotedCost: 9000 }).expect(409);
    expect(refused.body.code).toBe('COST_NEEDS_APPROVAL');
    expect((await read(ticket.ticketNo)).status).toBe('IN_PROGRESS');
    const { gatePassNo } = (await send(manager, ticket.id, { quotedCost: 9000 }).expect(201))
      .body as GatePassRow;
    expect((await read(ticket.ticketNo)).approval).toMatchObject({
      status: 'APPROVED',
      amount: '9000',
      requestedBy: { name: 'TECHNICIAN' },
      decidedBy: { name: 'ASSET_MANAGER' },
    });
    // A higher bill than the quote needs another approval before the work can be finished.
    await takeBack(manager, (await pass(gatePassNo)).id, 9500).expect(204);
    await saveReport(ticket.id, []).expect(204);
    await act(technician, ticket.id, 'resolve').expect(409);
  });

  it('compares vendors and sees the same problem again', async () => {
    const first = await startedTicket();
    const { gatePassNo } = (await send(store, first.id, { quotedCost: null }).expect(201))
      .body as GatePassRow;
    await takeBack(store, (await pass(gatePassNo)).id, 1000).expect(204);
    const jobs = async () =>
      (await manager.get(`/api/vendor-repairs/vendors/${ids.vendor}/jobs`).expect(200))
        .body as VendorJob[];
    expect((await jobs())[0]).toMatchObject({ gatePassNo, cost: '1000', cameBack: false });
    await manager
      .post('/api/tickets')
      .send({ assetId: first.assetId, problemTypeId: ids.problem })
      .expect(201);
    expect((await jobs())[0]!.cameBack).toBe(true);

    const overview = (await manager.get('/api/vendor-repairs').expect(200)).body as VendorOverview;
    const total = (await jobs()).reduce((sum, job) => sum + Number(job.cost ?? 0), 0);
    expect(overview.vendors).toMatchObject([
      { name: 'City Electric', cameBack: 1, totalCost: String(total) },
    ]);
    expect((await stranger.get('/api/vendor-repairs').expect(200)).body).toMatchObject({ jobs: 0 });
  });

  it('adds a vendor without the Super Admin, and keeps the asset under repair', async () => {
    const { body } = await store
      .post('/api/vendor-repairs/vendors')
      .send({ name: 'Air Care Service', isVendor: false })
      .expect(201);
    expect(body.isVendor).toBe(true);
    const ticket = await startedTicket();
    await send(store, ticket.id, { supplierId: body.id }).expect(201);
    const { asset } = await read(ticket.ticketNo);
    const { body: detail } = await manager.get(`/api/assets/${asset.assetCode}`).expect(200);
    expect((detail as AssetDetail).status).toBe('UNDER_REPAIR');
  });
});
