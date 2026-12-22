import React, { useEffect, useMemo, useState } from 'react';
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
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../src/stores/authStore';
import { Button, Input } from '../../src/components/ui';
import { SPACING, FONT_SIZE, BORDER_RADIUS, type XuveColors } from '../../src/constants/theme';
import { useTheme } from '../../src/context/ThemeContext';

export default function VerifyEmailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string }>();
  const { verifyEmail, resendVerification } = useAuthStore();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const initialEmail = typeof params.email === 'string' ? params.email : '';
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [verified, setVerified] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const handleVerify = async () => {
    setFormError(null);
    setInfoMsg(null);
    const cleanEmail = email.trim().toLowerCase();
    const cleanCode = code.replace(/\D/g, '').slice(0, 6);

    if (!cleanEmail || !/\S+@\S+\.\S+/.test(cleanEmail)) {
      setFormError('Ingresa un correo electrónico válido.');
      return;
    }
    if (cleanCode.length !== 6) {
      setFormError('Ingresa el código de 6 dígitos enviado a tu correo.');
      return;
    }

    setLoading(true);
    try {
      await verifyEmail(cleanEmail, cleanCode);
      setVerified(true);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Código inválido o expirado';
      setFormError(msg);
      if (Platform.OS !== 'web') {
        Alert.alert('Verificación fallida', msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setFormError(null);
    setInfoMsg(null);
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/\S+@\S+\.\S+/.test(cleanEmail)) {
      setFormError('Ingresa tu correo para reenviar el código.');
      return;
    }
    setResending(true);
    try {
      const res = await resendVerification(cleanEmail);
      setInfoMsg(res.message);
      setCooldown(60);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'No se pudo reenviar el código';
      setFormError(msg);
    } finally {
      setResending(false);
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
          <TouchableOpacity style={styles.backButton} onPress={() => router.replace('/(auth)/login')}>
            <Ionicons name="arrow-back" size={22} color={colors.textSecondary} />
            <Text style={styles.backText}>Ir al login</Text>
          </TouchableOpacity>

          <View style={styles.header}>
            <View style={styles.iconCircle}>
              <Ionicons
                name={verified ? 'checkmark-circle-outline' : 'mail-unread-outline'}
                size={38}
                color={verified ? colors.success : colors.primary}
              />
            </View>
            <Text style={styles.title}>
              {verified ? 'CORREO VERIFICADO' : 'VERIFICA TU CORREO'}
            </Text>
            <Text style={styles.subtitle}>
              {verified
                ? 'Tu cuenta de Xuve ya está activa. Ya puedes iniciar sesión.'
                : 'Te enviamos un código de 6 dígitos a tu correo para confirmar tu registro.'}
            </Text>
          </View>

          {verified ? (
            <View style={styles.formContainer}>
              <Button
                title="INICIAR SESIÓN"
                onPress={() =>
                  router.replace({
                    pathname: '/(auth)/login',
                    params: { email: email.trim().toLowerCase() },
                  })
                }
              />
            </View>
          ) : (
            <View style={styles.formContainer}>
              {formError && (
                <View style={styles.errorBanner}>
                  <Ionicons name="alert-circle" size={18} color={colors.error} />
                  <Text style={styles.errorBannerText}>{formError}</Text>
                </View>
              )}
              {infoMsg && (
                <View style={styles.infoBanner}>
                  <Ionicons name="checkmark-circle" size={18} color={colors.success} />
                  <Text style={styles.infoBannerText}>{infoMsg}</Text>
                </View>
              )}

              <Input
                label="Correo electrónico"
                placeholder="tu@email.com"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                icon="mail-outline"
              />

              <Input
                label="Código de verificación (6 dígitos)"
                placeholder="123456"
                value={code}
                onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))}
                keyboardType="numeric"
                icon="shield-checkmark-outline"
              />

              <Button
                title="VERIFICAR CORREO"
                onPress={handleVerify}
                loading={loading}
                style={styles.submitButton}
              />

              <TouchableOpacity
                style={styles.resendButton}
                onPress={handleResend}
                disabled={resending || cooldown > 0}
              >
                <Text
                  style={[
                    styles.resendText,
                    (resending || cooldown > 0) && styles.resendTextDisabled,
                  ]}
                >
                  {resending
                    ? 'Enviando código...'
                    : cooldown > 0
                      ? `Reenviar código en ${cooldown}s`
                      : '¿No recibiste el correo? Reenviar código'}
                </Text>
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
    backButton: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs, marginBottom: SPACING.lg },
    backText: { fontSize: FONT_SIZE.sm, color: colors.textSecondary, fontWeight: '500' },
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
    title: { fontSize: FONT_SIZE.xxl, fontWeight: 'bold', color: colors.text, letterSpacing: 1.5, textAlign: 'center' },
    subtitle: { fontSize: FONT_SIZE.md, color: colors.textSecondary, marginTop: SPACING.sm, textAlign: 'center', lineHeight: 22 },
    formContainer: {
      backgroundColor: colors.surface,
      borderRadius: BORDER_RADIUS.xxl,
      padding: SPACING.lg,
      borderWidth: 1,
      borderColor: colors.primary + '20',
      marginBottom: SPACING.xl,
    },
    errorBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      backgroundColor: colors.error + '15',
      borderWidth: 1,
      borderColor: colors.error + '40',
      borderRadius: BORDER_RADIUS.lg,
      padding: SPACING.sm + 2,
      marginBottom: SPACING.md,
    },
    errorBannerText: { flex: 1, fontSize: FONT_SIZE.sm, color: colors.error, fontWeight: '500' },
    infoBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      backgroundColor: colors.success + '15',
      borderWidth: 1,
      borderColor: colors.success + '40',
      borderRadius: BORDER_RADIUS.lg,
      padding: SPACING.sm + 2,
      marginBottom: SPACING.md,
    },
    infoBannerText: { flex: 1, fontSize: FONT_SIZE.sm, color: colors.success, fontWeight: '500' },
    submitButton: { marginTop: SPACING.sm },
    resendButton: { alignSelf: 'center', marginTop: SPACING.md, paddingVertical: SPACING.xs },
    resendText: { fontSize: FONT_SIZE.sm, color: colors.primary, fontWeight: '600' },
    resendTextDisabled: { color: colors.textLight },
  });
}
