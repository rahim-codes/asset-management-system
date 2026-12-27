import type { AssetDetail, AssetList, AuditRow, ImportResult, Page } from '@ams/shared';
import { readSheet } from 'read-excel-file/node';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import writeXlsxFile from 'write-excel-file/node';
import { startApp, type TestApp } from './helpers.js';

type Agent = ReturnType<TestApp['agent']>;
type Company = Awaited<ReturnType<TestApp['createCompany']>>;

const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(40),
]);

let test: TestApp;
let company: Company;
let manager: Agent;
let head: Agent;
let user: Agent;
let stranger: Agent;
let ids: Record<'laptop' | 'pump' | 'branch' | 'it' | 'dye' | 'room' | 'mitu' | 'supplier', string>;

const asset = (values: object = {}) => ({
  name: 'Laptop',
  categoryId: ids.laptop,
  branchId: ids.branch,
  departmentId: ids.it,
  ...values,
});
const create = async (values: object = {}) =>
  (await manager.post('/api/assets').send(asset(values)).expect(201)).body as {
    id: string;
    assetCode: string;
  };
const read = async (code: string) =>
  (await manager.get(`/api/assets/${code}`).expect(200)).body as AssetDetail;
const list = async (agent: Agent, query = '') =>
  (await agent.get(`/api/assets?${query}`).expect(200)).body as AssetList;

beforeAll(async () => {
  test = await startApp();
  company = await test.createCompany('ASSETS', [
    'SUPER_ADMIN',
    'ASSET_MANAGER',
    'DEPARTMENT_HEAD',
    'GENERAL_USER',
    'STORE',
  ]);
  await test.createCompany('RIVAL', ['ASSET_MANAGER']);
  const companyId = company.id;
  ids = await test.db.forCompany(companyId, async (tx) => {
    const category = async (codePrefix: string) =>
      (await tx.category.findFirstOrThrow({ where: { companyId, codePrefix } })).id;
    const branch = (await tx.branch.findFirstOrThrow({ where: { companyId } })).id;
    const it = (await tx.department.create({ data: { companyId, code: 'IT', name: 'IT' } })).id;
    const dye = (await tx.department.create({ data: { companyId, code: 'DYE', name: 'Dyeing' } }))
      .id;
    const room = (
      await tx.location.create({ data: { companyId, branchId: branch, name: 'Floor 2' } })
    ).id;
    const mitu = (
      await tx.employee.create({
        data: { companyId, departmentId: dye, employeeNo: 'E-1', name: 'Mitu Rani' },
      })
    ).id;
    const supplier = (await tx.supplier.create({ data: { companyId, name: 'Tech House' } })).id;
    await tx.userDepartment.create({
      data: { companyId, userId: company.userIds.DEPARTMENT_HEAD!, departmentId: dye },
    });
    await tx.user.update({
      where: { companyId_id: { companyId, id: company.userIds.GENERAL_USER! } },
      data: { employeeId: mitu },
    });
    return {
      laptop: await category('IT-LAP'),
      pump: await category('MC-PMP'),
      branch,
      it,
      dye,
      room,
      mitu,
      supplier,
    };
  });
  manager = await test.signIn('ASSETS', 'ASSET_MANAGER');
  head = await test.signIn('ASSETS', 'DEPARTMENT_HEAD');
  user = await test.signIn('ASSETS', 'GENERAL_USER');
  stranger = await test.signIn('RIVAL', 'ASSET_MANAGER');
});
afterAll(() => test.app.close());

