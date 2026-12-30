import type {
  AppAlerts,
  BudgetYear,
  CompanySettings,
  Dashboard,
  EarlierSolution,
  MyAlerts,
  ReportResult,
  TelegramLink,
} from '@ams/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { budgetPeriod, budgetYearOf } from '@ams/shared';
import { dayInDhaka } from '../src/common/day.js';
import { DailyAlertJob } from '../src/modules/alerts/daily-alert.job.js';
import { NotificationJob } from '../src/modules/notifications/notification.job.js';
import { TelegramLinkJob } from '../src/modules/notifications/telegram-link.job.js';
import { MonthlySummaryJob } from '../src/modules/reports/monthly-summary.job.js';
import { startMailServer, startPushServer, startTelegramServer } from './fake-servers.js';
import { credentials, startApp, type TestApp } from './helpers.js';

const { MAIL_PORT, PUSH_PORT, TELEGRAM_PORT, TOKEN } = vi.hoisted(() => {
  const values = { MAIL_PORT: 48_025, PUSH_PORT: 48_444, TELEGRAM_PORT: 48_443, TOKEN: '1:test' };
  // Before the app reads its settings.
  process.env.SMTP_URL = `smtp://127.0.0.1:${values.MAIL_PORT}?ignoreTLS=true`;
  process.env.MAIL_FROM = 'Assets <assets@example.com>';
  process.env.TELEGRAM_BOT_TOKEN = values.TOKEN;
  process.env.TELEGRAM_API_URL = `http://127.0.0.1:${values.TELEGRAM_PORT}`;
  process.env.PUSH_API_URL = `http://127.0.0.1:${values.PUSH_PORT}/push`;
  return values;
});

type Agent = ReturnType<TestApp['agent']>;
type Company = Awaited<ReturnType<TestApp['createCompany']>>;

let test: TestApp;
let company: Company;
let mail: Awaited<ReturnType<typeof startMailServer>>;
let telegram: Awaited<ReturnType<typeof startTelegramServer>>;
let push: Awaited<ReturnType<typeof startPushServer>>;
let admin: Agent;
let manager: Agent;
let head: Agent;
let technician: Agent;
let user: Agent;
let ids: Record<'branch' | 'dye' | 'it' | 'pump' | 'laptop' | 'leaking' | 'slow', string>;

const send = () => test.app.get(NotificationJob).run();
const mailed = (address: string) =>
  mail.mails
    .filter(({ to }) => to.includes(address))
    // Long lines and other letters than English are written in a code.
    .map(({ source }) => /^Subject: (.*(?:\n .*)*)/m.exec(source)![1]!);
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
        purchasePrice: 50_000,
        ...values,
      })
      .expect(201)
  ).body as { id: string; assetCode: string };
const raise = async (assetId: string, values: object = {}) =>
  (
    await user
      .post('/api/tickets')
      .send({ assetId, problemTypeId: ids.leaking, ...values })
      .expect(201)
  ).body as { id: string; ticketNo: string };
const act = (agent: Agent, id: string, action: string, body: object = {}) =>
  agent.post(`/api/tickets/${id}/${action}`).send(body);
const work = async (id: string, values: object = {}) => {
  const body = { technicianId: company.userIds.TECHNICIAN, priority: 'NORMAL' };
  await act(manager, id, 'assign', body).expect(204);
  await act(technician, id, 'start').expect(204);
  await technician
    .put(`/api/tickets/${id}/report`)
    .send({
      diagnosis: 'The seal is worn.',
      workDone: 'Changed the seal.',
      labourCost: 1000,
      otherCost: 0,
      parts: [{ partId: null, description: 'Seal 40 mm', quantity: 1, unitPrice: 500 }],
      ...values,
    })
    .expect(204);
};
const solve = async (id: string, values: object = {}) => {
  await work(id, values);
  await act(technician, id, 'resolve').expect(204);
};
const setRules = async (values: Partial<CompanySettings>) => {
  const { body } = await admin.get('/api/settings').expect(200);
  return admin.put('/api/settings').send({ ...body, ...values });
};

