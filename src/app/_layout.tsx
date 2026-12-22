import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useMemo } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { useAppTheme } from '../constants/theme';
import { BootstrapProvider } from '../hooks/BootstrapContext';
import { useNetworkSync } from '../hooks/useNetworkSync';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

const AppShell: React.FC = () => {
  const theme = useAppTheme();
  const { retryBootstrap } = useNetworkSync();

  const navTheme = useMemo(
    () =>
      theme.isDark
        ? {
            ...DarkTheme,
            colors: {
              ...DarkTheme.colors,
              background: theme.colors.background,
              card: theme.colors.surface,
              text: theme.colors.textPrimary,
              border: theme.colors.border,
              primary: theme.colors.primary,
            },
          }
        : {
            ...DefaultTheme,
            colors: {
              ...DefaultTheme.colors,
              background: theme.colors.background,
              card: theme.colors.surface,
              text: theme.colors.textPrimary,
              border: theme.colors.border,
              primary: theme.colors.primary,
            },
          },
    [theme]
  );

  const bootstrapValue = useMemo(() => ({ retryBootstrap }), [retryBootstrap]);

  return (
    <BootstrapProvider value={bootstrapValue}>
      <ThemeProvider value={navTheme}>
        <StatusBar style={theme.isDark ? 'light' : 'dark'} />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: theme.colors.surface },
            headerTintColor: theme.colors.textPrimary,
            headerTitleStyle: { fontWeight: '700' },
            contentStyle: { backgroundColor: theme.colors.background },
          }}
        >
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="breed/[id]" options={{ title: 'Breed Details' }} />
        </Stack>
      </ThemeProvider>
    </BootstrapProvider>
  );
};

export default function RootLayout() {
  return (
    <ErrorBoundary featureName="Dog Breed Explorer">
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <AppShell />
        </QueryClientProvider>
      </SafeAreaProvider>
    </ErrorBoundary>
  );
}
