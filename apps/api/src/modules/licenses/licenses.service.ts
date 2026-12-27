import {
  LICENSE_STATES,
  type LicenseDetail,
  type LicenseInput,
  type LicenseList,
  type LicenseQuery,
  type LicenseRow,
  type LicenseSeatInput,
  type LicenseState,
  type SessionUser,
} from '@ams/shared';
import { Injectable } from '@nestjs/common';
import { AppException } from '../../common/app-exception.js';
import { CryptoService } from '../../common/crypto.service.js';
import { dayInDhaka, toDay } from '../../common/day.js';
import { DatabaseService, type Tx } from '../../database/database.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { AuditService, type Actor } from '../audit/audit.service.js';
import { SettingsService } from '../settings/settings.service.js';

const DAY = 86_400_000;
const IN_USE = { where: { endedAt: null } } as const;
const INCLUDE = {
  supplier: { select: { id: true, name: true } },
  _count: { select: { assignments: IN_USE } },
} satisfies Prisma.SoftwareLicenseInclude;
type Source = Prisma.SoftwareLicenseGetPayload<{ include: typeof INCLUDE }>;

const today = () => new Date(dayInDhaka());

const whereState = (state: LicenseState, alertDays: number): Prisma.SoftwareLicenseWhereInput => {
  const soon = new Date(+today() + alertDays * DAY);
  switch (state) {
    case 'OFF':
      return { isActive: false };
    case 'ENDED':
      return { isActive: true, expiresOn: { lt: today() } };
    case 'ENDING':
      return { isActive: true, expiresOn: { gte: today(), lte: soon } };
    case 'VALID':
      return { isActive: true, OR: [{ expiresOn: null }, { expiresOn: { gt: soon } }] };
  }
};

const toRow = (license: Source, alertDays: number): LicenseRow => {
  const { expiresOn, isActive } = license;
  const daysLeft = expiresOn && Math.round((+expiresOn - +today()) / DAY);
  let state: LicenseState = 'VALID';
  if (!isActive) state = 'OFF';
  else if (daysLeft !== null && daysLeft < 0) state = 'ENDED';
  else if (daysLeft !== null && daysLeft <= alertDays) state = 'ENDING';
  return {
    id: license.id,
    name: license.name,
    supplier: license.supplier,
    seats: license.seats,
    used: license._count.assignments,
    purchasedOn: license.purchasedOn && toDay(license.purchasedOn),
    expiresOn: expiresOn && toDay(expiresOn),
    daysLeft,
    cost: license.cost?.toString() ?? null,
    hasKey: license.licenseKey !== null,
    note: license.note,
    isActive,
    state,
  };
};

/** The log must never hold the key itself. */
const forLog = ({ licenseKey, ...license }: Prisma.SoftwareLicenseGetPayload<object>) => ({
  ...license,
  hasKey: licenseKey !== null,
});

