import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslations } from 'use-intl';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { CopyButton } from '@/components/ui/copy-button';
import { PageTitle } from '@/components/ui/page-title';
import { Text } from '@/components/ui/text';

export function RecoveryCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const t = useTranslations('twoFactor');
  const [isSaved, setIsSaved] = useState(false);
  return (
    <>
      <PageTitle title={t('codesTitle')} hint={t('codesHint')} />
      <Card>
        <View style={styles.codes}>
          {codes.map((code) => (
            <Text key={code} weight="semibold" selectable style={styles.code}>
              {code}
            </Text>
          ))}
        </View>
        <CopyButton value={codes.join('\n')} />
      </Card>
      <Checkbox label={t('saved')} isChecked={isSaved} onChange={setIsSaved} />
      <Button label={t('continue')} disabled={!isSaved} onPress={onDone} />
    </>
  );
}

const styles = StyleSheet.create({
  codes: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 8 },
  code: { width: '50%' },
});
