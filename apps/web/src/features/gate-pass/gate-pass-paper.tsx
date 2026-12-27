import type { GatePassRow } from '@ams/shared';
import { useTranslations } from 'next-intl';
import { Paper, PaperFact, PaperSignatures } from '@/components/print/paper';
import { formatDate, formatDateTime } from '@/lib/format';
import { gatePassUrl } from './gate-pass-api';

/** FR-21: the sheet that goes with the asset through the gate. */
export function GatePassPaper({ pass, companyName }: { pass: GatePassRow; companyName: string }) {
  const t = useTranslations('gatePass');
  const { asset } = pass;
  const facts = [
    [t('asset'), [asset.name, asset.model].filter(Boolean).join(', ')],
    [t('code'), asset.assetCode],
    [t('serialNo'), asset.serialNo],
    [t('whatGoes'), pass.itemNote],
    [t('goingTo'), pass.supplier],
    [t('carriedBy'), pass.carriedBy],
    [t('reason'), pass.reason],
    [t('ticket'), pass.ticketNo],
    [t('out'), formatDateTime(pass.outAt)],
    [t('mustComeBack'), formatDate(pass.returnBy)],
    [t('cameBackOn'), pass.returnedAt && formatDateTime(pass.returnedAt)],
  ] as const;
  return (
    <Paper
      companyName={companyName}
      title={t('paperTitle')}
      number={pass.gatePassNo}
      qr={{ value: gatePassUrl(pass.gatePassNo), label: pass.gatePassNo }}
    >
      <dl className="grid grid-cols-2 gap-x-5 gap-y-3">
        {facts.map(
          ([label, value]) =>
            value && (
              <PaperFact key={label} label={label}>
                {value}
              </PaperFact>
            ),
        )}
      </dl>
      <PaperSignatures
        people={[
          { role: t('store'), name: pass.createdBy },
          { role: t('carriedBy'), name: pass.carriedBy },
          { role: t('securityGate') },
        ]}
      />
    </Paper>
  );
}
