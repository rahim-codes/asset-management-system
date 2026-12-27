import { CSRF_HEADER, type SystemRole } from '@ams/shared';
import { Controller, Get } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { Secret, TOTP } from 'otpauth';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { DatabaseService } from '../src/database/database.service.js';
import { RequirePermission } from '../src/modules/auth/access.decorators.js';
import { PasswordService } from '../src/modules/auth/password.service.js';
import { CompanyProvisioningService } from '../src/modules/companies/company-provisioning.service.js';

export const PASSWORD = 'correct horse battery';

/** Stands in for real screens, so the access rules can be tested on their own. */
@Controller('probe')
class ProbeController {
  @RequirePermission('users.view')
  @Get('users')
  users() {
    return 'ok';
  }

  @RequirePermission('assets.view')
  @Get('assets')
  assets() {
    return 'ok';
  }

  @Get('undeclared')
  undeclared() {
    return 'must never be reached';
  }
}

export async function startApp() {
  const module = await Test.createTestingModule({
    imports: [AppModule],
    controllers: [ProbeController],
  }).compile();
  const app = configureApp(module.createNestApplication<NestExpressApplication>());
  await app.init();

  const agent = () => request.agent(app.getHttpServer()).set(CSRF_HEADER, 'test');
  return {
    app,
    db: app.get(DatabaseService),
    /** Keeps cookies between calls, like one browser. */
    agent,
    /** Passes the 2-step setup too when the role needs it. */
    async signIn(code: string, role: SystemRole) {
      const user = agent();
      const { body } = await user.post('/api/auth/login').send(credentials(code, role)).expect(200);
      if (body.status === 'TWO_FACTOR_SETUP_REQUIRED') {
        const { challengeToken } = body;
        const setup = await user.post('/api/auth/two-factor/setup').send({ challengeToken });
        const token = new TOTP({ secret: Secret.fromBase32(setup.body.secret) }).generate();
        await user
          .post('/api/auth/two-factor/enable')
          .send({ challengeToken, code: token })
          .expect(200);
      }
      return user;
    },
    async createCompany(code: string, roles: SystemRole[], isPlatform = false) {
      const passwordHash = await app.get(PasswordService).hash(PASSWORD);
      const userIds: Partial<Record<SystemRole, string>> = {};
      const company = await app
        .get(CompanyProvisioningService)
        .create(
          { code, name: `${code} Ltd.`, isPlatform },
          async (tx, { id: companyId, roleIds }) => {
            for (const role of roles) {
              const user = await tx.user.create({
                data: {
                  companyId,
                  roleId: roleIds[role]!,
                  name: role,
                  email: `${role.toLowerCase()}@example.com`,
                  passwordHash,
                },
              });
              userIds[role] = user.id;
            }
          },
        );
      return { ...company, code, userIds };
    },
  };
}

export type TestApp = Awaited<ReturnType<typeof startApp>>;

export const credentials = (companyCode: string, role: SystemRole, password = PASSWORD) => ({
  companyCode,
  identifier: `${role.toLowerCase()}@example.com`,
  password,
});
