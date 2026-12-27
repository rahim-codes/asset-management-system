import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AuthLayout } from '@/components/layout/auth-layout';
import { LoginFlow } from '@/features/auth/login-flow';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('auth'))('signIn') };
}

export default function LoginPage() {
  return (
    <AuthLayout>
      <LoginFlow />
    </AuthLayout>
  );
}
