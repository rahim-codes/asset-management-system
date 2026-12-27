import type {
  AlertCounts,
  AssetDetail,
  Clearance,
  LoanList,
  ScrapList,
  TransferList,
  TransferRow,
} from '@ams/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './helpers.js';

type Agent = ReturnType<TestApp['agent']>;

let test: TestApp;
let companyId: string;
let technicianId: string;
let admin: Agent;
let manager: Agent;
let head: Agent;
let technician: Agent;
let user: Agent;
let store: Agent;
let stranger: Agent;
let ids: Record<
  'pump' | 'branch' | 'dye' | 'it' | 'room' | 'mitu' | 'karim' | 'problem' | 'supplier',
  string
>;

const newAsset = async (values: object = {}) =>
  (
    await manager
      .post('/api/assets')
      .send({
        name: 'Laptop',
        categoryId: ids.pump,
        branchId: ids.branch,
        departmentId: ids.it,
        status: 'ACTIVE',
        ...values,
      })
      .expect(201)
  ).body as { id: string; assetCode: string };
const read = async (assetCode: string) =>
  (await manager.get(`/api/assets/${assetCode}`).expect(200)).body as AssetDetail;

const ask = (agent: Agent, assetId: string, values: object = {}) =>
  agent.post('/api/transfers').send({
    assetId,
    toBranchId: ids.branch,
    toDepartmentId: ids.dye,
    toEmployeeId: ids.mitu,
    reason: 'New work',
    ...values,
  });
const transferOf = async (assetCode: string, agent = manager) => {
  const { body } = await agent.get(`/api/transfers?search=${assetCode}`).expect(200);
  return (body as TransferList).items[0]!;
};
const step = (agent: Agent, path: string, body: object = {}) =>
  agent.post(`/api/${path}`).send(body);
const YES = { isApproved: true };

const newTicket = async (assetId: string) =>
  (await manager.post('/api/tickets').send({ assetId, problemTypeId: ids.problem }).expect(201))
    .body as { id: string; ticketNo: string };
const cancelTicket = (id: string) =>
  step(manager, `tickets/${id}/cancel`, { note: 'Not needed', reason: 'Not needed' });
const startTicket = async (assetId: string) => {
  const ticket = await newTicket(assetId);
  await step(manager, `tickets/${ticket.id}/assign`, { technicianId, priority: 'NORMAL' }).expect(
    204,
  );
  await step(technician, `tickets/${ticket.id}/start`).expect(204);
  return ticket;
};
const finishTicket = async (id: string) => {
  await technician
    .put(`/api/tickets/${id}/report`)
    .send({ diagnosis: 'x', workDone: 'Fixed', labourCost: 700, otherCost: 0, parts: [] })
    .expect(204);
  await step(technician, `tickets/${id}/resolve`).expect(204);
  await step(manager, `tickets/${id}/confirm`).expect(204);
};

