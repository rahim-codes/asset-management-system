import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, RefreshControl, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/features/preferences/preferences-provider';

interface ScreenProps {
  children: ReactNode;
  /** The bar with the back button is above it. */
  hasHeader?: boolean;
  /** Pulling the page down loads it again. */
  onRefresh?: () => Promise<unknown>;
}

/** A page that scrolls, keeps clear of the phone's bars, and moves up for the keyboard. */
export function Screen({ children, hasHeader = false, onRefresh }: ScreenProps) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView
      behavior="padding"
      keyboardVerticalOffset={hasHeader ? insets.top + 56 : 0}
      style={[styles.fill, { backgroundColor: useColors().canvas }]}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        refreshControl={onRefresh && <PullToRefresh onRefresh={onRefresh} />}
        contentContainerStyle={[
          styles.content,
          { paddingTop: hasHeader ? 16 : insets.top + 24, paddingBottom: insets.bottom + 24 },
        ]}
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** The other props come from the list around it, which needs them passed on. */
export function PullToRefresh({ onRefresh, ...props }: { onRefresh: () => Promise<unknown> }) {
  const colors = useColors();
  const [isLoading, setIsLoading] = useState(false);
  return (
    <RefreshControl
      {...props}
      refreshing={isLoading}
      onRefresh={() => {
        setIsLoading(true);
        void onRefresh().finally(() => setIsLoading(false));
      }}
      colors={[colors.brandInk]}
      progressBackgroundColor={colors.surface}
      tintColor={colors.brandInk}
    />
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    paddingHorizontal: 20,
    gap: 20,
  },
});
