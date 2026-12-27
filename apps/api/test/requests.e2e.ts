import type {
  AlertCounts,
  AssetDetail,
  IssueOption,
  LicenseDetail,
  LicenseList,
  LoanList,
  RequisitionList,
  RequisitionRow,
} from '@ams/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { dayInDhaka } from '../src/common/day.js';
import { startApp, type TestApp } from './helpers.js';

type Agent = ReturnType<TestApp['agent']>;
const inDays = (days: number) => dayInDhaka(new Date(Date.now() + days * 86_400_000));
const YES = { isApproved: true };

let test: TestApp;
let companyId: string;
let admin: Agent;
let manager: Agent;
let head: Agent;
let store: Agent;
let user: Agent;
let stranger: Agent;
let ids: Record<'pump' | 'laptop' | 'branch' | 'dye' | 'it' | 'mitu' | 'karim', string>;

const newAsset = async (values: object = {}) =>
  (
    await manager
      .post('/api/assets')
      .send({
        name: 'Laptop',
        categoryId: ids.laptop,
        branchId: ids.branch,
        departmentId: ids.it,
        status: 'IN_STOCK',
        ...values,
      })
      .expect(201)
  ).body as { id: string; assetCode: string };
const readAsset = async (code: string) =>
  (await manager.get(`/api/assets/${code}`).expect(200)).body as AssetDetail;
const ask = (agent: Agent, values: object = {}) =>
  agent.post('/api/requisitions').send({
    kind: 'PERMANENT',
    reason: 'New colleague',
    items: [{ categoryId: ids.laptop, quantity: 1 }],
    ...values,
  });
const read = async (requisitionNo: string, agent = manager) =>
  (await agent.get(`/api/requisitions/${requisitionNo}`).expect(200)).body as RequisitionRow;
const askAndRead = async (agent: Agent, values: object = {}) =>
  read((await ask(agent, values).expect(201)).body.requisitionNo as string);
const step = (agent: Agent, row: { id: string }, name: string, body: object = {}) =>
  agent.post(`/api/requisitions/${row.id}/${name}`).send(body);
const alerts = async (agent: Agent) =>
  (await agent.get('/api/alerts').expect(200)).body as AlertCounts;

beforeAll(async () => {
  test = await startApp();
  const company = await test.createCompany('ASKS', [
    'SUPER_ADMIN',
    'ASSET_MANAGER',
    'DEPARTMENT_HEAD',
    'STORE',
    'GENERAL_USER',
  ]);
  await test.createCompany('ARIVAL', ['ASSET_MANAGER']);
  companyId = company.id;
  ids = await test.db.forCompany(companyId, async (tx) => {
    const category = async (codePrefix: string) =>
      (await tx.category.findFirstOrThrow({ where: { companyId, codePrefix } })).id;
    const department = async (code: string, name: string) =>
      (await tx.department.create({ data: { companyId, code, name } })).id;
    const [dye, it] = [await department('DYE', 'Dyeing'), await department('IT', 'IT')];
    const employee = async (employeeNo: string, name: string, departmentId: string) =>
      (await tx.employee.create({ data: { companyId, employeeNo, name, departmentId } })).id;
    const mitu = await employee('E-1', 'Mitu Rani', dye);
    await tx.user.update({
      where: { companyId_id: { companyId, id: company.userIds.GENERAL_USER! } },
      data: { employeeId: mitu },
    });
    await tx.userDepartment.create({
      data: { companyId, userId: company.userIds.DEPARTMENT_HEAD!, departmentId: dye },
    });
    return {
      pump: await category('MC-PMP'),
      laptop: await category('IT-LAP'),
      branch: (await tx.branch.findFirstOrThrow({ where: { companyId } })).id,
      dye,
      it,
      mitu,
      karim: await employee('E-2', 'Karim', it),
    };
  });
  admin = await test.signIn('ASKS', 'SUPER_ADMIN');
  manager = await test.signIn('ASKS', 'ASSET_MANAGER');
  head = await test.signIn('ASKS', 'DEPARTMENT_HEAD');
  store = await test.signIn('ASKS', 'STORE');
  user = await test.signIn('ASKS', 'GENERAL_USER');
  stranger = await test.signIn('ARIVAL', 'ASSET_MANAGER');
});
afterAll(() => test?.app.close());