beforeAll(async () => {
  test = await startApp();
  const company = await test.createCompany('MOVES', [
    'SUPER_ADMIN',
    'ASSET_MANAGER',
    'DEPARTMENT_HEAD',
    'TECHNICIAN',
    'STORE',
    'GENERAL_USER',
  ]);
  await test.createCompany('MRIVAL', ['ASSET_MANAGER']);
  companyId = company.id;
  technicianId = company.userIds.TECHNICIAN!;
  ids = await test.db.forCompany(companyId, async (tx) => {
    const pump = await tx.category.findFirstOrThrow({ where: { companyId, codePrefix: 'MC-PMP' } });
    const branch = (await tx.branch.findFirstOrThrow({ where: { companyId } })).id;
    const department = async (code: string, name: string) =>
      (await tx.department.create({ data: { companyId, code, name } })).id;
    const dye = await department('DYE', 'Dyeing');
    const it = await department('IT', 'IT');
    const employee = async (employeeNo: string, name: string, departmentId: string) =>
      (await tx.employee.create({ data: { companyId, employeeNo, name, departmentId } })).id;
    const mitu = await employee('E-1', 'Mitu Rani', dye);
    await tx.userDepartment.create({
      data: { companyId, userId: company.userIds.DEPARTMENT_HEAD!, departmentId: dye },
    });
    await tx.user.update({
      where: { companyId_id: { companyId, id: company.userIds.GENERAL_USER! } },
      data: { employeeId: mitu },
    });
    return {
      pump: pump.id,
      branch,
      dye,
      it,
      room: (await tx.location.create({ data: { companyId, branchId: branch, name: 'Floor 2' } }))
        .id,
      mitu,
      karim: await employee('E-2', 'Karim Uddin', it),
      problem: (
        await tx.problemType.findFirstOrThrow({ where: { companyId, categoryId: pump.id } })
      ).id,
      supplier: (await tx.supplier.create({ data: { companyId, name: 'Fair' } })).id,
    };
  });
  admin = await test.signIn('MOVES', 'SUPER_ADMIN');
  manager = await test.signIn('MOVES', 'ASSET_MANAGER');
  head = await test.signIn('MOVES', 'DEPARTMENT_HEAD');
  technician = await test.signIn('MOVES', 'TECHNICIAN');
  user = await test.signIn('MOVES', 'GENERAL_USER');
  store = await test.signIn('MOVES', 'STORE');
  stranger = await test.signIn('MRIVAL', 'ASSET_MANAGER');
});
afterAll(() => test.app.close());

