import type { AuditItemRow, MasterOption, PhysicalAuditRow } from '@ams/shared';
import { Camera } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { CodeScanner } from '@/components/ui/code-scanner';
import { Panel } from '@/components/ui/panel';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { useMasterOptions } from '@/features/setup/use-master';
import { useErrorMessage } from '@/lib/use-error-message';
import { AUDITS_PATH, useAuditStep } from './audit-api';
import { AuditResultBadge } from './audit-parts';

/** Waits for the choices: a select box can only show a value it has an option for. */
export function ScanPanel({ audit }: { audit: PhysicalAuditRow }) {
  const t = useTranslations('common');
  const departments = useMasterOptions('departments').data;
  const locations = useMasterOptions('locations').data;
  return departments && locations ? (
    <ScanForm audit={audit} departments={departments} locations={locations} />
  ) : (
    <p role="status">{t('loading')}</p>
  );
}

interface ScanFormProps {
  audit: PhysicalAuditRow;
  departments: MasterOption[];
  locations: MasterOption[];
}

/** A USB scanner types the code and presses Enter, so it needs nothing more than the text box. */
function ScanForm({ audit, departments, locations }: ScanFormProps) {
  const t = useTranslations('physicalAudit');
  const errorMessage = useErrorMessage();
  const inputRef = useRef<HTMLInputElement>(null);
  const [departmentId, setDepartmentId] = useState(audit.department?.id ?? '');
  const [locationId, setLocationId] = useState(audit.location?.id ?? '');
  const [code, setCode] = useState('');
  const [hasCamera, setHasCamera] = useState(false);
  const scan = useAuditStep<
    { code: string; departmentId: string; locationId: string },
    AuditItemRow
  >(`${AUDITS_PATH}/${audit.id}/scan`);
  const send = (text: string) => scan.mutate({ code: text, departmentId, locationId });
  const toOptions = (list: MasterOption[]) =>
    list.map(({ id, name }) => ({ value: id, label: name }));
  const item = scan.data;

  return (
    <Panel title={t('scan')}>
      <div className="flex flex-col gap-4">
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <SelectField
            label={t('standingIn')}
            placeholder={t('notChecked')}
            options={toOptions(departments)}
            value={departmentId}
            onChange={(event) => {
              setDepartmentId(event.target.value);
              setLocationId('');
            }}
          />
          <SelectField
            label={t('standingAt')}
            placeholder={t('notChecked')}
            options={toOptions(
              locations.filter(
                (place) =>
                  !place.departmentId || !departmentId || place.departmentId === departmentId,
              ),
            )}
            value={locationId}
            onChange={(event) => setLocationId(event.target.value)}
          />
        </div>
        <form
          className="flex flex-wrap items-end gap-2.5"
          onSubmit={(event) => {
            event.preventDefault();
            if (!code.trim()) return;
            send(code);
            setCode('');
            inputRef.current?.focus();
          }}
        >
          <div className="min-w-0 grow basis-60">
            <TextField
              ref={inputRef}
              autoFocus
              autoComplete="off"
              maxLength={500}
              label={t('code')}
              placeholder={t('codeHint')}
              value={code}
              onChange={(event) => setCode(event.target.value)}
            />
          </div>
          <Button type="submit" size="lg">
            {t('add')}
          </Button>
          <Button
            variant="outline"
            size="lg"
            aria-pressed={hasCamera}
            onClick={() => setHasCamera(!hasCamera)}
          >
            <Camera className="size-5" aria-hidden="true" />
            {t(hasCamera ? 'cameraOff' : 'cameraOn')}
          </Button>
        </form>
        {hasCamera && <CodeScanner onCode={send} />}
        <div aria-live="polite">
          {scan.isError && (
            <Alert>
              {t('notAdded', { code: scan.variables.code })} {errorMessage(scan.error)}
            </Alert>
          )}
          {item && (
            <p className="flex flex-wrap items-center gap-2.5 text-[15px]">
              <AuditResultBadge result={item.result ?? 'FOUND'} />
              <b>
                {item.asset.name}, {item.asset.assetCode}
              </b>
              {item.result === 'WRONG_PLACE' && t('belongsAt', { place: item.place })}
              {!item.isExpected && <span className="text-ink-muted">{t('notOnList')}</span>}
            </p>
          )}
        </div>
      </div>
    </Panel>
  );
}
