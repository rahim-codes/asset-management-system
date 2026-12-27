import { RequisitionScreen } from '@/features/requisitions/requisition-screen';

export default async function Page({ params }: PageProps<'/requisition/[requisitionNo]'>) {
  const { requisitionNo } = await params;
  return <RequisitionScreen requisitionNo={decodeURIComponent(requisitionNo)} />;
}