describe('transfer', () => {
  it('moves the asset only after a yes and a receipt, and keeps the history', async () => {
    const asset = await newAsset({ employeeId: ids.karim });
    await ask(manager, asset.id, { toLocationId: ids.room }).expect(201);
    const transfer = await transferOf(asset.assetCode);
    expect(transfer).toMatchObject({
      status: 'PENDING',
      from: { department: 'IT', employee: 'Karim Uddin' },
      to: { department: 'Dyeing', location: 'Floor 2', employee: 'Mitu Rani' },
      actions: ['CANCEL'],
    });

    // SRS section 6, rule 7.
    const own = await step(manager, `transfers/${transfer.id}/decide`, YES).expect(403);
    expect(own.body.code).toBe('OWN_REQUEST');
    await step(manager, `transfers/${transfer.id}/receive`).expect(409);
    await step(user, `transfers/${transfer.id}/decide`, YES).expect(403);

    expect((await head.get('/api/alerts')).body as AlertCounts).toMatchObject({ transfers: 1 });
    await step(head, `transfers/${transfer.id}/decide`, YES).expect(204);
    await step(head, `transfers/${transfer.id}/decide`, YES).expect(409);
    expect((await read(asset.assetCode)).employee?.name).toBe('Karim Uddin');

    // The new user has no permission for transfers, but confirms the own handover.
    const { body } = await user.get('/api/transfers/waiting').expect(200);
    expect((body as TransferRow[]).map(({ id }) => id)).toEqual([transfer.id]);
    await user.get('/api/transfers').expect(403);
    await step(technician, `transfers/${transfer.id}/receive`).expect(404);
    await step(user, `transfers/${transfer.id}/receive`).expect(204);

    const moved = await read(asset.assetCode);
    expect(moved).toMatchObject({
      status: 'ACTIVE',
      department: { name: 'Dyeing' },
      location: { name: 'Floor 2' },
      employee: { name: 'Mitu Rani' },
    });
    expect(moved.assignments).toHaveLength(2);
    expect(await transferOf(asset.assetCode)).toMatchObject({
      status: 'DONE',
      decidedBy: 'DEPARTMENT_HEAD',
      receivedBy: 'GENERAL_USER',
      actions: [],
    });
  });

  it('needs a reason for a no, and can be asked again', async () => {
    const asset = await newAsset();
    await ask(manager, asset.id).expect(201);
    expect((await ask(manager, asset.id).expect(409)).body.code).toBe('ASSET_HAS_REQUEST');
    const { id } = await transferOf(asset.assetCode);
    await step(head, `transfers/${id}/decide`, { isApproved: false }).expect(400);
    await step(head, `transfers/${id}/decide`, { isApproved: false, note: 'We have one' }).expect(
      204,
    );
    expect(await transferOf(asset.assetCode)).toMatchObject({
      status: 'REJECTED',
      decisionNote: 'We have one',
    });
    await ask(manager, asset.id).expect(201);
    const again = await transferOf(asset.assetCode);
    await step(manager, `transfers/${again.id}/cancel`).expect(204);
    await step(head, `transfers/${again.id}/decide`, YES).expect(409);
  });

  it('refuses a wrong place, no change, and an asset with an open ticket', async () => {
    const asset = await newAsset();
    const wrong = await ask(manager, asset.id, { toEmployeeId: ids.karim }).expect(400);
    expect(wrong.body.fields).toHaveProperty('toEmployeeId');
    await ask(manager, asset.id, { toDepartmentId: ids.it, toEmployeeId: null }).expect(400);
    await ask(user, asset.id).expect(403);
    await ask(stranger, asset.id).expect(404);

    const ticket = await newTicket(asset.id);
    const busy = await ask(manager, asset.id).expect(409);
    expect(busy.body.code).toBe('ASSET_HAS_OPEN_TICKET');
    await cancelTicket(ticket.id).expect(204);

    // A ticket that comes between the request and the yes stops it as well.
    await ask(manager, asset.id).expect(201);
    const { id } = await transferOf(asset.assetCode);
    const later = await newTicket(asset.id);
    await step(head, `transfers/${id}/decide`, YES).expect(409);
    await cancelTicket(later.id).expect(204);
    await step(head, `transfers/${id}/decide`, YES).expect(204);
  });

  it('can not be avoided with the form of the asset', async () => {
    const asset = await newAsset({ status: 'IN_STOCK' });
    const save = (values: object) =>
      manager.put(`/api/assets/${asset.id}`).send({
        name: 'Laptop',
        categoryId: ids.pump,
        branchId: ids.branch,
        departmentId: ids.it,
        status: 'ACTIVE',
        ...values,
      });
    expect((await save({ departmentId: ids.dye }).expect(409)).body.code).toBe(
      'ASSET_NEEDS_TRANSFER',
    );
    // The first user of an unused asset, and another room, are no transfer.
    await save({ employeeId: ids.karim, locationId: ids.room }).expect(200);
    await save({ employeeId: ids.mitu }).expect(409);
    await save({ employeeId: null }).expect(409);
  });

  it('keeps other companies and departments out', async () => {
    const asset = await newAsset();
    await ask(manager, asset.id, { toDepartmentId: ids.it, toEmployeeId: ids.karim }).expect(201);
    const { id, transferNo } = await transferOf(asset.assetCode);
    await stranger.get(`/api/transfers/${transferNo}`).expect(404);
    await step(stranger, `transfers/${id}/decide`, YES).expect(404);
    await step(head, `transfers/${id}/decide`, YES).expect(404);
    await step(admin, `transfers/${id}/decide`, YES).expect(204);
  });
});

