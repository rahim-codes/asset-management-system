import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { AssetTag } from '@/components/brand/asset-tag';
import { Logo } from '@/components/brand/logo';
import { LanguageLinks } from './language-links';

export function AuthLayout({ children }: { children: ReactNode }) {
  const t = useTranslations();
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.15fr_1fr]">
      <aside className="flex flex-col justify-between overflow-hidden bg-panel p-6 lg:p-18">
        <Logo />
        <div className="hidden -rotate-4 self-center lg:block">
          <AssetTag
            companyName="Demo Company Ltd."
            code="IT-LAP-00001"
            assetName={t('auth.sampleAsset')}
          />
        </div>
        <p className="hidden max-w-80 text-3xl font-bold text-white lg:block">{t('app.tagline')}</p>
      </aside>
      <main className="flex items-start justify-center bg-surface px-5 py-10 lg:items-center">
        <div className="flex w-full max-w-101 flex-col gap-8">
          {children}
          <LanguageLinks />
        </div>
      </main>
    </div>
  );
}
