import { randomUUID } from 'node:crypto';
import { budgetYearOf } from '@ams/shared';
import { CryptoService } from '../src/common/crypto.service.js';
import { dayInDhaka } from '../src/common/day.js';
import type { Tx } from '../src/database/database.service.js';
import { nextCode } from '../src/modules/master/code-counter.js';

const DAY = 86_400_000;
/** Start of the codes of laptops. */
const LAPTOP = 'IT-LAP';
const inDays = (days: number) => new Date(dayInDhaka(new Date(Date.now() + days * DAY)));

interface NewRequest {
  reason: string;
  daysAgo: number;
  status: 'PENDING' | 'APPROVED' | 'DONE';
  returnBy?: Date;
}

/** The head of Dyeing asks for one asset of this kind. */
async function request(
  tx: Tx,
  companyId: string,
  { reason, daysAgo, status, returnBy }: NewRequest,
) {
  const head = await tx.user.findFirstOrThrow({
    where: { companyId, email: 'shahin@example.com' },
  });
  const manager = await tx.user.findFirstOrThrow({
    where: { companyId, email: 'farhana@example.com' },
  });
  const { id: departmentId } = await tx.department.findFirstOrThrow({
    where: { companyId, code: 'DYE' },
  });
  const { id: categoryId } = await tx.category.findFirstOrThrow({
    where: { companyId, codePrefix: LAPTOP },
  });
  const employee = await tx.employee.findFirst({
    where: { companyId, departmentId, isActive: true },
  });
  const employeeId = employee?.id ?? null;
  const createdAt = new Date(Date.now() - daysAgo * DAY);
  const { id } = await tx.requisition.create({
    data: {
      companyId,
      requisitionNo: await nextCode(tx, companyId, 'RQ'),
      kind: returnBy ? 'LOAN' : 'PERMANENT',
      status,
      departmentId,
      employeeId,
      reason,
      returnBy,
      requestedById: head.id,
      createdAt,
      ...(status !== 'PENDING' && { decidedById: manager.id, decidedAt: createdAt }),
    },
  });
  const item = await tx.requisitionItem.create({
    data: { companyId, requisitionId: id, categoryId, quantity: 1 },
  });
  return { itemId: item.id, categoryId, departmentId, employeeId, createdAt };
}

/** One request to decide and one to hand out. */
export async function addDemoRequests(tx: Tx, companyId: string): Promise<void> {
  await request(tx, companyId, { reason: 'New officer joins', daysAgo: 3, status: 'APPROVED' });
  await request(tx, companyId, {
    reason: 'The old laptop is too slow',
    daysAgo: 1,
    status: 'PENDING',
  });
}

/** Two spare laptops. One is lent and should be back by now, the other can be handed out. */
export async function addDemoLoan(tx: Tx, companyId: string): Promise<void> {
  const it = await tx.department.findFirstOrThrow({ where: { companyId, code: 'IT' } });
  const branch = await tx.branch.findFirstOrThrow({ where: { companyId } });
  const store = await tx.user.findFirstOrThrow({
    where: { companyId, email: 'store@example.com' },
  });
  const returnBy = inDays(-2);
  const loan = await request(tx, companyId, {
    reason: 'Training for the new shift',
    daysAgo: 9,
    status: 'DONE',
    returnBy,
  });
  const spares: string[] = [];
  for (let count = 0; count < 2; count += 1) {
    const asset = await tx.asset.create({
      data: {
        companyId,
        assetCode: await nextCode(tx, companyId, LAPTOP),
        name: 'Laptop, spare',
        branchId: branch.id,
        categoryId: loan.categoryId,
        departmentId: it.id,
        purchasePrice: 62_000,
        purchaseDate: inDays(-300),
        warrantyEnd: inDays(430),
        status: 'IN_STOCK',
      },
    });
    await tx.assetAssignment.create({
      data: { companyId, assetId: asset.id, departmentId: it.id },
    });
    spares.push(asset.id);
  }
  await tx.assetLoan.create({
    data: {
      companyId,
      loanNo: await nextCode(tx, companyId, 'LN'),
      assetId: spares[0]!,
      requisitionItemId: loan.itemId,
      departmentId: loan.departmentId,
      employeeId: loan.employeeId,
      returnBy,
      givenById: store.id,
      givenAt: loan.createdAt,
    },
  });
}

/** One license that is fine, one that ends soon, and one that has ended. */
export async function addDemoLicenses(tx: Tx, companyId: string): Promise<void> {
  const crypto = new CryptoService();
  const manager = await tx.user.findFirstOrThrow({
    where: { companyId, email: 'farhana@example.com' },
  });
  const supplier = await tx.supplier.findFirst({ where: { companyId } });
  const employees = await tx.employee.findMany({ where: { companyId, isActive: true }, take: 3 });
  const licenses = [
    {
      name: 'Office suite',
      seats: 25,
      cost: 187_500,
      expiresOn: inDays(210),
      key: 'DEMO-OFFICE-1',
    },
    { name: 'Antivirus', seats: 40, cost: 48_000, expiresOn: inDays(16), key: 'DEMO-ANTI-2' },
    { name: 'Pattern design (CAD)', seats: 3, cost: 320_000, expiresOn: inDays(-5), key: null },
  ];
  for (const { key, ...values } of licenses) {
    const id = randomUUID();
    await tx.softwareLicense.create({
      data: {
        ...values,
        id,
        companyId,
        supplierId: supplier?.id,
        purchasedOn: inDays(-150),
        licenseKey: key && crypto.encrypt(key, id),
      },
    });
    await tx.licenseAssignment.createMany({
      data: employees.map((employee) => ({
        companyId,
        licenseId: id,
        employeeId: employee.id,
        givenById: manager.id,
      })),
    });
  }
}

/** Repair budgets of this year, for the departments that repair most. */
export async function addDemoBudgets(tx: Tx, companyId: string): Promise<void> {
  const year = budgetYearOf(dayInDhaka(), 7);
  const reports = await tx.serviceReport.findMany({
    where: { companyId, finishedAt: { not: null } },
    select: { totalCost: true, ticket: { select: { departmentId: true } } },
  });
  const spent = new Map<string, number>();
  for (const { totalCost, ticket } of reports) {
    spent.set(ticket.departmentId, (spent.get(ticket.departmentId) ?? 0) + totalCost.toNumber());
  }
  // Some use little of it, some too much.
  const shares = [1.4, 0.9, 3, 2];
  const rows = [...spent].map(([departmentId, cost], index) => ({
    companyId,
    departmentId,
    year,
    amount: Math.max(5000, Math.round((cost * shares[index % shares.length]!) / 1000) * 1000),
  }));
  await tx.departmentBudget.createMany({ data: rows });
}