beforeAll(async () => {
  mail = await startMailServer(MAIL_PORT);
  telegram = await startTelegramServer(TELEGRAM_PORT, TOKEN);
  push = await startPushServer(PUSH_PORT);
  test = await startApp();
  company = await test.createCompany('TELL', [
    'SUPER_ADMIN',
    'ASSET_MANAGER',
    'DEPARTMENT_HEAD',
    'TECHNICIAN',
    'STORE',
    'GENERAL_USER',
  ]);
  const companyId = company.id;
  ids = await test.db.forCompany(companyId, async (tx) => {
    const category = async (codePrefix: string) =>
      (await tx.category.findFirstOrThrow({ where: { companyId, codePrefix } })).id;
    const department = async (code: string, name: string) =>
      (await tx.department.create({ data: { companyId, code, name } })).id;
    const problem = async (name: string) =>
      (await tx.problemType.create({ data: { companyId, name } })).id;
    const dye = await department('DYE', 'Dyeing');
    await tx.userDepartment.create({
      data: { companyId, userId: company.userIds.DEPARTMENT_HEAD!, departmentId: dye },
    });
    return {
      branch: (await tx.branch.findFirstOrThrow({ where: { companyId } })).id,
      dye,
      it: await department('IT', 'IT'),
      pump: await category('MC-PMP'),
      laptop: await category('IT-LAP'),
      leaking: await problem('Leaks at the seal'),
      slow: await problem('Very slow'),
    };
  });
  admin = await test.signIn('TELL', 'SUPER_ADMIN');
  manager = await test.signIn('TELL', 'ASSET_MANAGER');
  head = await test.signIn('TELL', 'DEPARTMENT_HEAD');
  technician = await test.signIn('TELL', 'TECHNICIAN');
  user = await test.signIn('TELL', 'GENERAL_USER');
});
afterAll(async () => {
  await test?.app.close();
  await mail?.stop();
  await telegram?.stop();
  await push?.stop();
});
beforeEach(async () => {
  await send();
  mail.mails.length = 0;
  telegram.messages.length = 0;
});

describe('Alerts (FR-38)', () => {
  it('tells everybody about their part of a ticket, and nobody else', async () => {
    const pump = await newAsset();
    const ticket = await raise(pump.id, { priority: 'URGENT', description: 'Water on the floor' });
    await send();
    expect(mailed('asset_manager@example.com')).toEqual([`New ticket ${ticket.ticketNo}`]);
    expect(mailed('general_user@example.com')).toEqual([]);
    expect(mailed('store@example.com')).toEqual([]);
    const { source } = mail.mails.find(({ to }) => to[0] === 'asset_manager@example.com')!;
    expect(source).toContain('Water on the floor');
    expect(source).toContain(`http://localhost:3000/tickets/${ticket.ticketNo}`);

    mail.mails.length = 0;
    await solve(ticket.id);
    await send();
    expect(mailed('technician@example.com')).toEqual([`Ticket ${ticket.ticketNo} is yours`]);
    expect(mailed('general_user@example.com')).toEqual([
      `${ticket.ticketNo} is repaired. Does it work?`,
    ]);
    // Each one goes out once.
    mail.mails.length = 0;
    await send();
    expect(mail.mails).toEqual([]);
  });

  it('asks for a yes and tells the answer', async () => {
    const pump = await newAsset();
    const ticket = await raise(pump.id);
    await work(ticket.id, { labourCost: 9000 });
    await act(technician, ticket.id, 'ask-approval', { note: 'New motor' }).expect(204);
    await send();
    const [question] = mailed('department_head@example.com').slice(-1);
    expect(question).toContain('=?UTF-8?');
    mail.mails.length = 0;
    await act(head, ticket.id, 'decide', { isApproved: true, reason: null }).expect(204);
    await send();
    expect(mailed('technician@example.com')).toEqual([`Cost of ${ticket.ticketNo} approved`]);

    mail.mails.length = 0;
    const asked = await user.post('/api/requisitions').send({
      kind: 'PERMANENT',
      reason: 'New colleague',
      items: [{ categoryId: ids.laptop, quantity: 1 }],
    });
    // This user belongs to no employee, so the manager asks.
    expect(asked.status).toBe(400);
    const { requisitionNo } = (
      await manager
        .post('/api/requisitions')
        .send({
          kind: 'PERMANENT',
          reason: 'New colleague',
          departmentId: ids.dye,
          items: [{ categoryId: ids.laptop, quantity: 1 }],
        })
        .expect(201)
    ).body as { requisitionNo: string };
    await send();
    const subject = `Request ${requisitionNo} needs your decision`;
    expect(mailed('department_head@example.com')).toEqual([subject]);
    expect(mailed('asset_manager@example.com')).toEqual([]);
    const { id } = (await manager.get(`/api/requisitions/${requisitionNo}`)).body;
    await head.post(`/api/requisitions/${id}/decide`).send({ isApproved: true }).expect(204);
    await send();
    expect(mailed('asset_manager@example.com')).toEqual([`Request ${requisitionNo} approved`]);
    expect(mailed('store@example.com')).toEqual([`Request ${requisitionNo} can be handed out`]);

    mail.mails.length = 0;
    const old = await newAsset();
    await manager.post('/api/scraps').send({ assetId: old.id, reason: 'BROKEN' }).expect(201);
    const moved = await newAsset();
    await manager
      .post('/api/transfers')
      .send({ assetId: moved.id, toBranchId: ids.branch, toDepartmentId: ids.it, reason: 'Move' })
      .expect(201);
    await send();
    expect(mailed('super_admin@example.com').join()).toMatch(/Scrap request SC-.*Transfer TR-/);
    expect(mailed('asset_manager@example.com')).toEqual([]);
  });

  it('does nothing for a change that failed', async () => {
    const pump = await newAsset();
    await raise(pump.id);
    await user.post('/api/tickets').send({ assetId: pump.id, problemTypeId: pump.id }).expect(400);
    await send();
    expect(mailed('asset_manager@example.com')).toHaveLength(1);
  });

  it('tries again when the mail server is down, and stops after a while', async () => {
    mail.state.refuses = true;
    await user.post('/api/my-alerts/test').expect(204);
    await send();
    const recent = async () => ((await user.get('/api/my-alerts')).body as MyAlerts).recent[0];
    expect(await recent()).toMatchObject({ subject: 'Test alert', status: 'PENDING' });
    const later = () =>
      test.db.forCompany(company.id, (tx) =>
        tx.notification.updateMany({
          where: { companyId: company.id, status: 'PENDING' },
          data: { sendAfter: new Date(0) },
        }),
      );
    for (let time = 0; time < 4; time += 1) {
      await later();
      await send();
    }
    expect(await recent()).toMatchObject({ status: 'FAILED' });
    mail.state.refuses = false;
    await later();
    await send();
    expect(mail.mails).toEqual([]);
  });

  it('can be switched off', async () => {
    await user.patch('/api/my-alerts').send({ emailAlerts: false }).expect(204);
    await user.post('/api/my-alerts/test').expect(204);
    await send();
    expect(mail.mails).toEqual([]);
    expect((await user.get('/api/my-alerts')).body.email).toEqual({
      isReady: true,
      address: 'general_user@example.com',
      isOn: false,
    });
    await user.patch('/api/my-alerts').send({ emailAlerts: true }).expect(204);
  });
});

