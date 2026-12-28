import React, { useEffect } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { QueryClientProvider } from '@tanstack/react-query';
import { useAuthStore } from '../src/stores/authStore';
import { queryClient } from '../src/lib/queryClient';
import { ThemeProvider, useTheme } from '../src/context/ThemeContext';

function useProtectedRoute() {
  const { isAuthenticated, isLoading, pendingOnboarding } = useAuthStore();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;

    const rootSegment = segments[0];
    const secondSegment = segments[1];
    const inAuthGroup = rootSegment === '(auth)';
    const onRegisterScreen = inAuthGroup && secondSegment === 'register';
    const inProtectedGroup =
      rootSegment === '(main)' || rootSegment === 'chat' || rootSegment === 'service';

    if (!isAuthenticated && inProtectedGroup) {
      router.replace('/(auth)/login');
    } else if (isAuthenticated && pendingOnboarding) {
      if (!onRegisterScreen) {
        router.replace({
          pathname: '/(auth)/register',
          params: { mode: 'google' },
        });
      }
    } else if (isAuthenticated && inAuthGroup) {
      router.replace('/(main)/home');
    }
  }, [isAuthenticated, isLoading, pendingOnboarding, segments, router]);
}

function RootLayoutNav() {
  const { checkAuth } = useAuthStore();
  const { colors, isDark } = useTheme();

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  useProtectedRoute();

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
          animation: 'fade',
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="(main)" options={{ headerShown: false }} />
        <Stack.Screen name="chat/[serviceId]" options={{ headerShown: false }} />
        <Stack.Screen name="service/[id]" options={{ headerShown: false }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <RootLayoutNav />
      </ThemeProvider>
    </QueryClientProvider>
  );
}
