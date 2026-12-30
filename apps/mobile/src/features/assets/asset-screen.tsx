import type { AssetDetail } from '@ams/shared';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { View } from 'react-native';
import { useTranslations } from 'use-intl';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { PrivateImage } from '@/components/ui/private-image';
import { QueryState } from '@/components/ui/query-state';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { useCan } from '@/features/auth/session';
import { newTicketPage, ticketPage, useTicketAsset } from '@/features/tickets/ticket-api';
import { newTransferPage } from '@/features/transfers/transfer-api';
import { WaitingTransfers } from '@/features/transfers/waiting-transfers';
import { isNoConnection } from '@/lib/connection';
import { ASSETS, useAsset, useAssetRepairs } from './asset-api';
import { AssetHeading, AssetInformation, RepairHistory, ReplacementAdvice } from './asset-parts';

/** MB-04. Opens after a scan. Somebody else's asset shows only enough to raise a ticket. */
export function AssetScreen({ code }: { code: string }) {
  const can = useCan();
  const mayView = can('assets.view');
  const queryClient = useQueryClient();
  const asset = useAsset(code, mayView);
  const isHidden = !mayView || (asset.isError && !asset.data);
  return (
    <Screen hasHeader onRefresh={() => queryClient.invalidateQueries({ queryKey: [ASSETS] })}>
      <WaitingTransfers assetCode={code} />
      {asset.data && <AssetPage asset={asset.data} />}
      {!asset.data && isHidden && can('tickets.add') && <OtherAsset code={code} />}
      {!asset.data && !(isHidden && can('tickets.add')) && <QueryState query={asset} />}
    </Screen>
  );
}

function AssetPage({ asset }: { asset: AssetDetail }) {
  const t = useTranslations('assets');
  const tTransfer = useTranslations('transfer');
  const can = useCan();
  const repairs = useAssetRepairs(asset.id);
  const openTicket = repairs.data?.openTickets[0];
  const photo = asset.documents.find(({ type }) => type === 'PHOTO');
  return (
    <>
      <AssetHeading asset={asset} />
      {photo && (
        <PrivateImage path={`/assets/${asset.id}/documents/${photo.id}`} label={asset.name} />
      )}
      {can('tickets.view') && openTicket && (
        <Button
          variant="outline"
          label={t('openTicket', { ticketNo: openTicket })}
          onPress={() => router.push(ticketPage(openTicket))}
        />
      )}
      {can('tickets.add') && !openTicket && asset.status !== 'SCRAPPED' && (
        <Button
          label={t('raiseTicket')}
          onPress={() => router.push(newTicketPage(asset.assetCode))}
        />
      )}
      {can('transfer.add') && asset.status !== 'SCRAPPED' && (
        <Button
          variant="outline"
          label={tTransfer('action')}
          onPress={() => router.push(newTransferPage(asset.assetCode))}
        />
      )}
      {repairs.data && <ReplacementAdvice asset={asset} repairs={repairs.data} />}
      <AssetInformation asset={asset} />
      {repairs.data ? <RepairHistory repairs={repairs.data} /> : <QueryState query={repairs} />}
    </>
  );
}

/** Anybody may tell that a machine is broken, also when it is not theirs. */
function OtherAsset({ code }: { code: string }) {
  const t = useTranslations();
  const asset = useTicketAsset(code);
  if (!asset.data) {
    return (
      <>
        <QueryState query={asset} />
        {isNoConnection(asset.error) && (
          <Button
            label={t('assets.raiseTicket')}
            onPress={() => router.push(newTicketPage(code))}
          />
        )}
      </>
    );
  }
  const { name, assetCode, department, location } = asset.data;
  return (
    <>
      <View>
        <Text size="xl" weight="bold" accessibilityRole="header">
          {name}
        </Text>
        <Text weight="semibold" color="brandInk">
          {assetCode}
        </Text>
        <Text color="inkMuted">{[department, location].filter(Boolean).join(', ')}</Text>
      </View>
      <Notice>{t('mobile.notYours')}</Notice>
      <Button
        label={t('assets.raiseTicket')}
        onPress={() => router.push(newTicketPage(assetCode))}
      />
    </>
  );
}