describe('Mobile app (MB-09)', () => {
  const alerts = async (agent: Agent) =>
    (await agent.get('/api/my-alerts/app').expect(200)).body as AppAlerts;
  const phoneOf = async (role: 'TECHNICIAN' | 'GENERAL_USER') => {
    const { headers } = await test
      .agent()
      .set('x-ams-client', 'mobile')
      .post('/api/auth/login')
      .send(credentials('TELL', role))
      .expect(200);
    const agent = test.agent().set({
      'x-ams-client': 'mobile',
      Authorization: `Bearer ${headers['x-ams-access-token']}`,
    });
    return { agent, refresh: headers['x-ams-refresh-token'] as string };
  };
  const TOKENS = ['ExponentPushToken[aaaaaaaaaaaa]', 'ExponentPushToken[bbbbbbbbbbbb]'] as const;
  const register = (agent: Agent, pushToken: string) =>
    agent.post('/api/my-alerts/devices').send({ pushToken });
  const assignOne = async () => {
    const ticket = await raise((await newAsset()).id);
    const body = { technicianId: company.userIds.TECHNICIAN, priority: 'NORMAL' };
    await act(manager, ticket.id, 'assign', body).expect(204);
    return ticket;
  };

  it('has a list of alerts, also without email, until they are read', async () => {
    await technician.patch('/api/my-alerts').send({ emailAlerts: false }).expect(204);
    await technician.post('/api/my-alerts/app/read').expect(204);
    const ticket = await assignOne();
    await technician.patch('/api/my-alerts').send({ emailAlerts: true }).expect(204);

    const { unread, items } = await alerts(technician);
    expect(unread).toBe(1);
    expect(items[0]).toMatchObject({
      subject: `Ticket ${ticket.ticketNo} is yours`,
      path: `/tickets/${ticket.ticketNo}`,
      isRead: false,
    });
    // Reading is for one user only.
    const others = (await alerts(manager)).unread;
    await technician.post('/api/my-alerts/app/read').expect(204);
    const after = await alerts(technician);
    expect(after.unread).toBe(0);
    expect(after.items.every(({ isRead }) => isRead)).toBe(true);
    expect((await alerts(manager)).unread).toBe(others);
  });

  it('sends to the phones of the user, until they sign out', async () => {
    const [one, two] = [await phoneOf('TECHNICIAN'), await phoneOf('TECHNICIAN')];
    await register(one.agent, TOKENS[0]).expect(204);
    await register(one.agent, TOKENS[0]).expect(204);
    await register(two.agent, TOKENS[1]).expect(204);
    await register(one.agent, 'https://example.com').expect(400);
    push.messages.length = 0;
    const { ticketNo } = await assignOne();
    await send();
    expect(push.messages).toHaveLength(2);
    expect(push.messages[0]).toMatchObject({
      title: `Ticket ${ticketNo} is yours`,
      data: { path: `/tickets/${ticketNo}` },
    });

    await test
      .agent()
      .set({ 'x-ams-client': 'mobile', 'x-ams-refresh-token': two.refresh })
      .post('/api/auth/logout')
      .expect(204);
    push.messages.length = 0;
    await assignOne();
    await send();
    expect(push.messages.map(({ to }) => to)).toEqual([TOKENS[0]]);
  });

  it('gives a phone to its next user, and forgets one without the app', async () => {
    const next = await phoneOf('GENERAL_USER');
    await register(next.agent, TOKENS[0]).expect(204);
    push.messages.length = 0;
    await assignOne();
    await send();
    expect(push.messages).toEqual([]);

    push.gone.add(TOKENS[0]);
    await user.post('/api/my-alerts/test').expect(204);
    await send();
    const left = await test.db.forCompany(company.id, (tx) =>
      tx.mobileDevice.findMany({ where: { companyId: company.id } }),
    );
    expect(left.map(({ pushToken }) => pushToken)).toEqual([TOKENS[1]]);
  });
});

