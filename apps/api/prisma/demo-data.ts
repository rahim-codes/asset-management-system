import type { TicketEvent } from '@ams/shared';
import type { Tx } from '../src/database/database.service.js';

/** Department code, then its locations. */
const LOCATIONS: Record<string, string[]> = {
  GAR: ['Cutting room', 'Line 7'],
  KNT: ['Line 3', 'Store'],
  DYE: ['Floor 2'],
  IT: ['IT room', 'Server room'],
  ADM: ['Front office', 'Power house', 'Old store'],
};

const EMPLOYEES = [
  ['EMP-001', 'Farhana Akter', 'IT', 'Asset Manager', 'farhana@example.com'],
  ['EMP-002', 'Shahin Alam', 'DYE', 'Head of Dyeing', 'shahin@example.com'],
  ['EMP-003', 'Rafiq Islam', 'ADM', 'Technician', 'rafiq@example.com'],
  ['EMP-004', 'Mitu Rani', 'DYE', 'Operator', 'mitu@example.com'],
  ['EMP-005', 'Sumon Mia', 'ADM', 'Technician', null],
  ['EMP-006', 'Jahid Hasan', 'IT', 'Technician', null],
] as const;

const SUPPLIERS = [
  ['Tech Supply House', true],
  ['Dhaka Machinery', true],
  ['City Electric', true],
  ['Air Care Service', true],
  ['Office Mart', false],
] as const;

export async function addDemoMasterData(tx: Tx, companyId: string): Promise<void> {
  const branch = await tx.branch.findFirstOrThrow({ where: { companyId } });
  const departments = await tx.department.findMany({ where: { companyId } });
  const departmentId = (code: string) => departments.find((row) => row.code === code)!.id;

  await tx.location.createMany({
    data: Object.entries(LOCATIONS).flatMap(([code, names]) =>
      names.map((name) => ({
        companyId,
        name,
        branchId: branch.id,
        departmentId: departmentId(code),
      })),
    ),
  });
  await tx.supplier.createMany({
    data: SUPPLIERS.map(([name, isVendor]) => ({ companyId, name, isVendor })),
  });
  for (const [employeeNo, name, department, designation, email] of EMPLOYEES) {
    const employee = await tx.employee.create({
      data: {
        companyId,
        employeeNo,
        name,
        designation,
        email,
        departmentId: departmentId(department),
      },
    });
    if (email) {
      await tx.user.updateMany({ where: { companyId, email }, data: { employeeId: employee.id } });
    }
  }
}

type AssetRow = readonly [
  code: string,
  name: string,
  model: string,
  department: string,
  /** A location, or an employee number. */
  place: string,
  price: number,
  purchased: string,
  warrantyEnd: string,
  status: 'ACTIVE' | 'IN_STOCK' | 'DAMAGED' | 'SCRAPPED',
];

