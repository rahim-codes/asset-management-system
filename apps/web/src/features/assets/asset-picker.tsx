import type { AssetList } from '@ams/shared';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useDeferredValue, useState } from 'react';
import { AssetCode } from '@/components/brand/asset-code';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { api } from '@/lib/api-client';
import { ASSETS_PATH } from './asset-api';

export interface PickedAsset {
  id: string;
  assetCode: string;
  name: string;
}

interface AssetPickerProps {
  label: string;
  value: PickedAsset | null;
  onChange: (asset: PickedAsset | null) => void;
  error?: string;
  /** Codes that make no sense here, such as the asset itself. */
  exclude?: string[];
  placeholder: string;
  hint: string;
  /** Text of the button that takes the choice back. */
  changeLabel: string;
  /** Where to look. Usually the assets this user may see. */
  source?: AssetSource;
}

export interface AssetSource {
  /** Keeps the results of different sources apart. */
  key: string;
  find: (search: string) => Promise<PickedAsset[]>;
}

const VISIBLE_ASSETS: AssetSource = {
  key: 'visible',
  find: async (search) => {
    const params = new URLSearchParams({ search, pageSize: '8' });
    return (await api<AssetList>(`${ASSETS_PATH}?${params}`)).items;
  },
};

/** Finds one asset by typing. A company can have thousands, too many for a select box. */
export function AssetPicker({
  label,
  value,
  onChange,
  error,
  exclude = [],
  placeholder,
  hint,
  changeLabel,
  source = VISIBLE_ASSETS,
}: AssetPickerProps) {
  const t = useTranslations();
  const [search, setSearch] = useState('');
  const text = useDeferredValue(search.trim());
  const { data } = useQuery({
    queryKey: [ASSETS_PATH, 'pick', source.key, text],
    queryFn: () => source.find(text),
    enabled: text.length > 1,
  });
  const found = text.length > 1 ? data?.filter((row) => !exclude.includes(row.assetCode)) : [];

  if (value) {
    return (
      <div className="flex flex-col gap-1.5">
        <p className="text-[15px] font-semibold">{label}</p>
        <div className="flex min-h-11 items-center gap-3 rounded-md border border-line-strong px-3">
          <AssetCode code={value.assetCode} />
          <span className="min-w-0 flex-1 truncate text-[15px]">{value.name}</span>
          <Button variant="link" size="inline" onClick={() => onChange(null)}>
            {changeLabel}
          </Button>
        </div>
        {error && <p className="text-sm text-danger-ink">{error}</p>}
      </div>
    );
  }
  return (
    <div>
      <TextField
        type="search"
        label={label}
        placeholder={placeholder}
        hint={hint}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        // Enter searches here. It must not save the whole form.
        onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}
      />
      {found && text.length > 1 && (
        <ul className="mt-2 rounded-md border border-line">
          {found.map(({ id, assetCode, name }) => (
            <li key={id} className="border-b border-line last:border-0">
              <button
                type="button"
                onClick={() => {
                  onChange({ id, assetCode, name });
                  setSearch('');
                }}
                className="flex w-full items-center gap-3 px-3 py-2 text-left text-[15px] hover:bg-brand-soft"
              >
                <AssetCode code={assetCode} />
                {name}
              </button>
            </li>
          ))}
          {found.length === 0 && (
            <li className="px-3 py-2 text-[15px] text-ink-muted">{t('common.nothingFound')}</li>
          )}
        </ul>
      )}
    </div>
  );
}
