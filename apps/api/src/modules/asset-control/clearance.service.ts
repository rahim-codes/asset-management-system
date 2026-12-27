import { CLEARANCE_DAYS, type Clearance, type SessionUser, type TakeBackInput } from '@ams/shared';
import { Injectable } from '@nestjs/common';
import { AppException } from '../../common/app-exception.js';
import { DatabaseService, type Tx } from '../../database/database.service.js';
import { departmentIdsOf } from '../assets/asset-scope.js';
import { AuditService, type Actor } from '../audit/audit.service.js';
import { nextCode } from '../master/code-counter.js';
import { AssetMovesService } from './asset-moves.service.js';
import { LoansService } from './loans.service.js';

const DAY = 86_400_000;
const ASSET = { id: true, assetCode: true, name: true } as const;

/** FR-26: what a person must give back before the last day. */
@Injectable()
export class ClearanceService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
    private readonly moves: AssetMovesService,
    private readonly loans: LoansService,
  ) {}

  find(user: SessionUser, employeeId: string): Promise<Clearance> {
    const companyId = user.company.id;
    return this.db.forCompany(companyId, async (tx) => {
      const employee = await this.findEmployee(tx, user, employeeId);
      const holding = await tx.asset.findMany({
        where: {
          companyId,
          employeeId,
          status: { not: 'SCRAPPED' },
          loans: { none: { returnedAt: null } },
        },
        select: { ...ASSET, model: true, serialNo: true, status: true },
        orderBy: { assetCode: 'asc' },
      });
      const returned = await tx.assetTransfer.findMany({
        where: {
          companyId,
          fromEmployeeId: employeeId,
          status: 'DONE',
          receivedAt: { gte: new Date(Date.now() - CLEARANCE_DAYS * DAY) },
        },
        include: { asset: { select: ASSET }, receivedBy: { select: { name: true } } },
        orderBy: { receivedAt: 'desc' },
      });
      return {
        employee: {
          id: employee.id,
          name: employee.name,
          employeeNo: employee.employeeNo,
          designation: employee.designation,
          department: employee.department.name,
          isActive: employee.isActive,
        },
        holding,
        lent: await this.loans.findOpenOf(tx, companyId, employeeId),
        returned: returned.map(({ asset, transferNo, receivedBy, receivedAt }) => ({
          ...asset,
          transferNo,
          receivedBy: receivedBy?.name ?? null,
          receivedAt: receivedAt!.toISOString(),
        })),
      };
    });
  }

  /** The assets are in the hands of this user now, so they go to stock at once. */
  takeBack(actor: Actor, employeeId: string, { items, note }: TakeBackInput): Promise<void> {
    const { companyId, user } = actor;
    return this.db.forCompany(companyId, async (tx) => {
      const employee = await this.findEmployee(tx, user, employeeId);
      for (const { assetId, isDamaged } of items) {
        const asset = await tx.asset.findFirst({ where: { companyId, id: assetId, employeeId } });
        if (!asset) throw new AppException('NOT_POSSIBLE_NOW');
        await this.moves.assertFree(tx, asset);
        const now = new Date();
        const transferNo = await nextCode(tx, companyId, 'TR');
        const transfer = await tx.assetTransfer.create({
          data: {
            companyId,
            transferNo,
            kind: 'RETURN',
            status: 'DONE',
            assetId,
            fromDepartmentId: asset.departmentId,
            fromLocationId: asset.locationId,
            fromEmployeeId: employeeId,
            toBranchId: asset.branchId,
            toDepartmentId: asset.departmentId,
            toLocationId: asset.locationId,
            toStock: !isDamaged,
            reason: note ?? '',
            requestedById: user.id,
            receivedById: user.id,
            receivedAt: now,
          },
        });
        await this.moves.move(tx, actor, asset, {
          employeeId: null,
          status: isDamaged || asset.status === 'DAMAGED' ? 'DAMAGED' : 'IN_STOCK',
        });
        await this.audit.recordChange(tx, actor, {
          action: 'CREATE',
          entity: 'transfer',
          entityId: transfer.id,
          after: { name: transferNo, assetCode: asset.assetCode, takenBackFrom: employee.name },
        });
      }
    });
  }

  private async findEmployee(tx: Tx, user: SessionUser, id: string) {
    const { dataScope } = user.role;
    const employee = await tx.employee.findFirst({
      where: {
        companyId: user.company.id,
        id,
        ...(dataScope !== 'ALL' && { departmentId: { in: await departmentIdsOf(tx, user) } }),
      },
      include: { department: { select: { name: true } } },
    });
    if (!employee) throw new AppException('NOT_FOUND');
    return employee;
  }
}
