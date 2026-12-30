import { StyleSheet } from 'react-native';
import { TextField, type TextFieldProps } from './text-field';

export function TextArea(props: TextFieldProps) {
  return <TextField multiline textAlignVertical="top" style={styles.area} {...props} />;
}

const styles = StyleSheet.create({ area: { minHeight: 110 } });
