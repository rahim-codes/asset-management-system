import type { ExpiringList, ExpiringRow, SessionUser } from '@ams/shared';
import { Injectable } from '@nestjs/common';
import { dayInDhaka, toDay } from '../../common/day.js';
import { DatabaseService, type Tx } from '../../database/database.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { assetScope } from '../assets/asset-scope.js';
import { SettingsService } from '../settings/settings.service.js';

const DAY = 86_400_000;
const contact = { select: { name: true, phone: true } } as const;

/** FR-28: warranties and yearly contracts that end soon, while there is still time to use them. */
@Injectable()
export class ExpiryService {
  constructor(
    private readonly db: DatabaseService,
    private readonly settings: SettingsService,
  ) {}

  list(user: SessionUser): Promise<ExpiringList> {
    return this.db.forCompany(user.company.id, async (tx) => {
      const { period, days, where } = await this.filter(tx, user);
      const today = Date.parse(dayInDhaka());
      const assets = await tx.asset.findMany({
        where,
        select: {
          id: true,
          assetCode: true,
          name: true,
          warrantyEnd: true,
          amcEnd: true,
          department: { select: { name: true } },
          supplier: contact,
          amcSupplier: contact,
        },
      });
      const items = assets.flatMap((asset) => {
        const row = (
          kind: ExpiringRow['kind'],
          end: Date | null,
          supplier: ExpiringRow['supplier'],
        ): ExpiringRow[] =>
          end && end >= period.gte && end <= period.lte
            ? [
                {
                  id: `${asset.id} ${kind}`,
                  kind,
                  assetCode: asset.assetCode,
                  name: asset.name,
                  department: asset.department.name,
                  end: toDay(end),
                  daysLeft: Math.round((+end - today) / DAY),
                  supplier,
                },
              ]
            : [];
        return [
          ...row('WARRANTY', asset.warrantyEnd, asset.supplier),
          ...row('AMC', asset.amcEnd, asset.amcSupplier),
        ];
      });
      return {
        days,
        items: items.sort(
          (a, b) => a.daysLeft - b.daysLeft || a.assetCode.localeCompare(b.assetCode),
        ),
      };
    });
  }

  async count(tx: Tx, user: SessionUser): Promise<number> {
    const { where } = await this.filter(tx, user);
    return tx.asset.count({ where });
  }

  private async filter(tx: Tx, user: SessionUser) {
    const { warrantyAlertDays: days } = await this.settings.getInTx(tx, user.company.id);
    const today = new Date(dayInDhaka());
    const period = { gte: today, lte: new Date(+today + days * DAY) };
    const where: Prisma.AssetWhereInput = {
      AND: [
        await assetScope(tx, user),
        { status: { notIn: ['SCRAPPED', 'LOST'] } },
        { OR: [{ warrantyEnd: period }, { amcEnd: period }] },
      ],
    };
    return { period, days, where };
  }
}