describe('Telegram', () => {
  const listen = () => test.app.get(TelegramLinkJob).readOnce(0);
  const link = async (agent: Agent) =>
    new URL(((await agent.post('/api/my-alerts/telegram').expect(201)).body as TelegramLink).url);

  it('connects with a link that works once', async () => {
    const url = await link(technician);
    expect(url.origin + url.pathname).toBe('https://t.me/ams_test_bot');
    const token = url.searchParams.get('start')!;
    telegram.say(1, 555, `/start ${token}`, 'group');
    telegram.say(2, 555, '/start wrong-token-wrong-token');
    telegram.say(3, 555, 'hello');
    await listen();
    expect(telegram.messages).toHaveLength(1);
    expect(telegram.messages[0]!.text).toContain('does not work');
    expect((await technician.get('/api/my-alerts')).body.telegram.isConnected).toBe(false);

    telegram.say(4, 555, `/start ${token}`);
    telegram.say(5, 666, `/start ${token}`);
    await listen();
    expect(telegram.messages.slice(1).map(({ chat_id }) => chat_id)).toEqual(['555', '666']);
    expect(telegram.messages[1]!.text).toContain('Connected');
    expect(telegram.messages[2]!.text).toContain('does not work');
    expect((await technician.get('/api/my-alerts')).body.telegram.isConnected).toBe(true);
  });

  it('sends in the language of the user, until the bot is blocked', async () => {
    await technician.patch('/api/auth/me/preferences').send({ locale: 'bn' }).expect(204);
    await technician.post('/api/my-alerts/test').expect(204);
    await send();
    expect(telegram.messages).toHaveLength(1);
    expect(telegram.messages[0]).toMatchObject({ chat_id: '555' });
    expect(telegram.messages[0]!.text).toMatch(/^পরীক্ষামূলক অ্যালার্ট\n\n.*\n\nhttp:.*my-alerts$/s);
    telegram.blocked.add('555');
    await technician.post('/api/my-alerts/test').expect(204);
    await send();
    expect((await technician.get('/api/my-alerts')).body.telegram.isConnected).toBe(false);
    await technician.patch('/api/auth/me/preferences').send({ locale: 'en' }).expect(204);
  });

  it('refuses an old link', async () => {
    const token = (await link(user)).searchParams.get('start')!;
    await test.db.forCompany(company.id, (tx) =>
      tx.user.updateMany({
        where: { companyId: company.id, id: company.userIds.GENERAL_USER },
        data: { telegramLinkEndsAt: new Date(0) },
      }),
    );
    telegram.say(6, 777, `/start ${token}`);
    await listen();
    expect((await user.get('/api/my-alerts')).body.telegram.isConnected).toBe(false);
  });
});

