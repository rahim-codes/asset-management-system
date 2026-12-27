'use client';

import { LOCALES, type SessionUser, type Theme } from '@ams/shared';
import { LogOut, Monitor, Moon, Sun, type LucideIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Logo } from '@/components/brand/logo';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { useAlerts } from '@/features/parts-stock/stock-api';
import { usePreferences, useSignOut } from '@/features/auth/use-session';
import { cn } from '@/lib/cn';
import { LOCALE_NAMES } from '@/lib/locale-names';
import { navItemsFor, type NavItem } from './nav-items';

const THEME_ICONS: Record<Theme, LucideIcon> = { light: Sun, dark: Moon, system: Monitor };

export function SidePanel({ user }: { user: SessionUser }) {
  return (
    <div className="flex h-full flex-col gap-5 overflow-y-auto bg-panel px-3 py-5 text-panel-ink">
      <div className="px-2">
        <Logo />
      </div>
      <Navigation user={user} />
      <div className="flex flex-col gap-3 border-t border-panel-line px-2 pt-5">
        <PreferenceControls theme={user.theme} />
        <UserCard user={user} />
      </div>
    </div>
  );
}

function Navigation({ user }: { user: SessionUser }) {
  const t = useTranslations('nav');
  const pathname = usePathname();
  const { data: alerts } = useAlerts();
  const badges: Partial<Record<NavItem['key'], { count: number; text: string }>> = alerts
    ? {
        'parts-stock': {
          count: alerts.lowStock,
          text: t('lowStock', { count: alerts.lowStock }),
        },
        'gate-pass': {
          count: alerts.lateGatePasses,
          text: t('latePasses', { count: alerts.lateGatePasses }),
        },
        transfer: {
          count: alerts.transfers + alerts.dueStandby,
          text: t('transfersWaiting', {
            transfers: alerts.transfers,
            standby: alerts.dueStandby,
          }),
        },
        maintenance: { count: alerts.expiring, text: t('expiring', { count: alerts.expiring }) },
        requisition: {
          count: alerts.requisitions + alerts.dueLoans,
          text: t('requisitionsWaiting', {
            requests: alerts.requisitions,
            loans: alerts.dueLoans,
          }),
        },
        licenses: {
          count: alerts.licenses,
          text: t('licensesEnding', { count: alerts.licenses }),
        },
        scrap: { count: alerts.scraps, text: t('scrapsWaiting', { count: alerts.scraps }) },
      }
    : {};
  return (
    <nav aria-label={t('label')}>
      <ul className="flex flex-col gap-0.5">
        {navItemsFor(user).map(({ key, icon: Icon }) => {
          const badge = badges[key];
          const isCurrent = pathname === `/${key}` || pathname.startsWith(`/${key}/`);
          return (
            <li key={key}>
              <Link
                href={`/${key}`}
                aria-current={isCurrent ? 'page' : undefined}
                className={cn(
                  'flex min-h-10 items-center gap-3 rounded-md px-3 text-[15px] font-medium -outline-offset-2 transition-colors',
                  isCurrent ? 'bg-white text-[#12262b]' : 'hover:bg-panel-hover',
                )}
              >
                <Icon className="size-[18px] shrink-0" aria-hidden="true" />
                {t(key)}
                {badge && badge.count > 0 && (
                  <span
                    title={badge.text}
                    className="ml-auto min-w-6 rounded-full bg-[#f8c9ac] px-1.5 text-center text-sm font-bold text-[#12262b]"
                  >
                    <span aria-hidden="true">{badge.count}</span>
                    <span className="sr-only">{badge.text}</span>
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function PreferenceControls({ theme }: { theme: Theme }) {
  const t = useTranslations('preferences');
  const locale = useLocale();
  const savePreferences = usePreferences();
  return (
    <>
      <SegmentedControl
        label={t('theme')}
        value={theme}
        onChange={(value) => savePreferences({ theme: value })}
        options={(['light', 'dark', 'system'] as const).map((value) => {
          const Icon = THEME_ICONS[value];
          return {
            value,
            label: (
              <>
                <Icon className="size-4" aria-hidden="true" />
                {t(value)}
              </>
            ),
          };
        })}
      />
      <SegmentedControl
        label={t('language')}
        value={locale}
        onChange={(value) => savePreferences({ locale: value })}
        options={LOCALES.map((value) => ({ value, label: LOCALE_NAMES[value], lang: value }))}
      />
    </>
  );
}

function UserCard({ user }: { user: SessionUser }) {
  const t = useTranslations();
  const signOut = useSignOut();
  const initials = user.name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => [...word][0])
    .join('')
    .toUpperCase();
  return (
    <div className="flex items-center gap-2">
      <span
        aria-hidden="true"
        className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#f8c9ac] text-xs font-bold text-[#12262b]"
      >
        {initials}
      </span>
      <div className="min-w-0 flex-1 leading-tight">
        <p className="truncate text-sm font-semibold text-white">{user.name}</p>
        <p className="truncate text-[13px] text-panel-muted">{user.role.name}</p>
        <p className="flex flex-wrap gap-x-3 text-[13px] text-panel-ink underline">
          <Link href="/change-password">{t('password.link')}</Link>
          {user.role.key !== 'PLATFORM_ADMIN' && (
            <Link href="/my-alerts">{t('myAlerts.link')}</Link>
          )}
        </p>
      </div>
      <button
        type="button"
        aria-label={t('auth.signOut')}
        title={t('auth.signOut')}
        disabled={signOut.isPending}
        onClick={() => signOut.mutate()}
        className="-mr-2 rounded-md p-1.5 hover:bg-panel-hover"
      >
        <LogOut className="size-[18px]" aria-hidden="true" />
      </button>
    </div>
  );
}
