import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { useLivePolling } from '@/lib/useLivePolling';
import { colors } from '@/ui/theme';

export default function RootLayout() {
  useLivePolling();
  return (
    <>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />
    </>
  );
}
