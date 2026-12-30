import type { ReportFormValues, ReportPartOption } from '@ams/shared';
import { StyleSheet, View } from 'react-native';
import { useTranslations } from 'use-intl';
import { Button } from '@/components/ui/button';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { useColors } from '@/features/preferences/preferences-provider';
import { useLocalName } from '@/features/setup/use-master';

type PartValues = ReportFormValues['parts'][number];

interface PartFieldsProps {
  /** Counted from 1. */
  number: number;
  part: PartValues;
  options: ReportPartOption[];
  errors: { [field in keyof PartValues]?: string };
  onChange: (part: PartValues) => void;
  onRemove: () => void;
}

/** One used part: from the store, or typed when it is not in the list. */
export function PartFields({ number, part, options, errors, onChange, onRemove }: PartFieldsProps) {
  const t = useTranslations('tickets');
  const colors = useColors();
  const localName = useLocalName();
  const choose = (partId: string) => {
    const price = options.find(({ id }) => id === partId)?.lastPrice;
    onChange({ ...part, partId, ...(price && { unitPrice: price }) });
  };
  return (
    <View style={[styles.part, { borderColor: colors.line }]}>
      <SelectField
        hasSearch
        label={t('part')}
        placeholder={t('partNotInList')}
        options={[
          { value: '', label: t('partNotInList') },
          ...options.map((option) => ({
            value: option.id,
            label: option.unit
              ? t('partInStore', {
                  part: localName(option),
                  quantity: option.quantity ?? '0',
                  unit: option.unit,
                })
              : localName(option),
          })),
        ]}
        value={part.partId}
        onChange={choose}
      />
      {!part.partId && (
        <TextField
          label={t('partName')}
          error={errors.description}
          maxLength={150}
          value={part.description}
          onChangeText={(description) => onChange({ ...part, description })}
        />
      )}
      <View style={styles.row}>
        <View style={styles.half}>
          <TextField
            selectTextOnFocus
            inputMode="decimal"
            label={t('quantity')}
            error={errors.quantity}
            value={part.quantity}
            onChangeText={(quantity) => onChange({ ...part, quantity })}
          />
        </View>
        <View style={styles.half}>
          <TextField
            selectTextOnFocus
            inputMode="decimal"
            label={t('unitPrice')}
            error={errors.unitPrice}
            value={part.unitPrice}
            onChangeText={(unitPrice) => onChange({ ...part, unitPrice })}
          />
        </View>
      </View>
      <Button variant="link" label={t('removePart', { number })} onPress={onRemove} />
    </View>
  );
}

const styles = StyleSheet.create({
  part: { borderWidth: 1, borderRadius: 8, padding: 12, gap: 12 },
  row: { flexDirection: 'row', gap: 12 },
  half: { flex: 1 },
});
