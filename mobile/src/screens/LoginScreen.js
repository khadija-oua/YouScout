import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { login, register } from '../api/auth';
import { useAuth } from '../context/AuthContext';
import { colors, spacing } from '../theme';

export default function LoginScreen() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  async function handle(kind) {
    if (!email || !password) {
      Alert.alert('Missing fields', 'Enter an email and a password.');
      return;
    }
    setBusy(true);
    try {
      const data =
        kind === 'register' ? await register(email, password, name) : await login(email, password);
      signIn(data.access_token, data.user_id);
    } catch (e) {
      Alert.alert('Error', String(e.message || e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>YouScout</Text>
      <Text style={styles.subtitle}>Show your football skills</Text>

      <TextInput
        style={styles.input}
        placeholder="Email"
        placeholderTextColor={colors.textMuted}
        autoCapitalize="none"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
      />
      <TextInput
        style={styles.input}
        placeholder="Password"
        placeholderTextColor={colors.textMuted}
        secureTextEntry
        value={password}
        onChangeText={setPassword}
      />
      <TextInput
        style={styles.input}
        placeholder="Display name (for sign up)"
        placeholderTextColor={colors.textMuted}
        value={name}
        onChangeText={setName}
      />

      {busy ? (
        <ActivityIndicator size="large" color={colors.accent} />
      ) : (
        <>
          <TouchableOpacity style={styles.button} onPress={() => handle('login')}>
            <Text style={styles.buttonText}>Log in</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.button, styles.ghost]}
            onPress={() => handle('register')}
          >
            <Text style={[styles.buttonText, styles.ghostText]}>Create account</Text>
          </TouchableOpacity>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: spacing.xl, justifyContent: 'center', backgroundColor: colors.bg },
  title: { fontSize: 40, fontWeight: '800', textAlign: 'center', color: colors.text },
  subtitle: { fontSize: 15, color: colors.textMuted, textAlign: 'center', marginBottom: 28 },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
    fontSize: 16,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  button: {
    backgroundColor: colors.accent,
    borderRadius: 10,
    padding: 15,
    alignItems: 'center',
    marginTop: 4,
  },
  buttonText: { color: colors.text, fontSize: 16, fontWeight: '700' },
  ghost: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.accent, marginTop: 10 },
  ghostText: { color: colors.accent },
});
