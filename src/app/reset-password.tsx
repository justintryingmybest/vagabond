/** Landing page for password reset emails: tripfork.app/reset-password. */
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, TextInput } from 'react-native';

import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Button, Card } from '@/components/ui';
import { FontFamily, Radius, Spacing } from '@/constants/theme';
import { MIN_PASSWORD, useAuth } from '@/data/auth';
import { useTheme } from '@/hooks/use-theme';

export default function ResetPasswordScreen() {
  const auth = useAuth();
  const theme = useTheme();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  if (!auth.session) {
    return (
      <Screen inTabs={false} title="Reset your password">
        <ThemedText themeColor="textSecondary">
          This reset link is invalid or has expired. On the sign-in screen, enter your email and tap “Forgot
          password?” to get a new one.
        </ThemedText>
        <Button label="Go to sign in" onPress={() => router.replace('/')} />
      </Screen>
    );
  }

  return (
    <Screen inTabs={false} title="Choose a new password">
      <Card style={styles.card}>
        {done ? (
          <>
            <ThemedText>Your password is updated.</ThemedText>
            <Button label="Go to my trips" onPress={() => router.replace('/')} />
          </>
        ) : (
          <>
            <TextInput
              placeholder={`New password (${MIN_PASSWORD}+ characters)`}
              placeholderTextColor={theme.textSecondary}
              secureTextEntry
              autoComplete="new-password"
              textContentType="newPassword"
              value={password}
              onChangeText={setPassword}
              style={[styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.background }]}
            />
            {error ? <ThemedText type="small" style={{ color: theme.warning }}>{error}</ThemedText> : null}
            <Button
              label="Save new password"
              onPress={async () => {
                const msg = await auth.updatePassword(password);
                if (msg) setError(msg);
                else setDone(true);
              }}
            />
          </>
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: Spacing.four },
  input: { borderWidth: 1, borderRadius: Radius.md, fontFamily: FontFamily[500], paddingHorizontal: Spacing.three, paddingVertical: 12, fontSize: 16 },
});
