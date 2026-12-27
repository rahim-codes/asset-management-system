import Link from 'next/link';
import { AssetCode } from '@/components/brand/asset-code';
import { assetPage } from '@/features/assets/asset-api';
import { useCan } from '@/features/auth/use-session';

/** Name and code of an asset in a table, as a link for those who may open it. */
export function AssetCell({ name, assetCode }: { name: string; assetCode: string }) {
  const can = useCan();
  return (
    <span className="flex flex-col items-start gap-1">
      <span className="font-semibold">{name}</span>
      {can('assets.view') ? (
        <Link href={assetPage(assetCode)}>
          <AssetCode code={assetCode} />
        </Link>
      ) : (
        <AssetCode code={assetCode} />
      )}
    </span>
  );
}
