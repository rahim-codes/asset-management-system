'use client';

import { Menu, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, type ReactNode } from 'react';
import { Logo } from '@/components/brand/logo';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ChangePasswordForm } from '@/features/auth/change-password-form';
import { useSession } from '@/features/auth/use-session';
import { ApiError } from '@/lib/api-client';
import { useErrorMessage } from '@/lib/use-error-message';
import { canOpen, homePathFor } from './nav-items';
import { SidePanel } from './side-panel';

/** Frame of every signed-in page: side panel on a wide screen, menu button on a phone. */
export function AppShell({ children }: { children: ReactNode }) {
  const t = useTranslations();
  const errorMessage = useErrorMessage();
  const router = useRouter();
  const { data: user, error, refetch } = useSession();
  const isSignedOut = error instanceof ApiError && error.code === 'UNAUTHENTICATED';

  useEffect(() => {
    if (isSignedOut) router.replace('/login');
  }, [isSignedOut, router]);

  // "/" always leads to the dashboard, which the platform admin does not have.
  const pathname = usePathname();
  const home = user && homePathFor(user);
  const isWrongHome = pathname === '/dashboard' && home !== undefined && home !== pathname;

  useEffect(() => {
    if (isWrongHome) router.replace(home);
  }, [isWrongHome, home, router]);

  if (isSignedOut || isWrongHome || (!user && !error)) {
    return (
      <p role="status" className="p-10 text-ink-muted">
        {t('common.loading')}
      </p>
    );
  }
  if (!user) {
    return (
      <div className="mx-auto flex max-w-md flex-col gap-4 p-10">
        <Alert>{errorMessage(error)}</Alert>
        <Button onClick={() => refetch()}>{t('common.retry')}</Button>
      </div>
    );
  }
  if (user.mustChangePassword) {
    return (
      <main className="mx-auto max-w-md px-5 py-16">
        <ChangePasswordForm isForced />
      </main>
    );
  }
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[13.5rem_minmax(0,1fr)] print:block">
      <aside className="sticky top-0 hidden h-dvh lg:block print:hidden">
        <SidePanel user={user} />
      </aside>
      <MobileMenu>
        <SidePanel user={user} />
      </MobileMenu>
      <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-8 print:max-w-none print:p-0">
        {canOpen(user, pathname) ? children : <Alert>{t('errors.FORBIDDEN')}</Alert>}
      </main>
    </div>
  );
}

function MobileMenu({ children }: { children: ReactNode }) {
  const t = useTranslations('common');
  const pathname = usePathname();
  // A native dialog keeps the focus inside and closes with Escape or the phone's back gesture.
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => dialog.current?.close(), [pathname]);

  return (
    <header className="sticky top-0 z-10 flex items-center justify-between bg-panel px-4 py-3 text-white lg:hidden print:hidden">
      <Logo />
      <button
        type="button"
        aria-label={t('openMenu')}
        onClick={() => dialog.current?.showModal()}
        className="p-2"
      >
        <Menu className="size-6" aria-hidden="true" />
      </button>
      <dialog
        ref={dialog}
        className="m-0 h-dvh max-h-none w-72 max-w-[85vw] bg-panel backdrop:bg-black/50"
      >
        <button
          type="button"
          aria-label={t('closeMenu')}
          onClick={() => dialog.current?.close()}
          className="absolute top-3.5 right-3 p-2 text-white"
        >
          <X className="size-5" aria-hidden="true" />
        </button>
        {children}
      </dialog>
    </header>
  );
}
