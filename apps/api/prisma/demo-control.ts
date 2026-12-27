import type { AssetStatus } from '@ams/shared';
import { dayInDhaka } from '../src/common/day.js';
import { nextCode } from '../src/modules/master/code-counter.js';
import type { Tx } from '../src/database/database.service.js';

const DAY = 86_400_000;

/** Assets that are free to move. The ones of the design are nearly all in repair. */
const FREE_ASSETS = [
  { key: 'laptop', prefix: 'IT-LAP', name: 'Laptop', model: 'Core i5, 8 GB', price: 62000 },
  { key: 'desktop', prefix: 'IT-PCB', name: 'Desktop PC', model: 'Core i5, 16 GB', price: 54000 },
  { key: 'ups', prefix: 'IT-UPS', name: 'UPS', model: '650 VA', price: 4500 },
  { key: 'printer', prefix: 'IT-PRN', name: 'Printer', model: 'Dot matrix', price: 21000 },
] as const;
type FreeAsset = (typeof FREE_ASSETS)[number]['key'];

/** A finished and a waiting transfer, a standby asset, a sold and a waiting scrap. */
export async function addDemoControl(tx: Tx, companyId: string): Promise<void> {
  const where = { companyId };
  const ago = (days: number) => new Date(Date.now() - days * DAY);
  const users = await tx.user.findMany({ where });
  const user = (email: string) => users.find((row) => row.email === email)!;
  const manager = user('farhana@example.com');
  const head = user('shahin@example.com');
  const mitu = user('mitu@example.com');
  const admin = user('admin@example.com');
  const departments = await tx.department.findMany({ where });
  const department = (code: string) => departments.find((row) => row.code === code)!;
  const [it, dyeing] = [department('IT'), department('DYE')];
  const { id: branchId } = await tx.branch.findFirstOrThrow({ where });
  const categories = await tx.category.findMany({ where });

  const assetIds = {} as Record<FreeAsset, string>;
  for (const { key, prefix, name, model, price } of FREE_ASSETS) {
    const isLaptop = key === 'laptop';
    const status: AssetStatus = isLaptop ? 'ACTIVE' : key === 'printer' ? 'DAMAGED' : 'IN_STOCK';
    const { id: assetId } = await tx.asset.create({
      data: {
        companyId,
        assetCode: await nextCode(tx, companyId, prefix),
        name,
        model,
        branchId,
        categoryId: categories.find((row) => row.codePrefix === prefix)!.id,
        departmentId: isLaptop ? dyeing.id : it.id,
        employeeId: isLaptop ? mitu.employeeId : null,
        purchasePrice: price,
        purchaseDate: ago(isLaptop ? 60 : 900),
        status,
      },
    });
    assetIds[key] = assetId;
    await tx.assetAssignment.create({
      data: {
        companyId,
        assetId,
        departmentId: it.id,
        startedAt: ago(60),
        endedAt: isLaptop ? ago(18) : null,
      },
    });
  }
  await tx.assetAssignment.create({
    data: {
      companyId,
      assetId: assetIds.laptop,
      departmentId: dyeing.id,
      employeeId: mitu.employeeId,
      startedAt: ago(18),
    },
  });

  await tx.assetTransfer.create({
    data: {
      companyId,
      transferNo: await nextCode(tx, companyId, 'TR'),
      status: 'DONE',
      assetId: assetIds.laptop,
      fromDepartmentId: it.id,
      toBranchId: branchId,
      toDepartmentId: dyeing.id,
      toEmployeeId: mitu.employeeId,
      reason: 'New laptop for the dyeing recipes',
      requestedById: manager.id,
      createdAt: ago(20),
      decidedById: head.id,
      decidedAt: ago(19),
      receivedById: mitu.id,
      receivedAt: ago(18),
    },
  });
  await tx.assetTransfer.create({
    data: {
      companyId,
      transferNo: await nextCode(tx, companyId, 'TR'),
      assetId: assetIds.desktop,
      fromDepartmentId: it.id,
      toBranchId: branchId,
      toDepartmentId: dyeing.id,
      reason: 'Computer for the dyeing office',
      requestedById: manager.id,
    },
  });

  const ticket = await tx.ticket.findFirst({
    where: { companyId, status: 'AT_VENDOR', asset: { categoryId: categoryOf('IT-UPS') } },
    include: { asset: true },
  });
  if (ticket) {
    const { employeeId } = ticket.asset;
    await tx.assetLoan.create({
      data: {
        companyId,
        loanNo: await nextCode(tx, companyId, 'SB'),
        assetId: assetIds.ups,
        ticketId: ticket.id,
        departmentId: ticket.departmentId,
        employeeId,
        returnBy: new Date(dayInDhaka(ago(-5))),
        givenById: manager.id,
      },
    });
    await tx.asset.update({
      where: { companyId_id: { companyId, id: assetIds.ups } },
      data: { status: 'ACTIVE', employeeId },
    });
  }

  const monitor = await tx.asset.findFirst({ where: { companyId, assetCode: 'IT-MON-00009' } });
  if (monitor?.status === 'SCRAPPED') {
    await tx.assetScrap.create({
      data: {
        companyId,
        scrapNo: await nextCode(tx, companyId, 'SC'),
        status: 'APPROVED',
        assetId: monitor.id,
        reason: 'OUTDATED',
        requestedById: manager.id,
        createdAt: ago(35),
        decidedById: admin.id,
        decidedAt: ago(34),
        salePrice: 350,
        buyer: 'Local scrap dealer',
        soldOn: new Date(dayInDhaka(ago(30))),
      },
    });
  }
  await tx.assetScrap.create({
    data: {
      companyId,
      scrapNo: await nextCode(tx, companyId, 'SC'),
      assetId: assetIds.printer,
      reason: 'BROKEN',
      note: 'The print head is broken and is not sold any more.',
      requestedById: manager.id,
    },
  });

  function categoryOf(prefix: string) {
    return categories.find((row) => row.codePrefix === prefix)!.id;
  }
}
