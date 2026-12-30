import type { ReactNode } from 'react';
import { useColors } from '@/features/preferences/preferences-provider';
import { Card } from './card';
import { Text } from './text';

interface SectionProps {
  title: string;
  /** Waits for an answer of this user. */
  isImportant?: boolean;
  children: ReactNode;
}

export function Section({ title, isImportant = false, children }: SectionProps) {
  const colors = useColors();
  return (
    <Card style={isImportant && { borderColor: colors.brand, borderWidth: 2 }}>
      <Text size="lg" weight="bold" accessibilityRole="header">
        {title}
      </Text>
      {children}
    </Card>
  );
}
