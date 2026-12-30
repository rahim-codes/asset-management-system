import type { TicketDetail, TicketPhotoType } from '@ams/shared';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslations } from 'use-intl';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ConfirmSheet } from '@/components/ui/confirm-sheet';
import { PhotoButtons } from '@/components/ui/photo-buttons';
import { PrivateImage } from '@/components/ui/private-image';
import { Section } from '@/components/ui/section';
import { api } from '@/lib/api-client';
import { useErrorMessage } from '@/lib/use-error-message';
import { photoPath } from './ticket-api';
import { useRefresh } from '@/lib/use-step';
import { uploadTicketPhoto } from './ticket-photo-upload';

interface TicketPhotosProps {
  ticket: TicketDetail;
  type: TicketPhotoType;
  canAdd: boolean;
  canRemove?: boolean;
}

export function TicketPhotos({ ticket, type, canAdd, canRemove = false }: TicketPhotosProps) {
  const t = useTranslations('tickets');
  const errorMessage = useErrorMessage();
  const refresh = useRefresh();
  const [removing, setRemoving] = useState<string | null>(null);
  const add = useMutation({
    mutationFn: (uri: string) => uploadTicketPhoto(ticket.id, type, uri),
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(photoPath(ticket.id, id), { method: 'DELETE' }),
    onSuccess: refresh,
  });
  const error = add.error ?? remove.error;
  const photos = ticket.photos.filter((photo) => photo.type === type);
  if (!canAdd && photos.length === 0) return null;
  return (
    <Section title={t(`photos.${type}`)}>
      {photos.map(({ id }) => (
        <View key={id}>
          <PrivateImage path={photoPath(ticket.id, id)} label={t(`photos.${type}`)} />
          {canRemove && (
            <Button
              variant="link"
              label={t('removePhoto')}
              disabled={remove.isPending}
              onPress={() => setRemoving(id)}
            />
          )}
        </View>
      ))}
      {error && <Alert>{errorMessage(error)}</Alert>}
      {canAdd && <PhotoButtons isLoading={add.isPending} onPick={(uri) => add.mutate(uri)} />}
      {removing && (
        <ConfirmSheet
          title={t('removePhotoConfirm')}
          confirmLabel={t('removePhoto')}
          onConfirm={() => remove.mutate(removing)}
          onClose={() => setRemoving(null)}
        />
      )}
    </Section>
  );
}
