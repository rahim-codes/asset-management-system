import { QrCode } from './qr-code';

interface AssetTagProps {
  companyName: string;
  code: string;
  assetName: string;
}

/** The sticker as a hanging tag. Paper stays white in the dark theme. */
export function AssetTag({ companyName, code, assetName }: AssetTagProps) {
  return (
    <div className="flex items-center gap-5 rounded-2xl bg-white p-6 text-[#12262b]">
      <span className="size-6 shrink-0 rounded-full bg-panel" aria-hidden="true" />
      <QrCode value={code} label={code} className="size-32 shrink-0" />
      <div className="whitespace-nowrap">
        <p className="text-[15px] text-[#54676b]">{companyName}</p>
        <p className="text-2xl font-bold">{code}</p>
        <p className="text-[15px]">{assetName}</p>
      </div>
    </div>
  );
}
