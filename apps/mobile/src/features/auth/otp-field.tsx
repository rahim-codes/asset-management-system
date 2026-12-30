import { StyleSheet } from 'react-native';
import { TextField } from '@/components/ui/text-field';

interface OtpFieldProps {
  label: string;
  value: string;
  onChange: (code: string) => void;
}

export function OtpField({ label, value, onChange }: OtpFieldProps) {
  return (
    <TextField
      label={label}
      value={value}
      onChangeText={(text) => onChange(text.replace(/\D/g, '').slice(0, 6))}
      keyboardType="number-pad"
      autoComplete="one-time-code"
      style={styles.code}
    />
  );
}

const styles = StyleSheet.create({ code: { fontSize: 22, letterSpacing: 6 } });