describe('clearance', () => {
  it('lists what an employee has, takes it back, and then lets the employee go', async () => {
    const leaver = await test.db.forCompany(companyId, (tx) =>
      tx.employee.create({
        data: { companyId, departmentId: ids.it, employeeNo: 'E-9', name: 'Leaver' },
      }),
    );
    const good = await newAsset({ employeeId: leaver.id });
    const broken = await newAsset({ employeeId: leaver.id });
    const switchOff = () =>
      admin.put(`/api/master/employees/${leaver.id}`).send({
        name: 'Leaver',
        employeeNo: 'E-9',
        departmentId: ids.it,
        isActive: false,
      });
    expect((await switchOff().expect(409)).body.code).toBe('EMPLOYEE_HAS_ASSETS');

    const clearance = async () =>
      (await manager.get(`/api/clearance/${leaver.id}`).expect(200)).body as Clearance;
    expect((await clearance()).holding).toHaveLength(2);
    // The head of Dyeing has nothing to do with somebody from IT.
    await head.get(`/api/clearance/${leaver.id}`).expect(404);
    await stranger.get(`/api/clearance/${leaver.id}`).expect(404);

    const items = [{ assetId: good.id }, { assetId: broken.id, isDamaged: true }];
    await step(head, `clearance/${leaver.id}/take-back`, { items }).expect(403);
    await step(manager, `clearance/${leaver.id}/take-back`, { items }).expect(204);
    await step(manager, `clearance/${leaver.id}/take-back`, { items }).expect(409);
    expect(await clearance()).toMatchObject({
      holding: [],
      returned: [{ receivedBy: 'ASSET_MANAGER' }, { receivedBy: 'ASSET_MANAGER' }],
    });
    expect(await read(good.assetCode)).toMatchObject({ status: 'IN_STOCK', employee: null });
    expect(await read(broken.assetCode)).toMatchObject({ status: 'DAMAGED', employee: null });
    await switchOff().expect(200);
  });

  it('takes back nothing when one of the assets is in repair', async () => {
    const free = await newAsset({ employeeId: ids.karim });
    const busy = await newAsset({ employeeId: ids.karim });
    await newTicket(busy.id);
    const items = [{ assetId: free.id }, { assetId: busy.id }];
    await step(manager, `clearance/${ids.karim}/take-back`, { items }).expect(409);
    expect((await read(free.assetCode)).employee?.name).toBe('Karim Uddin');
  });
});

describe('standby', () => {
  const give = (ticketId: string, assetId: string, agent = manager) =>
    step(agent, 'standby', { ticketId, assetId });
  const loans = async (query: string) =>
    (await manager.get(`/api/standby?${query}`).expect(200)).body as LoanList;

  it('gives a spare asset during a repair and asks for it afterwards', async () => {
    const broken = await newAsset({ employeeId: ids.karim });
    const spare = await newAsset({ name: 'Spare laptop', status: 'IN_STOCK' });
    const inUse = await newAsset();
    const ticket = await startTicket(broken.id);
    const { body } = await manager
      .get(`/api/standby/assets?ticketId=${ticket.id}&search=spare`)
      .expect(200);
    expect(body).toMatchObject([{ id: spare.id }]);

    await give(ticket.id, inUse.id).expect(400);
    await give(ticket.id, spare.id, technician).expect(403);
    await give(ticket.id, spare.id).expect(201);
    expect(await read(spare.assetCode)).toMatchObject({
      status: 'ACTIVE',
      employee: { name: 'Karim Uddin' },
    });
    expect((await ask(manager, spare.id).expect(409)).body.code).toBe('ASSET_IS_LENT');

    const [loan] = (await loans(`ticketId=${ticket.id}`)).items;
    expect(loan).toMatchObject({ status: 'OUT', insteadOf: { id: broken.id }, isRepaired: false });
    await finishTicket(ticket.id);
    expect((await loans(`ticketId=${ticket.id}`)).items[0]!.status).toBe('DUE');
    expect((await manager.get('/api/alerts')).body as AlertCounts).toMatchObject({ dueStandby: 1 });

    await step(stranger, `standby/${loan!.id}/return`).expect(404);
    await step(manager, `standby/${loan!.id}/return`).expect(204);
    await step(manager, `standby/${loan!.id}/return`).expect(409);
    expect(await read(spare.assetCode)).toMatchObject({ status: 'IN_STOCK', employee: null });
  });

  it('sends a spare asset that broke too back to stock after its own repair', async () => {
    const broken = await newAsset({ employeeId: ids.karim });
    const spare = await newAsset({ status: 'IN_STOCK' });
    const first = await startTicket(broken.id);
    await give(first.id, spare.id).expect(201);
    const second = await startTicket(spare.id);
    const [loan] = (await loans(`ticketId=${first.id}`)).items;
    await step(manager, `standby/${loan!.id}/return`).expect(204);
    expect(await read(spare.assetCode)).toMatchObject({ status: 'UNDER_REPAIR', employee: null });
    await finishTicket(second.id);
    expect((await read(spare.assetCode)).status).toBe('IN_STOCK');
  });
});

