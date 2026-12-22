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
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../src/stores/authStore';
import { Button, Input } from '../../src/components/ui';
import { SPACING, FONT_SIZE, BORDER_RADIUS, type XuveColors } from '../../src/constants/theme';
import { useTheme } from '../../src/context/ThemeContext';

export default function ResetPasswordScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ token?: string }>();
  const { resetPassword } = useAuthStore();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const initialToken = typeof params.token === 'string' ? params.token : '';
  const [token, setToken] = useState(initialToken);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const validate = () => {
    const next: Record<string, string> = {};
    if (!token.trim() || token.trim().length < 16) {
      next.token = 'Ingresa el token válido enviado a tu correo';
    }
    if (!newPassword) {
      next.newPassword = 'La nueva contraseña es requerida';
    } else if (newPassword.length < 10) {
      next.newPassword = 'Mínimo 10 caracteres';
    } else if (
      !/[A-Z]/.test(newPassword) ||
      !/\d/.test(newPassword) ||
      !/[^A-Za-z0-9\s]/.test(newPassword)
    ) {
      next.newPassword = 'Debe incluir mayúscula, número y símbolo (ej. Xuve2026!)';
    }
    if (newPassword !== confirmPassword) {
      next.confirmPassword = 'Las contraseñas no coinciden';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleReset = async () => {
    setFormError(null);
    if (!validate()) return;
    setLoading(true);
    try {
      await resetPassword(token.trim(), newPassword);
      setDone(true);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'No se pudo restablecer la contraseña';
      setFormError(msg);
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
                name={done ? 'checkmark-circle-outline' : 'key-outline'}
                size={36}
                color={done ? colors.success : colors.primary}
              />
            </View>
            <Text style={styles.title}>
              {done ? 'CONTRASEÑA ACTUALIZADA' : 'RESTABLECER CONTRASEÑA'}
            </Text>
            <Text style={styles.subtitle}>
              {done
                ? 'Tu contraseña se actualizó correctamente. Ya puedes iniciar sesión.'
                : 'Ingresa el token de recuperación y tu nueva contraseña segura.'}
            </Text>
          </View>

          {done ? (
            <View style={styles.formContainer}>
              <Button
                title="IR A INICIAR SESIÓN"
                onPress={() => router.replace('/(auth)/login')}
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
              <Input
                label="Token de recuperación"
                placeholder="Pega el token del enlace"
                value={token}
                onChangeText={setToken}
                autoCapitalize="none"
                icon="key-outline"
                error={errors.token}
              />
              <Input
                label="Nueva contraseña"
                placeholder="Mín. 10 caracteres (ej. Xuve2026!)"
                value={newPassword}
                onChangeText={setNewPassword}
                secureTextEntry
                icon="lock-closed-outline"
                error={errors.newPassword}
              />
              <Input
                label="Confirmar contraseña"
                placeholder="Repite la nueva contraseña"
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                secureTextEntry
                icon="lock-closed-outline"
                error={errors.confirmPassword}
              />
              <Button
                title="ACTUALIZAR CONTRASEÑA"
                onPress={handleReset}
                loading={loading}
                style={styles.submitButton}
              />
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
    subtitle: { fontSize: FONT_SIZE.md, color: colors.textSecondary, marginTop: SPACING.sm, textAlign: 'center', lineHeight: 22 },
    formContainer: { backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xxl, padding: SPACING.lg, borderWidth: 1, borderColor: colors.primary + '20', marginBottom: SPACING.xl },
    errorBanner: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, backgroundColor: colors.error + '15', borderWidth: 1, borderColor: colors.error + '40', borderRadius: BORDER_RADIUS.lg, padding: SPACING.sm + 2, marginBottom: SPACING.md },
    errorBannerText: { flex: 1, fontSize: FONT_SIZE.sm, color: colors.error, fontWeight: '500' },
    submitButton: { marginTop: SPACING.sm },
  });
}
