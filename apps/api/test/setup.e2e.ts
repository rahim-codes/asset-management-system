import type { MasterOption, MasterRow, Page, RoleSummary, SystemRole, UserRow } from '@ams/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PASSWORD, startApp, type TestApp } from './helpers.js';

type Agent = ReturnType<TestApp['agent']>;

let test: TestApp;
let company: Awaited<ReturnType<TestApp['createCompany']>>;
let other: Awaited<ReturnType<TestApp['createCompany']>>;
let admin: Agent;
let manager: Agent;

const signIn = (code: string, role: SystemRole) => test.signIn(code, role);

const roles = async (agent: Agent) =>
  (await agent.get('/api/roles').expect(200)).body as RoleSummary[];
const roleId = async (key: string) => (await roles(admin)).find((role) => role.key === key)!.id;

beforeAll(async () => {
  test = await startApp();
  company = await test.createCompany('SETUP', ['SUPER_ADMIN', 'ASSET_MANAGER']);
  other = await test.createCompany('OTHER', ['SUPER_ADMIN']);
  admin = await signIn('SETUP', 'SUPER_ADMIN');
  manager = await signIn('SETUP', 'ASSET_MANAGER');
});
afterAll(() => test.app.close());

describe('master setup', () => {
  it('gives a new company ready lists', async () => {
    const { body } = await manager.get('/api/master/categories/options').expect(200);
    expect((body as MasterOption[]).map((row) => row.codePrefix)).toContain('IT-LAP');
    const parts = (await admin.get('/api/master/parts?search=bearing').expect(200)).body;
    expect(parts.items[0].partNo).toBe('PT-00001');
  });

  it('creates, changes, searches and logs a record', async () => {
    const created = await admin
      .post('/api/master/departments')
      .send({ code: 'dye', name: ' Dyeing ', companyId: other.id })
      .expect(201);
    expect(created.body).toMatchObject({ code: 'DYE', name: 'Dyeing', companyId: company.id });

    await admin.post('/api/master/departments').send({ code: 'DYE', name: 'Again' }).expect(409);
    await admin.post('/api/master/departments').send({ code: 'D Y', name: '' }).expect(400);
    await admin
      .put(`/api/master/departments/${created.body.id}`)
      .send({ code: 'DYE', name: 'Dyeing unit', isActive: false })
      .expect(200);

    const list = (await admin.get('/api/master/departments?search=UNIT').expect(200))
      .body as Page<MasterRow>;
    expect(list).toMatchObject({ total: 1, items: [{ name: 'Dyeing unit', isActive: false }] });
    const options = (await manager.get('/api/master/departments/options')).body as MasterOption[];
    expect(options).toEqual([]);

    const log = await test.db.forCompany(company.id, (tx) =>
      tx.auditLog.findFirst({ where: { entityId: created.body.id, action: 'UPDATE' } }),
    );
    expect(log).toMatchObject({
      userId: company.userIds.SUPER_ADMIN,
      before: { name: 'Dyeing' },
      after: { name: 'Dyeing unit' },
    });
  });

  it('is closed to other roles, other companies and unknown lists', async () => {
    await manager.get('/api/master/departments').expect(403);
    await manager.post('/api/master/departments').send({ code: 'XX', name: 'X' }).expect(403);
    await manager.get('/api/settings').expect(403);
    await admin.get('/api/master/users').expect(404);

    const foreign = await test.db.forCompany(other.id, (tx) => tx.branch.findFirstOrThrow());
    await admin
      .put(`/api/master/branches/${foreign.id}`)
      .send({ code: 'HO', name: 'Taken over' })
      .expect(404);
    await admin
      .post('/api/master/locations')
      .send({ name: 'Floor 1', branchId: foreign.id })
      .expect(409);
  });

  it('keeps "Other" available and refuses the same general problem twice', async () => {
    const problems = (await admin.get('/api/master/problem-types/options')).body as MasterOption[];
    const otherProblem = problems.find((row) => row.isOther)!;
    await admin
      .put(`/api/master/problem-types/${otherProblem.id}`)
      .send({ name: 'Other', isActive: false })
      .expect(403);
    await admin.post('/api/master/problem-types').send({ name: 'Power failure' }).expect(409);
  });

  it('returns default rules until they are changed', async () => {
    const { body } = await admin.get('/api/settings').expect(200);
    expect(body).toMatchObject({ urgentTicketHours: 4, replaceCostPercent: 50 });
    await admin
      .put('/api/settings')
      .send({ ...body, approvalLimit: 8000 })
      .expect(200);
    expect((await admin.get('/api/settings')).body.approvalLimit).toBe(8000);
    await admin
      .put('/api/settings')
      .send({ ...body, autoCloseDays: 0 })
      .expect(400);
  });
});

