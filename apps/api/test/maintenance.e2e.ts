import {
  nextTurn,
  type AlertCounts,
  type AssetDetail,
  type AssetRepairs,
  type ExpiringList,
  type ScheduleList,
  type TicketDetail,
} from '@ams/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { dayInDhaka } from '../src/common/day.js';
import { downtimeMinutes } from '../src/common/downtime.js';
import { SchedulesService } from '../src/modules/maintenance/schedules.service.js';
import { startApp, type TestApp } from './helpers.js';

type Agent = ReturnType<TestApp['agent']>;
const DAY = 86_400_000;
const inDays = (days: number) => dayInDhaka(new Date(Date.now() + days * DAY));

let test: TestApp;
let companyId: string;
let technicianId: string;
let categoryId: string;
let branchId: string;
let departmentId: string;
let supplierId: string;
let admin: Agent;
let manager: Agent;
let technician: Agent;
let user: Agent;
let stranger: Agent;

const newAsset = async (values: object = {}) =>
  (
    await manager
      .post('/api/assets')
      .send({ name: 'Pump', categoryId, branchId, departmentId, status: 'ACTIVE', ...values })
      .expect(201)
  ).body as { id: string; assetCode: string };
const read = async (code: string) =>
  (await manager.get(`/api/assets/${code}`).expect(200)).body as AssetDetail;
const plan = (assetId: string, values: object = {}) => ({
  assetId,
  title: 'Oil change',
  every: 1,
  unit: 'MONTH',
  nextOn: inDays(0),
  ...values,
});
const plans = async (search: string) =>
  (
    (await manager.get(`/api/maintenance/schedules?search=${search}`).expect(200))
      .body as ScheduleList
  ).items;
const openDue = () => test.app.get(SchedulesService).openDueTickets(companyId);
const setNextOn = (assetId: string, day: string) =>
  test.db.forCompany(companyId, (tx) =>
    tx.maintenanceSchedule.updateMany({
      where: { companyId, assetId },
      data: { nextOn: new Date(day), startOn: new Date(day) },
    }),
  );

beforeAll(async () => {
  test = await startApp();
  const company = await test.createCompany('SERVICE', [
    'SUPER_ADMIN',
    'ASSET_MANAGER',
    'TECHNICIAN',
    'GENERAL_USER',
  ]);
  await test.createCompany('SRIVAL', ['ASSET_MANAGER']);
  companyId = company.id;
  technicianId = company.userIds.TECHNICIAN!;
  await test.db.forCompany(companyId, async (tx) => {
    categoryId = (
      await tx.category.findFirstOrThrow({ where: { companyId, codePrefix: 'MC-PMP' } })
    ).id;
    branchId = (await tx.branch.findFirstOrThrow({ where: { companyId } })).id;
    departmentId = (
      await tx.department.create({ data: { companyId, code: 'DYE', name: 'Dyeing' } })
    ).id;
    supplierId = (await tx.supplier.create({ data: { companyId, name: 'Care', phone: '017' } })).id;
  });
  admin = await test.signIn('SERVICE', 'SUPER_ADMIN');
  manager = await test.signIn('SERVICE', 'ASSET_MANAGER');
  technician = await test.signIn('SERVICE', 'TECHNICIAN');
  user = await test.signIn('SERVICE', 'GENERAL_USER');
  stranger = await test.signIn('SRIVAL', 'ASSET_MANAGER');
});
afterAll(() => test.app.close());

