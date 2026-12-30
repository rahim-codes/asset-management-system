import { useState } from 'react';
import ChevronDown from 'lucide-react-native/icons/chevron-down';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useTranslations } from 'use-intl';
import { useColors } from '@/features/preferences/preferences-provider';
import { Sheet } from './sheet';
import { Text } from './text';
import { TextField } from './text-field';

/** More than fit on the screen. */
const MANY = 8;

interface SelectFieldProps {
  label: string;
  placeholder: string;
  value: string;
  options: { value: string; label: string }[];
  error?: string;
  /** For lists that can get long. */
  hasSearch?: boolean;
  onChange: (value: string) => void;
}

/** One of a longer list. For two or three options use Choice. */
export function SelectField({
  label,
  placeholder,
  value,
  options,
  error,
  hasSearch = false,
  onChange,
}: SelectFieldProps) {
  const colors = useColors();
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const t = useTranslations('common');
  const close = () => {
    setIsOpen(false);
    setSearch('');
  };
  const found = options.filter((option) =>
    option.label.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const chosen = options.find((option) => option.value === value);
  return (
    <View style={styles.field}>
      <Text weight="semibold">{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label} ${chosen?.label ?? placeholder}`}
        onPress={() => setIsOpen(true)}
        style={[
          styles.box,
          {
            backgroundColor: colors.surface,
            borderColor: error ? colors.dangerInk : colors.lineStrong,
          },
        ]}
      >
        <Text color={chosen ? 'ink' : 'inkMuted'} style={styles.value}>
          {chosen?.label ?? placeholder}
        </Text>
        <ChevronDown size={20} color={colors.inkMuted} />
      </Pressable>
      {error && (
        <Text size="sm" color="dangerInk">
          {error}
        </Text>
      )}
      {isOpen && (
        <Sheet title={label} onClose={close}>
          {hasSearch && options.length > MANY && (
            <TextField
              label={t('search')}
              value={search}
              onChangeText={setSearch}
              autoCorrect={false}
            />
          )}
          <FlatList
            data={found}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={<Text color="inkMuted">{t('nothingFound')}</Text>}
            keyExtractor={(option) => option.value}
            style={styles.list}
            renderItem={({ item }) => (
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ checked: item.value === value }}
                onPress={() => {
                  onChange(item.value);
                  close();
                }}
                style={[styles.option, { borderBottomColor: colors.line }]}
              >
                <Text
                  weight={item.value === value ? 'bold' : 'regular'}
                  color={item.value === value ? 'brandInk' : 'ink'}
                >
                  {item.label}
                </Text>
              </Pressable>
            )}
          />
        </Sheet>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  box: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  value: { flex: 1 },
  list: { flexGrow: 0 },
  option: { minHeight: 52, justifyContent: 'center', borderBottomWidth: 1 },
});
