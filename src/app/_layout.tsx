import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, type Theme } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useColorScheme } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { HomeLink } from '@/components/home-link';
import { Colors, FontFamily } from '@/constants/theme';
import { AuthProvider, useAuth } from '@/data/auth';
import { SocialProvider } from '@/data/social';
import { TripStoreProvider } from '@/data/trip-store';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });
  // Hold the splash screen until the brand font is ready (or failed to load).
  if (!fontsLoaded && !fontError) return null;
  return (
    <ThemeProvider value={colorScheme === 'dark' ? navDark : navLight}>
      <AuthProvider>
        <TripStoreProvider>
          <SocialProvider>
            <AnimatedSplashOverlay />
            <Routes />
          </SocialProvider>
        </TripStoreProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

function navTheme(base: Theme, c: (typeof Colors)['light' | 'dark']): Theme {
  return {
    ...base,
    colors: {
      ...base.colors,
      primary: c.tint,
      background: c.background,
      card: c.background,
      text: c.text,
      border: c.border,
    },
    fonts: {
      regular: { fontFamily: FontFamily[500], fontWeight: 'normal' },
      medium: { fontFamily: FontFamily[600], fontWeight: 'normal' },
      bold: { fontFamily: FontFamily[700], fontWeight: 'normal' },
      heavy: { fontFamily: FontFamily[800], fontWeight: 'normal' },
    },
  };
}

const navLight = navTheme(DefaultTheme, Colors.light);
const navDark = navTheme(DarkTheme, Colors.dark);

function Routes() {
  const auth = useAuth();
  if (auth.loading) return null;
  // Visitors who aren't signed in try the app with sample trips; sign-in is a page they open when they're ready.
  const signedIn = !!auth.session;
  return (
    <Stack
      screenOptions={({ navigation }) => ({
        headerShadowVisible: false,
        headerTitleStyle: { fontFamily: FontFamily[700] },
        // Opened straight from a link, with nothing to go back to: show the logo, which leads into the app.
        ...(navigation.canGoBack() ? {} : { headerLeft: () => <HomeLink /> }),
      })}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="trip/[id]" options={{ title: 'Trip', headerBackTitle: 'Back' }} />
      <Stack.Screen name="place/[id]" options={{ title: 'Place', headerBackTitle: 'Back' }} />
      <Stack.Screen name="recap/[id]" options={{ title: 'Share recap', headerBackTitle: 'Back' }} />
      <Stack.Protected guard={!signedIn && auth.cloudAvailable}>
        <Stack.Screen name="sign-in" options={{ title: '', headerBackTitle: 'Back' }} />
      </Stack.Protected>
      <Stack.Screen name="join/[code]" options={{ title: 'Join trip', headerBackTitle: 'Back' }} />
      <Stack.Screen name="group/new" options={{ title: 'New trip', headerBackTitle: 'Back' }} />
      <Stack.Screen name="group/[id]" options={{ title: 'Plan together', headerBackTitle: 'Back' }} />
      <Stack.Screen name="reset-password" options={{ title: 'Reset password' }} />
      {/* Public trip pages and forking work signed out. */}
      <Stack.Screen name="t/[slug]" options={{ title: 'Trip', headerBackTitle: 'Back' }} />
      <Stack.Screen name="fork/[id]" options={{ title: 'Fork this trip', headerBackTitle: 'Back' }} />
      <Stack.Screen name="take/[id]" options={{ title: 'Take part of a trip', headerBackTitle: 'Back' }} />
      <Stack.Screen name="u/[handle]" options={{ title: 'Traveler', headerBackTitle: 'Back' }} />
      <Stack.Screen name="import" options={{ title: 'Add a past trip', headerBackTitle: 'Back' }} />
    </Stack>
  );
}
