// Creates the first Platform Admin on a new server. That person adds the client companies.
//   node dist/setup/first-admin.js <email> "<name>"
import { z } from 'zod';
import { DatabaseService } from '../database/database.service.js';
import { PasswordService } from '../modules/auth/password.service.js';
import { CompanyProvisioningService } from '../modules/companies/company-provisioning.service.js';

const CODE = 'PLATFORM';

const input = z
  .tuple([z.email().toLowerCase(), z.string().trim().min(2).max(100)])
  .safeParse(process.argv.slice(2));
if (!input.success) {
  console.error('Usage: first-admin.js <email> "<name>"');
  process.exit(1);
}
const [email, name] = input.data;

const db = new DatabaseService();
try {
  if (await db.findCompanyByCode(CODE)) {
    throw new Error('This server already has a Platform Admin. Nothing changed.');
  }
  const passwords = new PasswordService();
  const temporaryPassword = passwords.createTemporary();
  const passwordHash = await passwords.hash(temporaryPassword);
  await new CompanyProvisioningService(db).create(
    { code: CODE, name: 'Platform', isPlatform: true },
    async (tx, { id: companyId, roleIds }) => {
      await tx.user.create({
        data: {
          companyId,
          roleId: roleIds.PLATFORM_ADMIN!,
          name,
          email,
          passwordHash,
          mustChangePassword: true,
        },
      });
    },
  );
  console.log(
    `Company code: ${CODE}\nEmail: ${email}\nPassword for the first sign-in: ${temporaryPassword}`,
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await db.onModuleDestroy();
}
