import { STICKER_SIZES, type StickerPrint, type StickerSize } from '@ams/shared';
import { Sticker } from './sticker';
import type { StickerAsset } from './use-chosen-assets';

/** Millimetres of an A4 sheet. */
const SHEET = { width: 210, height: 297, margin: 10, gap: 4 };

const fit = (space: number, size: number) =>
  Math.floor((space - 2 * SHEET.margin + SHEET.gap) / (size + SHEET.gap));

const columnsOf = (size: StickerSize) => fit(SHEET.width, STICKER_SIZES[size].width);
export const stickersPerSheet = (size: StickerSize) =>
  columnsOf(size) * fit(SHEET.height, STICKER_SIZES[size].height);

interface StickerSheetsProps {
  assets: StickerAsset[];
  companyName: string;
  kind: StickerPrint['kind'];
  size: StickerSize;
}

/** The sheets as they come out of the printer. Smaller on the screen, real size on paper. */
export function StickerSheets({ assets, companyName, kind, size }: StickerSheetsProps) {
  const perSheet = stickersPerSheet(size);
  const sheets = Array.from({ length: Math.max(1, Math.ceil(assets.length / perSheet)) }, (_, i) =>
    assets.slice(i * perSheet, (i + 1) * perSheet),
  );
  return (
    <div className="flex flex-col items-center gap-6 rounded-lg bg-surface-muted py-6 print:block print:bg-transparent print:p-0">
      {sheets.map((sheet, index) => (
        <div
          key={index}
          style={{
            width: `${SHEET.width}mm`,
            height: `${SHEET.height}mm`,
            padding: `${SHEET.margin}mm`,
            gap: `${SHEET.gap}mm`,
            gridTemplateColumns: `repeat(${columnsOf(size)}, max-content)`,
          }}
          className="grid shrink-0 [zoom:0.4] content-start bg-white shadow-md [page:sticker-sheet] sm:[zoom:0.8] print:break-after-page print:[zoom:1] print:shadow-none print:last:break-after-auto"
        >
          {sheet.map((asset) => (
            // The dashed line shows where to cut.
            <div
              key={asset.assetCode}
              className="rounded-[2mm] outline outline-dashed outline-[#8b9c9f]"
            >
              <Sticker asset={asset} companyName={companyName} kind={kind} size={size} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
