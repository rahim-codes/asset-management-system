import { ApiError, formatDate, newTicketSchema, problemsFor, type TicketAsset } from '@ams/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { useTranslations } from 'use-intl';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Notice } from '@/components/ui/notice';
import { PageTitle } from '@/components/ui/page-title';
import { PhotoButtons } from '@/components/ui/photo-buttons';
import { QueryState } from '@/components/ui/query-state';
import { Screen } from '@/components/ui/screen';
import { SelectField } from '@/components/ui/select-field';
import { Text } from '@/components/ui/text';
import { TextArea } from '@/components/ui/text-area';
import { useLocalName, useMasterOptions } from '@/features/setup/use-master';
import { isNoConnection } from '@/lib/connection';
import { useErrorMessage } from '@/lib/use-error-message';
import { AssetSearch } from './asset-search';
import { ticketPage, useRaiseTicket, useTicketAsset } from './ticket-api';

const formSchema = newTicketSchema.omit({ assetId: true, clientKey: true });

/** MB-05: what is broken, a photo, send. Also works without internet, with only the asset code. */
export function NewTicketScreen({ assetCode }: { assetCode: string }) {
  const t = useTranslations('tickets');
  const tMobile = useTranslations('mobile');
  const [code, setCode] = useState(assetCode);
  const [isKept, setIsKept] = useState(false);
  const asset = useTicketAsset(code);
  // Without internet the code is enough. The server looks up the rest later.
  // It stays so while the asset is looked up again, or the form would close and lose its text.
  const [offlineCode, setOfflineCode] = useState('');
  if (isNoConnection(asset.error) && offlineCode !== code) setOfflineCode(code);
  const canStart = Boolean(asset.data) || offlineCode === code;

  if (isKept) {
    return (
      <Screen hasHeader>
        <PageTitle title={t('new')} />
        <Notice>{tMobile('ticketKept')}</Notice>
        <Button label={tMobile('home')} onPress={() => router.dismissTo('/')} />
      </Screen>
    );
  }
  return (
    <Screen hasHeader>
      <PageTitle title={t('new')} hint={t('newHint')} />
      {!code && <AssetSearch onPick={setCode} />}
      {code && !canStart && <QueryState query={asset} />}
      {code && canStart && !asset.data && (
        <>
          <Text size="lg" weight="bold">
            {code}
          </Text>
          <Notice>{tMobile('offlineTicket')}</Notice>
        </>
      )}
      {code && asset.data && <AssetNotes asset={asset.data} />}
      {code && <Button variant="link" label={t('changeAsset')} onPress={() => setCode('')} />}
      {code && canStart && (
        <TicketForm key={code} code={code} asset={asset.data} onKept={() => setIsKept(true)} />
      )}
    </Screen>
  );
}

function AssetNotes({ asset }: { asset: TicketAsset }) {
  const t = useTranslations('tickets');
  const localName = useLocalName();
  const { openTickets, warranty } = asset;
  return (
    <>
      <View>
        <Text size="lg" weight="bold">
          {asset.name}
        </Text>
        <Text color="inkMuted">
          {[asset.assetCode, asset.department, asset.location].filter(Boolean).join(', ')}
        </Text>
      </View>
      {openTickets.map(({ ticketNo, problem, createdAt }) => (
        <Alert key={ticketNo}>
          {t('alreadyOpen', { ticketNo, problem: localName(problem), date: formatDate(createdAt) })}
        </Alert>
      ))}
      {warranty && (
        <Notice>
          {[
            t('underWarranty', { date: formatDate(warranty.end) }),
            warranty.supplier &&
              t('callSupplier', {
                supplier: [warranty.supplier.name, warranty.supplier.phone]
                  .filter(Boolean)
                  .join(', '),
              }),
          ]
            .filter(Boolean)
            .join(' ')}
        </Notice>
      )}
    </>
  );
}

interface TicketFormProps {
  code: string;
  asset: TicketAsset | undefined;
  /** The ticket waits on this phone. */
  onKept: () => void;
}

function TicketForm({ code, asset, onKept }: TicketFormProps) {
  const t = useTranslations();
  const errorMessage = useErrorMessage();
  const localName = useLocalName();
  const problems = useMasterOptions('problem-types');
  const [problemTypeId, setProblemTypeId] = useState('');
  const [description, setDescription] = useState('');
  const [isUrgent, setIsUrgent] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [isChecked, setIsChecked] = useState(false);
  const raise = useRaiseTicket();

  if (asset?.status === 'SCRAPPED') {
    return <Alert>{errorMessage(new ApiError({ code: 'ASSET_IS_SCRAPPED', message: '' }))}</Alert>;
  }
  if (!problems.data) return <QueryState query={problems} />;

  const possible = problemsFor(asset?.categoryId ?? '', problems.data);
  const isOther = possible.find(({ id }) => id === problemTypeId)?.isOther ?? false;
  const needsText = isOther && !description.trim();
  const submit = () => {
    setIsChecked(true);
    const input = formSchema.safeParse({
      problemTypeId,
      priority: isUrgent ? 'URGENT' : 'NORMAL',
      description,
    });
    if (!input.success || needsText) return;
    raise.mutate(
      {
        title: [asset?.name, code].filter(Boolean).join(', '),
        assetId: asset?.id ?? null,
        assetCode: code,
        input: input.data,
        photoUri: photo,
      },
      {
        onSuccess: (sent) => {
          if (sent)
            router.replace(ticketPage(sent.ticketNo, sent.photoFailed ? 'failed' : undefined));
          else onKept();
        },
      },
    );
  };

  return (
    <>
      <SelectField
        label={t('tickets.whatIsWrong')}
        placeholder={t('tickets.chooseProblem')}
        options={possible.map((row) => ({ value: row.id, label: localName(row) }))}
        value={problemTypeId}
        error={isChecked && !problemTypeId ? t('form.required') : undefined}
        onChange={setProblemTypeId}
      />
      <TextArea
        label={isOther ? t('tickets.description') : t('tickets.descriptionOptional')}
        error={isChecked && needsText ? t('tickets.describeOther') : undefined}
        maxLength={1000}
        value={description}
        onChangeText={setDescription}
      />
      <Checkbox label={t('tickets.workHasStopped')} isChecked={isUrgent} onChange={setIsUrgent} />
      {photo && (
        <View>
          <Image
            source={{ uri: photo }}
            accessibilityLabel={t('tickets.photoOfProblem')}
            resizeMode="contain"
            style={styles.photo}
          />
          <Button variant="link" label={t('assets.remove')} onPress={() => setPhoto(null)} />
        </View>
      )}
      <PhotoButtons onPick={setPhoto} />
      {raise.isError && <Alert>{errorMessage(raise.error)}</Alert>}
      <Button label={t('tickets.send')} isLoading={raise.isPending} onPress={submit} />
    </>
  );
}

const styles = StyleSheet.create({ photo: { width: '100%', height: 220, borderRadius: 8 } });