describe('Requisition (FR-35)', () => {
  it('goes from the question to the desk', async () => {
    const [first, second] = [await newAsset(), await newAsset()];
    const pump = await newAsset({ name: 'Pump', categoryId: ids.pump });
    // Whatever a general user sends, they ask for themselves.
    const row = await askAndRead(user, {
      departmentId: ids.it,
      employeeId: ids.karim,
      items: [{ categoryId: ids.laptop, quantity: 2 }],
    });
    expect(row).toMatchObject({ status: 'PENDING', department: 'Dyeing', employee: 'Mitu Rani' });
    await step(user, row, 'decide', YES).expect(403);
    await step(store, row, 'issue', { items: [{ itemId: row.items[0]!.id, assetId: first.id }] })
      // It waits for the yes first.
      .expect(409);
    expect((await alerts(head)).requisitions).toBe(1);
    expect((await alerts(store)).requisitions).toBe(0);
    await step(head, row, 'decide', YES).expect(204);
    await step(head, row, 'decide', YES).expect(409);
    expect((await alerts(store)).requisitions).toBe(1);

    const options = (await store.get(`/api/requisitions/${row.id}/assets`).expect(200))
      .body as IssueOption[];
    expect(options.map(({ id }) => id).toSorted()).toEqual([first.id, second.id].toSorted());
    const itemId = row.items[0]!.id;
    await step(store, row, 'issue', { items: [{ itemId, assetId: pump.id }] }).expect(400);
    await step(store, row, 'issue', { items: [{ itemId, assetId: first.id }] }).expect(204);
    expect((await read(row.requisitionNo)).status).toBe('APPROVED');
    await step(store, row, 'issue', { items: [{ itemId, assetId: first.id }] }).expect(400);
    await step(store, row, 'issue', { items: [{ itemId, assetId: second.id }] }).expect(204);

    const done = await read(row.requisitionNo, user);
    expect(done.status).toBe('DONE');
    expect(done.items[0]!.issued).toHaveLength(2);
    expect(await readAsset(first.assetCode)).toMatchObject({
      status: 'ACTIVE',
      department: { name: 'Dyeing' },
      employee: { name: 'Mitu Rani' },
    });
    const paper = await manager.get(`/api/transfers/${done.items[0]!.issued[0]!.paperNo}`);
    expect(paper.body).toMatchObject({ status: 'DONE', to: { employee: 'Mitu Rani' } });
  });

  it('does not give more than was asked, all or nothing', async () => {
    const [a, b] = [await newAsset(), await newAsset()];
    const row = await askAndRead(manager, { departmentId: ids.it });
    await step(admin, row, 'decide', YES).expect(204);
    const itemId = row.items[0]!.id;
    const both = [a, b].map(({ id: assetId }) => ({ itemId, assetId }));
    await step(store, row, 'issue', { items: both }).expect(409);
    expect((await readAsset(a.assetCode)).status).toBe('IN_STOCK');
    // Two people press the button at the same moment.
    const answers = await Promise.all(
      both.map((item) => step(store, row, 'issue', { items: [item] })),
    );
    expect(answers.map(({ status }) => status).toSorted()).toEqual([204, 409]);
  });

  it('checks who asks, who decides, and who sees it', async () => {
    const row = await askAndRead(manager, { departmentId: ids.it, employeeId: ids.karim });
    expect((await step(manager, row, 'decide', YES).expect(403)).body.code).toBe('OWN_REQUEST');
    await user.get(`/api/requisitions/${row.requisitionNo}`).expect(404);
    await head.get(`/api/requisitions/${row.requisitionNo}`).expect(404);
    await stranger.get(`/api/requisitions/${row.requisitionNo}`).expect(404);
    await step(stranger, row, 'decide', YES).expect(404);
    await step(user, row, 'cancel').expect(404);
    await step(admin, row, 'decide', { isApproved: false }).expect(400);
    await step(admin, row, 'decide', { isApproved: false, note: 'No budget' }).expect(204);
    expect(await read(row.requisitionNo)).toMatchObject({
      status: 'REJECTED',
      decisionNote: 'No budget',
      actions: [],
    });
    await ask(manager).expect(400);
    await ask(manager, { departmentId: ids.dye, employeeId: ids.karim }).expect(400);
    await ask(head, { departmentId: ids.it }).expect(400);
    const line = { categoryId: ids.laptop, quantity: 1 };
    await ask(user, { items: [line, line] }).expect(400);
    const mine = await askAndRead(user);
    await step(user, mine, 'cancel').expect(204);
    const { body } = await user.get('/api/requisitions').expect(200);
    expect((body as RequisitionList).items.every((item) => item.employee === 'Mitu Rani')).toBe(
      true,
    );
  });

  it('can end without giving everything', async () => {
    const row = await askAndRead(user, { items: [{ categoryId: ids.pump, quantity: 3 }] });
    await step(manager, row, 'decide', YES).expect(204);
    await step(store, row, 'finish', { note: 'None left' }).expect(204);
    expect(await read(row.requisitionNo)).toMatchObject({
      status: 'DONE',
      finishNote: 'None left',
    });
  });
});

