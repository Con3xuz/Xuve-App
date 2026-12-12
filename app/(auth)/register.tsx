import React, { useState, useMemo } from 'react';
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

export default function RegisterScreen() {
  const router = useRouter();
  const { register } = useAuthStore();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const validate = () => {
    const newErrors: Record<string, string> = {};
    if (!name.trim()) newErrors.name = 'El nombre es requerido';
    if (!email.trim()) {
      newErrors.email = 'El correo es requerido';
    } else if (!/\S+@\S+\.\S+/.test(email)) {
      newErrors.email = 'Correo inválido';
    }
    if (!phone.trim() || phone.trim().length < 7) {
      newErrors.phone = 'Teléfono inválido (mínimo 7 dígitos)';
    }
    if (!password) {
      newErrors.password = 'La contraseña es requerida';
    } else if (password.length < 10) {
      newErrors.password = 'Mínimo 10 caracteres';
    } else if (!/[A-Z]/.test(password) || !/[0-9]/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
      newErrors.password = 'Debe incluir mayúscula, número y símbolo (ej. Xuve2026!)';
    }
    if (password !== confirmPassword) {
      newErrors.confirmPassword = 'Las contraseñas no coinciden';
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleRegister = async () => {
    if (!validate()) return;
    setLoading(true);
    try {
      const result = await register({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        password,
      });
      if (Platform.OS === 'web') {
        window.alert(`Registro recibido\n\n${result.message}`);
        router.replace('/(auth)/login');
      } else {
        Alert.alert(
          'Registro recibido',
          result.message,
          [
            {
              text: 'Ir a iniciar sesión',
              onPress: () => router.replace('/(auth)/login'),
            },
          ],
          { cancelable: false }
        );
      }
    } catch (error: any) {
      const msg = error.message || 'No se pudo registrar';
      if (Platform.OS === 'web') {
        window.alert(msg);
      } else {
        Alert.alert('Error', msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior="padding"
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 24}
        style={styles.keyboardView}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={24} color={colors.textSecondary} />
            <Text style={styles.backButtonText}>Volver</Text>
          </TouchableOpacity>

          <View style={styles.header}>
            <Text style={styles.title}>CREAR CUENTA</Text>
            <Text style={styles.subtitle}>Completa tu información para comenzar en Xuve</Text>
          </View>

          <View style={styles.formContainer}>
            <Input
              label="Nombre completo"
              placeholder="Juan Pérez"
              value={name}
              onChangeText={setName}
              autoCapitalize="words"
              icon="person-outline"
              error={errors.name}
            />
            <Input
              label="Correo electrónico"
              placeholder="tu@email.com"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              icon="mail-outline"
              error={errors.email}
            />
            <Input
              label="Teléfono"
              placeholder="+58 412 123 4567"
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              icon="call-outline"
              error={errors.phone}
            />
            <Input
              label="Contraseña"
              placeholder="Mín. 10 caracteres (ej. Xuve2026!)"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              icon="lock-closed-outline"
              error={errors.password}
            />
            <Input
              label="Confirmar contraseña"
              placeholder="Repite la contraseña"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry
              icon="lock-closed-outline"
              error={errors.confirmPassword}
            />
            <Button
              title="CREAR CUENTA"
              onPress={handleRegister}
              loading={loading}
              style={styles.registerButton}
            />
          </View>

          <View style={styles.footer}>
            <Text style={styles.footerText}>¿Ya tienes cuenta?</Text>
            <TouchableOpacity onPress={() => router.push('/(auth)/login')}>
              <Text style={styles.linkText}>Inicia sesión</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function makeStyles(colors: XuveColors) {
  return StyleSheet.create({
    container:      { flex: 1, backgroundColor: colors.background },
    keyboardView:   { flex: 1 },
    scrollContent:  { flexGrow: 1, padding: SPACING.lg },
    backButton:     { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, marginBottom: SPACING.md, height: 44 },
    backButtonText: { fontSize: FONT_SIZE.md, color: colors.textSecondary },
    header:         { marginBottom: SPACING.lg },
    title:          { fontSize: FONT_SIZE.xxl, fontWeight: 'bold', color: colors.text, letterSpacing: 2 },
    subtitle:       { fontSize: FONT_SIZE.md, color: colors.textSecondary, marginTop: SPACING.xs },
    formContainer:  { backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xxl, padding: SPACING.lg, borderWidth: 1, borderColor: colors.primary + '20', marginBottom: SPACING.lg },
    registerButton: { marginTop: SPACING.sm },
    footer:         { flexDirection: 'row', justifyContent: 'center', gap: SPACING.xs, paddingBottom: SPACING.xl },
    footerText:     { fontSize: FONT_SIZE.md, color: colors.textSecondary },
    linkText:       { fontSize: FONT_SIZE.md, color: colors.primary, fontWeight: '600' },
  });
}
