import type { Dashboard, ReportResult } from '@ams/shared';
import { readSheet } from 'read-excel-file/node';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './helpers.js';

type Agent = ReturnType<TestApp['agent']>;

const DAY = 86_400_000;
const at = (daysAgo: number) => new Date(Date.now() - daysAgo * DAY);
const day = (daysAgo: number) =>
  at(daysAgo).toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });

let test: TestApp;
let companyId: string;
let ids: Record<'dye' | 'it' | 'pump' | 'laptop' | 'branch', string>;
let manager: Agent;
let head: Agent;
let technician: Agent;
let store: Agent;
let user: Agent;
let stranger: Agent;

const run = async (agent: Agent, key: string, filter: Record<string, string> = {}) =>
  (await agent.get(`/api/reports/${key}`).query(filter).expect(200)).body as ReportResult;
const download = (agent: Agent, query: Record<string, string>) =>
  agent
    .get('/api/reports/export')
    .query(query)
    .buffer()
    .parse((response, done) => {
      const chunks: Buffer[] = [];
      response.on('data', (chunk: Buffer) => chunks.push(chunk));
      response.on('end', () => done(null, Buffer.concat(chunks)));
    });

beforeAll(async () => {
  test = await startApp();
  const roles = [
    'ASSET_MANAGER',
    'DEPARTMENT_HEAD',
    'TECHNICIAN',
    'STORE',
    'GENERAL_USER',
  ] as const;
  const company = await test.createCompany('REPORT', [...roles]);
  await test.createCompany('RPRIVAL', ['ASSET_MANAGER']);
  companyId = company.id;
  ids = await test.db.forCompany(companyId, async (tx) => {
    const category = async (codePrefix: string) =>
      (await tx.category.findFirstOrThrow({ where: { companyId, codePrefix } })).id;
    const department = async (code: string, name: string) =>
      (await tx.department.create({ data: { companyId, code, name } })).id;
    const found = {
      dye: await department('DYE', 'Dyeing'),
      it: await department('IT', 'IT'),
      pump: await category('MC-PMP'),
      laptop: await category('IT-LAP'),
      branch: (await tx.branch.findFirstOrThrow({ where: { companyId } })).id,
    };
    await tx.userDepartment.create({
      data: { companyId, userId: company.userIds.DEPARTMENT_HEAD!, departmentId: found.dye },
    });

    const asset = async (
      assetCode: string,
      departmentId: string,
      categoryId: string,
      purchasePrice: number | null,
      status: 'ACTIVE' | 'LOST' | 'SCRAPPED' = 'ACTIVE',
    ) =>
      (
        await tx.asset.create({
          data: {
            companyId,
            assetCode,
            name: `=${assetCode}`,
            brand: 'Pedrollo',
            departmentId,
            categoryId,
            purchasePrice,
            status,
            branchId: found.branch,
            purchaseDate: new Date('2024-01-10'),
          },
        })
      ).id;
    const pump = await asset('MC-PMP-90001', found.dye, found.pump, 10_000);
    const laptop = await asset('IT-LAP-90001', found.it, found.laptop, 100_000);
    await asset('IT-LAP-90002', found.it, found.laptop, null, 'LOST');
    await asset('IT-LAP-90003', found.it, found.laptop, 50_000, 'SCRAPPED');

    const seal = await tx.part.create({
      data: { companyId, partNo: 'PT-90001', name: 'Seal X', unit: 'pcs', lastPrice: 100 },
    });
    let number = 90_000;
    /** With `cost` the repair is finished: labour of that amount and two seals of 100.50. */
    const ticket = async (
      assetId: string,
      departmentId: string,
      categoryId: string,
      daysAgo: number,
      cost: number | null,
    ) => {
      number += 1;
      const problem = await tx.problemType.findFirstOrThrow({
        where: { companyId, categoryId },
        orderBy: { name: 'asc' },
      });
      const isDone = cost !== null;
      const { id } = await tx.ticket.create({
        data: {
          companyId,
          assetId,
          departmentId,
          ticketNo: `TKT-${number}`,
          problemTypeId: problem.id,
          raisedById: company.userIds.GENERAL_USER!,
          status: isDone ? 'CLOSED' : 'OPEN',
          createdAt: at(daysAgo),
          dueAt: at(daysAgo - 2),
          ...(isDone && { pausedAt: at(daysAgo), resolvedAt: at(daysAgo), closedAt: at(daysAgo) }),
        },
      });
      if (!isDone) return;
      await tx.serviceReport.create({
        data: {
          companyId,
          ticketId: id,
          technicianId: company.userIds.TECHNICIAN!,
          reportNo: `SR-${number}`,
          labourCost: cost,
          totalCost: cost + 201,
          startedAt: at(daysAgo),
          finishedAt: at(daysAgo),
          parts: { create: { partId: seal.id, quantity: 2, unitPrice: 100.5 } },
        },
      });
    };
    await ticket(pump, found.dye, found.pump, 400, 5000);
    await ticket(pump, found.dye, found.pump, 20, 1000);
    await ticket(laptop, found.it, found.laptop, 10, 3000);
    await ticket(laptop, found.it, found.laptop, 5, null);
    return found;
  });
  manager = await test.signIn('REPORT', 'ASSET_MANAGER');
  head = await test.signIn('REPORT', 'DEPARTMENT_HEAD');
  technician = await test.signIn('REPORT', 'TECHNICIAN');
  store = await test.signIn('REPORT', 'STORE');
  user = await test.signIn('REPORT', 'GENERAL_USER');
  stranger = await test.signIn('RPRIVAL', 'ASSET_MANAGER');
});
afterAll(() => test.app.close());

