import { LicenseScreen } from '@/features/licenses/license-screen';

export default async function Page({ params }: PageProps<'/licenses/[id]'>) {
  return <LicenseScreen id={(await params).id} />;
}