/** The assets of the design, so its screens can be compared with the real ones. */
const ASSETS: readonly AssetRow[] = [
  [
    'IT-MON-00009',
    'CRT monitor',
    '17 inch',
    'ADM',
    'Old store',
    6000,
    '2012-05-10',
    '2014-05-09',
    'SCRAPPED',
  ],
  [
    'IT-UPS-00067',
    'UPS',
    '1200 VA',
    'IT',
    'Server room',
    9500,
    '2023-10-15',
    '2025-10-14',
    'DAMAGED',
  ],
  [
    'IT-PCB-00104',
    'Desktop PC',
    'Core i3, 8 GB',
    'KNT',
    'Store',
    38000,
    '2022-12-20',
    '2025-12-19',
    'IN_STOCK',
  ],
  [
    'MC-SEW-00218',
    'Lockstitch machine',
    'Direct drive',
    'GAR',
    'Line 7',
    42000,
    '2025-02-12',
    '2027-02-11',
    'ACTIVE',
  ],
  [
    'EL-ACN-00017',
    'Split AC',
    '2 ton',
    'GAR',
    'Cutting room',
    90000,
    '2024-04-05',
    '2026-04-04',
    'ACTIVE',
  ],
  [
    'EL-GEN-00003',
    'Diesel generator',
    '250 kVA',
    'ADM',
    'Power house',
    1850000,
    '2024-06-18',
    '2027-06-17',
    'ACTIVE',
  ],
  [
    'IT-PRN-00023',
    'Laser printer',
    'Mono, network',
    'ADM',
    'Front office',
    26000,
    '2023-11-08',
    '2025-11-07',
    'ACTIVE',
  ],
  [
    'IT-LAP-00056',
    'Laptop',
    'Core i5, 16 GB',
    'IT',
    'EMP-001',
    76000,
    '2025-01-20',
    '2028-01-19',
    'ACTIVE',
  ],
  [
    'MC-KNT-00042',
    'Circular knitting machine',
    '34 inch, single jersey',
    'KNT',
    'Line 3',
    2650000,
    '2022-08-25',
    '2027-08-24',
    'ACTIVE',
  ],
  [
    'MC-PMP-00011',
    'Dye circulation pump',
    'DP-40',
    'DYE',
    'Floor 2',
    160000,
    '2023-03-14',
    '2025-03-13',
    'ACTIVE',
  ],
];

