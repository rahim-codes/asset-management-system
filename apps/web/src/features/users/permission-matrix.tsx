import {
  PERMISSION_ACTIONS,
  PERMISSION_MODULES,
  permissionKey,
  type PermissionKey,
} from '@ams/shared';
import { useTranslations } from 'next-intl';

interface Props {
  value: PermissionKey[];
  disabled: boolean;
  onChange: (value: PermissionKey[]) => void;
}

export function PermissionMatrix({ value, disabled, onChange }: Props) {
  const t = useTranslations();
  return (
    <div className="relative overflow-x-auto rounded-lg bg-surface">
      <table className="w-full text-[15px]">
        <thead>
          <tr className="border-b border-line-strong text-sm text-ink-muted">
            <th scope="col" className="px-5 py-3 text-left font-semibold">
              {t('users.module')}
            </th>
            {PERMISSION_ACTIONS.map((action) => (
              <th key={action} scope="col" className="px-2 py-3 font-semibold">
                {t(`actions.${action}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {PERMISSION_MODULES.map((module) => (
            <tr key={module} className="border-b border-line last:border-0">
              <th scope="row" className="px-5 py-3 text-left font-semibold">
                {t(`modules.${module}`)}
              </th>
              {PERMISSION_ACTIONS.map((action) => {
                const key = permissionKey(module, action);
                return (
                  <td key={action} className="px-2 py-3 text-center">
                    <input
                      type="checkbox"
                      aria-label={`${t(`modules.${module}`)}: ${t(`actions.${action}`)}`}
                      checked={value.includes(key)}
                      disabled={disabled}
                      onChange={({ target }) =>
                        onChange(
                          target.checked ? [...value, key] : value.filter((item) => item !== key),
                        )
                      }
                      className="size-5 align-middle accent-brand"
                    />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