/** FR-37: which software the company may use, until when, and who uses it. */
@Injectable()
export class LicensesService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
    private readonly settings: SettingsService,
    private readonly crypto: CryptoService,
  ) {}

  list(user: SessionUser, query: LicenseQuery): Promise<LicenseList> {
    const companyId = user.company.id;
    const contains = { contains: query.search, mode: 'insensitive' } as const;
    return this.db.forCompany(companyId, async (tx) => {
      const { warrantyAlertDays } = await this.settings.getInTx(tx, companyId);
      const base: Prisma.SoftwareLicenseWhereInput = {
        companyId,
        ...(query.search && {
          OR: [
            { name: contains },
            { supplier: { name: contains } },
            { assignments: { some: { ...IN_USE.where, employee: { name: contains } } } },
            { assignments: { some: { ...IN_USE.where, asset: { assetCode: contains } } } },
          ],
        }),
      };
      const count = (state: LicenseState) =>
        tx.softwareLicense.count({
          where: { AND: [base, whereState(state, warrantyAlertDays)] },
        });
      const counts = {} as Record<LicenseState, number>;
      for (const state of LICENSE_STATES) counts[state] = await count(state);
      const items = await tx.softwareLicense.findMany({
        where: { AND: [base, query.state ? whereState(query.state, warrantyAlertDays) : {}] },
        include: INCLUDE,
        orderBy: [
          { isActive: 'desc' },
          { expiresOn: { sort: 'asc', nulls: 'last' } },
          { name: 'asc' },
        ],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      });
      return {
        items: items.map((item) => toRow(item, warrantyAlertDays)),
        total: query.state
          ? counts[query.state]
          : Object.values(counts).reduce((sum, value) => sum + value, 0),
        counts,
      };
    });
  }

  async countEnding(tx: Tx, companyId: string): Promise<number> {
    const { warrantyAlertDays } = await this.settings.getInTx(tx, companyId);
    return tx.softwareLicense.count({
      where: {
        companyId,
        OR: [whereState('ENDED', 0), whereState('ENDING', warrantyAlertDays)],
      },
    });
  }

  find(companyId: string, id: string): Promise<LicenseDetail> {
    return this.db.forCompany(companyId, async (tx) => {
      const { warrantyAlertDays } = await this.settings.getInTx(tx, companyId);
      const license = await tx.softwareLicense.findUnique({
        where: { companyId_id: { companyId, id } },
        include: INCLUDE,
      });
      if (!license) throw new AppException('NOT_FOUND');
      const users = await tx.licenseAssignment.findMany({
        where: { companyId, licenseId: id, endedAt: null },
        include: {
          employee: { include: { department: { select: { name: true } } } },
          asset: { select: { assetCode: true, name: true } },
          givenBy: { select: { name: true } },
        },
        orderBy: { givenAt: 'desc' },
      });
      return {
        ...toRow(license, warrantyAlertDays),
        users: users.map((seat) => ({
          id: seat.id,
          employee: seat.employee && {
            name: seat.employee.name,
            employeeNo: seat.employee.employeeNo,
            department: seat.employee.department.name,
            isActive: seat.employee.isActive,
          },
          asset: seat.asset,
          givenBy: seat.givenBy.name,
          givenAt: seat.givenAt.toISOString(),
        })),
      };
    });
  }

  /** Who looked at a key is in the audit log. */
  readKey(actor: Actor, id: string): Promise<{ licenseKey: string | null }> {
    const { companyId } = actor;
    return this.db.forCompany(companyId, async (tx) => {
      const license = await this.lock(tx, companyId, id);
      if (!license.licenseKey) return { licenseKey: null };
      await this.audit.recordChange(tx, actor, {
        action: 'UPDATE',
        entity: 'license',
        entityId: id,
        after: { name: license.name, keyWasShown: true },
      });
      return { licenseKey: this.crypto.decrypt(license.licenseKey, id) };
    });
  }

  create(actor: Actor, input: LicenseInput): Promise<{ id: string }> {
    const { companyId } = actor;
    return this.db.forCompany(companyId, async (tx) => {
      const { licenseKey, ...data } = await this.toData(tx, companyId, input);
      const { id } = await tx.softwareLicense.create({ data: { ...data, companyId } });
      // The id is needed to encrypt it.
      const after = await tx.softwareLicense.update({
        where: { companyId_id: { companyId, id } },
        data: { licenseKey: licenseKey ? this.crypto.encrypt(licenseKey, id) : null },
      });
      await this.audit.recordChange(tx, actor, {
        action: 'CREATE',
        entity: 'license',
        entityId: id,
        after: forLog(after),
      });
      return { id };
    });
  }

  update(actor: Actor, id: string, input: LicenseInput): Promise<void> {
    const { companyId } = actor;
    return this.db.forCompany(companyId, async (tx) => {
      const before = await this.lock(tx, companyId, id);
      const { licenseKey, ...data } = await this.toData(tx, companyId, input);
      if (data.seats < (await this.countUsed(tx, companyId, id))) {
        throw new AppException('VALIDATION_FAILED', { seats: 'more are in use' });
      }
      const after = await tx.softwareLicense.update({
        where: { companyId_id: { companyId, id } },
        data: {
          ...data,
          ...(licenseKey !== undefined && {
            licenseKey: licenseKey ? this.crypto.encrypt(licenseKey, id) : null,
          }),
        },
      });
      await this.audit.recordChange(tx, actor, {
        action: 'UPDATE',
        entity: 'license',
        entityId: id,
        before: forLog(before),
        after: forLog(after),
      });
    });
  }

  give(actor: Actor, id: string, { employeeId, assetId }: LicenseSeatInput): Promise<void> {
    const { companyId, user } = actor;
    return this.db.forCompany(companyId, async (tx) => {
      const license = await this.lock(tx, companyId, id);
      if (!license.isActive) throw new AppException('NOT_POSSIBLE_NOW');
      if ((await this.countUsed(tx, companyId, id)) >= license.seats) {
        throw new AppException('LICENSE_IS_FULL');
      }
      const employee =
        employeeId &&
        (await tx.employee.findFirst({ where: { companyId, id: employeeId, isActive: true } }));
      if (employeeId && !employee) {
        throw new AppException('VALIDATION_FAILED', { employeeId: 'unknown' });
      }
      const asset =
        assetId &&
        (await tx.asset.findFirst({
          where: { companyId, id: assetId, status: { not: 'SCRAPPED' } },
        }));
      if (assetId && !asset) throw new AppException('VALIDATION_FAILED', { assetId: 'unknown' });
      const isTwice = await tx.licenseAssignment.count({
        where: { companyId, licenseId: id, endedAt: null, employeeId, assetId },
      });
      if (isTwice) throw new AppException('CONFLICT');
      await tx.licenseAssignment.create({
        data: { companyId, licenseId: id, employeeId, assetId, givenById: user.id },
      });
      await this.audit.recordChange(tx, actor, {
        action: 'UPDATE',
        entity: 'license',
        entityId: id,
        after: {
          name: license.name,
          givenTo: [employee && employee.name, asset && asset.assetCode].filter(Boolean).join(', '),
        },
      });
    });
  }

  takeBack(actor: Actor, seatId: string): Promise<void> {
    const { companyId } = actor;
    return this.db.forCompany(companyId, async (tx) => {
      const seat = await tx.licenseAssignment.findFirst({
        where: { companyId, id: seatId },
        include: {
          license: { select: { name: true } },
          employee: { select: { name: true } },
          asset: { select: { assetCode: true } },
        },
      });
      if (!seat) throw new AppException('NOT_FOUND');
      const { count } = await tx.licenseAssignment.updateMany({
        where: { companyId, id: seatId, endedAt: null },
        data: { endedAt: new Date() },
      });
      if (count === 0) throw new AppException('NOT_POSSIBLE_NOW');
      await this.audit.recordChange(tx, actor, {
        action: 'UPDATE',
        entity: 'license',
        entityId: seat.licenseId,
        after: {
          name: seat.license.name,
          takenBackFrom: [seat.employee?.name, seat.asset?.assetCode].filter(Boolean).join(', '),
        },
      });
    });
  }

  private countUsed(tx: Tx, companyId: string, licenseId: string): Promise<number> {
    return tx.licenseAssignment.count({ where: { companyId, licenseId, endedAt: null } });
  }

  /** Two people giving out the last copy at once wait for each other here. */
  private async lock(tx: Tx, companyId: string, id: string) {
    await tx.$queryRaw`
      SELECT 1 FROM software_licenses
      WHERE company_id = ${companyId}::uuid AND id = ${id}::uuid
      FOR UPDATE`;
    const license = await tx.softwareLicense.findUnique({
      where: { companyId_id: { companyId, id } },
    });
    if (!license) throw new AppException('NOT_FOUND');
    return license;
  }

  private async toData(tx: Tx, companyId: string, input: LicenseInput) {
    const { supplierId, purchasedOn, expiresOn } = input;
    if (supplierId && !(await tx.supplier.count({ where: { companyId, id: supplierId } }))) {
      throw new AppException('VALIDATION_FAILED', { supplierId: 'unknown' });
    }
    return {
      ...input,
      purchasedOn: purchasedOn ? new Date(purchasedOn) : null,
      expiresOn: expiresOn ? new Date(expiresOn) : null,
    };
  }
}
