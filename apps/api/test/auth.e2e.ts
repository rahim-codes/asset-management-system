import { COMPANY_ROLE_TEMPLATES, type TwoFactorEnabled, type TwoFactorSetup } from '@ams/shared';
import { Secret, TOTP } from 'otpauth';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { credentials, startApp, type TestApp } from './helpers.js';

let test: TestApp;
let company: Awaited<ReturnType<TestApp['createCompany']>>;

beforeAll(async () => {
  test = await startApp();
  company = await test.createCompany('AUTH', [
    'SUPER_ADMIN',
    'ASSET_MANAGER',
    'TECHNICIAN',
    'STORE',
    'GENERAL_USER',
  ]);
});
afterAll(() => test.app.close());

const signIn = async (role: Parameters<typeof credentials>[1]) => {
  const agent = test.agent();
  await agent.post('/api/auth/login').send(credentials('AUTH', role)).expect(200);
  return agent;
};

const cookieValue = (response: { headers: Record<string, unknown> }, name: string) =>
  (response.headers['set-cookie'] as string[] | undefined)?.find((c) => c.startsWith(`${name}=`));

describe('password sign-in', () => {
  it('signs in with a company code in any case and returns the role permissions', async () => {
    const agent = test.agent();
    const response = await agent
      .post('/api/auth/login')
      .send({ ...credentials('auth', 'ASSET_MANAGER'), rememberMe: true })
      .expect(200);

    expect(response.body.status).toBe('AUTHENTICATED');
    const template = COMPANY_ROLE_TEMPLATES.find(({ key }) => key === 'ASSET_MANAGER')!;
    expect(response.body.user.permissions.toSorted()).toEqual(template.permissions.toSorted());
    expect(JSON.stringify(response.body)).not.toMatch(/passwordHash|argon2/i);
    expect(cookieValue(response, 'ams_access')).toMatch(/HttpOnly.*SameSite=Strict/);
    expect(cookieValue(response, 'ams_refresh')).toMatch(/Max-Age=2592000/);
    await agent.get('/api/auth/me').expect(200);
  });

  it('gives the same answer for a wrong company, user or password', async () => {
    const attempts = [
      credentials('NOPE', 'STORE'),
      { ...credentials('AUTH', 'STORE'), identifier: 'nobody@example.com' },
      credentials('AUTH', 'STORE', 'wrong'),
    ];
    for (const attempt of attempts) {
      const response = await test.agent().post('/api/auth/login').send(attempt).expect(401);
      expect(response.body.code).toBe('INVALID_CREDENTIALS');
    }
  });

  it('locks the account after 5 wrong passwords, even for the right one', async () => {
    for (let i = 0; i < 5; i++) {
      await test
        .agent()
        .post('/api/auth/login')
        .send(credentials('AUTH', 'GENERAL_USER', 'wrong'))
        .expect(401);
    }
    const response = await test
      .agent()
      .post('/api/auth/login')
      .send(credentials('AUTH', 'GENERAL_USER'))
      .expect(401);
    expect(response.body.code).toBe('ACCOUNT_LOCKED');
  });

  it('stops a signed-in user at once when the account is switched off', async () => {
    const agent = await signIn('STORE');
    await test.db.forCompany(company.id, (tx) =>
      tx.user.update({ where: { id: company.userIds.STORE! }, data: { isActive: false } }),
    );
    await agent.get('/api/auth/me').expect(401);
  });
});

