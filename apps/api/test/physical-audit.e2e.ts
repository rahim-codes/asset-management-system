import {
  assetCodeOf,
  type AssetDetail,
  type AuditItemList,
  type AuditItemRow,
  type PhysicalAuditRow,
  type ReportResult,
} from '@ams/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { dayInDhaka } from '../src/common/day.js';
import { startApp, type TestApp } from './helpers.js';

type Agent = ReturnType<TestApp['agent']>;

let test: TestApp;
let companyId: string;
let categoryId: string;
let branchId: string;
let dyeing: string;
let knitting: string;
let floor: string;
let store: string;
let admin: Agent;
let manager: Agent;
let head: Agent;
let user: Agent;
let stranger: Agent;
const codes: Record<string, { id: string; assetCode: string }> = {};
let audit: PhysicalAuditRow;

const newAsset = async (key: string, values: object = {}) => {
  codes[key] = (
    await manager
      .post('/api/assets')
      .send({ name: key, categoryId, branchId, departmentId: dyeing, status: 'ACTIVE', ...values })
      .expect(201)
  ).body as AssetDetail;
};
const begin = async (agent: Agent, values: object) =>
  (
    await agent
      .post('/api/physical-audits')
      .send({ title: 'Year end', ...values })
      .expect(201)
  ).body as { auditNo: string };
const read = async (auditNo: string) =>
  (await manager.get(`/api/physical-audits/${auditNo}`).expect(200)).body as PhysicalAuditRow;
const scan = (agent: Agent, code: string, values: object = {}) =>
  agent.post(`/api/physical-audits/${audit.id}/scan`).send({ code, ...values });
const report = async (key: string, filter: object = {}) =>
  ((await manager.get(`/api/reports/${key}`).query(filter).expect(200)).body as ReportResult).rows;

beforeAll(async () => {
  test = await startApp();
  const company = await test.createCompany('COUNT', [
    'SUPER_ADMIN',
    'ASSET_MANAGER',
    'DEPARTMENT_HEAD',
    'GENERAL_USER',
  ]);
  await test.createCompany('CRIVAL', ['ASSET_MANAGER']);
  companyId = company.id;
  await test.db.forCompany(companyId, async (tx) => {
    categoryId = (
      await tx.category.findFirstOrThrow({ where: { companyId, codePrefix: 'MC-PMP' } })
    ).id;
    await tx.category.update({
      where: { companyId_id: { companyId, id: categoryId } },
      data: { depreciationRate: 100 },
    });
    branchId = (await tx.branch.findFirstOrThrow({ where: { companyId } })).id;
    const department = (code: string, name: string) =>
      tx.department.create({ data: { companyId, code, name } });
    dyeing = (await department('DYE', 'Dyeing')).id;
    knitting = (await department('KNT', 'Knitting')).id;
    const place = (name: string) => tx.location.create({ data: { companyId, branchId, name } });
    floor = (await place('Floor 2')).id;
    store = (await place('Store room')).id;
    await tx.userDepartment.create({
      data: { companyId, userId: company.userIds.DEPARTMENT_HEAD!, departmentId: dyeing },
    });
  });
  admin = await test.signIn('COUNT', 'SUPER_ADMIN');
  manager = await test.signIn('COUNT', 'ASSET_MANAGER');
  head = await test.signIn('COUNT', 'DEPARTMENT_HEAD');
  user = await test.signIn('COUNT', 'GENERAL_USER');
  stranger = await test.signIn('CRIVAL', 'ASSET_MANAGER');
  await newAsset('here', { locationId: floor });
  await newAsset('moved', { locationId: floor });
  await newAsset('lost', { purchasePrice: '1000', purchaseDate: '2020-01-01' });
  await newAsset('sold');
  await newAsset('other', { departmentId: knitting });
});
afterAll(() => test?.app.close());

