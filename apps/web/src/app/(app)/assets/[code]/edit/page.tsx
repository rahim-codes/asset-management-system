import { AssetEditScreen } from '@/features/assets/asset-edit-screen';

export default async function Page({ params }: PageProps<'/assets/[code]/edit'>) {
  const { code } = await params;
  return <AssetEditScreen code={decodeURIComponent(code)} />;
}
