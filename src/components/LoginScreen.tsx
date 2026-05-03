import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Modal,
  ActivityIndicator,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { GoogleSignin, statusCodes } from '@react-native-google-signin/google-signin';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Radii, Spacing } from '../constants/designTokens';

interface Props {
  visible: boolean;
  onClose: () => void;
  onSuccess: () => void;
  login: (email: string, password: string) => Promise<boolean>;
  signupAndLogin: (email: string, password: string, username?: string) => Promise<boolean>;
  loginWithGoogle: (idToken: string) => Promise<boolean>;
  submitting: boolean;
  error: string | null;
  setError: (e: string | null) => void;
}

type FormState = 'login' | 'signup';

export default function LoginScreen({
  visible,
  onClose,
  onSuccess,
  login,
  signupAndLogin,
  loginWithGoogle,
  submitting,
  error,
  setError,
}: Props) {
  const insets = useSafeAreaInsets();
  const [formState, setFormState] = useState<FormState>('login');
  const [googleSubmitting, setGoogleSubmitting] = useState(false);

  // Login fields
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Signup fields
  const [signupEmail, setSignupEmail] = useState('');
  const [signupEmailConfirm, setSignupEmailConfirm] = useState('');
  const [signupName, setSignupName] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [signupPasswordConfirm, setSignupPasswordConfirm] = useState('');

  function switchTo(next: FormState) {
    setFormState(next);
    setError(null);
    setGoogleSubmitting(false);
    setLoginEmail('');
    setLoginPassword('');
    setSignupEmail('');
    setSignupEmailConfirm('');
    setSignupName('');
    setSignupPassword('');
    setSignupPasswordConfirm('');
  }

  async function handleLogin() {
    const ok = await login(loginEmail.trim(), loginPassword);
    if (ok) onSuccess();
  }

  async function handleGoogleLogin() {
    try {
      setGoogleSubmitting(true);
      if (Platform.OS === 'android') await GoogleSignin.hasPlayServices();
      const result = await GoogleSignin.signIn();
      if (result.type === 'cancelled') return;
      const idToken = result.data?.idToken;
      if (!idToken) {
        setError('No ID token returned from Google');
        return;
      }
      const ok = await loginWithGoogle(idToken);
      if (ok) onSuccess();
    } catch (e: any) {
      if (e?.code === statusCodes.SIGN_IN_CANCELLED) return;
      setError('Google sign-in failed. Please try again.');
    } finally {
      setGoogleSubmitting(false);
    }
  }

  async function handleSignup() {
    // Client-side validation
    if (signupEmail.trim() !== signupEmailConfirm.trim()) {
      setError('Email addresses do not match');
      return;
    }
    if (signupPassword !== signupPasswordConfirm) {
      setError('Passwords do not match');
      return;
    }
    if (signupPassword.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }
    const ok = await signupAndLogin(
      signupEmail.trim(),
      signupPassword,
      signupName.trim() || undefined,
    );
    if (ok) onSuccess();
  }

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[styles.root, { paddingTop: insets.top + 16 }]}>
          <TouchableOpacity style={styles.closeBtn} onPress={onClose} hitSlop={12}>
            <Text style={styles.closeBtnText}>✕</Text>
          </TouchableOpacity>

          <ScrollView
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.title}>
              {formState === 'login' ? 'Sign in to Majestic' : 'Create your account'}
            </Text>

            {formState === 'login' ? (
              <>
                <TextInput
                  style={styles.input}
                  placeholder="Email"
                  placeholderTextColor={Colors.TEXT_TERTIARY}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  value={loginEmail}
                  onChangeText={setLoginEmail}
                  editable={!submitting && !googleSubmitting}
                />
                <TextInput
                  style={styles.input}
                  placeholder="Password"
                  placeholderTextColor={Colors.TEXT_TERTIARY}
                  secureTextEntry
                  value={loginPassword}
                  onChangeText={setLoginPassword}
                  editable={!submitting && !googleSubmitting}
                />
              </>
            ) : (
              <>
                <TextInput
                  style={styles.input}
                  placeholder="Email"
                  placeholderTextColor={Colors.TEXT_TERTIARY}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  value={signupEmail}
                  onChangeText={setSignupEmail}
                  editable={!submitting && !googleSubmitting}
                />
                <TextInput
                  style={styles.input}
                  placeholder="Confirm email"
                  placeholderTextColor={Colors.TEXT_TERTIARY}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  value={signupEmailConfirm}
                  onChangeText={setSignupEmailConfirm}
                  editable={!submitting && !googleSubmitting}
                />
                <TextInput
                  style={styles.input}
                  placeholder="Name (optional)"
                  placeholderTextColor={Colors.TEXT_TERTIARY}
                  autoCapitalize="words"
                  value={signupName}
                  onChangeText={setSignupName}
                  editable={!submitting && !googleSubmitting}
                />
                <TextInput
                  style={styles.input}
                  placeholder="Password (min 8 characters)"
                  placeholderTextColor={Colors.TEXT_TERTIARY}
                  secureTextEntry
                  value={signupPassword}
                  onChangeText={setSignupPassword}
                  editable={!submitting && !googleSubmitting}
                />
                <TextInput
                  style={styles.input}
                  placeholder="Confirm password"
                  placeholderTextColor={Colors.TEXT_TERTIARY}
                  secureTextEntry
                  value={signupPasswordConfirm}
                  onChangeText={setSignupPasswordConfirm}
                  editable={!submitting && !googleSubmitting}
                />
              </>
            )}

            {error ? <Text style={styles.errorText}>{error}</Text> : null}

            <TouchableOpacity
              style={[styles.primaryBtn, submitting && styles.primaryBtnDisabled]}
              onPress={formState === 'login' ? handleLogin : handleSignup}
              disabled={submitting}
              activeOpacity={0.8}
            >
              {submitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.primaryBtnText}>
                  {formState === 'login' ? 'Sign in' : 'Create account'}
                </Text>
              )}
            </TouchableOpacity>

            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>or</Text>
              <View style={styles.dividerLine} />
            </View>

            <TouchableOpacity
              style={[styles.googleBtn, (submitting || googleSubmitting) && styles.googleBtnDisabled]}
              onPress={handleGoogleLogin}
              disabled={submitting || googleSubmitting}
              activeOpacity={0.8}
            >
              {googleSubmitting ? (
                <ActivityIndicator color={Colors.TEXT_PRIMARY} />
              ) : (
                <Text style={styles.googleBtnText}>Continue with Google</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.switchLink}
              onPress={() => switchTo(formState === 'login' ? 'signup' : 'login')}
              disabled={submitting}
            >
              <Text style={styles.switchLinkText}>
                {formState === 'login'
                  ? "Don't have an account? Create one"
                  : 'Already have an account? Sign in'}
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  root: {
    flex: 1,
    backgroundColor: Colors.BG_PRIMARY,
    paddingHorizontal: Spacing.H_MARGIN,
  },
  closeBtn: {
    position: 'absolute',
    top: 20,
    right: 20,
    zIndex: 10,
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: { color: Colors.TEXT_SECONDARY, fontSize: 18 },
  scroll: { paddingTop: 24, paddingBottom: 40 },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: Colors.TEXT_WHITE,
    marginBottom: 28,
  },
  input: {
    backgroundColor: Colors.BG_CARD,
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    borderRadius: Radii.CARD,
    paddingHorizontal: 16,
    paddingVertical: 14,
    color: Colors.TEXT_PRIMARY,
    fontSize: 15,
    marginBottom: 12,
  },
  errorText: {
    color: Colors.RED,
    fontSize: 13,
    marginBottom: 12,
    marginTop: -4,
  },
  primaryBtn: {
    backgroundColor: Colors.BLUE,
    borderRadius: Radii.CARD,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryBtnDisabled: { opacity: 0.6 },
  primaryBtnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 20,
    gap: 10,
  },
  dividerLine: { flex: 1, height: 0.5, backgroundColor: Colors.BORDER_DEFAULT },
  dividerText: { color: Colors.TEXT_TERTIARY, fontSize: 13 },
  googleBtn: {
    backgroundColor: Colors.BG_CARD,
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    borderRadius: Radii.CARD,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: 24,
  },
  googleBtnDisabled: { opacity: 0.5 },
  googleBtnText: { color: Colors.TEXT_PRIMARY, fontSize: 15, fontWeight: '500' },
  switchLink: { alignItems: 'center', paddingVertical: 8 },
  switchLinkText: { color: Colors.BLUE, fontSize: 14 },
});
