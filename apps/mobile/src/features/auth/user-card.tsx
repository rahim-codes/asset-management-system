import { View } from 'react-native';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { useUser } from './session';

export function UserCard() {
  const user = useUser();
  return (
    <Card>
      <View>
        <Text size="xl" weight="bold">
          {user.name}
        </Text>
        <Text color="inkMuted">{user.role.name}</Text>
        <Text color="inkMuted">{user.company.name}</Text>
      </View>
    </Card>
  );
}