describe('Physical audit', () => {
  it('reads the code from what a scanner gives', () => {
    expect(assetCodeOf('https://ams.example.com/assets/IT-LAP-0001')).toBe('IT-LAP-0001');
    expect(assetCodeOf(' it-lap-0001 ')).toBe('IT-LAP-0001');
    expect(assetCodeOf('https://x.com/assets/IT%2D1?a=1')).toBe('IT-1');
    expect(assetCodeOf('%E0%A4%A')).toBe('%E0%A4%A');
  });

  it('writes down what should be there', async () => {
    const { auditNo } = await begin(manager, { departmentId: dyeing });
    audit = await read(auditNo);
    expect(audit).toMatchObject({
      status: 'OPEN',
      department: { name: 'Dyeing' },
      counts: { WAITING: 4, FOUND: 0, WRONG_PLACE: 0, MISSING: 0 },
    });
    // Nothing to count in this place.
    await manager
      .post('/api/physical-audits')
      .send({ title: 'Empty', locationId: store })
      .expect(400);
  });

  it('keeps found, wrong place and not on the list apart', async () => {
    const at = { departmentId: dyeing, locationId: floor };
    const first = await scan(head, `http://localhost/assets/${codes.here!.assetCode}`, at);
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({
      result: 'FOUND',
      isExpected: true,
      place: 'Dyeing, Floor 2',
    });
    const moved = await scan(head, codes.moved!.assetCode.toLowerCase(), {
      ...at,
      locationId: store,
    });
    expect(moved.body).toMatchObject({ result: 'WRONG_PLACE', foundAt: 'Dyeing, Store room' });
    const other = await scan(manager, codes.other!.assetCode, at);
    expect(other.body).toMatchObject({
      result: 'WRONG_PLACE',
      isExpected: false,
      place: 'Knitting',
    });
    await scan(manager, 'NOPE-1').expect(404);
    await scan(manager, '').expect(400);
    // Put back and scanned again: one line, the new result.
    expect((await scan(head, codes.moved!.assetCode, at)).body.result).toBe('FOUND');
    expect(
      (await scan(head, codes.moved!.assetCode, { ...at, locationId: store })).body.result,
    ).toBe('WRONG_PLACE');
    // A phone without internet sends its older scan later. The newer one stays.
    const late = await scan(head, codes.moved!.assetCode, {
      ...at,
      scannedAt: new Date(Date.now() - 3_600_000).toISOString(),
    }).expect(200);
    expect(late.body.result).toBe('WRONG_PLACE');
    // A phone whose clock is ahead writes no time that is still to come.
    const early = await scan(head, codes.here!.assetCode, {
      ...at,
      scannedAt: new Date(Date.now() + 3_600_000).toISOString(),
    }).expect(200);
    expect(Date.parse(early.body.scannedAt)).toBeLessThanOrEqual(Date.now());
    expect((await read(audit.auditNo)).counts).toEqual({
      WAITING: 2,
      FOUND: 1,
      WRONG_PLACE: 2,
      MISSING: 0,
    });
  });

  it('lets only the right people in', async () => {
    await user.get('/api/physical-audits').expect(403);
    await stranger.get(`/api/physical-audits/${audit.auditNo}`).expect(404);
    await scan(stranger, codes.here!.assetCode).expect(404);
    await head.post('/api/physical-audits').send({ title: 'Mine' }).expect(403);
    const { auditNo } = await begin(manager, { departmentId: knitting });
    await head.get(`/api/physical-audits/${auditNo}`).expect(404);
    const { body } = await head.get('/api/physical-audits').expect(200);
    expect(body.items.map((row: PhysicalAuditRow) => row.auditNo)).toEqual([audit.auditNo]);
    const other = await read(auditNo);
    await head.post(`/api/physical-audits/${other.id}/close`).expect(404);
    await manager.post(`/api/physical-audits/${other.id}/cancel`).expect(204);
    await manager.post(`/api/physical-audits/${other.id}/close`).expect(409);
  });

  it('calls the rest missing when it closes', async () => {
    await test.db.forCompany(companyId, (tx) =>
      tx.asset.updateMany({
        where: { companyId, id: codes.sold!.id },
        data: { status: 'SCRAPPED' },
      }),
    );
    await manager.post(`/api/physical-audits/${audit.id}/close`).expect(204);
    await scan(manager, codes.lost!.assetCode).expect(409);
    const closed = await read(audit.auditNo);
    expect(closed.closedBy).toBe('ASSET_MANAGER');
    expect(closed.counts).toEqual({ WAITING: 1, FOUND: 1, WRONG_PLACE: 2, MISSING: 1 });
    const { body } = await manager
      .get(`/api/physical-audits/${audit.auditNo}/items?result=MISSING`)
      .expect(200);
    expect((body as AuditItemList).items.map((item: AuditItemRow) => item.asset.assetCode)).toEqual(
      [codes.lost!.assetCode],
    );
    const log = await admin.get('/api/audit-logs?entity=physical-audit').expect(200);
    expect(log.body.total).toBeGreaterThan(0);
  });
});