describe('reports', () => {
  it('counts assets and their value', async () => {
    const { rows, sums } = await run(manager, 'department-assets');
    expect(rows).toMatchObject([
      { department: 'Dyeing', category: 'Pump', total: 1, active: 1, value: '10000' },
      { department: 'IT', total: 3, active: 1, damagedOrLost: 1, scrapped: 1, value: '150000' },
    ]);
    expect(sums).toMatchObject({ total: 4, value: '160000' });
    const value = await run(manager, 'asset-value');
    expect(value.rows[0]).toMatchObject({ withoutPrice: 1, averagePrice: '75000', share: 94 });
    const { rows: none } = await run(manager, 'asset-value', { from: '2025-01-01' });
    expect(none).toEqual([]);
  });

  it('agrees with the service reports', async () => {
    const period = { from: day(30), to: day(0) };
    const costs = await run(manager, 'department-costs', period);
    expect(costs.rows).toMatchObject([
      { department: 'IT', partsCost: '201', labourCost: '3000', repairCost: '3201' },
      { department: 'Dyeing', otherCost: '0', repairCost: '1201' },
    ]);
    const list = await run(manager, 'service-report-list', period);
    expect(list.sums.repairCost).toBe('4402');
    expect(costs.sums.repairCost).toBe('4402');
    expect((await run(manager, 'problems', period)).sums).toEqual({
      tickets: 3,
      repairCost: '4402',
    });
    const parts = await run(manager, 'parts', period);
    expect(parts.rows).toMatchObject([
      { part: 'Seal X', quantity: 4, unit: 'pcs', repairs: 2, cost: '402' },
    ]);
  });

  it('advises with the whole life of the asset', async () => {
    const { rows } = await run(manager, 'breakdowns', { from: day(30) });
    // 1,201 in the period, but 6,402 of 10,000 until now.
    expect(rows.find(({ code }) => code === 'MC-PMP-90001')).toMatchObject({
      repairs: 1,
      repairCost: '1201',
      ofPrice: 64,
      advice: 'REPLACE',
    });
    expect(rows.find(({ code }) => code === 'IT-LAP-90001')).toMatchObject({ advice: 'REPAIR' });
    const { rows: total } = await run(manager, 'total-cost', { categoryId: ids.pump });
    expect(total).toMatchObject([
      { brand: 'Pedrollo', model: null, value: '10000', repairCost: '6402', totalCost: '16402' },
    ]);
  });

  it('counts tickets of each day', async () => {
    const { rows } = await run(manager, 'daily-tickets', { from: day(12), to: day(0) });
    expect(rows).toHaveLength(13);
    expect(rows[0]).toMatchObject({ day: day(0), opened: 0, pending: 1, overdue: 1 });
    expect(rows[4]).toMatchObject({ day: day(4), pending: 1, overdue: 0 });
    expect(rows[5]).toMatchObject({ day: day(5), opened: 1, closed: 0, pending: 1 });
    expect(rows[10]).toMatchObject({ day: day(10), opened: 1, closed: 1, pending: 0 });
    expect((await run(manager, 'daily-tickets', { from: '2020-01-01' })).rows).toHaveLength(366);
  });

  it('filters, and shows a department head only the own departments', async () => {
    const { rows } = await run(manager, 'department-assets', { departmentId: ids.it });
    expect(rows).toHaveLength(1);
    expect((await run(head, 'department-assets')).rows).toMatchObject([{ department: 'Dyeing' }]);
    expect((await run(head, 'department-assets', { departmentId: ids.it })).rows).toEqual([]);
    expect((await run(head, 'department-costs')).rows).toMatchObject([{ department: 'Dyeing' }]);
    for (const key of ['department-assets', 'problems', 'total-cost', 'vendors', 'stock-list']) {
      const { rows: other } = await run(stranger, key);
      expect(JSON.stringify(other)).not.toMatch(/9000|Seal X/);
    }
    await manager.get('/api/reports/unknown').expect(400);
    await manager.get('/api/reports/problems?from=yesterday').expect(400);
  });

  it('needs the permission of the module', async () => {
    await technician.get('/api/reports/problems').expect(403);
    await user.get('/api/reports/department-assets').expect(403);
    await store.get('/api/reports/stock-list').expect(200);
    await store.get('/api/reports/export?reports=stock-list').expect(200);
    await store.get('/api/reports/export?reports=stock-list,problems').expect(403);
    await technician.get('/api/reports/export?reports=asset-list').expect(403);
    await test.agent().get('/api/dashboard').expect(401);
  });

  it('writes Excel files with real numbers and no formulas', async () => {
    const { body } = await download(manager, {
      reports: 'department-costs,asset-list',
      from: '2024-01-01',
    }).expect(200);
    const costs = await readSheet(body as Buffer, 'Repair cost by department');
    expect(costs[0]).toContain('Repair cost (৳)');
    expect(costs.at(-1)![0]).toBe('Total');
    expect(typeof costs[1]!.at(-1)).toBe('number');
    const assets = await readSheet(body as Buffer, 'Assets');
    expect(assets.some((row) => row.includes('=MC-PMP-90001'))).toBe(true);
    expect(assets.flat()).toContain('Lost');
    expect(assets[1]!.some((cell) => cell instanceof Date)).toBe(true);
  });

  it('uses the language of the user', async () => {
    await head.patch('/api/auth/me/preferences').send({ locale: 'bn', theme: 'light' }).expect(204);
    const { body } = await download(head, { reports: 'department-assets' }).expect(200);
    expect((await readSheet(body as Buffer))[0]).toContain('ডিপার্টমেন্ট');
  });
});

describe('dashboard', () => {
  const find = async (agent: Agent) =>
    (await agent.get('/api/dashboard').expect(200)).body as Dashboard;

  it('shows each role its own numbers', async () => {
    const all = await find(manager);
    expect(all.assets).toMatchObject({ total: 4, value: '160000' });
    expect(all.assets!.statusCounts).toMatchObject({ ACTIVE: 2, LOST: 1, SCRAPPED: 1 });
    expect(all.repairCosts).toHaveLength(6);
    expect(all.repairCosts!.reduce((sum, { cost }) => sum + Number(cost), 0)).toBe(4402);
    expect(all.replace).toEqual([
      { assetCode: 'MC-PMP-90001', name: '=MC-PMP-90001', costPercent: 64, repairs: 2 },
    ]);
    expect(all.ticketsToday).toEqual({ opened: 0, closed: 0 });

    expect((await find(head)).assets!.departments).toMatchObject([{ name: 'Dyeing', total: 1 }]);
    for (const agent of [technician, user]) {
      expect(await find(agent)).toMatchObject({ assets: null, repairCosts: null, replace: null });
    }
    expect((await find(store)).assets).toBeNull();
    expect((await find(stranger)).assets).toMatchObject({ total: 0 });
  });
});
