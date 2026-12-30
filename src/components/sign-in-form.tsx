/** Email + password sign-in and sign-up, plus a way to look around without an account. */
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card } from '@/components/ui';
import { FontFamily, Radius, Spacing } from '@/constants/theme';
import { MIN_PASSWORD, useAuth } from '@/data/auth';
import { useTheme } from '@/hooks/use-theme';

export function SignInForm({ allowDemo = true }: { allowDemo?: boolean }) {
  const auth = useAuth();
  const theme = useTheme();
  const [mode, setMode] = useState<'signIn' | 'signUp'>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [handle, setHandle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const signUp = mode === 'signUp';

  const submit = async () => {
    setError(null);
    setNotice(null);
    if (!email.includes('@')) return setError('Enter your email address.');
    if (password.length < (signUp ? MIN_PASSWORD : 1))
      return setError(signUp ? `Use a password of at least ${MIN_PASSWORD} characters.` : 'Enter your password.');
    if (signUp && !name.trim()) return setError('Enter your name so friends know it’s you.');
    if (signUp && !/^[a-z0-9_]{2,30}$/.test(handle.trim().toLowerCase()))
      return setError('Pick a username of 2 to 30 letters, numbers or underscores.');
    setBusy(true);
    if (signUp) {
      const r = await auth.signUp(email, password, name, handle);
      if (r.error) setError(r.error);
      else if (r.needsConfirmation) setNotice('Check your email and tap the link to finish signing up, then sign in here.');
    } else {
      const msg = await auth.signIn(email, password);
      if (msg) setError(msg);
    }
    setBusy(false);
  };

  const field = (props: TextInputProps) => (
    <TextInput
      placeholderTextColor={theme.textSecondary}
      autoCapitalize="none"
      autoCorrect={false}
      style={[styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.background }]}
      {...props}
    />
  );

  return (
    <View style={styles.wrap}>
      <Card>
        {signUp
          ? field({ placeholder: 'Your name', value: name, onChangeText: setName, autoCapitalize: 'words', autoComplete: 'name', textContentType: 'name' })
          : null}
        {signUp
          ? field({ placeholder: 'Username (e.g. justin_travels)', value: handle, onChangeText: setHandle, autoComplete: 'username', textContentType: 'username' })
          : null}
        {field({ placeholder: 'Email', value: email, onChangeText: setEmail, keyboardType: 'email-address', autoComplete: 'email', textContentType: 'emailAddress', inputMode: 'email' })}
        {field({
          placeholder: signUp ? `Password (${MIN_PASSWORD}+ characters)` : 'Password',
          value: password,
          onChangeText: setPassword,
          secureTextEntry: true,
          autoComplete: signUp ? 'new-password' : 'current-password',
          textContentType: signUp ? 'newPassword' : 'password',
          onSubmitEditing: submit,
        })}
        {error ? <ThemedText type="small" style={{ color: theme.warning }}>{error}</ThemedText> : null}
        {notice ? <ThemedText type="small" style={{ color: theme.success }}>{notice}</ThemedText> : null}
        {busy ? (
          <ActivityIndicator color={theme.tint} style={styles.spinner} />
        ) : (
          <Button label={signUp ? 'Create account' : 'Sign in'} onPress={submit} />
        )}
      </Card>

      {!signUp ? (
        <Pressable
          accessibilityRole="button"
          onPress={async () => {
            setError(null);
            setNotice(null);
            if (!email.includes('@')) return setError('Enter your email above, then tap “Forgot password?” again.');
            const msg = await auth.sendPasswordReset(email);
            if (msg) setError(msg);
            else setNotice('If that email has an account, a reset link is on its way.');
          }}>
          <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
            Forgot password?
          </ThemedText>
        </Pressable>
      ) : null}

      <Pressable
        accessibilityRole="button"
        onPress={() => {
          setMode(signUp ? 'signIn' : 'signUp');
          setError(null);
          setNotice(null);
        }}>
        <ThemedText type="small" style={[styles.center, { color: theme.tint }]}>
          {signUp ? 'Already have an account? Sign in' : 'New to TripFork? Create an account'}
        </ThemedText>
      </Pressable>

      {allowDemo ? (
        <Pressable accessibilityRole="button" onPress={() => auth.setDemo(true)}>
          <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
            Just looking? Explore with sample trips
          </ThemedText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.three, marginTop: Spacing.four },
  input: { borderWidth: 1, borderRadius: Radius.md, fontFamily: FontFamily[500], paddingHorizontal: Spacing.three, paddingVertical: 12, fontSize: 16 },
  spinner: { paddingVertical: Spacing.two },
  center: { textAlign: 'center' },
});
