import { TransferScreen } from '@/features/asset-control/transfer-screen';

export default async function Page({ params }: PageProps<'/transfer/[transferNo]'>) {
  const { transferNo } = await params;
  return <TransferScreen transferNo={decodeURIComponent(transferNo)} />;
}
