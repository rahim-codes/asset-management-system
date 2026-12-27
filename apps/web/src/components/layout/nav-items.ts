import type { PermissionKey, SessionUser, SystemRole } from '@ams/shared';
import {
  Archive,
  ArrowLeftRight,
  ChartNoAxesColumn,
  DoorOpen,
  FileText,
  LayoutDashboard,
  KeyRound,
  ClipboardList,
  Lock,
  Package,
  PackageX,
  QrCode,
  ScanLine,
  Ticket,
  Wrench,
  Building2,
  CalendarClock,
  DatabaseBackup,
  Settings,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  /** Both the address and the translation key. */
  key:
    | 'dashboard'
    | 'assets'
    | 'stickers'
    | 'tickets'
    | 'service-reports'
    | 'parts-stock'
    | 'gate-pass'
    | 'vendor-repair'
    | 'transfer'
    | 'requisition'
    | 'scrap'
    | 'licenses'
    | 'maintenance'
    | 'audit'
    | 'reports'
    | 'permission'
    | 'setup'
    | 'companies'
    | 'backups';
  icon: LucideIcon;
  /** Not set: every signed-in user sees it. */
  permission?: PermissionKey;
  /** For screens that no permission can open. */
  role?: SystemRole;
}

export const NAV_ITEMS: NavItem[] = [
  { key: 'dashboard', icon: LayoutDashboard },
  { key: 'assets', icon: Package, permission: 'assets.view' },
  { key: 'stickers', icon: QrCode, permission: 'stickers.view' },
  { key: 'tickets', icon: Ticket, permission: 'tickets.view' },
  { key: 'service-reports', icon: FileText, permission: 'service_reports.view' },
  { key: 'parts-stock', icon: Archive, permission: 'parts_stock.view' },
  { key: 'gate-pass', icon: DoorOpen, permission: 'gate_pass.view' },
  { key: 'vendor-repair', icon: Wrench, permission: 'gate_pass.view' },
  { key: 'requisition', icon: ClipboardList, permission: 'requisition.view' },
  { key: 'transfer', icon: ArrowLeftRight, permission: 'transfer.view' },
  { key: 'scrap', icon: PackageX, permission: 'scrap.view' },
  { key: 'maintenance', icon: CalendarClock, permission: 'maintenance.view' },
  { key: 'audit', icon: ScanLine, permission: 'physical_audit.view' },
  { key: 'licenses', icon: KeyRound, permission: 'licenses.view' },
  { key: 'reports', icon: ChartNoAxesColumn, permission: 'reports.view' },
  { key: 'permission', icon: Lock, permission: 'users.view' },
  { key: 'setup', icon: Settings, role: 'SUPER_ADMIN' },
];

/** The people who run the platform have no company data, so none of the screens above. */
const PLATFORM_NAV_ITEMS: NavItem[] = [
  { key: 'companies', icon: Building2 },
  { key: 'backups', icon: DatabaseBackup },
];

export const navItemsFor = ({ role, permissions }: SessionUser): NavItem[] =>
  role.key === 'PLATFORM_ADMIN'
    ? PLATFORM_NAV_ITEMS
    : NAV_ITEMS.filter(
        (item) =>
          (!item.permission || permissions.includes(item.permission)) &&
          (!item.role || item.role === role.key),
      );

/** False when the address belongs to a menu item this user does not have. The API checks too. */
export const canOpen = (user: SessionUser, pathname: string) => {
  const isItem = ({ key }: NavItem) => pathname.split('/')[1] === key;
  return ![...NAV_ITEMS, ...PLATFORM_NAV_ITEMS].some(isItem) || navItemsFor(user).some(isItem);
};

export const homePathFor = (user: SessionUser) => `/${navItemsFor(user)[0]!.key}`;
