import jsQR from 'jsqr';
import { useTranslations } from 'next-intl';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Alert } from './alert';

const LOOK_EVERY_MS = 200;
/** The same sticker stays in the picture for a while. It counts once. */
const SAME_CODE_MS = 3000;
/** Enough for a QR code, and quick on an old phone. */
const MAX_WIDTH = 640;

/** Reads QR codes with the camera for as long as it is on the page. */
export function CodeScanner({ onCode }: { onCode: (text: string) => void }) {
  const t = useTranslations('scanner');
  const videoRef = useRef<HTMLVideoElement>(null);
  const [problem, setProblem] = useState<'blocked' | 'notSecure' | null>(null);
  const report = useEffectEvent(onCode);

  useEffect(() => {
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setInterval> | undefined;
    let isGone = false;
    let last = { text: '', seenAt: 0 };
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { willReadFrequently: true });

    const look = () => {
      const video = videoRef.current;
      if (!video?.videoWidth || !context) return;
      const scale = Math.min(1, MAX_WIDTH / video.videoWidth);
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
      const text = jsQR(data, width, height)?.data;
      if (!text) return;
      const isSame = text === last.text && Date.now() - last.seenAt < SAME_CODE_MS;
      last = { text, seenAt: Date.now() };
      if (!isSame) report(text);
    };

    const start = async () => {
      // Browsers give the camera only to https pages and to this computer itself.
      if (!navigator.mediaDevices) return setProblem('notSecure');
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        const video = videoRef.current;
        if (isGone || !video) return stream.getTracks().forEach((track) => track.stop());
        video.srcObject = stream;
        await video.play();
        if (!isGone) timer = setInterval(look, LOOK_EVERY_MS);
      } catch {
        if (!isGone) setProblem('blocked');
      }
    };
    void start();

    return () => {
      isGone = true;
      clearInterval(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  if (problem) return <Alert>{t(problem)}</Alert>;
  return (
    <video
      ref={videoRef}
      muted
      playsInline
      aria-label={t('picture')}
      className="aspect-video w-full max-w-md rounded-lg bg-black object-cover"
    />
  );
}