describe('roles', () => {
  const input = (permissions: string[]) => ({
    name: 'Auditor',
    dataScope: 'ALL',
    requiresTwoFactor: false,
    permissions,
    departmentIds: [],
  });

  it('can be created, changed and removed by a Super Admin only', async () => {
    await manager.post('/api/roles').send(input([])).expect(403);
    const { body } = await admin
      .post('/api/roles')
      .send(input(['assets.view']))
      .expect(201);
    await admin.post('/api/roles').send(input([])).expect(409);
    const changed = await admin
      .put(`/api/roles/${body.id}`)
      .send(input(['assets.view', 'reports.view']))
      .expect(200);
    expect(changed.body.permissions.sort()).toEqual(['assets.view', 'reports.view']);
    await admin
      .put(`/api/roles/${body.id}`)
      .send(input(['assets.fly']))
      .expect(400);
    await admin.delete(`/api/roles/${body.id}`).expect(204);
  });

  it('never lets anybody weaken or delete the Super Admin role', async () => {
    const id = await roleId('SUPER_ADMIN');
    await admin.put(`/api/roles/${id}`).send(input([])).expect(403);
    await admin.delete(`/api/roles/${id}`).expect(403);
  });
});

describe('users', () => {
  const user = (role: string, extra = {}) => ({
    name: 'New User',
    email: '',
    phone: '+880 1711-000001',
    roleId: role,
    ...extra,
  });

  it('starts with a temporary password that must be changed', async () => {
    const created = await admin
      .post('/api/users')
      .send(user(await roleId('ASSET_MANAGER')))
      .expect(201);
    const { temporaryPassword } = created.body;

    const agent = test.agent();
    await agent
      .post('/api/auth/login')
      .send({ companyCode: 'SETUP', identifier: '01711000001', password: temporaryPassword })
      .expect(200);
    const blocked = await agent.get('/api/master/parts/options').expect(403);
    expect(blocked.body.code).toBe('PASSWORD_CHANGE_REQUIRED');

    const change = (currentPassword: string, newPassword: string) =>
      agent.post('/api/auth/change-password').send({ currentPassword, newPassword });
    expect((await change('wrong', PASSWORD).expect(400)).body.code).toBe('WRONG_PASSWORD');
    await change(temporaryPassword, 'short').expect(400);
    await change(temporaryPassword, PASSWORD).expect(204);
    await agent.get('/api/master/parts/options').expect(200);

    // A reset ends the open session.
    await admin.post(`/api/users/${created.body.id}/reset-password`).expect(200);
    await agent.post('/api/auth/refresh').expect(401);
  });

  it('never returns a password hash or 2-step secret', async () => {
    const response = await admin.get('/api/users').expect(200);
    expect(JSON.stringify(response.body)).not.toMatch(/hash|secret|argon2/i);
    const log = await test.db.forCompany(company.id, (tx) => tx.auditLog.findMany());
    expect(JSON.stringify(log)).not.toMatch(/argon2|passwordHash|twoFactorSecret/);
  });

  it('does not let a user manager climb above their own role', async () => {
    const managerId = company.userIds.ASSET_MANAGER!;
    const adminId = company.userIds.SUPER_ADMIN!;
    const superAdmin = await roleId('SUPER_ADMIN');
    const assetManager = await roleId('ASSET_MANAGER');
    const store = await roleId('STORE');
    const self = {
      name: 'Manager',
      email: 'asset_manager@example.com',
      phone: '',
      roleId: assetManager,
      overrides: ['users.view', 'users.add', 'users.edit'].map((permission) => ({
        permission,
        allowed: true,
      })),
    };
    await admin.put(`/api/users/${managerId}`).send(self).expect(200);

    await manager.get('/api/users').expect(200);
    const phone = (n: number) => ({ phone: `0171100010${n}` });
    await manager
      .post('/api/users')
      .send(user(superAdmin, phone(1)))
      .expect(403);
    // Store may add parts, which an Asset Manager may not.
    await manager
      .post('/api/users')
      .send(user(store, phone(2)))
      .expect(403);
    await manager
      .post('/api/users')
      .send(
        user(assetManager, {
          ...phone(3),
          overrides: [{ permission: 'users.delete', allowed: true }],
        }),
      )
      .expect(403);
    await manager.post(`/api/users/${adminId}/reset-password`).expect(403);
    await manager.post(`/api/users/${adminId}/reset-two-factor`).expect(403);
    await manager
      .put(`/api/users/${managerId}`)
      .send({ ...self, roleId: superAdmin })
      .expect(403);
    await manager
      .put(`/api/users/${managerId}`)
      .send({
        ...self,
        overrides: [...self.overrides, { permission: 'scrap.approve', allowed: true }],
      })
      .expect(403);
    const general = await roleId('GENERAL_USER');
    await manager
      .post('/api/users')
      .send(user(general, phone(4)))
      .expect(201);
  });

  it('keeps at least one Super Admin and blocks switching yourself off', async () => {
    const { body } = await admin.get('/api/users?search=super').expect(200);
    const [me] = (body as Page<UserRow>).items;
    await admin
      .put(`/api/users/${me!.id}`)
      .send({ name: me!.name, email: me!.email, roleId: me!.role.id, isActive: false })
      .expect(403);
  });

  it('can not use a role or user of another company', async () => {
    const foreignRole = other.roleIds.GENERAL_USER!;
    await admin
      .post('/api/users')
      .send(user(foreignRole, { phone: '01711000200' }))
      .expect(404);
    await admin.post(`/api/users/${other.userIds.SUPER_ADMIN}/reset-password`).expect(404);
  });
});