describe('Loan (FR-36)', () => {
  it('needs a day, and comes back to the stock', async () => {
    await ask(user, { kind: 'LOAN' }).expect(400);
    await ask(user, { kind: 'LOAN', returnBy: inDays(-1) }).expect(400);
    const row = await askAndRead(user, { kind: 'LOAN', returnBy: inDays(3) });
    await step(manager, row, 'decide', YES).expect(204);
    const laptop = await newAsset();
    await step(store, row, 'issue', {
      items: [{ itemId: row.items[0]!.id, assetId: laptop.id }],
    }).expect(204);
    // Lent, so it still belongs to IT.
    expect(await readAsset(laptop.assetCode)).toMatchObject({
      department: { name: 'IT' },
      employee: { name: 'Mitu Rani' },
    });
    const loans = async (kind: string) =>
      (await store.get(`/api/standby?kind=${kind}`).expect(200)).body as LoanList;
    expect((await loans('STANDBY')).total).toBe(0);
    const [loan] = (await loans('REQUEST')).items;
    expect(loan).toMatchObject({ status: 'OUT', returnBy: inDays(3), employee: 'Mitu Rani' });
    expect((await alerts(store)).dueLoans).toBe(0);
    await test.db.forCompany(companyId, (tx) =>
      tx.assetLoan.updateMany({
        where: { companyId, id: loan!.id },
        data: { returnBy: new Date(inDays(-1)) },
      }),
    );
    expect((await alerts(store)).dueLoans).toBe(1);
    await user.post(`/api/standby/${loan!.id}/return`).send({}).expect(403);
    await store.post(`/api/standby/${loan!.id}/return`).send({}).expect(204);
    expect(await readAsset(laptop.assetCode)).toMatchObject({ status: 'IN_STOCK', employee: null });
  });
});

describe('Software license (FR-37)', () => {
  const office = { name: 'Office', seats: 1, expiresOn: inDays(10), licenseKey: 'AAAA-BBBB' };
  const find = async (id: string) =>
    (await manager.get(`/api/licenses/${id}`).expect(200)).body as LicenseDetail;
  let id: string;

  it('keeps the key secret', async () => {
    id = (await manager.post('/api/licenses').send(office).expect(201)).body.id as string;
    const license = await find(id);
    expect(license).toMatchObject({ hasKey: true, state: 'ENDING', daysLeft: 10, used: 0 });
    expect(JSON.stringify(license)).not.toContain('AAAA');
    const saved = await test.db.forCompany(companyId, (tx) =>
      tx.softwareLicense.findFirstOrThrow({ where: { companyId, id } }),
    );
    expect(saved.licenseKey).not.toContain('AAAA');
    const shown = await manager.post(`/api/licenses/${id}/show-key`).expect(200);
    expect(shown.body.licenseKey).toBe('AAAA-BBBB');
    const log = await admin.get('/api/audit-logs?entity=license').expect(200);
    expect(JSON.stringify(log.body)).not.toContain('AAAA');
    // Without a key in the form the old one stays.
    await manager
      .put(`/api/licenses/${id}`)
      .send({ ...office, licenseKey: undefined, note: 'x' })
      .expect(204);
    expect((await find(id)).hasKey).toBe(true);
    await manager.post('/api/licenses').send(office).expect(409);
  });

  it('counts who uses it and stops when it is full', async () => {
    const give = (body: object) => manager.post(`/api/licenses/${id}/users`).send(body);
    await give({}).expect(400);
    const answers = await Promise.all([
      give({ employeeId: ids.mitu }),
      give({ employeeId: ids.karim }),
    ]);
    expect(answers.map(({ status }) => status).toSorted()).toEqual([204, 409]);
    const { used, users } = await find(id);
    expect(used).toBe(1);
    await manager
      .put(`/api/licenses/${id}`)
      .send({ ...office, seats: 0 })
      .expect(400);
    await manager.post(`/api/licenses/users/${users[0]!.id}/end`).expect(204);
    await manager.post(`/api/licenses/users/${users[0]!.id}/end`).expect(409);
    expect((await find(id)).used).toBe(0);
    const laptop = await newAsset();
    await give({ assetId: laptop.id }).expect(204);
    expect((await find(id)).users[0]!.asset!.assetCode).toBe(laptop.assetCode);
  });

  it('warns before the end, and is closed to others', async () => {
    expect((await alerts(manager)).licenses).toBe(1);
    await manager.post('/api/licenses').send({ name: 'Free tool', seats: 5 }).expect(201);
    await manager
      .post('/api/licenses')
      .send({ name: 'Old CAD', seats: 5, expiresOn: inDays(-2) })
      .expect(201);
    const { counts } = (await manager.get('/api/licenses').expect(200)).body as LicenseList;
    expect(counts).toEqual({ VALID: 1, ENDING: 1, ENDED: 1, OFF: 0 });
    expect((await alerts(manager)).licenses).toBe(2);
    await user.get('/api/licenses').expect(403);
    await stranger.get(`/api/licenses/${id}`).expect(404);
    await stranger.post(`/api/licenses/${id}/show-key`).expect(404);
  });
});
