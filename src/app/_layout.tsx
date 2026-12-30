import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useColorScheme } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { AuthProvider, useAuth } from '@/data/auth';
import { TripStoreProvider } from '@/data/trip-store';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const colorScheme = useColorScheme();
  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AuthProvider>
        <TripStoreProvider>
          <AnimatedSplashOverlay />
          <Routes />
        </TripStoreProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

function Routes() {
  const auth = useAuth();
  if (auth.loading) return null;
  const signedIn = !!auth.session || auth.demo;
  return (
    <Stack>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="trip/[id]" options={{ title: 'Trip', headerBackTitle: 'Back' }} />
        <Stack.Screen name="recap/[id]" options={{ title: 'Share recap', headerBackTitle: 'Back' }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Screen name="join/[code]" options={{ title: 'Join trip', headerBackTitle: 'Back' }} />
      <Stack.Screen name="reset-password" options={{ title: 'Reset password' }} />
      {/* Public trip pages and forking work signed out; forking asks for sign-in on the page. */}
      <Stack.Screen name="t/[slug]" options={{ title: 'Trip', headerBackTitle: 'Back' }} />
      <Stack.Screen name="fork/[id]" options={{ title: 'Fork this trip', headerBackTitle: 'Back' }} />
    </Stack>
  );
}
