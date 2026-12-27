'use client';

import { STICKER_SIZES, type StickerPrint, type StickerSize } from '@ams/shared';
import { Barcode } from '@/components/brand/barcode';
import { QrCode } from '@/components/brand/qr-code';
import { assetUrl } from '@/features/assets/asset-api';

interface StickerProps {
  asset: { assetCode: string; name: string };
  companyName: string;
  kind: StickerPrint['kind'];
  size: StickerSize;
}

/** One sticker in its real size. Always white with dark ink, also in the dark theme. */
export function Sticker({ asset: { assetCode, name }, companyName, kind, size }: StickerProps) {
  const { width, height } = STICKER_SIZES[size];
  // A QR sticker has a square code and three gaps of 2.5 mm. The asset code fills the rest.
  const textWidth = width - 7.5 - (height - 5);
  const fontSize =
    kind === 'BARCODE' ? height / 11 : textWidth / Math.max(9, assetCode.length * 0.75);
  const style = {
    width: `${width}mm`,
    height: `${height}mm`,
    fontSize: `${fontSize}mm`,
  };
  if (kind === 'BARCODE') {
    return (
      <div
        style={style}
        className="flex flex-col items-center justify-between overflow-hidden rounded-[2mm] bg-white p-[2mm] text-center leading-tight text-[#12262b]"
      >
        <p className="w-full truncate">{companyName}</p>
        <Barcode value={assetCode} className="min-h-0 w-[92%] flex-1 py-[1mm]" />
        <p className="text-[1.35em] font-bold">{assetCode}</p>
        <p className="w-full truncate">{name}</p>
      </div>
    );
  }
  return (
    <div
      style={style}
      className="flex items-center gap-[2.5mm] overflow-hidden rounded-[2mm] bg-white p-[2.5mm] leading-tight text-[#12262b]"
    >
      <QrCode value={assetUrl(assetCode)} label={assetCode} className="h-full shrink-0" />
      <div className="min-w-0">
        <p className="truncate text-[#54676b]">{companyName}</p>
        <p className="text-[1.3em] font-bold whitespace-nowrap">{assetCode}</p>
        <p className="line-clamp-2">{name}</p>
      </div>
    </div>
  );
}
