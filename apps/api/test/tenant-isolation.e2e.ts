import pg from 'pg';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { credentials, startApp, type TestApp } from './helpers.js';

let test: TestApp;
let companyA: Awaited<ReturnType<TestApp['createCompany']>>;
let companyB: Awaited<ReturnType<TestApp['createCompany']>>;

beforeAll(async () => {
  test = await startApp();
  companyA = await test.createCompany('TENANTA', ['ASSET_MANAGER']);
  companyB = await test.createCompany('TENANTB', ['ASSET_MANAGER']);
});
afterAll(() => test.app.close());

it('shows only its own rows, even when a query forgets the company filter', async () => {
  const users = await test.db.forCompany(companyA.id, (tx) => tx.user.findMany());
  expect(users.map((user) => user.id)).toEqual([companyA.userIds.ASSET_MANAGER]);
});

it('can not change or create rows of another company', async () => {
  const changed = await test.db.forCompany(companyA.id, (tx) =>
    tx.user.updateMany({ where: { companyId: companyB.id }, data: { name: 'Hacked' } }),
  );
  expect(changed.count).toBe(0);
  await expect(
    test.db.forCompany(companyA.id, (tx) =>
      tx.department.create({ data: { companyId: companyB.id, code: 'X', name: 'X' } }),
    ),
  ).rejects.toThrow();
});

it('can not link a row to a record of another company', async () => {
  await expect(
    test.db.forCompany(companyA.id, (tx) =>
      tx.user.update({
        where: { id: companyA.userIds.ASSET_MANAGER! },
        data: { roleId: companyB.roleIds.ASSET_MANAGER! },
      }),
    ),
  ).rejects.toThrow();
});

it('keeps the same email in two companies apart at sign-in', async () => {
  const { body } = await test
    .agent()
    .post('/api/auth/login')
    .send(credentials('TENANTB', 'ASSET_MANAGER'))
    .expect(200);
  expect(body.user.company.id).toBe(companyB.id);
});

it('never lets the API change the audit log', async () => {
  await expect(test.db.forCompany(companyB.id, (tx) => tx.auditLog.deleteMany())).rejects.toThrow(
    /permission denied/,
  );
});

it('has Row Level Security on every table with company_id, and the API role can not skip it', async () => {
  const client = new pg.Client({ connectionString: process.env.DATABASE_ADMIN_URL });
  await client.connect();
  const unprotected = await client.query(`
    SELECT c.relname FROM pg_class c
    JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = 'company_id' AND NOT a.attisdropped
    WHERE c.relkind = 'r' AND c.relnamespace = 'public'::regnamespace AND (
      NOT c.relrowsecurity OR NOT EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid = c.oid)
    )`);
  const role = await client.query(
    `SELECT rolsuper OR rolbypassrls AS unsafe FROM pg_roles WHERE rolname = 'asset_app'`,
  );
  await client.end();
  expect(unprotected.rows).toEqual([]);
  expect(role.rows).toEqual([{ unsafe: false }]);
});