describe('assets', () => {
  it('makes the code itself, also when many are added at once', async () => {
    const preview = await manager.get(`/api/assets/next-code?categoryId=${ids.laptop}`);
    expect(preview.body.code).toBe('IT-LAP-00001');
    const codes = await Promise.all([create(), create(), create()]);
    expect(codes.map((row) => row.assetCode).sort()).toEqual([
      'IT-LAP-00001',
      'IT-LAP-00002',
      'IT-LAP-00003',
    ]);
  });

  it('saves every field and keeps the money and the days exact', async () => {
    const { assetCode } = await create({
      brand: 'Dell',
      model: 'Core i5',
      serialNo: 'SN-1',
      purchasePrice: '82000.50',
      purchaseDate: '2026-12-20',
      warrantyEnd: '2029-12-19',
      supplierId: ids.supplier,
      employeeId: ids.mitu,
      status: 'ACTIVE',
      assetCode: 'MY-OWN-1',
    });
    expect(assetCode).toMatch(/^IT-LAP-/);
    expect(await read(assetCode.toLowerCase())).toMatchObject({
      purchasePrice: '82000.5',
      purchaseDate: '2026-12-20',
      warrantyEnd: '2029-12-19',
      status: 'ACTIVE',
      employee: { name: 'Mitu Rani' },
      supplier: { name: 'Tech House' },
      assignments: [{ endedAt: null, employee: { name: 'Mitu Rani' } }],
    });
  });

  it('allows a serial number only once in a company', async () => {
    const first = await create({ serialNo: 'Dup 100%_A' });
    const second = await create({ serialNo: 'DUP-B' });
    await create({ serialNo: null });
    await create({ serialNo: null });
    const refused = await manager
      .post('/api/assets')
      .send(asset({ serialNo: ' dup  100%_a ' }))
      .expect(409);
    expect(refused.body.code).toBe('SERIAL_NUMBER_EXISTS');
    const save = (id: string, serialNo: string) =>
      manager.put(`/api/assets/${id}`).send(asset({ serialNo }));
    await save(second.id, 'dup 100%_a').expect(409);
    await save(first.id, 'DUP 100%_A').expect(200);
    // Both pass the first check at the same moment, or one is a little later: only one is saved.
    const together = await Promise.all(
      [1, 2].map(() => manager.post('/api/assets').send(asset({ serialNo: 'DUP-C' }))),
    );
    expect(together.map((row) => row.status).sort()).toEqual([201, 409]);
  });

  it('refuses wrong input', async () => {
    const bad = (values: object) => manager.post('/api/assets').send(asset(values)).expect(400);
    await bad({ name: '' });
    await bad({ purchasePrice: '-5' });
    await bad({ purchaseDate: '2026-02-31' });
    await bad({ purchaseDate: '2026-12-20', warrantyEnd: '2026-12-19' });
    await bad({ status: 'SCRAPPED' });
    await bad({ status: 'IN_STOCK', employeeId: ids.mitu });
    await bad({ categoryId: ids.it });
  });

  it('remembers who had it, and logs the change with names', async () => {
    const { id, assetCode } = await create({ name: 'Pump', categoryId: ids.pump });
    const changed = asset({
      name: 'Pump',
      categoryId: ids.pump,
      departmentId: ids.dye,
      locationId: ids.room,
      status: 'ACTIVE',
    });
    const refused = await manager.put(`/api/assets/${id}`).send(changed).expect(409);
    expect(refused.body.code).toBe('ASSET_NEEDS_TRANSFER');
    // A company without the transfer module changes it here.
    await test.db.forCompany(company.id, (tx) =>
      tx.companyModule.upsert({
        where: { companyId_module: { companyId: company.id, module: 'transfer' } },
        create: { companyId: company.id, module: 'transfer', enabled: false },
        update: { enabled: false },
      }),
    );
    await manager.put(`/api/assets/${id}`).send(changed).expect(200);
    await manager
      .put(`/api/assets/${id}`)
      .send({ ...changed, brand: 'KSB' })
      .expect(200);

    const { assignments } = await read(assetCode);
    expect(assignments).toHaveLength(2);
    expect(assignments[0]).toMatchObject({ endedAt: null, department: { name: 'Dyeing' } });
    expect(assignments[1]).toMatchObject({
      endedAt: expect.any(String),
      department: { name: 'IT' },
    });

    await manager.get('/api/audit-logs').expect(403);
    const admin = await test.signIn('ASSETS', 'SUPER_ADMIN');
    const logs = (await admin.get(`/api/audit-logs?entity=asset&entityId=${id}`).expect(200))
      .body as Page<AuditRow>;
    expect(logs.total).toBe(3);
    expect(logs.items[0]).toMatchObject({
      action: 'UPDATE',
      user: 'ASSET_MANAGER',
      label: `${assetCode}, Pump`,
      changes: [{ field: 'brand', before: null, after: 'KSB' }],
    });
    expect(logs.items[1]!.changes).toContainEqual({
      field: 'departmentId',
      before: 'IT',
      after: 'Dyeing',
    });
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
    expect(
      (await admin.get(`/api/audit-logs?from=${today}&to=${today}`)).body.total,
    ).toBeGreaterThan(3);
    expect((await admin.get('/api/audit-logs?to=2020-01-01')).body.total).toBe(0);
  });

  it('connects parts to one asset, one level deep', async () => {
    const pc = await create({ name: 'PC' });
    const monitor = await create({ name: 'Monitor', parentAssetId: pc.id });
    expect((await read(pc.assetCode)).children).toMatchObject([{ name: 'Monitor' }]);
    const put = (id: string, parentAssetId: string) =>
      manager.put(`/api/assets/${id}`).send(asset({ parentAssetId }));
    await manager
      .post('/api/assets')
      .send(asset({ parentAssetId: monitor.id }))
      .expect(400);
    await put(pc.id, pc.id).expect(400);
    await put(pc.id, monitor.id).expect(400);
  });

  it('shows each person only what they may see', async () => {
    const all = await list(manager);
    const ofHead = await list(head);
    const ofUser = await list(user);
    expect(all.total).toBeGreaterThan(ofHead.total);
    expect(ofHead.items.every((row) => row.department.name === 'Dyeing')).toBe(true);
    expect(ofHead.total).toBe(1);
    expect(ofUser.items.map((row) => row.employee?.name)).toEqual(['Mitu Rani']);

    const { id, assetCode } = await create();
    await head.get(`/api/assets/${assetCode}`).expect(404);
    await user.get(`/api/assets/${assetCode}`).expect(404);
    await user.post('/api/assets').send(asset()).expect(403);
    const store = await test.signIn('ASSETS', 'STORE');
    await store.get('/api/assets').expect(403);

    expect((await list(stranger)).total).toBe(0);
    await stranger.get(`/api/assets/${assetCode}`).expect(404);
    await stranger.put(`/api/assets/${id}`).send(asset()).expect(404);
    await stranger.post('/api/assets').send(asset()).expect(400);
  });

  it('searches, filters and counts', async () => {
    await create({ name: 'Broken UPS', status: 'DAMAGED' });
    await create({ name: 'Lost UPS', status: 'LOST' });
    const both = await list(manager, 'search=ups&status=DAMAGED,LOST');
    expect(both.total).toBe(2);
    expect(both.items).toHaveLength(2);
    const one = await list(manager, 'search=UPS&status=LOST');
    expect(one).toMatchObject({ total: 1, statusCounts: { DAMAGED: 1, LOST: 1, ACTIVE: 0 } });
    expect((await list(manager, 'search=mitu')).total).toBe(1);
    await manager.get('/api/assets?status=BROKEN').expect(400);
  });

  it('records a sticker print', async () => {
    const print = { kind: 'QR', size: '60x28', material: 'PAPER' };
    const send = (agent: Agent, codes: string[]) =>
      agent.post('/api/assets/stickers/printed').send({ ...print, codes });
    await send(manager, ['IT-LAP-00001', 'IT-LAP-00002']).expect(204);
    await send(manager, ['IT-LAP-99999']).expect(404);
    await send(user, ['IT-LAP-00001']).expect(403);
  });
});

