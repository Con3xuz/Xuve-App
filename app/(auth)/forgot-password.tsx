import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../src/stores/authStore';
import { Button, Input } from '../../src/components/ui';
import { SPACING, FONT_SIZE, BORDER_RADIUS, type XuveColors } from '../../src/constants/theme';
import { useTheme } from '../../src/context/ThemeContext';

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const { forgotPassword } = useAuthStore();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | undefined>();

  const handleSubmit = async () => {
    if (!email.trim()) {
      setError('El correo es requerido');
      return;
    }
    if (!/\S+@\S+\.\S+/.test(email.trim())) {
      setError('Correo inválido');
      return;
    }
    setError(undefined);
    setLoading(true);
    try {
      await forgotPassword(email.trim().toLowerCase());
      setSent(true);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'No se pudo enviar el correo';
      setError(msg);
      if (Platform.OS !== 'web') {
        Alert.alert('Error', msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardView}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={24} color={colors.text} />
          </TouchableOpacity>

          <View style={styles.header}>
            <View style={styles.iconCircle}>
              <Ionicons
                name={sent ? 'mail-open-outline' : 'lock-closed-outline'}
                size={36}
                color={colors.primary}
              />
            </View>
            <Text style={styles.title}>
              {sent ? 'REVISA TU CORREO' : 'RECUPERAR CONTRASEÑA'}
            </Text>
            <Text style={styles.subtitle}>
              {sent
                ? `Si existe una cuenta asociada a ${email.trim().toLowerCase()}, te enviamos un enlace para restablecer tu contraseña. Revisa también la carpeta de spam.`
                : 'Ingresa tu correo y te enviaremos un enlace para restablecer tu contraseña.'}
            </Text>
          </View>

          {!sent ? (
            <View style={styles.formContainer}>
              <Input
                label="Email"
                placeholder="tu@email.com"
                value={email}
                onChangeText={(t) => {
                  setEmail(t);
                  if (error) setError(undefined);
                }}
                keyboardType="email-address"
                autoCapitalize="none"
                icon="mail-outline"
                error={error}
              />
              <Button
                title="ENVIAR ENLACE"
                onPress={handleSubmit}
                loading={loading}
                style={styles.submitButton}
              />
              <TouchableOpacity
                style={styles.tokenLinkButton}
                onPress={() => router.push('/(auth)/reset-password')}
              >
                <Text style={styles.tokenLinkText}>¿Ya tienes un código o token?</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.formContainer}>
              <Button
                title="TENGO EL TOKEN DE RECUPERACIÓN"
                onPress={() => router.push('/(auth)/reset-password')}
                style={{ marginBottom: SPACING.sm }}
              />
              <Button
                title="VOLVER A INICIAR SESIÓN"
                variant="outline"
                onPress={() => router.replace('/(auth)/login')}
              />
              <TouchableOpacity
                style={styles.resendButton}
                onPress={() => setSent(false)}
              >
                <Text style={styles.resendText}>Reenviar a otro correo</Text>
              </TouchableOpacity>
            </View>
          )}

          {!sent && (
            <View style={styles.footer}>
              <Text style={styles.footerText}>¿Recordaste tu contraseña?</Text>
              <TouchableOpacity onPress={() => router.replace('/(auth)/login')}>
                <Text style={styles.linkText}>Inicia sesión</Text>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function makeStyles(colors: XuveColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    keyboardView: { flex: 1 },
    scrollContent: { flexGrow: 1, padding: SPACING.lg, justifyContent: 'center' },
    backButton: { position: 'absolute', top: SPACING.lg, left: SPACING.lg, padding: SPACING.xs, zIndex: 10 },
    header: { alignItems: 'center', marginBottom: SPACING.xl },
    iconCircle: {
      width: 88,
      height: 88,
      borderRadius: 44,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.primary + '15',
      borderWidth: 2,
      borderColor: colors.primary + '40',
      marginBottom: SPACING.lg,
    },
    title: { fontSize: FONT_SIZE.xxl, fontWeight: 'bold', color: colors.text, letterSpacing: 2, textAlign: 'center' },
    subtitle: { fontSize: FONT_SIZE.md, color: colors.textSecondary, marginTop: SPACING.sm, textAlign: 'center', lineHeight: 22, paddingHorizontal: SPACING.sm },
    formContainer: { backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xxl, padding: SPACING.lg, borderWidth: 1, borderColor: colors.primary + '20', marginBottom: SPACING.xl },
    submitButton: { marginTop: SPACING.sm },
    tokenLinkButton: { marginTop: SPACING.md, alignItems: 'center' },
    tokenLinkText: { fontSize: FONT_SIZE.sm, color: colors.secondary, fontWeight: '600' },
    resendButton: { marginTop: SPACING.md, alignItems: 'center' },
    resendText: { fontSize: FONT_SIZE.md, color: colors.primary, fontWeight: '600' },
    footer: { flexDirection: 'row', justifyContent: 'center', gap: SPACING.xs },
    footerText: { fontSize: FONT_SIZE.md, color: colors.textSecondary },
    linkText: { fontSize: FONT_SIZE.md, color: colors.primary, fontWeight: '600' },
  });
}
