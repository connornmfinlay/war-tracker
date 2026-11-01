import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useMemo } from 'react';
import type { ColorValue } from 'react-native';

import { LIVE_ALERT_MS } from '@/lib/poller';
import { useTracker } from '@/lib/store';
import { colors } from '@/ui/theme';
import { useNow } from '@/ui/useNow';

type IconName = keyof typeof Ionicons.glyphMap;
function icon(name: IconName) {
  return function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <Ionicons name={name} color={color as string} size={size} />;
  };
}

export default function TabsLayout() {
  const alerts = useTracker((s) => s.alerts);
  const now = useNow(5000);
  const liveCount = useMemo(
    () => alerts.filter((a) => !a.isDrill && now - a.time < LIVE_ALERT_MS).length,
    [alerts, now],
  );
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.text,
        headerShadowVisible: false,
        tabBarStyle: { backgroundColor: colors.bg, borderTopColor: colors.border },
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.muted,
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Live', tabBarIcon: icon('pulse') }} />
      <Tabs.Screen
        name="alerts"
        options={{
          title: 'Red Alerts',
          tabBarIcon: icon('warning-outline'),
          tabBarBadge: liveCount || undefined,
          tabBarBadgeStyle: { backgroundColor: colors.critical },
        }}
      />
      <Tabs.Screen name="map" options={{ title: 'Map', tabBarIcon: icon('map-outline') }} />
      <Tabs.Screen
        name="regional"
        options={{ title: 'Regional', headerTitle: 'Regional press (translated)', tabBarIcon: icon('language-outline') }}
      />
      <Tabs.Screen name="sources" options={{ title: 'Sources', tabBarIcon: icon('radio-outline') }} />
    </Tabs>
  );
}
