import { assetCodeOf, type MasterOption, type PhysicalAuditRow } from '@ams/shared';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslations } from 'use-intl';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Notice } from '@/components/ui/notice';
import { SelectField } from '@/components/ui/select-field';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { StickerCamera } from '@/features/scan/sticker-camera';
import { useMasterOptions } from '@/features/setup/use-master';
import { useErrorMessage } from '@/lib/use-error-message';
import { useAuditScan } from './audit-api';
import { AuditResultBadge } from './audit-parts';

export function ScanPanel({ audit }: { audit: PhysicalAuditRow }) {
  const t = useTranslations('physicalAudit');
  const departments = useMasterOptions('departments').data ?? [];
  const locations = useMasterOptions('locations').data ?? [];
  const [departmentId, setDepartmentId] = useState(audit.department?.id ?? '');
  const [locationId, setLocationId] = useState(audit.location?.id ?? '');
  const [text, setText] = useState('');
  const scan = useAuditScan(audit);
  const send = (scanned: string) => {
    const code = assetCodeOf(scanned);
    if (!code) return;
    setText('');
    scan.mutate({ code, departmentId: departmentId || null, locationId: locationId || null });
  };
  const toOptions = (list: MasterOption[]) => [
    { value: '', label: t('notChecked') },
    ...list.map(({ id, name }) => ({ value: id, label: name })),
  ];
  return (
    <>
      <View accessibilityLiveRegion="polite">
        <LastScan scan={scan} />
      </View>
      <StickerCamera isContinuous onRead={send} />
      <TextField
        label={t('code')}
        value={text}
        onChangeText={setText}
        autoCapitalize="characters"
        autoCorrect={false}
        submitBehavior="submit"
        onSubmitEditing={() => send(text)}
      />
      <Button
        variant="outline"
        label={t('add')}
        disabled={!text.trim()}
        onPress={() => send(text)}
      />
      <SelectField
        hasSearch
        label={t('standingIn')}
        placeholder={t('notChecked')}
        options={toOptions(departments)}
        value={departmentId}
        onChange={(id) => {
          setDepartmentId(id);
          setLocationId('');
        }}
      />
      <SelectField
        hasSearch
        label={t('standingAt')}
        placeholder={t('notChecked')}
        options={toOptions(
          locations.filter(
            (place) => !place.departmentId || !departmentId || place.departmentId === departmentId,
          ),
        )}
        value={locationId}
        onChange={setLocationId}
      />
    </>
  );
}

function LastScan({ scan }: { scan: ReturnType<typeof useAuditScan> }) {
  const t = useTranslations('physicalAudit');
  const tMobile = useTranslations('mobile');
  const errorMessage = useErrorMessage();
  const code = scan.variables?.code ?? '';
  if (scan.isError) {
    return <Alert>{`${t('notAdded', { code })} ${errorMessage(scan.error)}`}</Alert>;
  }
  if (scan.data === null) return <Notice>{tMobile('scanKept', { code })}</Notice>;
  if (!scan.data) return <Text color="inkMuted">{code || tMobile('scanHint')}</Text>;
  const { asset, result, place, isExpected } = scan.data;
  return (
    <Card>
      <AuditResultBadge result={result ?? 'FOUND'} />
      <Text weight="bold">
        {asset.name}, {asset.assetCode}
      </Text>
      {result === 'WRONG_PLACE' && <Text>{t('belongsAt', { place })}</Text>}
      {!isExpected && <Text color="inkMuted">{t('notOnList')}</Text>}
    </Card>
  );
}