describe('platform', () => {
  it('creates a company that works at once, and can switch it off', async () => {
    await test.createCompany('PLATFORM', ['PLATFORM_ADMIN'], true);
    const platform = await signIn('PLATFORM', 'PLATFORM_ADMIN');
    await admin.get('/api/platform/companies').expect(403);
    await platform.get('/api/users').expect(403);
    await platform.get('/api/master/departments').expect(403);

    const { body } = await platform
      .post('/api/platform/companies')
      .send({
        code: 'fresh',
        name: 'Fresh Ltd.',
        adminName: 'Boss',
        adminEmail: 'boss@example.com',
        disabledModules: ['scrap'],
      })
      .expect(201);
    const login = () =>
      test.agent().post('/api/auth/login').send({
        companyCode: 'FRESH',
        identifier: 'boss@example.com',
        password: body.temporaryPassword,
      });
    expect((await login().expect(200)).body.status).toBe('TWO_FACTOR_SETUP_REQUIRED');

    const list = (await platform.get('/api/platform/companies').expect(200)).body;
    const fresh = list.find((row: { code: string }) => row.code === 'FRESH');
    expect(fresh.disabledModules).toEqual(['scrap']);
    expect(list.some((row: { code: string }) => row.code === 'PLATFORM')).toBe(false);
    await platform
      .put(`/api/platform/companies/${fresh.id}`)
      .send({ name: 'Fresh Ltd.', isActive: false, disabledModules: [] })
      .expect(200);
    await login().expect(401);
  });
});
