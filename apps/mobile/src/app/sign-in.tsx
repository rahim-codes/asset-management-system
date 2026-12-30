import { StyleSheet, View } from 'react-native';
import { Logo } from '@/components/brand/logo';
import { Screen } from '@/components/ui/screen';
import { LoginFlow } from '@/features/auth/login-flow';
import { LanguagePicker } from '@/features/preferences/preference-pickers';
import { usePreferences } from '@/features/preferences/preferences-provider';

export default function SignInScreen() {
  const { apply } = usePreferences();
  return (
    <Screen>
      <Logo />
      <LoginFlow />
      <View style={styles.language}>
        <LanguagePicker onChange={apply} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({ language: { marginTop: 'auto', paddingTop: 16 } });