export async function addDemoAssets(tx: Tx, companyId: string): Promise<void> {
  const branch = await tx.branch.findFirstOrThrow({ where: { companyId } });
  const departments = await tx.department.findMany({ where: { companyId } });
  const categories = await tx.category.findMany({ where: { companyId } });
  const locations = await tx.location.findMany({ where: { companyId } });
  const employees = await tx.employee.findMany({ where: { companyId } });

  for (const [
    assetCode,
    name,
    model,
    department,
    place,
    price,
    bought,
    warranty,
    status,
  ] of ASSETS) {
    const prefix = assetCode.slice(0, -6);
    const lastValue = Number(assetCode.slice(-5));
    const departmentId = departments.find((row) => row.code === department)!.id;
    const locationId = locations.find(
      (row) => row.name === place && row.departmentId === departmentId,
    )?.id;
    const employeeId = employees.find((row) => row.employeeNo === place)?.id;
    const asset = await tx.asset.create({
      data: {
        companyId,
        assetCode,
        name,
        model,
        branchId: branch.id,
        categoryId: categories.find((row) => row.codePrefix === prefix)!.id,
        departmentId,
        locationId,
        employeeId,
        purchasePrice: price,
        purchaseDate: new Date(bought),
        warrantyEnd: new Date(warranty),
        status,
      },
    });
    await tx.assetAssignment.create({
      data: { companyId, assetId: asset.id, departmentId, locationId, employeeId },
    });
    await tx.codeCounter.upsert({
      where: { companyId_prefix: { companyId, prefix } },
      create: { companyId, prefix, lastValue },
      update: { lastValue },
    });
  }
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

interface DemoTicket {
  no: number;
  asset: string;
  problem: string;
  status: 'OPEN' | 'ASSIGNED' | 'IN_PROGRESS' | 'WAITING_PARTS' | 'AT_VENDOR' | 'RESOLVED';
  priority?: 'URGENT';
  /** Email of the technician. */
  technician?: string;
  /** Hours since it was opened. */
  age: number;
  /** Hours left of the time limit. Negative when it is late. */
  left: number;
  waitingNote?: string;
}

/** The board of the design. */
const TICKETS: readonly DemoTicket[] = [
  {
    no: 181,
    asset: 'IT-UPS-00067',
    problem: 'No backup',
    status: 'AT_VENDOR',
    technician: 'sumon@example.com',
    age: 90,
    left: -5,
    waitingNote: 'City Electric',
  },
  {
    no: 184,
    asset: 'MC-KNT-00042',
    problem: 'Belt worn',
    status: 'WAITING_PARTS',
    technician: 'rafiq@example.com',
    age: 100,
    left: -26,
    waitingNote: 'Belt',
  },
  {
    no: 185,
    asset: 'EL-GEN-00003',
    problem: 'Oil leak',
    status: 'IN_PROGRESS',
    technician: 'rafiq@example.com',
    age: 43,
    left: 4.9,
  },
  {
    no: 186,
    asset: 'IT-PCB-00104',
    problem: 'No display',
    status: 'RESOLVED',
    technician: 'jahid@example.com',
    age: 30,
    left: 20,
  },
  {
    no: 189,
    asset: 'IT-LAP-00056',
    problem: 'Battery not charging',
    status: 'ASSIGNED',
    technician: 'jahid@example.com',
    age: 0.5,
    left: 47.5,
  },
  {
    no: 190,
    asset: 'EL-ACN-00017',
    problem: 'Not cooling',
    status: 'ASSIGNED',
    technician: 'sumon@example.com',
    age: 20,
    left: 28,
  },
  {
    no: 191,
    asset: 'IT-PRN-00023',
    problem: 'Paper jam',
    status: 'OPEN',
    priority: 'URGENT',
    age: 0.1,
    left: 3.9,
  },
  { no: 192, asset: 'MC-SEW-00218', problem: 'Thread breaking', status: 'OPEN', age: 10, left: 38 },
];

/** Earlier repairs of the pump: days ago, problem, work, cost. */
const PUMP_HISTORY = [
  [345, 'Noise and vibration', 'Coupling changed', 3200],
  [273, 'Speed not changing', 'Inverter repaired', 18400],
  [199, 'Low pressure', 'Impeller changed', 22500],
  [126, 'Motor overheating', 'Motor rewinding', 28000],
  [84, 'Water leaking', 'Seal and bearing changed', 7800],
  [37, 'Shaft out of alignment', 'Shaft repair', 12600],
] as const;

/** Tickets, service reports and an approval, with times counted back from now. */
export async function addDemoTickets(
  tx: Tx,
  companyId: string,
  passwordHash: string,
): Promise<void> {
  const now = Date.now();
  const role = await tx.role.findFirstOrThrow({ where: { companyId, key: 'TECHNICIAN' } });
  // The other two technicians of the design can sign in from now on.
  for (const [employeeNo, email] of [
    ['EMP-005', 'sumon@example.com'],
    ['EMP-006', 'jahid@example.com'],
  ] as const) {
    if ((await tx.user.count({ where: { companyId, email } })) > 0) continue;
    const employee = await tx.employee.findFirstOrThrow({ where: { companyId, employeeNo } });
    await tx.user.create({
      data: {
        companyId,
        roleId: role.id,
        employeeId: employee.id,
        name: employee.name,
        email,
        passwordHash,
      },
    });
  }

  const users = await tx.user.findMany({ where: { companyId } });
  const user = (email: string) => users.find((row) => row.email === email)!;
  const assets = await tx.asset.findMany({ where: { companyId } });
  const manager = user('farhana@example.com');
  const mitu = user('mitu@example.com');
  const rafiq = user('rafiq@example.com');

  const problemId = async (asset: (typeof assets)[number], name: string) => {
    const { categoryId } = asset;
    const found = await tx.problemType.findFirst({
      where: { companyId, name, OR: [{ categoryId }, { categoryId: null }] },
    });
    return found?.id ?? (await tx.problemType.create({ data: { companyId, categoryId, name } })).id;
  };
  const log = (
    ticketId: string,
    event: TicketEvent,
    at: number,
    userId: string,
    details: object = {},
    note?: string,
  ) =>
    tx.ticketLog.create({
      data: { companyId, ticketId, event, userId, details, note, createdAt: new Date(at) },
    });
  const underRepair = (assetId: string) =>
    tx.asset.update({
      where: { companyId_id: { companyId, id: assetId } },
      data: { status: 'UNDER_REPAIR' },
    });

  const pump = assets.find((row) => row.assetCode === 'MC-PMP-00011')!;
  for (const [index, [daysAgo, problem, workDone, cost]] of PUMP_HISTORY.entries()) {
    const start = now - daysAgo * DAY;
    const finish = start + 8 * HOUR;
    const ticket = await tx.ticket.create({
      data: {
        companyId,
        ticketNo: `TKT-${String(101 + index).padStart(5, '0')}`,
        assetId: pump.id,
        departmentId: pump.departmentId,
        problemTypeId: await problemId(pump, problem),
        raisedById: mitu.id,
        assignedToId: rafiq.id,
        status: 'CLOSED',
        createdAt: new Date(start),
        dueAt: new Date(start + 48 * HOUR),
        pausedAt: new Date(finish),
        resolvedAt: new Date(finish),
        closedAt: new Date(finish + HOUR),
      },
    });
    await tx.serviceReport.create({
      data: {
        companyId,
        ticketId: ticket.id,
        technicianId: rafiq.id,
        reportNo: `SR-${String(101 + index).padStart(5, '0')}`,
        diagnosis: problem,
        workDone,
        labourCost: cost,
        totalCost: cost,
        startedAt: new Date(start + HOUR),
        finishedAt: new Date(finish),
      },
    });
    await log(ticket.id, 'OPENED', start, mitu.id, { priority: 'NORMAL', hours: 48 });
    await log(ticket.id, 'RESOLVED', finish, rafiq.id, {}, workDone);
    await log(ticket.id, 'CLOSED', finish + HOUR, mitu.id);
  }

  let reportNo = 147;
  for (const demo of TICKETS) {
    const asset = assets.find((row) => row.assetCode === demo.asset)!;
    const technician = demo.technician ? user(demo.technician) : null;
    const opened = now - demo.age * HOUR;
    const hours = demo.priority === 'URGENT' ? 4 : 48;
    const isWaiting = demo.status === 'WAITING_PARTS' || demo.status === 'AT_VENDOR';
    const isResolved = demo.status === 'RESOLVED';
    const isStarted = isWaiting || isResolved || demo.status === 'IN_PROGRESS';
    // The clock of a waiting ticket stopped some hours ago.
    const paused = isWaiting || isResolved ? now - 3 * HOUR : null;
    const ticket = await tx.ticket.create({
      data: {
        companyId,
        ticketNo: `TKT-${String(demo.no).padStart(5, '0')}`,
        assetId: asset.id,
        departmentId: asset.departmentId,
        problemTypeId: await problemId(asset, demo.problem),
        priority: demo.priority ?? 'NORMAL',
        raisedById: manager.id,
        assignedToId: technician?.id,
        status: demo.status,
        assetStatus: isStarted ? asset.status : null,
        createdAt: new Date(opened),
        dueAt: new Date((paused ?? now) + demo.left * HOUR),
        pausedAt: paused ? new Date(paused) : null,
        resolvedAt: isResolved && paused ? new Date(paused) : null,
        waitingNote: demo.waitingNote,
        waitingUntil: isWaiting ? new Date(now + 2 * DAY) : null,
      },
    });
    const limit = { priority: demo.priority ?? 'NORMAL', hours };
    await log(ticket.id, 'OPENED', opened, manager.id, limit);
    if (!technician) continue;
    const assigned = opened + 0.2 * HOUR;
    await log(ticket.id, 'ASSIGNED', assigned, manager.id, {
      ...limit,
      technician: technician.name,
    });
    if (!isStarted) continue;
    const started = opened + HOUR;
    reportNo += 1;
    await underRepair(asset.id);
    await log(ticket.id, 'STARTED', started, technician.id);
    await tx.serviceReport.create({
      data: {
        companyId,
        ticketId: ticket.id,
        technicianId: technician.id,
        reportNo: `SR-${String(reportNo).padStart(5, '0')}`,
        startedAt: new Date(started),
        ...(isResolved && {
          diagnosis: 'The memory module was loose.',
          workDone: 'Cleaned the slots and fixed the memory.',
          labourCost: 500,
          totalCost: 500,
          finishedAt: new Date(paused!),
        }),
      },
    });
    if (isWaiting)
      await log(
        ticket.id,
        demo.status as TicketEvent,
        paused!,
        technician.id,
        {},
        demo.waitingNote,
      );
    if (isResolved) await log(ticket.id, 'RESOLVED', paused!, technician.id);
  }

  await addDemoReport();

  for (const [prefix, lastValue] of [
    ['TKT', 192],
    ['SR', 152],
  ] as const) {
    await tx.codeCounter.upsert({
      where: { companyId_prefix: { companyId, prefix } },
      create: { companyId, prefix, lastValue },
      update: { lastValue },
    });
  }

  /** TKT-00187 with SR-00152: six hours, over the time limit, with an approval. */
  async function addDemoReport() {
    const shahin = user('shahin@example.com');
    const finished = now - HOUR;
    const opened = finished - 6 * HOUR;
    const at = (hours: number) => opened + hours * HOUR;
    const workDone =
      'Changed two bearings and the seal, aligned the shaft, then ran the pump for 30 minutes at full load.';
    const { id: ticketId } = await tx.ticket.create({
      data: {
        companyId,
        ticketNo: 'TKT-00187',
        assetId: pump.id,
        departmentId: pump.departmentId,
        problemTypeId: await problemId(pump, 'Motor overheating'),
        priority: 'URGENT',
        raisedById: mitu.id,
        assignedToId: rafiq.id,
        status: 'RESOLVED',
        assetStatus: pump.status,
        createdAt: new Date(opened),
        dueAt: new Date(at(4)),
        pausedAt: new Date(finished),
        resolvedAt: new Date(finished),
      },
    });
    await underRepair(pump.id);
    const { id: serviceReportId } = await tx.serviceReport.create({
      data: {
        companyId,
        ticketId,
        technicianId: rafiq.id,
        reportNo: 'SR-00152',
        diagnosis:
          'Bearing was dry and worn, so the shaft was rubbing. Water had passed the mechanical seal.',
        workDone,
        labourCost: 1500,
        otherCost: 300,
        otherCostNote: 'Transport',
        totalCost: 5900,
        startedAt: new Date(at(0.7)),
        finishedAt: new Date(finished),
      },
    });
    for (const [name, quantity, unitPrice] of [
      ['Mechanical seal, 40 mm', 1, 3200],
      ['Bearing 6205', 2, 450],
    ] as const) {
      const { id: partId } = await tx.part.findFirstOrThrow({ where: { companyId, name } });
      await tx.servicePart.create({
        data: { companyId, serviceReportId, partId, quantity, unitPrice },
      });
    }
    await tx.approval.create({
      data: {
        companyId,
        ticketId,
        amount: 5900,
        status: 'APPROVED',
        requestedById: rafiq.id,
        decidedById: shahin.id,
        decidedAt: new Date(at(2.4)),
        createdAt: new Date(at(2.1)),
      },
    });
    const limit = { priority: 'URGENT', hours: 4 };
    await log(ticketId, 'OPENED', at(0), mitu.id, limit);
    await log(ticketId, 'ASSIGNED', at(0.25), manager.id, { ...limit, technician: rafiq.name });
    await log(ticketId, 'STARTED', at(0.7), rafiq.id);
    await log(ticketId, 'APPROVAL_ASKED', at(2.1), rafiq.id, { amount: 5900, limit: 5000 });
    await log(ticketId, 'APPROVED', at(2.4), shahin.id, { amount: 5900 });
    await log(ticketId, 'RESOLVED', finished, rafiq.id, { lateMinutes: 120 }, workDone);
  }
}
