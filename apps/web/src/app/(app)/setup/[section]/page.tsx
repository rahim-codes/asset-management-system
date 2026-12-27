import { MASTER_RESOURCES } from '@ams/shared';
import { notFound } from 'next/navigation';
import { AuditScreen } from '@/features/audit/audit-screen';
import { BudgetsScreen } from '@/features/setup/budgets-screen';
import { MasterScreen } from '@/features/setup/master-screen';
import { RulesScreen } from '@/features/setup/rules-screen';

export default async function SetupSectionPage({ params }: PageProps<'/setup/[section]'>) {
  const { section } = await params;
  if (section === 'rules') return <RulesScreen />;
  if (section === 'budgets') return <BudgetsScreen />;
  if (section === 'audit') return <AuditScreen />;
  const resource = MASTER_RESOURCES.find((name) => name === section);
  if (!resource) notFound();
  // The key gives each list its own search text and page number.
  return <MasterScreen key={resource} resource={resource} />;
}
