import {
  APP_TIME_ZONE,
  DEFAULT_LOCALE,
  DEFAULT_THEME,
  LOCALES,
  THEMES,
  type Locale,
  type PreferencesInput,
  type Theme,
} from '@ams/shared';
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useColorScheme } from 'react-native';
import { IntlProvider } from 'use-intl';
import { MESSAGES } from '@/i18n/messages';
import { storage } from '@/lib/storage';
import { COLORS, type Colors } from '@/theme/colors';

const KEY = 'ams.preferences';

interface Preferences {
  locale: Locale;
  theme: Theme;
}
interface PreferencesContext extends Preferences {
  colors: Colors;
  isDark: boolean;
  /** Changes this phone only. useSavePreferences also saves it in the account. */
  apply: (input: PreferencesInput) => void;
}

const Context = createContext<PreferencesContext | null>(null);

async function readPreferences(): Promise<Preferences> {
  const saved = await storage.get(KEY).catch(() => null);
  const { locale, theme } = saved ? (JSON.parse(saved) as Partial<Preferences>) : {};
  return {
    locale: LOCALES.find((value) => value === locale) ?? DEFAULT_LOCALE,
    theme: THEMES.find((value) => value === theme) ?? DEFAULT_THEME,
  };
}

/** Shows nothing until the saved language and theme are known, so the first screen is right. */
export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [preferences, setPreferences] = useState<Preferences>();
  const phoneScheme = useColorScheme();

  useEffect(() => {
    void readPreferences().then(setPreferences);
  }, []);
  useEffect(() => {
    if (preferences) storage.set(KEY, JSON.stringify(preferences)).catch(() => undefined);
  }, [preferences]);

  const apply = useCallback(
    (input: PreferencesInput) => setPreferences((old) => old && { ...old, ...input }),
    [],
  );
  const value = useMemo(() => {
    if (!preferences) return null;
    const isDark =
      preferences.theme === 'system' ? phoneScheme === 'dark' : preferences.theme === 'dark';
    return { ...preferences, isDark, colors: isDark ? COLORS.dark : COLORS.light, apply };
  }, [preferences, phoneScheme, apply]);

  if (!value) return null;
  return (
    <Context value={value}>
      <IntlProvider
        locale={value.locale}
        messages={MESSAGES[value.locale]}
        timeZone={APP_TIME_ZONE}
      >
        {children}
      </IntlProvider>
    </Context>
  );
}

export function usePreferences(): PreferencesContext {
  const value = use(Context);
  if (!value) throw new Error('usePreferences needs a PreferencesProvider.');
  return value;
}

export const useColors = () => usePreferences().colors;
