'use client';

import { canManageTickets, type Dashboard } from '@ams/shared';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { buttonStyles } from '@/components/ui/button';
import { WaitingRequests } from '@/features/asset-control/waiting-requests';
import { useCan, useSession } from '@/features/auth/use-session';
import { newTicketPage, TICKETS_PATH } from '@/features/tickets/ticket-api';
import { api } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatLongDate } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';
import { AssetNumbers, DepartmentTable } from './asset-panels';
import { BudgetPanel, TechnicianPanel } from './performance-panels';
import { RepairCostChart, ReplaceList } from './repair-panels';
import { StorePanels } from './store-panels';
import { TicketPanel, WaitingPanel } from './ticket-panels';

const EVERY_MINUTE = 60_000;

/**
 * Everybody opens this first. What it shows follows from the permissions, so a new role needs
 * no work here: the API leaves out what the user may not see, and so do the panels.
 */
export function DashboardScreen() {
  const t = useTranslations('dashboard');
  const errorMessage = useErrorMessage();
  const can = useCan();
  const { data: user } = useSession();
  const { data, error } = useQuery({
    queryKey: ['/dashboard'],
    queryFn: () => api<Dashboard>('/dashboard'),
    refetchInterval: EVERY_MINUTE,
    staleTime: 0,
  });
  if (!user) return null;
  const mayAssign = canManageTickets(user);
  // People who only report problems: the repair is done when they say so.
  const raisesTickets =
    can('tickets.add') && !can('service_reports.add') && user.role.dataScope !== 'ALL';
  const worksInStore = can('parts_stock.add');

  return (
    <>
      <PageHeader
        title={t('title')}
        description={`${formatLongDate(new Date())}, ${t(`scope.${user.role.dataScope}`)}`}
        actions={
          <>
            {can('assets.add') && (
              <Link href="/assets/new" className={buttonStyles({ variant: 'outline' })}>
                {t('addAsset')}
              </Link>
            )}
            {can('tickets.add') && !mayAssign && (
              <Link href={newTicketPage()} className={buttonStyles()}>
                {t('newTicket')}
              </Link>
            )}
            {mayAssign && (
              <Link href={TICKETS_PATH} className={buttonStyles()}>
                {t('assignTickets')}
              </Link>
            )}
          </>
        }
      />
      {error && <Alert>{errorMessage(error)}</Alert>}
      {!data && !error && <p role="status">{t('loading')}</p>}
      {data && (
        <div className="flex flex-col gap-5">
          <WaitingRequests />
          {can('service_reports.approve') && (
            <WaitingPanel title={t('needApproval')} status="WAITING_APPROVAL" />
          )}
          {raisesTickets && <WaitingPanel title={t('needCheck')} status="RESOLVED" />}
          {worksInStore && !data.assets && <StorePanels />}
          {data.assets && <AssetNumbers assets={data.assets} repairCosts={data.repairCosts} />}
          <div className={cn('grid items-start gap-5', data.assets && 'xl:grid-cols-[3fr_2fr]')}>
            {data.assets && <DepartmentTable departments={data.assets.departments} />}
            {data.ticketsToday && <TicketPanel today={data.ticketsToday} mayAssign={mayAssign} />}
          </div>
          <div className="grid items-start gap-5 empty:hidden xl:grid-cols-[3fr_2fr]">
            {data.repairCosts && <RepairCostChart months={data.repairCosts} />}
            {data.replace && <ReplaceList assets={data.replace} />}
          </div>
          <div className="grid items-start gap-5 empty:hidden xl:grid-cols-[3fr_2fr]">
            {data.budgets && <BudgetPanel budgets={data.budgets} />}
            {data.technicians && <TechnicianPanel technicians={data.technicians} />}
          </div>
          {worksInStore && data.assets && <StorePanels />}
        </div>
      )}
    </>
  );
}