describe('scrap', () => {
  const askScrap = (assetId: string, values: object = {}, agent = manager) =>
    step(agent, 'scraps', { assetId, reason: 'BROKEN', ...values });
  const scrapOf = async (assetCode: string, agent = manager) =>
    ((await agent.get(`/api/scraps?search=${assetCode}`).expect(200)).body as ScrapList).items[0]!;

  it('needs somebody else to say yes, then the asset is out of use for good', async () => {
    const asset = await newAsset({
      departmentId: ids.dye,
      employeeId: ids.mitu,
      purchasePrice: 5000,
    });
    const part = await newAsset({ parentAssetId: asset.id });
    const ticket = await startTicket(asset.id);
    expect((await askScrap(asset.id).expect(409)).body.code).toBe('ASSET_HAS_OPEN_TICKET');
    await finishTicket(ticket.id);
    await askScrap(asset.id, { reason: 'OTHER' }).expect(400);
    await askScrap(asset.id, {}, user).expect(403);
    await askScrap(asset.id).expect(201);
    expect((await ask(manager, asset.id).expect(409)).body.code).toBe('ASSET_HAS_REQUEST');

    const scrap = await scrapOf(asset.assetCode, head);
    expect(scrap).toMatchObject({
      status: 'PENDING',
      purchasePrice: '5000',
      repairCost: '700',
      actions: ['DECIDE'],
    });
    const sale = { price: 800, buyer: 'Bhangari', soldOn: '2026-01-05' };
    await manager.put(`/api/scraps/${scrap.id}/sale`).send(sale).expect(409);
    await step(manager, `scraps/${scrap.id}/decide`, YES).expect(403);
    await step(stranger, `scraps/${scrap.id}/cancel`).expect(404);
    await step(head, `scraps/${scrap.id}/decide`, YES).expect(204);

    expect(await read(asset.assetCode)).toMatchObject({
      status: 'SCRAPPED',
      employee: null,
      children: [],
    });
    expect((await read(part.assetCode)).parent).toBeNull();
    // SRS section 6, rule 6.
    const refused = await manager
      .post('/api/tickets')
      .send({ assetId: asset.id, problemTypeId: ids.problem })
      .expect(409);
    expect(refused.body.code).toBe('ASSET_IS_SCRAPPED');
    await askScrap(asset.id).expect(409);

    await manager
      .put(`/api/scraps/${scrap.id}/sale`)
      .send({ ...sale, price: '' })
      .expect(400);
    await manager.put(`/api/scraps/${scrap.id}/sale`).send(sale).expect(204);
    await head.put(`/api/scraps/${scrap.id}/sale`).send(sale).expect(403);
    expect(await scrapOf(asset.assetCode)).toMatchObject({
      salePrice: '800',
      buyer: 'Bhangari',
      soldOn: '2026-01-05',
      actions: ['SELL'],
    });
    expect(((await manager.get('/api/scraps')).body as ScrapList).soldFor).toBe('800');
  });

  it('leaves the asset alone after a no', async () => {
    const asset = await newAsset({ status: 'DAMAGED' });
    await askScrap(asset.id, { reason: 'TOO_COSTLY' }).expect(201);
    const { id } = await scrapOf(asset.assetCode);
    expect((await admin.get('/api/alerts')).body as AlertCounts).toMatchObject({ scraps: 1 });
    await step(admin, `scraps/${id}/decide`, { isApproved: false, note: 'Repair it' }).expect(204);
    expect((await read(asset.assetCode)).status).toBe('DAMAGED');
    await askScrap(asset.id).expect(201);
  });

  it('waits until an asset outside is back', async () => {
    const asset = await newAsset();
    await step(store, 'gate-passes', {
      assetId: asset.id,
      supplierId: ids.supplier,
      reason: 'Fair',
      carriedBy: 'Karim',
      returnBy: new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10),
    }).expect(201);
    expect((await askScrap(asset.id).expect(409)).body.code).toBe('ASSET_IS_OUTSIDE');
  });
});
