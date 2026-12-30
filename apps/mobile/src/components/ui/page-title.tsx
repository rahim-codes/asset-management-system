import { View } from 'react-native';
import { Text } from './text';

export function PageTitle({ title, hint }: { title: string; hint?: string }) {
  return (
    <View>
      <Text size="title" weight="bold" accessibilityRole="header">
        {title}
      </Text>
      {hint && <Text color="inkMuted">{hint}</Text>}
    </View>
  );
}