describe('photos and invoices', () => {
  const upload = (agent: Agent, id: string, type: string, content: Buffer, name = 'a.png') =>
    agent.post(`/api/assets/${id}/documents`).field('type', type).attach('file', content, name);

  it('keeps a file private, and removes it', async () => {
    const { id, assetCode } = await create();
    const { body } = await upload(manager, id, 'PHOTO', PNG, 'ছবি.png').expect(201);
    expect((await read(assetCode)).documents).toMatchObject([
      { type: 'PHOTO', fileName: 'ছবি.png', mimeType: 'image/png', sizeBytes: PNG.length },
    ]);
    const path = `/api/assets/${id}/documents/${body.id}`;
    const file = await manager.get(path).expect(200).expect('Content-Type', 'image/png');
    expect(file.headers['x-content-type-options']).toBe('nosniff');
    expect(Buffer.compare(file.body as Buffer, PNG)).toBe(0);

    await stranger.get(path).expect(404);
    await head.get(path).expect(404);
    await test.agent().get(path).expect(401);
    await manager.delete(path).expect(204);
    await manager.get(path).expect(404);
  });

  it('looks at the content, not at the name', async () => {
    const { id } = await create();
    await upload(manager, id, 'PHOTO', Buffer.from('<script>alert(1)</script>')).expect(400);
    await upload(manager, id, 'PHOTO', Buffer.from('%PDF-1.7 and more text')).expect(400);
    await upload(manager, id, 'INVOICE', Buffer.from('%PDF-1.7 and more text'), 'x.pdf').expect(
      201,
    );
    const big = Buffer.concat([PNG, Buffer.alloc(9 * 1024 * 1024)]);
    const { body } = await upload(manager, id, 'PHOTO', big).expect(400);
    expect(body.code).toBe('FILE_NOT_ALLOWED');
  });
});

