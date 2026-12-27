import { dayInDhaka } from '../src/common/day.js';
import type { Tx } from '../src/database/database.service.js';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

interface DemoPart {
  name: string;
  price: number;
  /** What came in at the start. */
  opening: number;
  supplier: string;
  /** Days ago, quantity, and who took it. */
  taken: [daysAgo: number, quantity: number, note: string][];
}

/** After these moves the store holds what the design shows. */
const PARTS: readonly DemoPart[] = [
  {
    name: 'Mechanical seal, 40 mm',
    price: 3200,
    opening: 6,
    supplier: 'Dhaka Machinery',
    taken: [[12, 2, 'Rafiq Islam, spare pump']],
  },
  {
    name: 'Bearing 6205',
    price: 450,
    opening: 40,
    supplier: 'Dhaka Machinery',
    taken: [
      [21, 8, 'Knitting, yearly service'],
      [9, 4, 'Sumon Mia'],
    ],
  },
  {
    name: 'Drive belt, knitting',
    price: 4800,
    opening: 1,
    supplier: 'Dhaka Machinery',
    taken: [[6, 1, 'Knitting, line 3']],
  },
  {
    name: 'SSD 512 GB',
    price: 5200,
    opening: 5,
    supplier: 'Tech Supply House',
    taken: [[15, 3, 'Jahid Hasan']],
  },
  {
    name: 'Toner, black',
    price: 2400,
    opening: 9,
    supplier: 'Office Mart',
    taken: [
      [18, 4, 'Front office'],
      [4, 3, 'Garments office'],
    ],
  },
  {
    name: 'Inverter 5.5 kW',
    price: 31000,
    opening: 2,
    supplier: 'City Electric',
    taken: [],
  },
  {
    name: 'Contactor 32 A',
    price: 1150,
    opening: 14,
    supplier: 'City Electric',
    taken: [[11, 3, 'Sumon Mia']],
  },
  {
    name: 'AC capacitor 45 µF',
    price: 380,
    opening: 13,
    supplier: 'Air Care Service',
    taken: [[8, 4, 'Cutting room']],
  },
  {
    name: 'Sewing needle',
    price: 12,
    opening: 600,
    supplier: 'Dhaka Machinery',
    taken: [[5, 150, 'Line 7']],
  },
  {
    name: 'UPS battery 12 V',
    price: 1950,
    opening: 8,
    supplier: 'City Electric',
    taken: [[14, 2, 'Server room']],
  },
  {
    name: 'Lubricating oil',
    price: 620,
    opening: 30,
    supplier: 'Dhaka Machinery',
    taken: [[7, 12, 'Power house']],
  },
];

/** Oldest first: vendor, asset, problem, days ago, days away, cost. */
const VENDOR_JOBS = [
  ['City Electric', 'IT-UPS-00067', 'No backup', 200, 6, 4200],
  ['City Electric', 'EL-GEN-00003', 'Does not start', 160, 3, 12500],
  ['Air Care Service', 'EL-ACN-00017', 'Not cooling', 150, 2, 3500],
  ['City Electric', 'IT-UPS-00067', 'No backup', 130, 5, 3800],
  ['Tech Supply House', 'IT-PRN-00023', 'Faint print', 120, 3, 2600],
  ['Dhaka Machinery', 'MC-KNT-00042', 'Belt worn', 100, 4, 18500],
  ['Air Care Service', 'EL-ACN-00017', 'Not cooling', 80, 2, 4200],
  ['Dhaka Machinery', 'MC-SEW-00218', 'Skipped stitches', 60, 2, 1800],
] as const;

/** Not for a repair: supplier, asset, reason, days ago, back in days, came back days ago. */
const OTHER_PASSES = [
  ['Office Mart', 'IT-LAP-00056', 'Demo at the head office', 40, -38, 38],
  ['Tech Supply House', 'IT-PCB-00104', 'Memory test', 33, -30, 31],
  ['Dhaka Machinery', 'MC-SEW-00218', 'Trade fair', 25, -20, 20],
] as const;
const OUTSIDE = [
  ['Tech Supply House', 'IT-PCB-00104', 'Upgrade offer', 6, -1],
  ['Dhaka Machinery', 'MC-SEW-00218', 'Machine setting', 1, 6],
] as const;

