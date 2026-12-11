import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  KeyboardAvoidingView, Platform, TouchableOpacity, Alert, Image, Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  GoogleSignin,
  isCancelledResponse,
  isErrorWithCode,
  isSuccessResponse,
  statusCodes,
} from '@react-native-google-signin/google-signin';
import { useAuthStore } from '../../src/stores/authStore';
import { Button, Input } from '../../src/components/ui';
import { SPACING, FONT_SIZE, BORDER_RADIUS, XUVE_LOGO, type XuveColors } from '../../src/constants/theme';
import { useTheme } from '../../src/context/ThemeContext';

const GOOGLE_WEB_CLIENT_ID =
  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ||
  '722270037090-7l772mg7ppqa9g7u1291onfn3s9n277d.apps.googleusercontent.com';

export default function LoginScreen() {
  const router = useRouter();
  const { login, loginWithGoogle } = useAuthStore();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const blinkAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (Platform.OS !== 'web') {
      GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID });
    }
    Animated.loop(
      Animated.sequence([
        Animated.timing(blinkAnim, { toValue: 0.35, duration: 1600, useNativeDriver: true }),
        Animated.timing(blinkAnim, { toValue: 1,    duration: 1600, useNativeDriver: true }),
      ])
    ).start();
  }, [blinkAnim]);

  const [email, setEmail]                 = useState('');
  const [password, setPassword]           = useState('');
  const [loading, setLoading]             = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errors, setErrors]               = useState<{ email?: string; password?: string }>({});

  const validate = () => {
    const newErrors: { email?: string; password?: string } = {};
    if (!email.trim()) newErrors.email = 'El correo es requerido';
    else if (!/\S+@\S+\.\S+/.test(email)) newErrors.email = 'Correo inválido';
    if (!password) newErrors.password = 'La contraseña es requerida';
    else if (password.length < 6) newErrors.password = 'Mínimo 6 caracteres';
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleLogin = async () => {
    if (!validate()) return;
    setLoading(true);
    try {
      await login(email.trim().toLowerCase(), password);
      router.replace('/(main)/home');
    } catch (error: any) {
      const msg = error.message || 'No se pudo iniciar sesión';
      if (Platform.OS === 'web') {
        window.alert(msg);
      } else {
        Alert.alert('Error', msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    if (Platform.OS === 'web') {
      window.alert('El inicio de sesión con Google nativo está disponible en la app móvil (Android/iOS).');
      return;
    }
    setGoogleLoading(true);
    try {
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      const response = await GoogleSignin.signIn();
      if (isCancelledResponse(response)) return;
      if (isSuccessResponse(response) && response.data.idToken) {
        await loginWithGoogle(response.data.idToken);
        router.replace('/(main)/home');
      } else {
        Alert.alert('Google Sign-In', 'No se pudo obtener el token de Google.');
      }
    } catch (error: any) {
      if (isErrorWithCode(error)) {
        if (error.code === statusCodes.SIGN_IN_CANCELLED || error.code === statusCodes.IN_PROGRESS) return;
        if (error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
          Alert.alert('Google Sign-In', 'Google Play Services no está disponible.');
          return;
        }
        if (error.code === '10' || String(error.code) === 'DEVELOPER_ERROR') {
          Alert.alert(
            'Error de configuración de Google (10)',
            'El SHA-1 del APK o el package com.xuve.app no coincide con el cliente OAuth de Android en Google Cloud Console.'
          );
          return;
        }
      }
      Alert.alert('No se pudo iniciar sesión', error?.message || 'Error al autenticar con Google');
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.keyboardView}>
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.header}>
            <Animated.View style={[styles.logoWrapper, { opacity: blinkAnim }]}>
              <View style={styles.logoGlow} />
              <View style={styles.logoBorder}>
                <Image source={XUVE_LOGO} style={styles.logoImage} resizeMode="cover" />
              </View>
            </Animated.View>
            <Text style={styles.title}>INICIAR SESIÓN</Text>
            <Text style={styles.subtitle}>Accede con correo y contraseña de tu cuenta Xuve</Text>
          </View>

          <View style={styles.formContainer}>
            <TouchableOpacity
              style={styles.googleButton}
              onPress={handleGoogleLogin}
              disabled={googleLoading || loading}
            >
              <Text style={styles.googleG}>G</Text>
              <Text style={styles.googleBtnText}>
                {googleLoading ? 'Conectando con Google...' : 'Continuar con Google'}
              </Text>
            </TouchableOpacity>
            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>o con email</Text>
              <View style={styles.dividerLine} />
            </View>
            <Input label="Email" placeholder="tu@email.com" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" icon="mail-outline" error={errors.email} />
            <Input label="Contraseña" placeholder="••••••••" value={password} onChangeText={setPassword} secureTextEntry icon="lock-closed-outline" error={errors.password} />
            <Button title="ENTRAR" onPress={handleLogin} loading={loading} style={styles.loginButton} />
            <TouchableOpacity onPress={() => router.push('/(auth)/forgot-password')} style={styles.forgotButton}>
              <Text style={styles.forgotText}>¿Olvidaste tu contraseña?</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.footer}>
            <Text style={styles.footerText}>¿No tienes cuenta?</Text>
            <TouchableOpacity onPress={() => router.push('/(auth)/register')}>
              <Text style={styles.linkText}>Regístrate aquí</Text>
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
    scrollContent:  { flexGrow: 1, padding: SPACING.lg, justifyContent: 'center' },
    header:         { alignItems: 'center', marginBottom: SPACING.xl },
    logoWrapper:    { position: 'relative', marginBottom: SPACING.lg },
    logoGlow:       { position: 'absolute', top: -8, left: -8, right: -8, bottom: -8, borderRadius: 56, backgroundColor: colors.primary, opacity: 0.12 },
    logoBorder:     { width: 96, height: 96, borderRadius: 48, overflow: 'hidden', borderWidth: 2, borderColor: colors.primary + '40' },
    logoImage:      { width: '100%', height: '100%' },
    title:          { fontSize: FONT_SIZE.xxl, fontWeight: 'bold', color: colors.text, letterSpacing: 2 },
    subtitle:       { fontSize: FONT_SIZE.md, color: colors.textSecondary, marginTop: SPACING.xs },
    formContainer:  { backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xxl, padding: SPACING.lg, borderWidth: 1, borderColor: colors.primary + '20', marginBottom: SPACING.xl },
    loginButton:    { marginTop: SPACING.sm },
    googleButton:   { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACING.sm, backgroundColor: '#fff', borderRadius: BORDER_RADIUS.lg, paddingVertical: 12, borderWidth: 1, borderColor: colors.border },
    googleG:        { fontSize: 18, fontWeight: '800', color: '#4285F4' },
    googleBtnText:  { fontSize: FONT_SIZE.md, fontWeight: '600', color: '#1f2937' },
    dividerRow:     { flexDirection: 'row', alignItems: 'center', marginVertical: SPACING.md, gap: SPACING.sm },
    dividerLine:    { flex: 1, height: 1, backgroundColor: colors.border },
    dividerText:    { fontSize: FONT_SIZE.xs, color: colors.textSecondary },
    forgotButton:   { alignSelf: 'center', marginTop: SPACING.md },
    forgotText:     { fontSize: FONT_SIZE.sm, color: colors.primary, fontWeight: '500' },
    footer:         { flexDirection: 'row', justifyContent: 'center', gap: SPACING.xs },
    footerText:     { fontSize: FONT_SIZE.md, color: colors.textSecondary },
    linkText:       { fontSize: FONT_SIZE.md, color: colors.primary, fontWeight: '600' },
  });
}
