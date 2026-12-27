// Demo data for development. Safe to run again: existing companies are left alone.
import type { SystemRole } from '@ams/shared';
import { env } from '../src/config/env.js';
import { DatabaseService } from '../src/database/database.service.js';
import { PasswordService } from '../src/modules/auth/password.service.js';
import { CompanyProvisioningService } from '../src/modules/companies/company-provisioning.service.js';
import { addStarterData } from '../src/modules/master/starter-data.js';
import { addDemoAudits, addDemoMaintenance } from './demo-care.js';
import { addDemoControl } from './demo-control.js';
import { addDemoAssets, addDemoMasterData, addDemoTickets } from './demo-data.js';
import { addDemoBudgets, addDemoLicenses, addDemoLoan, addDemoRequests } from './demo-requests.js';
import { addDemoStore } from './demo-store.js';

const DEPARTMENTS = [
  ['GAR', 'Garments'],
  ['KNT', 'Knitting'],
  ['DYE', 'Dyeing'],
  ['IT', 'IT'],
  ['ADM', 'Admin'],
] as const;

const USERS: { role: SystemRole; name: string; email: string; department?: string }[] = [
  { role: 'SUPER_ADMIN', name: 'Demo Super Admin', email: 'admin@example.com' },
  { role: 'ASSET_MANAGER', name: 'Farhana Akter', email: 'farhana@example.com' },
  { role: 'DEPARTMENT_HEAD', name: 'Shahin Alam', email: 'shahin@example.com', department: 'DYE' },
  { role: 'TECHNICIAN', name: 'Rafiq Islam', email: 'rafiq@example.com' },
  { role: 'STORE', name: 'Demo Store', email: 'store@example.com' },
  { role: 'GENERAL_USER', name: 'Mitu Rani', email: 'mitu@example.com', department: 'DYE' },
];

const password = process.env.SEED_PASSWORD;
if (env.NODE_ENV === 'production' || !password) {
  throw new Error('Seeding needs SEED_PASSWORD and is only for development.');
}

const db = new DatabaseService();
const companies = new CompanyProvisioningService(db);
const passwordHash = await new PasswordService().hash(password);

if (await db.findCompanyByCode('DEMO')) {
  console.log('Company DEMO already exists.');
} else {
  await companies.create({ code: 'DEMO', name: 'Demo Company Ltd.' }, async (tx, company) => {
    const companyId = company.id;
    const departmentIds = new Map<string, string>();
    for (const [code, name] of DEPARTMENTS) {
      const { id } = await tx.department.create({ data: { companyId, code, name } });
      departmentIds.set(code, id);
    }
    for (const { role, name, email, department } of USERS) {
      const roleId = company.roleIds[role]!;
      const user = await tx.user.create({ data: { companyId, roleId, name, email, passwordHash } });
      if (department) {
        await tx.userDepartment.create({
          data: { companyId, userId: user.id, departmentId: departmentIds.get(department)! },
        });
      }
    }
  });
  console.log('Created company DEMO.');
}

// Also fills a DEMO company that was made before these lists existed.
const demo = (await db.findCompanyByCode('DEMO'))!;
await db.forCompany(
  demo.id,
  async (tx) => {
    const where = { companyId: demo.id };
    if ((await tx.category.count({ where })) === 0) await addStarterData(tx, demo.id);
    if ((await tx.employee.count({ where })) === 0) await addDemoMasterData(tx, demo.id);
    if ((await tx.asset.count({ where })) === 0) await addDemoAssets(tx, demo.id);
    if ((await tx.ticket.count({ where })) === 0) await addDemoTickets(tx, demo.id, passwordHash);
    if ((await tx.gatePass.count({ where })) === 0 && (await tx.stockMove.count({ where })) === 0) {
      await addDemoStore(tx, demo.id);
    }
    if (
      (await tx.assetTransfer.count({ where })) === 0 &&
      (await tx.assetScrap.count({ where })) === 0
    ) {
      await addDemoControl(tx, demo.id);
    }
    if ((await tx.maintenanceSchedule.count({ where })) === 0)
      await addDemoMaintenance(tx, demo.id);
    if ((await tx.physicalAudit.count({ where })) === 0) await addDemoAudits(tx, demo.id);
    if ((await tx.requisition.count({ where })) === 0) await addDemoRequests(tx, demo.id);
    if (
      (await tx.assetLoan.count({ where: { ...where, requisitionItemId: { not: null } } })) === 0
    ) {
      await addDemoLoan(tx, demo.id);
    }
    if ((await tx.softwareLicense.count({ where })) === 0) await addDemoLicenses(tx, demo.id);
    if ((await tx.departmentBudget.count({ where })) === 0) await addDemoBudgets(tx, demo.id);
  },
  { timeoutMs: 120_000 },
);

if (await db.findCompanyByCode('PLATFORM')) {
  console.log('Company PLATFORM already exists.');
} else {
  await companies.create(
    { code: 'PLATFORM', name: 'Platform', isPlatform: true },
    async (tx, { id: companyId, roleIds }) => {
      await tx.user.create({
        data: {
          companyId,
          roleId: roleIds.PLATFORM_ADMIN!,
          name: 'Platform Admin',
          email: 'platform@example.com',
          passwordHash,
        },
      });
    },
  );
  console.log('Created company PLATFORM.');
}

await db.onModuleDestroy();
