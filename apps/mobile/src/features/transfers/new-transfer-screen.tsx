import { transferSchema, type AssetDetail, type MasterOption } from '@ams/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslations } from 'use-intl';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { QueryState } from '@/components/ui/query-state';
import { Screen } from '@/components/ui/screen';
import { SelectField } from '@/components/ui/select-field';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { useAsset } from '@/features/assets/asset-api';
import { useMasterOptions } from '@/features/setup/use-master';
import { useErrorMessage } from '@/lib/use-error-message';
import { useStep } from '@/lib/use-step';
import { TRANSFERS_PATH } from './transfer-api';

/** Two choices besides the employees. */
const DEPARTMENT = 'DEPARTMENT';
const STOCK = 'STOCK';

const toOptions = (list: MasterOption[] = []) =>
  list.map(({ id, name }) => ({ value: id, label: name }));

/** FR-25: asks for a move. Somebody else says yes, and the new user confirms. */
export function NewTransferScreen({ asset: code }: { asset: string }) {
  const asset = useAsset(code, true);
  return (
    <Screen hasHeader>
      {asset.data ? <TransferForm asset={asset.data} /> : <QueryState query={asset} />}
    </Screen>
  );
}

function TransferForm({ asset }: { asset: AssetDetail }) {
  const t = useTranslations();
  const errorMessage = useErrorMessage();
  const departments = useMasterOptions('departments');
  const employees = useMasterOptions('employees');
  const branches = useMasterOptions('branches');
  const locations = useMasterOptions('locations');
  const [toDepartmentId, setDepartment] = useState('');
  const [user, setUser] = useState(DEPARTMENT);
  const [toBranchId, setBranch] = useState(asset.branch.id);
  const [toLocationId, setLocation] = useState('');
  const [reason, setReason] = useState('');
  const [isChecked, setIsChecked] = useState(false);
  const send = useStep(TRANSFERS_PATH, () => router.replace('/transfers'));
  const missing = (value: string) => (isChecked && !value.trim() ? t('form.required') : undefined);

  const submit = () => {
    setIsChecked(true);
    const input = transferSchema.safeParse({
      assetId: asset.id,
      toBranchId,
      toDepartmentId,
      toLocationId,
      toEmployeeId: user === DEPARTMENT || user === STOCK ? '' : user,
      toStock: user === STOCK,
      reason,
    });
    if (input.success) send.mutate(input.data);
  };

  return (
    <>
      <View>
        <Text size="lg" weight="bold">
          {asset.name}
        </Text>
        <Text color="inkMuted">{asset.assetCode}</Text>
        <Text color="inkMuted">
          {t('transfer.nowAt', {
            place: [asset.department.name, asset.location?.name, asset.employee?.name]
              .filter(Boolean)
              .join(', '),
          })}
        </Text>
      </View>
      <SelectField
        hasSearch
        label={t('transfer.toDepartment')}
        placeholder={t('common.choose')}
        options={toOptions(departments.data)}
        value={toDepartmentId}
        error={missing(toDepartmentId)}
        onChange={(id) => {
          setDepartment(id);
          setUser(DEPARTMENT);
          setLocation('');
        }}
      />
      <SelectField
        hasSearch
        label={t('transfer.toUser')}
        placeholder={t('common.choose')}
        options={[
          { value: DEPARTMENT, label: t('assetForm.wholeDepartment') },
          { value: STOCK, label: t('assetForm.keepInStock') },
          ...(employees.data ?? [])
            .filter(({ departmentId }) => departmentId === toDepartmentId)
            .map(({ id, name, employeeNo }) => ({ value: id, label: `${name} (${employeeNo})` })),
        ]}
        value={user}
        onChange={setUser}
      />
      <SelectField
        hasSearch
        label={t('assets.branch')}
        placeholder={t('common.choose')}
        options={toOptions(branches.data)}
        value={toBranchId}
        error={missing(toBranchId)}
        onChange={(id) => {
          setBranch(id);
          setLocation('');
        }}
      />
      <SelectField
        hasSearch
        label={t('assets.location')}
        placeholder={t('common.none')}
        options={[
          { value: '', label: t('common.none') },
          ...toOptions(
            locations.data?.filter(
              ({ branchId, departmentId }) =>
                branchId === toBranchId && (!departmentId || departmentId === toDepartmentId),
            ),
          ),
        ]}
        value={toLocationId}
        onChange={setLocation}
      />
      <TextField
        label={t('transfer.reason')}
        placeholder={t('transfer.reasonExample')}
        maxLength={300}
        value={reason}
        error={missing(reason)}
        onChangeText={setReason}
      />
      <Text color="inkMuted">{t('transfer.howItWorks')}</Text>
      {send.isError && <Alert>{errorMessage(send.error)}</Alert>}
      <Button label={t('transfer.askForIt')} isLoading={send.isPending} onPress={submit} />
    </>
  );
}
