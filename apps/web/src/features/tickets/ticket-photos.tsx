import type { TicketDetail, TicketPhotoType } from '@ams/shared';
import { useMutation } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { FileButton } from '@/components/ui/file-button';
import { api } from '@/lib/api-client';
import { useErrorMessage } from '@/lib/use-error-message';
import { photoPath, uploadTicketPhoto, useRefreshTickets } from './ticket-api';

interface TicketPhotosProps {
  ticket: TicketDetail;
  types: TicketPhotoType[];
  /** May add a photo of these types. */
  canAdd: boolean;
  canRemove?: boolean;
}

export function TicketPhotos({ ticket, types, canAdd, canRemove = false }: TicketPhotosProps) {
  const t = useTranslations('tickets');
  const errorMessage = useErrorMessage();
  const refresh = useRefreshTickets();
  const add = useMutation({
    mutationFn: ({ type, file }: { type: TicketPhotoType; file: File }) =>
      uploadTicketPhoto(ticket.id, type, file),
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(photoPath(ticket.id, id), { method: 'DELETE' }),
    onSuccess: refresh,
  });
  const error = add.error ?? remove.error;

  return (
    <div className="grid gap-5 sm:grid-cols-2">
      {error && (
        <div className="sm:col-span-2">
          <Alert>{errorMessage(error)}</Alert>
        </div>
      )}
      {types.map((type) => (
        <div key={type} className="flex flex-col items-start gap-2.5">
          <h3 className="text-[15px] font-semibold">{t(`photos.${type}`)}</h3>
          <ul className="flex flex-wrap gap-3">
            {ticket.photos
              .filter((photo) => photo.type === type)
              .map((photo) => (
                <li key={photo.id} className="flex flex-col items-start gap-1">
                  <a
                    href={`/api${photoPath(ticket.id, photo.id)}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- private file, only for this user */}
                    <img
                      src={`/api${photoPath(ticket.id, photo.id)}`}
                      alt={t(`photos.${type}`)}
                      className="h-32 max-w-full rounded-md object-contain"
                    />
                  </a>
                  {canRemove && type !== 'PROBLEM' && (
                    <Button
                      variant="link"
                      size="inline"
                      disabled={remove.isPending}
                      onClick={() => {
                        if (window.confirm(t('removePhotoConfirm'))) remove.mutate(photo.id);
                      }}
                    >
                      {t('removePhoto')}
                    </Button>
                  )}
                </li>
              ))}
          </ul>
          {canAdd && (
            <FileButton
              accept="image/*"
              disabled={add.isPending}
              onChoose={(file) => add.mutate({ type, file })}
            >
              {t('addPhoto')}
            </FileButton>
          )}
        </div>
      ))}
    </div>
  );
}
