import type { Metadata } from 'next';
import { useTranslations } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { AuthLayout } from '@/components/layout/auth-layout';
import { buttonStyles } from '@/components/ui/button';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('auth'))('forgotPassword') };
}

export default function ForgotPasswordPage() {
  const t = useTranslations('auth');
  return (
    <AuthLayout>
      <div className="flex flex-col gap-4">
        <h1 className="text-3xl font-bold">{t('forgotPassword')}</h1>
        <p>{t('forgotHint')}</p>
        <p className="text-ink-muted">{t('forgotSuperAdmin')}</p>
      </div>
      <Link href="/login" className={buttonStyles({ size: 'lg' })}>
        {t('backToSignIn')}
      </Link>
    </AuthLayout>
  );
}
