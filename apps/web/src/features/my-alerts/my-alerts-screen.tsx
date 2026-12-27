'use client';

import type { AlertSettingsInput, AlertStatus, MyAlerts, TelegramLink } from '@ams/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button, buttonStyles } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DataTable } from '@/components/ui/data-table';
import { Panel } from '@/components/ui/panel';
import { api } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';

const PATH = '/my-alerts';
const TONES: Record<AlertStatus, 'good' | 'neutral' | 'warn'> = {
  SENT: 'good',
  PENDING: 'neutral',
  FAILED: 'warn',
};
/** Quick while the user is in Telegram to press Start. */
const WHILE_CONNECTING = 3_000;
const NORMALLY = 30_000;

/** FR-38: where alerts go, for the user who is signed in. */
export function MyAlertsScreen() {
  const t = useTranslations('myAlerts');
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: [PATH] });
  const link = useMutation({
    mutationFn: () => api<TelegramLink>(`${PATH}/telegram`, { method: 'POST' }),
  });
  const { data, error } = useQuery({
    queryKey: [PATH],
    queryFn: () => api<MyAlerts>(PATH),
    refetchInterval: ({ state }) =>
      link.data && !state.data?.telegram.isConnected ? WHILE_CONNECTING : NORMALLY,
  });
  const save = useMutation({
    mutationFn: (body: AlertSettingsInput) => api(PATH, { method: 'PATCH', body }),
    onSuccess: refresh,
  });
  const disconnect = useMutation({
    mutationFn: () => api(`${PATH}/telegram/disconnect`, { method: 'POST' }),
    onSuccess: async () => {
      link.reset();
      await refresh();
    },
  });
  const sendTest = useMutation({
    mutationFn: () => api(`${PATH}/test`, { method: 'POST' }),
    onSuccess: refresh,
  });
  const problem = error ?? save.error ?? link.error ?? disconnect.error ?? sendTest.error;

  const hasChannel =
    data &&
    ((data.email.isReady && data.email.isOn && data.email.address) || data.telegram.isConnected);
  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('hint')}
        actions={
          hasChannel && (
            <Button
              variant="outline"
              isLoading={sendTest.isPending}
              onClick={() => sendTest.mutate()}
            >
              {t('sendTest')}
            </Button>
          )
        }
      />
      {problem && (
        <div className="mb-5">
          <Alert>{errorMessage(problem)}</Alert>
        </div>
      )}
      {!data && !error && <p role="status">{t('loading')}</p>}
      {data && (
        <div className="flex flex-col gap-5">
          <div className="grid items-start gap-5 lg:grid-cols-2">
            <Panel title={t('email')}>
              {!data.email.isReady && <p className="text-ink-muted">{t('emailNotReady')}</p>}
              {data.email.isReady && !data.email.address && (
                <p className="text-ink-muted">{t('noAddress')}</p>
              )}
              {data.email.isReady && data.email.address && (
                <Checkbox
                  label={t('sendTo', { address: data.email.address })}
                  checked={save.isPending ? save.variables.emailAlerts : data.email.isOn}
                  disabled={save.isPending}
                  onChange={(event) => save.mutate({ emailAlerts: event.target.checked })}
                />
              )}
            </Panel>
            <Panel
              title={t('telegram')}
              aside={data.telegram.isConnected && <Badge tone="good">{t('connected')}</Badge>}
            >
              {!data.telegram.isReady && <p className="text-ink-muted">{t('telegramNotReady')}</p>}
              {data.telegram.isReady && data.telegram.isConnected && (
                <Button
                  variant="outline"
                  isLoading={disconnect.isPending}
                  onClick={() => disconnect.mutate()}
                >
                  {t('disconnect')}
                </Button>
              )}
              {data.telegram.isReady && !data.telegram.isConnected && (
                <div className="flex flex-col items-start gap-3 text-[15px]">
                  {!link.data && (
                    <>
                      <p>{t('connectHint')}</p>
                      <Button isLoading={link.isPending} onClick={() => link.mutate()}>
                        {t('connect')}
                      </Button>
                    </>
                  )}
                  {link.data && (
                    <>
                      <p>{t('startHint')}</p>
                      <a
                        href={link.data.url}
                        target="_blank"
                        rel="noreferrer"
                        className={buttonStyles()}
                      >
                        {t('openTelegram')}
                      </a>
                      <p role="status" className="text-ink-muted">
                        {t('waiting')}
                      </p>
                    </>
                  )}
                </div>
              )}
            </Panel>
          </div>
          <section>
            <h2 className="mb-3 text-lg font-bold">{t('recent')}</h2>
            <DataTable
              rows={data.recent}
              columns={[
                {
                  key: 'time',
                  header: t('time'),
                  render: ({ createdAt }) => (
                    <span className="whitespace-nowrap">{formatDateTime(createdAt)}</span>
                  ),
                },
                { key: 'subject', header: t('subject'), render: ({ subject }) => subject },
                {
                  key: 'channel',
                  header: t('channel'),
                  render: ({ channel }) => t(channel === 'EMAIL' ? 'email' : 'telegram'),
                },
                {
                  key: 'status',
                  header: t('status'),
                  render: ({ status }) => (
                    <Badge tone={TONES[status]}>{t(`statuses.${status}`)}</Badge>
                  ),
                },
              ]}
            />
          </section>
        </div>
      )}
    </>
  );
}