describe('servicing plans', () => {
  it('counts the turns from the first day and leaves out missed ones', () => {
    expect(nextTurn('2026-01-31', 1, 'MONTH', '2026-01-31')).toBe('2026-02-28');
    expect(nextTurn('2026-01-31', 1, 'MONTH', '2026-02-28')).toBe('2026-03-31');
    expect(nextTurn('2026-01-01', 2, 'WEEK', '2026-02-10')).toBe('2026-02-12');
    expect(nextTurn('2026-01-01', 10, 'DAY', '2026-01-10')).toBe('2026-01-11');
    expect(nextTurn('2024-02-29', 12, 'MONTH', '2024-03-01')).toBe('2025-02-28');
  });

  it('opens one ticket on its day, for the technician of the plan', async () => {
    const asset = await newAsset();
    await manager
      .post('/api/maintenance/schedules')
      .send(plan(asset.id, { technicianId, instructions: 'Use ISO 46' }))
      .expect(201);
    // Two servers at the same moment.
    const [first, second] = await Promise.all([openDue(), openDue()]);
    expect([...first, ...second]).toHaveLength(1);
    expect(await openDue()).toEqual([]);

    const [row] = await plans(asset.assetCode);
    expect(row).toMatchObject({
      nextOn: nextTurn(inDays(0), 1, 'MONTH', inDays(0)),
      lastTicket: { ticketNo: [...first, ...second][0], isDone: false },
    });
    expect((await read(asset.assetCode)).nextServiceOn).toBe(row!.nextOn);
    const { body } = await technician.get(`/api/tickets/${row!.lastTicket!.ticketNo}`).expect(200);
    const ticket = body as TicketDetail;
    expect(ticket).toMatchObject({
      status: 'ASSIGNED',
      description: 'Oil change\nUse ISO 46',
      problem: { name: 'Regular servicing' },
      assignedTo: { id: technicianId },
    });
    expect(ticket.logs.map(({ event, user: by }) => [event, by])).toEqual([
      ['OPENED', null],
      ['ASSIGNED', null],
    ]);

    // Still open on the next turn: no second ticket, but the plan moves on.
    await setNextOn(asset.id, inDays(-1));
    expect(await openDue()).toEqual([]);
    expect((await plans(asset.assetCode))[0]!.nextOn > inDays(0)).toBe(true);

    // Planned work costs money but is no breakdown.
    for (const [agent, path, sent] of [
      [technician, 'start', {}],
      [
        technician,
        'report',
        { diagnosis: 'Fine', workDone: 'Done', labourCost: 300, otherCost: 0, parts: [] },
      ],
      [technician, 'resolve', {}],
      [manager, 'confirm', {}],
    ] as const) {
      const url = `/api/tickets/${ticket.id}/${path}`;
      await (path === 'report' ? agent.put(url) : agent.post(url)).send(sent).expect(204);
    }
    const repairs = (await manager.get(`/api/assets/${asset.id}/repairs`).expect(200))
      .body as AssetRepairs;
    expect(repairs).toMatchObject({ repairCost: '300', repairsLastYear: 0 });
  });

  it('waits on the board without a technician, and stops when switched off', async () => {
    const asset = await newAsset();
    await manager.post('/api/maintenance/schedules').send(plan(asset.id)).expect(201);
    const [row] = await plans(asset.assetCode);
    await manager
      .put(`/api/maintenance/schedules/${row!.id}`)
      .send(plan(asset.id, { isActive: false }))
      .expect(204);
    expect(await openDue()).toEqual([]);
    await manager.put(`/api/maintenance/schedules/${row!.id}`).send(plan(asset.id)).expect(204);
    const [ticketNo] = await openDue();
    const { body } = await manager.get(`/api/tickets/${ticketNo}`).expect(200);
    expect(body).toMatchObject({ status: 'OPEN', assignedTo: null });
  });

  it('refuses wrong plans and wrong people', async () => {
    const asset = await newAsset();
    const send = (agent: Agent, values: object) =>
      agent.post('/api/maintenance/schedules').send(plan(asset.id, values));
    await send(manager, { nextOn: inDays(-1) }).expect(400);
    await send(manager, { every: 0 }).expect(400);
    await send(manager, { technicianId: asset.id }).expect(400);
    await send(user, {}).expect(403);
    await send(stranger, {}).expect(404);
    await technician.get('/api/maintenance/schedules').expect(403);
    await user.get('/api/maintenance/expiring').expect(403);
  });
});

describe('warranty and yearly contract', () => {
  it('warns 30 days before, with the right supplier', async () => {
    const alerts = async () => ((await manager.get('/api/alerts')).body as AlertCounts).expiring;
    const before = await alerts();
    const soon = await newAsset({ warrantyEnd: inDays(30), supplierId });
    const contract = await newAsset({ amcEnd: inDays(0), amcSupplierId: supplierId });
    await newAsset({ warrantyEnd: inDays(31), amcEnd: inDays(-1) });
    expect(await alerts()).toBe(before + 2);
    const { body } = await manager.get('/api/maintenance/expiring').expect(200);
    const list = body as ExpiringList;
    expect(list.days).toBe(30);
    expect(list.items).toEqual([
      expect.objectContaining({ kind: 'AMC', assetCode: contract.assetCode, daysLeft: 0 }),
      expect.objectContaining({
        kind: 'WARRANTY',
        assetCode: soon.assetCode,
        daysLeft: 30,
        supplier: { name: 'Care', phone: '017' },
      }),
    ]);
  });
});

describe('value and downtime', () => {
  it('takes the rate of the category off in a straight line', async () => {
    const { body } = await admin.get('/api/master/categories?search=MC-PMP').expect(200);
    const category = body.items[0];
    const save = (depreciationRate: unknown) =>
      admin
        .put(`/api/master/categories/${categoryId}`)
        .send({ codePrefix: category.codePrefix, name: category.name, depreciationRate });
    const half = await newAsset({ purchasePrice: 100_000, purchaseDate: inDays(-365) });
    const old = await newAsset({ purchasePrice: 100_000, purchaseDate: inDays(-3650) });
    expect((await read(half.assetCode)).currentValue).toBeNull();
    await save(0).expect(400);
    await save(101).expect(400);
    await save('12.5').expect(200);
    expect(await read(half.assetCode)).toMatchObject({
      currentValue: '87500',
      depreciationRate: '12.5',
    });
    expect((await read(old.assetCode)).currentValue).toBe('0');
  });

  it('counts the hours an asset was out of use, and an overlap once', () => {
    const at = (hour: number) => new Date(Date.UTC(2026, 0, 1, hour));
    const ticket = (values: object) => ({
      priority: 'NORMAL' as const,
      createdAt: at(0),
      resolvedAt: null,
      closedAt: null,
      report: null,
      ...values,
    });
    const minutes = (...rows: object[]) => downtimeMinutes(rows.map(ticket), at(0), at(24));
    expect(minutes({ report: { startedAt: at(4) }, resolvedAt: at(6), closedAt: at(9) })).toBe(120);
    expect(minutes({ priority: 'URGENT', report: { startedAt: at(4) }, resolvedAt: at(6) })).toBe(
      360,
    );
    expect(minutes({ priority: 'URGENT', createdAt: at(20) })).toBe(240);
    expect(minutes({ priority: 'URGENT', closedAt: at(5) })).toBe(0);
    expect(minutes({})).toBe(0);
    expect(
      minutes(
        { report: { startedAt: at(2) }, resolvedAt: at(8) },
        { report: { startedAt: at(4) }, resolvedAt: at(6) },
        { report: { startedAt: at(7) }, resolvedAt: at(10) },
      ),
    ).toBe(480);
  });
});