describe('import from Excel', () => {
  const send = (agent: Agent, content: Buffer, query = '') =>
    agent.post(`/api/assets/import${query}`).attach('file', content, 'assets.xlsx');
  const header = async () => {
    const { body } = await manager
      .get('/api/assets/import/template')
      .buffer()
      .parse((res, done) => {
        const parts: Buffer[] = [];
        res.on('data', (part: Buffer) => parts.push(part));
        res.on('end', () => done(null, Buffer.concat(parts)));
      })
      .expect(200);
    return (await readSheet(body as Buffer))[0]! as string[];
  };
  const excel = async (rows: Record<string, string | number | Date>[]) => {
    const columns = await header();
    return writeXlsxFile([
      columns.map((value) => ({ value })),
      ...rows.map((row) =>
        columns.map((name) => {
          const value = row[name];
          if (value === undefined) return null;
          return value instanceof Date ? { value, format: 'dd/mm/yyyy' } : { value };
        }),
      ),
    ]).toBuffer();
  };
  const good = {
    Category: 'laptop',
    'Asset name': 'Imported laptop',
    Branch: 'Head office',
    Department: 'it',
  };

  it('lists the wrong rows, and saves the good ones', async () => {
    const file = await excel([
      {
        ...good,
        'Serial number': 'X-1',
        Price: '1,58,400',
        'Purchase date': new Date('2025-03-14T00:00:00Z'),
        'Warranty ends': '13/03/2027',
        'Employee ID': 'e-1',
        Location: 'floor 2',
      },
      { ...good, Category: 'Spaceship', Price: 'cheap' },
      { ...good, 'Asset name': '', 'Serial number': 'x-1', 'Purchase date': '31/02/2026' },
      { ...good, 'Asset name': 'Second', Status: 'damaged' },
    ]);
    const before = (await list(manager)).total;
    const checked = (await send(manager, file).expect(200)).body as ImportResult;
    expect(checked).toMatchObject({ goodRows: 2, badRows: 2, createdCodes: [] });
    expect(checked.errors).toEqual([
      { row: 3, column: 'category', problem: 'UNKNOWN', value: 'Spaceship' },
      { row: 3, column: 'purchasePrice', problem: 'INVALID', value: 'cheap' },
      { row: 4, column: 'name', problem: 'REQUIRED', value: '' },
      { row: 4, column: 'serialNo', problem: 'DUPLICATE', value: 'x-1' },
      { row: 4, column: 'purchaseDate', problem: 'INVALID', value: '31/02/2026' },
    ]);
    expect((await list(manager)).total).toBe(before);

    const saved = (await send(manager, file, '?save=true').expect(200)).body as ImportResult;
    expect(saved.createdCodes).toHaveLength(2);
    expect((await list(manager)).total).toBe(before + 2);
    expect(await read(saved.createdCodes[0]!)).toMatchObject({
      purchasePrice: '158400',
      purchaseDate: '2025-03-14',
      warrantyEnd: '2027-03-13',
      status: 'ACTIVE',
      location: { name: 'Floor 2' },
      employee: { name: 'Mitu Rani' },
      assignments: [{ endedAt: null }],
    });
    // The next asset made by hand does not repeat a number.
    const next = await create();
    expect(saved.createdCodes).not.toContain(next.assetCode);
    // The same file again: the serial number shows it.
    expect((await send(manager, file).expect(200)).body.goodRows).toBe(1);
  });

  it('refuses another file, and people without the permission', async () => {
    const other = await writeXlsxFile([[{ value: 'Hello' }], [{ value: 'World' }]]).toBuffer();
    expect((await send(manager, other).expect(400)).body.code).toBe('WRONG_EXCEL_FILE');
    await send(manager, Buffer.from('not excel at all')).expect(400);
    await send(user, other).expect(403);
    await manager.post('/api/assets/import').expect(400);
  });

  it('imports 1000 rows', async () => {
    const file = await excel(Array.from({ length: 1000 }, () => good));
    const { body } = await send(manager, file, '?save=true').expect(200);
    expect(new Set(body.createdCodes).size).toBe(1000);
  }, 60_000);
});
