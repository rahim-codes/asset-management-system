import { dayInDhaka } from '../src/common/day.js';
import type { Tx } from '../src/database/database.service.js';
import { nextCode } from '../src/modules/master/code-counter.js';

const DAY = 86_400_000;
const inDays = (days: number) => new Date(dayInDhaka(new Date(Date.now() + days * DAY)));

/** Percent of the price an asset loses in a year, by the start of its code. */
const YEARLY_LOSS = { 'IT-': 25, 'MC-': 10 };

/** Servicing plans, yearly contracts that end soon, and what assets lose in value. */
export async function addDemoMaintenance(tx: Tx, companyId: string): Promise<void> {
  const where = { companyId };
  for (const [prefix, depreciationRate] of Object.entries(YEARLY_LOSS)) {
    await tx.category.updateMany({
      where: { companyId, codePrefix: { startsWith: prefix }, depreciationRate: null },
      data: { depreciationRate },
    });
  }
  const manager = await tx.user.findFirstOrThrow({
    where: { companyId, email: 'farhana@example.com' },
  });
  const technician = await tx.user.findFirstOrThrow({
    where: { companyId, email: 'rafiq@example.com' },
  });
  const assets = await tx.asset.findMany({
    where: { companyId, status: { in: ['ACTIVE', 'IN_STOCK'] } },
    orderBy: { assetCode: 'desc' },
    take: 3,
  });
  const plans = [
    { title: 'Oil change and cleaning', every: 3, unit: 'MONTH', nextOn: inDays(9) },
    { title: 'Check the safety parts', every: 6, unit: 'MONTH', nextOn: inDays(25) },
    { title: 'Clean and test', every: 2, unit: 'WEEK', nextOn: inDays(4) },
  ] as const;
  for (const [index, asset] of assets.entries()) {
    const plan = plans[index]!;
    await tx.maintenanceSchedule.create({
      data: {
        ...plan,
        companyId,
        assetId: asset.id,
        startOn: plan.nextOn,
        technicianId: index === 0 ? technician.id : null,
        createdById: manager.id,
      },
    });
  }
  const supplier = await tx.supplier.findFirst({ where });
  if (assets[0] && supplier) {
    await tx.asset.updateMany({
      where: { companyId, id: assets[0].id, amcEnd: null },
      data: { amcEnd: inDays(18), amcSupplierId: supplier.id },
    });
  }
}

/** One finished audit with something missing, and one that is going on. */
export async function addDemoAudits(tx: Tx, companyId: string): Promise<void> {
  const manager = await tx.user.findFirstOrThrow({
    where: { companyId, email: 'farhana@example.com' },
  });
  const it = await tx.department.findFirstOrThrow({ where: { companyId, code: 'IT' } });
  const dyeing = await tx.department.findFirstOrThrow({ where: { companyId, code: 'DYE' } });
  const audits = [
    { title: 'IT half year', department: it, daysAgo: 40, isClosed: true },
    { title: 'Dyeing year end', department: dyeing, daysAgo: 1, isClosed: false },
  ];
  for (const { title, department, daysAgo, isClosed } of audits) {
    const createdAt = new Date(Date.now() - daysAgo * DAY);
    const assets = await tx.asset.findMany({
      where: { companyId, departmentId: department.id, status: { not: 'SCRAPPED' } },
      orderBy: { assetCode: 'asc' },
    });
    if (assets.length === 0) continue;
    const audit = await tx.physicalAudit.create({
      data: {
        companyId,
        auditNo: await nextCode(tx, companyId, 'AU'),
        title,
        departmentId: department.id,
        createdById: manager.id,
        createdAt,
        ...(isClosed && { status: 'CLOSED', closedById: manager.id, closedAt: createdAt }),
      },
    });
    await tx.physicalAuditItem.createMany({
      data: assets.map((asset, index) => {
        const item = {
          companyId,
          auditId: audit.id,
          assetId: asset.id,
          departmentId: asset.departmentId,
          locationId: asset.locationId,
        };
        const seen = { scannedById: manager.id, scannedAt: createdAt };
        if (isClosed && index === 0) return { ...item, result: 'MISSING' as const };
        if (isClosed && index === 1) {
          return {
            ...item,
            ...seen,
            result: 'WRONG_PLACE' as const,
            foundDepartmentId: dyeing.id,
          };
        }
        if (!isClosed && index > 1) return item;
        return { ...item, ...seen, result: 'FOUND' as const, foundDepartmentId: department.id };
      }),
    });
  }
}
