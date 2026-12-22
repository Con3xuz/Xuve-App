import React, { useMemo } from 'react';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Platform } from 'react-native';
import { FONT_SIZE } from '../../src/constants/theme';
import { useTheme } from '../../src/context/ThemeContext';
import { useAuthStore } from '../../src/stores/authStore';
import {
  ALL_MAIN_SCREENS,
  getTabsForRole,
  type RoleTabConfig,
} from '../../src/config/mvp-catalog';

export default function MainLayout() {
  const { colors, isDark } = useTheme();
  const activeRole = useAuthStore((s) => s.user?.role ?? 'cliente');

  const roleTabs = useMemo(() => getTabsForRole(activeRole), [activeRole]);
  const tabMap = useMemo(() => {
    const map = new Map<string, RoleTabConfig>();
    for (const tab of roleTabs) {
      map.set(tab.name, tab);
    }
    return map;
  }, [roleTabs]);

  const activeTintColor = useMemo(() => {
    switch (activeRole) {
      case 'conductor':
        return colors.roleDriver;
      case 'repartidor':
        return colors.roleDelivery;
      case 'comercio':
        return colors.roleCommerce;
      default:
        return colors.primary;
    }
  }, [activeRole, colors]);

  return (
    <Tabs
      key={activeRole}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: activeTintColor,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarStyle: {
          backgroundColor: isDark ? colors.surface : colors.background,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          paddingTop: 8,
          paddingBottom: Platform.OS === 'ios' ? 24 : 8,
          height: Platform.OS === 'ios' ? 85 : 65,
        },
        tabBarLabelStyle: {
          fontSize: FONT_SIZE.xs,
          fontWeight: '600',
          letterSpacing: 0.5,
        },
      }}
    >
      {ALL_MAIN_SCREENS.map((screenName) => {
        const tab = tabMap.get(screenName);
        if (tab) {
          return (
            <Tabs.Screen
              key={screenName}
              name={screenName}
              options={{
                title: tab.title,
                tabBarIcon: ({ color, size }) => (
                  <Ionicons name={tab.icon as any} size={size} color={color} />
                ),
              }}
            />
          );
        }
        return (
          <Tabs.Screen
            key={screenName}
            name={screenName}
            options={{ href: null }}
          />
        );
      })}
    </Tabs>
  );
}