describe('Reports about it', () => {
  it('shows the result of each audit and what to look for (RP-11)', async () => {
    expect(await report('audits')).toEqual([
      expect.objectContaining({
        auditNo: audit.auditNo,
        day: dayInDhaka(),
        total: 4,
        found: 1,
        wrongPlace: 2,
        missing: 1,
        foundShare: 25,
      }),
    ]);
    const items = await report('audit-items');
    expect(items).toHaveLength(3);
    expect(await report('audit-items', { departmentId: knitting })).toHaveLength(1);
    expect(await report('audits', { to: '2020-01-01' })).toEqual([]);
  });

  it('shows what was scrapped and for how much (RP-09)', async () => {
    const { body } = await manager
      .post('/api/scraps')
      .send({ assetId: codes.other!.id, reason: 'BROKEN' });
    expect(body.scrapNo).toBeTruthy();
    expect(await report('scraps')).toEqual([]);
    const { items } = (await admin.get('/api/scraps').expect(200)).body as {
      items: { id: string }[];
    };
    await admin.post(`/api/scraps/${items[0]!.id}/decide`).send({ isApproved: true }).expect(204);
    const sale = { price: 150, buyer: 'Iron shop', soldOn: dayInDhaka() };
    await manager.put(`/api/scraps/${items[0]!.id}/sale`).send(sale).expect(204);
    expect(await report('scraps')).toEqual([
      expect.objectContaining({ code: codes.other!.assetCode, reason: 'BROKEN', salePrice: '150' }),
    ]);
  });

  it('shows the value today beside the price (RP-02)', async () => {
    expect(await report('asset-value', { departmentId: dyeing })).toEqual([
      expect.objectContaining({ value: '1000', currentValue: '0', rate: 100 }),
    ]);
  });

  it('counts the hours out of use, by asset and by department (RP-10)', async () => {
    const problem = await test.db.forCompany(companyId, (tx) =>
      tx.problemType.findFirstOrThrow({ where: { companyId, categoryId, isOther: false } }),
    );
    const { body } = await manager
      .post('/api/tickets')
      .send({ assetId: codes.here!.id, problemTypeId: problem.id, priority: 'URGENT' });
    expect(body.ticketNo).toBeTruthy();
    await test.db.forCompany(companyId, (tx) =>
      tx.ticket.updateMany({
        where: { companyId, ticketNo: body.ticketNo },
        data: { createdAt: new Date(Date.now() - 5 * 3_600_000) },
      }),
    );
    expect(await report('downtime')).toEqual([
      expect.objectContaining({ code: codes.here!.assetCode, tickets: 1, hours: 5 }),
    ]);
    expect(await report('department-downtime')).toEqual([
      expect.objectContaining({ department: 'Dyeing', assets: 1, tickets: 1, hours: 5 }),
    ]);
  });

  it('exports all of them', async () => {
    await manager
      .get('/api/reports/export?reports=scraps,downtime,department-downtime,audits,audit-items')
      .expect(200);
  });
});
