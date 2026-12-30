import { StyleSheet, View } from 'react-native';

import { Hero } from '@/components/hero';
import { Screen } from '@/components/screen';
import { SignInForm } from '@/components/sign-in-form';
import { ThemedText } from '@/components/themed-text';
import { LogoMark } from '@/components/ui';
import { Spacing } from '@/constants/theme';

export default function SignInScreen() {
  return (
    <Screen inTabs={false} safeTop>
      <View style={styles.brand}>
        <LogoMark size={44} />
        <ThemedText type="subtitle" style={styles.word}>
          TripFork
        </ThemedText>
      </View>
      <Hero
        title="Trips worth copying."
        body="Plan with friends, share a recap of where you went, and fork the trips other people loved."
      />
      <SignInForm />
    </Screen>
  );
}

const styles = StyleSheet.create({
  brand: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, marginTop: Spacing.five, marginBottom: Spacing.three },
  word: { fontSize: 30, lineHeight: 36 },
});