/** Parts in the store, gate passes, and the work of the vendors. */
export async function addDemoStore(tx: Tx, companyId: string): Promise<void> {
  const now = Date.now();
  const ago = (days: number) => new Date(now - days * DAY);
  const where = { companyId };
  const users = await tx.user.findMany({ where });
  const user = (email: string) => users.find((row) => row.email === email)!;
  const store = user('store@example.com');
  const manager = user('farhana@example.com');
  const sumon = user('sumon@example.com');
  const suppliers = await tx.supplier.findMany({ where });
  const supplierId = (name: string) => suppliers.find((row) => row.name === name)!.id;
  const assets = await tx.asset.findMany({ where });
  const asset = (code: string) => assets.find((row) => row.assetCode === code)!;

  await addStock();

  // The numbers end as in the design, where GP-00064 is the UPS at City Electric.
  let passNo = 52;
  const addPass = async (
    supplier: string,
    assetCode: string,
    reason: string,
    outAt: Date,
    returnBy: Date,
    returnedAt?: Date,
  ) => {
    passNo += 1;
    return tx.gatePass.create({
      data: {
        companyId,
        gatePassNo: `GP-${String(passNo).padStart(5, '0')}`,
        assetId: asset(assetCode).id,
        supplierId: supplierId(supplier),
        reason,
        carriedBy: sumon.name,
        outAt,
        returnBy: new Date(dayInDhaka(returnBy)),
        returnedAt,
        createdById: store.id,
      },
    });
  };

  for (const [index, job] of VENDOR_JOBS.entries()) await addVendorJob(index, job);
  for (const [supplier, code, reason, daysAgo, back, returned] of OTHER_PASSES) {
    await addPass(supplier, code, reason, ago(daysAgo), ago(-back), ago(returned));
  }
  await addUpsAtVendor();
  for (const [supplier, code, reason, daysAgo, back] of OUTSIDE) {
    await addPass(supplier, code, reason, ago(daysAgo), ago(-back));
  }
  await tx.codeCounter.upsert({
    where: { companyId_prefix: { companyId, prefix: 'GP' } },
    create: { companyId, prefix: 'GP', lastValue: passNo },
    update: { lastValue: passNo },
  });

  async function addStock() {
    const report = await tx.serviceReport.findFirst({ where: { companyId, reportNo: 'SR-00152' } });
    const parts = await tx.part.findMany({ where });
    const quantities = new Map<string, number>();
    const move = async (
      type: 'IN' | 'OUT' | 'SERVICE',
      partId: string,
      quantity: number,
      createdAt: Date,
      more: { supplierId?: string; note?: string; unitPrice?: number; serviceReportId?: string },
    ) => {
      quantities.set(partId, (quantities.get(partId) ?? 0) + quantity);
      await tx.stockMove.create({
        data: { companyId, type, partId, quantity, createdAt, userId: store.id, ...more },
      });
    };
    for (const { name, price, opening, supplier, taken } of PARTS) {
      const part = parts.find((row) => row.name === name);
      if (!part) continue;
      await tx.part.update({
        where: { companyId_id: { companyId, id: part.id } },
        data: { lastPrice: price },
      });
      const from = { supplierId: supplierId(supplier), unitPrice: price };
      await move('IN', part.id, opening, ago(45), from);
      for (const [daysAgo, quantity, note] of taken) {
        await move('OUT', part.id, -quantity, ago(daysAgo), { note, unitPrice: price });
      }
      if (name === 'SSD 512 GB') await move('IN', part.id, 5, new Date(now - HOUR), from);
    }
    // The parts of the finished pump repair.
    const used = report
      ? await tx.servicePart.findMany({
          where: { companyId, serviceReportId: report.id, partId: { not: null } },
        })
      : [];
    for (const { partId, quantity, unitPrice, serviceReportId } of used) {
      await move('SERVICE', partId!, -Number(quantity), report!.finishedAt ?? new Date(now), {
        unitPrice: Number(unitPrice),
        serviceReportId,
      });
    }
    await tx.partStock.createMany({
      data: [...quantities].map(([partId, quantity]) => ({ companyId, partId, quantity })),
    });
  }

  async function addVendorJob(
    index: number,
    [vendor, code, problem, daysAgo, days, cost]: (typeof VENDOR_JOBS)[number],
  ) {
    const { id: assetId, categoryId, departmentId } = asset(code);
    const type = await tx.problemType.findFirstOrThrow({
      where: { companyId, categoryId, name: problem },
    });
    const out = ago(daysAgo);
    const opened = new Date(out.getTime() - 4 * HOUR);
    const back = new Date(out.getTime() + days * DAY);
    const number = String(107 + index).padStart(5, '0');
    const ticket = await tx.ticket.create({
      data: {
        companyId,
        ticketNo: `TKT-${number}`,
        assetId,
        departmentId,
        problemTypeId: type.id,
        raisedById: manager.id,
        assignedToId: sumon.id,
        status: 'CLOSED',
        createdAt: opened,
        dueAt: new Date(back.getTime() + 40 * HOUR),
        pausedAt: back,
        resolvedAt: back,
        closedAt: back,
      },
    });
    await tx.serviceReport.create({
      data: {
        companyId,
        ticketId: ticket.id,
        technicianId: sumon.id,
        reportNo: `SR-${number}`,
        diagnosis: problem,
        workDone: `Repaired by ${vendor}.`,
        vendorCost: cost,
        totalCost: cost,
        startedAt: opened,
        finishedAt: back,
      },
    });
    for (const [event, at, note] of [
      ['OPENED', opened, undefined],
      ['STARTED', opened, undefined],
      ['AT_VENDOR', out, vendor],
      ['RESUMED', back, vendor],
      ['RESOLVED', back, `Repaired by ${vendor}.`],
      ['CLOSED', back, undefined],
    ] as const) {
      await tx.ticketLog.create({
        data: {
          companyId,
          ticketId: ticket.id,
          event,
          note,
          createdAt: at,
          userId: event === 'OPENED' || event === 'CLOSED' ? manager.id : sumon.id,
          details: event === 'OPENED' ? { priority: 'NORMAL', hours: 48 } : {},
        },
      });
    }
    const pass = await addPass(vendor, code, problem, out, back, back);
    await tx.vendorRepair.create({
      data: {
        companyId,
        ticketId: ticket.id,
        gatePassId: pass.id,
        vendorId: supplierId(vendor),
        quotedCost: cost,
        cost,
      },
    });
  }

  /** TKT-00181 is at the vendor on the board already. This adds its paper and its cost. */
  async function addUpsAtVendor() {
    const vendor = 'City Electric';
    const quotedCost = 3500;
    const ticket = await tx.ticket.findFirst({
      where: { companyId, ticketNo: 'TKT-00181', status: 'AT_VENDOR' },
      include: { report: true },
    });
    // The ticket stands still since the UPS left.
    const out = ticket?.pausedAt ?? ago(0);
    const back = ticket?.waitingUntil ?? ago(-2);
    const pass = await addPass(vendor, 'IT-UPS-00067', 'No backup', out, back);
    if (!ticket?.report) return;
    await tx.vendorRepair.create({
      data: {
        companyId,
        ticketId: ticket.id,
        gatePassId: pass.id,
        vendorId: supplierId(vendor),
        quotedCost,
      },
    });
    await tx.serviceReport.update({
      where: { companyId_id: { companyId, id: ticket.report.id } },
      data: { vendorCost: quotedCost, totalCost: { increment: quotedCost } },
    });
  }
}