describe('Every morning', () => {
  const at = (time: string) => new Date(`${dayInDhaka()}T${time}+06:00`);
  const daily = (time: string) => test.app.get(DailyAlertJob).sendFor(company.id, at(time));

  it('sends one message with what waits', async () => {
    await daily('07:30:00');
    await daily('13:00:00');
    await send();
    expect(mail.mails).toEqual([]);
    await daily('09:00:00');
    await daily('10:00:00');
    await send();
    // The transfer and the scrap request of the test above.
    expect(mailed('super_admin@example.com')).toEqual(['Waiting today']);
    const { source } = mail.mails.find(({ to }) => to[0] === 'super_admin@example.com')!;
    expect(source).toContain('Scrap requests to decide: 1');
    // Nothing waits for this one.
    expect(mailed('general_user@example.com')).toEqual([]);
  });
});

describe('Earlier solutions (FR-41)', () => {
  it('shows how the same problem was solved, the same asset first, without the cost', async () => {
    const [first, second] = [await newAsset({ model: 'P-40' }), await newAsset({ model: 'P-40' })];
    const mine = await raise(first.id);
    await solve(mine.id, { workDone: 'Changed the seal of this pump.' });
    await act(user, mine.id, 'confirm').expect(204);
    const slow = await raise(second.id, { problemTypeId: ids.slow });
    await solve(slow.id, { workDone: 'Something else.' });
    const other = await raise(second.id);
    await solve(other.id, { workDone: 'Changed the seal of the other pump.' });

    const now = await raise(first.id);
    await act(technician, now.id, 'start').expect(404);
    await technician.get(`/api/tickets/${now.id}/solutions`).expect(404);
    await act(manager, now.id, 'assign', {
      technicianId: company.userIds.TECHNICIAN,
      priority: 'NORMAL',
    }).expect(204);
    const { body } = await technician.get(`/api/tickets/${now.id}/solutions`).expect(200);
    const list = body as EarlierSolution[];
    expect(list.slice(0, 2)).toMatchObject([
      {
        isSameAsset: true,
        workDone: 'Changed the seal of this pump.',
        parts: [{ name: 'Seal 40 mm' }],
      },
      { isSameAsset: false, workDone: 'Changed the seal of the other pump.' },
    ]);
    expect(list.some(({ workDone }) => workDone === 'Something else.')).toBe(false);
    expect(JSON.stringify(list)).not.toMatch(/cost|price/i);
    await user.get(`/api/tickets/${now.id}/solutions`).expect(403);
  });
});