describe('2-step login', () => {
  const codeFor = (secret: string, stepOffset = 0) =>
    new TOTP({ secret: Secret.fromBase32(secret) }).generate({
      timestamp: Date.now() + stepOffset * 30_000,
    });

  it('is forced for a Super Admin and accepts each code only once', async () => {
    const agent = test.agent();
    const login = await agent
      .post('/api/auth/login')
      .send(credentials('AUTH', 'SUPER_ADMIN'))
      .expect(200);
    expect(login.body.status).toBe('TWO_FACTOR_SETUP_REQUIRED');
    expect(login.headers['set-cookie']).toBeUndefined();
    const { challengeToken } = login.body;

    // The challenge is not a session.
    await test
      .agent()
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${challengeToken}`)
      .expect(401);

    const setup = await agent
      .post('/api/auth/two-factor/setup')
      .send({ challengeToken })
      .expect(200);
    const { secret } = setup.body as TwoFactorSetup;
    await agent
      .post('/api/auth/two-factor/enable')
      .send({ challengeToken, code: codeFor(secret, 50) })
      .expect(401);
    const usedCode = codeFor(secret);
    const enabled = await agent
      .post('/api/auth/two-factor/enable')
      .send({ challengeToken, code: usedCode })
      .expect(200);
    const { recoveryCodes } = enabled.body as TwoFactorEnabled;
    expect(new Set(recoveryCodes).size).toBe(10);
    await agent.get('/api/auth/me').expect(200);

    const second = await test
      .agent()
      .post('/api/auth/login')
      .send(credentials('AUTH', 'SUPER_ADMIN'))
      .expect(200);
    expect(second.body.status).toBe('TWO_FACTOR_REQUIRED');
    const challenge = { challengeToken: second.body.challengeToken as string };
    const verify = (code: string) =>
      test
        .agent()
        .post('/api/auth/two-factor/verify')
        .send({ ...challenge, code });

    // The password alone must not be enough to replace the secret.
    await test.agent().post('/api/auth/two-factor/setup').send(challenge).expect(403);
    await verify(usedCode).expect(401);
    await verify(codeFor(secret, 1)).expect(200);
    await verify(recoveryCodes[0]!).expect(200);
    await verify(recoveryCodes[0]!).expect(401);
    await verify(recoveryCodes[1]!.toLowerCase().replace('-', '')).expect(200);
  });
});

describe('session', () => {
  it('replaces the refresh token and ends the session when an old one is used again', async () => {
    const agent = test.agent();
    const login = await agent.post('/api/auth/login').send(credentials('AUTH', 'TECHNICIAN'));
    const oldCookie = cookieValue(login, 'ams_refresh')!.split(';')[0]!;
    await agent.post('/api/auth/refresh').expect(204);

    // Same moment from a second tab: allowed.
    await test.agent().post('/api/auth/refresh').set('Cookie', oldCookie).expect(204);

    await test.db.forCompany(company.id, (tx) =>
      tx.refreshToken.updateMany({
        where: { companyId: company.id, rotatedAt: { not: null } },
        data: { rotatedAt: new Date(Date.now() - 60_000) },
      }),
    );
    await test.agent().post('/api/auth/refresh').set('Cookie', oldCookie).expect(401);
    await agent.post('/api/auth/refresh').expect(401);
  });

  it('can not be refreshed after logout', async () => {
    const agent = test.agent();
    const login = await agent.post('/api/auth/login').send(credentials('AUTH', 'TECHNICIAN'));
    const cookie = cookieValue(login, 'ams_refresh')!.split(';')[0]!;
    await agent.post('/api/auth/logout').expect(204);
    await agent.get('/api/auth/me').expect(401);
    await test.agent().post('/api/auth/refresh').set('Cookie', cookie).expect(401);
  });

  it('saves language and theme, and ignores other fields', async () => {
    const agent = await signIn('TECHNICIAN');
    await agent
      .patch('/api/auth/me/preferences')
      .send({ locale: 'bn', theme: 'dark', name: 'Changed' })
      .expect(204);
    const { body } = await agent.get('/api/auth/me').expect(200);
    expect(body).toMatchObject({ locale: 'bn', theme: 'dark', name: 'TECHNICIAN' });
    await agent.patch('/api/auth/me/preferences').send({ theme: 'pink' }).expect(400);
  });
});

describe('mobile app', () => {
  const phone = () => test.agent().set('x-ams-client', 'mobile');
  const tokensOf = (response: { headers: Record<string, string> }) => ({
    access: response.headers['x-ams-access-token']!,
    refresh: response.headers['x-ams-refresh-token']!,
  });

  it('gets its tokens in headers, never in cookies, and can refresh and sign out', async () => {
    const login = await phone()
      .post('/api/auth/login')
      .send(credentials('AUTH', 'TECHNICIAN'))
      .expect(200);
    expect(login.headers['set-cookie']).toBeUndefined();
    const first = tokensOf(login);
    await phone().get('/api/auth/me').set('Authorization', `Bearer ${first.access}`).expect(200);
    // The refresh token opens nothing on its own.
    await phone().get('/api/auth/me').set('Authorization', `Bearer ${first.refresh}`).expect(401);

    const refreshed = await phone()
      .post('/api/auth/refresh')
      .set('x-ams-refresh-token', first.refresh)
      .expect(204);
    expect(refreshed.headers['set-cookie']).toBeUndefined();
    const second = tokensOf(refreshed);
    expect(second.refresh).not.toBe(first.refresh);
    await phone().get('/api/auth/me').set('Authorization', `Bearer ${second.access}`).expect(200);

    await phone().post('/api/auth/logout').set('x-ams-refresh-token', second.refresh).expect(204);
    await phone().post('/api/auth/refresh').set('x-ams-refresh-token', second.refresh).expect(401);
  });

  it('gives a web page no token it could read', async () => {
    const origin = 'http://localhost:3000';
    const login = await phone()
      .post('/api/auth/login')
      .set('Origin', origin)
      .send(credentials('AUTH', 'TECHNICIAN'))
      .expect(200);
    expect(login.headers['x-ams-access-token']).toBeUndefined();
    expect(login.headers['x-ams-refresh-token']).toBeUndefined();
    expect(cookieValue(login, 'ams_refresh')).toMatch(/HttpOnly/);

    // Not even when the request carries the cookie of a signed-in browser.
    const cookie = cookieValue(login, 'ams_refresh')!.split(';')[0]!;
    await phone().post('/api/auth/refresh').set('Cookie', cookie).expect(401);
  });
});

describe('access rules', () => {
  it('follows the role, and refuses a route without a declared rule', async () => {
    await test.agent().get('/api/probe/assets').expect(401);
    const agent = await signIn('TECHNICIAN');
    await agent.get('/api/probe/assets').expect(200);
    await agent.get('/api/probe/users').expect(403);
    await agent.get('/api/probe/undeclared').expect(403);
  });

  it('applies user exceptions and switched-off modules at once', async () => {
    const agent = await signIn('ASSET_MANAGER');
    const companyId = company.id;
    const userId = company.userIds.ASSET_MANAGER!;
    await test.db.forCompany(companyId, async (tx) => {
      await tx.userPermission.createMany({
        data: [
          { companyId, userId, permissionId: 'users.view', allowed: true },
          { companyId, userId, permissionId: 'assets.view', allowed: false },
        ],
      });
    });
    await agent.get('/api/probe/users').expect(200);
    await agent.get('/api/probe/assets').expect(403);

    await test.db.forCompany(companyId, (tx) =>
      tx.companyModule.create({ data: { companyId, module: 'users', enabled: false } }),
    );
    await agent.get('/api/probe/users').expect(403);
  });
});

describe('CSRF', () => {
  it('refuses a change from another site or without the client header', async () => {
    const body = credentials('AUTH', 'TECHNICIAN');
    const foreign = await test
      .agent()
      .post('/api/auth/login')
      .set('Origin', 'https://evil.example')
      .send(body)
      .expect(403);
    expect(foreign.body.code).toBe('CSRF_REJECTED');
    await test.agent().post('/api/auth/login').set('x-ams-client', '').send(body).expect(403);
  });
});
