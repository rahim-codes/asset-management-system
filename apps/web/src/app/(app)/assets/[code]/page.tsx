import { AssetDetailScreen } from '@/features/assets/asset-detail-screen';

export default async function Page({ params }: PageProps<'/assets/[code]'>) {
  const { code } = await params;
  return <AssetDetailScreen code={decodeURIComponent(code)} />;
}