describe('Technicians (RP-12) and budget (FR-40)', () => {
  const report = async (agent: Agent, key: string, query = '') =>
    (await agent.get(`/api/reports/${key}?${query}`).expect(200)).body as ReportResult;

  it('counts the work of each technician', async () => {
    const before = await report(manager, 'technicians');
    const pump = await newAsset();
    const late = await raise(pump.id);
    await work(late.id);
    await test.db.forCompany(company.id, (tx) =>
      tx.ticket.update({
        where: { companyId_id: { companyId: company.id, id: late.id } },
        data: {
          createdAt: new Date(Date.now() - 100 * 3_600_000),
          dueAt: new Date(Date.now() - 52 * 3_600_000),
          waitingMinutes: 600,
        },
      }),
    );
    await act(technician, late.id, 'resolve').expect(204);
    await act(user, late.id, 'reopen', { note: 'Still leaks' }).expect(204);
    await act(technician, late.id, 'resolve').expect(204);

    const [old] = before.rows;
    const [row] = (await report(manager, 'technicians')).rows;
    expect(row).toMatchObject({
      technician: 'TECHNICIAN',
      jobs: Number(old!.jobs) + 1,
      inTime: old!.inTime,
      openedAgain: 1,
    });
    const hours = (Number(row!.averageHours) * Number(row!.jobs)) / 90;
    expect(hours).toBeGreaterThan(0.95);
    expect(hours).toBeLessThan(1.05);
    await user.get('/api/reports/technicians').expect(403);
  });

  it('compares the budget of a year with the repairs in it', async () => {
    await manager.get('/api/budgets').expect(403);
    const year = budgetYearOf(dayInDhaka(), 7);
    const first = (await admin.get('/api/budgets').expect(200)).body as BudgetYear;
    expect(first).toMatchObject({ year, ...budgetPeriod(year, 7) });
    const dyeing = first.items.find(({ departmentId }) => departmentId === ids.dye)!;
    expect(dyeing.amount).toBeNull();
    const spent = Number(dyeing.spent);
    expect(spent).toBeGreaterThan(0);

    const items = [{ departmentId: ids.dye, amount: spent * 2 }];
    await admin.put(`/api/budgets/${year}`).send({ items }).expect(200);
    await admin
      .put(`/api/budgets/${year}`)
      .send({ items: [...items, ...items] })
      .expect(400);
    await admin
      .put(`/api/budgets/${year}`)
      .send({ items: [{ departmentId: company.id, amount: 1 }] })
      .expect(400);

    const { rows, sums } = await report(admin, 'budget');
    expect(rows[0]).toMatchObject({
      department: 'Dyeing',
      budget: String(spent * 2),
      left: String(spent),
      usedShare: 50,
    });
    expect(sums).toMatchObject({ budget: String(spent * 2) });
    // The year before had no budget and no repairs.
    const before = await report(admin, 'budget', `to=${year}-06-30`);
    expect(before.rows).toEqual([]);
    const dashboard = (await admin.get('/api/dashboard').expect(200)).body as Dashboard;
    expect(dashboard.budgets).toMatchObject([{ department: 'Dyeing', percent: 50 }]);
    expect(dashboard.technicians).toMatchObject([{ name: 'TECHNICIAN' }]);
    // Taken back, not deleted.
    await admin
      .put(`/api/budgets/${year}`)
      .send({ items: [{ departmentId: ids.dye, amount: null }] })
      .expect(200);
    expect((await report(admin, 'budget')).rows[0]).toMatchObject({ budget: null, left: null });
    const { body } = await admin.get('/api/audit-logs?entity=budgets').expect(200);
    expect(body.total).toBe(2);
  });

  it('knows the first and the last day of every year', () => {
    expect(budgetPeriod(2026, 7)).toEqual({ from: '2026-07-01', to: '2027-06-30' });
    expect(budgetPeriod(2027, 1)).toEqual({ from: '2027-01-01', to: '2027-12-31' });
    expect(budgetPeriod(2027, 3)).toEqual({ from: '2027-03-01', to: '2028-02-29' });
    expect(budgetYearOf('2026-06-30', 7)).toBe(2025);
    expect(budgetYearOf('2026-07-01', 7)).toBe(2026);
  });
});

describe('Summary of the month (FR-39)', () => {
  const month = dayInDhaka().slice(0, 7);
  /** The second day of the next month, when this month is over. */
  const nextMonth = () => {
    const [year, number] = month.split('-').map(Number) as [number, number];
    return new Date(Date.UTC(year, number, 2, 4));
  };
  const run = (now = nextMonth()) => test.app.get(MonthlySummaryJob).sendFor(company.id, now);

  it('goes to the addresses in the rules, once', async () => {
    expect(await run()).toBeUndefined();
    await setRules({ summaryEmails: 'boss@example.com; not an address' }).then(({ status }) =>
      expect(status).toBe(400),
    );
    const { status, body } = await setRules({
      summaryEmails: 'Boss@example.com;\nsuper_admin@example.com, boss@example.com',
    });
    expect(status).toBe(200);
    expect(body.summaryEmails).toBe('boss@example.com, super_admin@example.com');

    // Too late in the month.
    expect(await run(new Date(nextMonth().getTime() + 10 * 86_400_000))).toBeUndefined();
    expect(await run()).toContain('2 addresses');
    expect(await run()).toBeUndefined();
    await send();
    expect(mail.mails.map(({ to }) => to[0]).toSorted()).toEqual([
      'boss@example.com',
      'super_admin@example.com',
    ]);
    const { source } = mail.mails[0]!;
    expect(source).toContain(`filename=summary-${month}.pdf`);
    // "%PDF-" in base64.
    expect(source).toContain('JVBERi');
  });

  it('can be downloaded by who may print all of it', async () => {
    const path = `/api/reports/monthly-summary?month=${month}`;
    const { body, headers } = await admin.get(path).buffer().expect(200);
    expect(headers['content-type']).toBe('application/pdf');
    expect((body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
    await admin.get('/api/reports/monthly-summary?month=2099-01').expect(400);
    await admin.get('/api/reports/monthly-summary?month=x').expect(400);
    await technician.get(path).expect(403);
  });
});
