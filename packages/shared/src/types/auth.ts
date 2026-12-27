import type { PermissionKey } from '../constants/permissions.js';
import type { Locale, Theme } from '../constants/preferences.js';
import type { DataScope } from '../constants/roles.js';

export interface SessionUser {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  locale: Locale;
  theme: Theme;
  /** True after an admin set a temporary password. Nothing else works until it is changed. */
  mustChangePassword: boolean;
  company: { id: string; code: string; name: string };
  role: { id: string; key: string | null; name: string; dataScope: DataScope };
  permissions: PermissionKey[];
}

export type LoginResult =
  | { status: 'AUTHENTICATED'; user: SessionUser }
  | { status: 'TWO_FACTOR_REQUIRED'; challengeToken: string }
  | { status: 'TWO_FACTOR_SETUP_REQUIRED'; challengeToken: string };

export interface TwoFactorSetup {
  secret: string;
  otpauthUrl: string;
}

export interface TwoFactorEnabled {
  user: SessionUser;
  /** Shown once. Only hashes are stored. */
  recoveryCodes: string[];
}
