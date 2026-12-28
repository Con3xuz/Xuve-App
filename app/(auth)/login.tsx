import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  KeyboardAvoidingView, Platform, TouchableOpacity, Alert, Image, Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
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

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

export default function LoginScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string }>();
  const { login, loginWithGoogle } = useAuthStore();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const blinkAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (Platform.OS !== 'web') {
      GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID });
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(blinkAnim, { toValue: 0.35, duration: 1600, useNativeDriver: USE_NATIVE_DRIVER }),
        Animated.timing(blinkAnim, { toValue: 1, duration: 1600, useNativeDriver: USE_NATIVE_DRIVER }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [blinkAnim]);

  const [email, setEmail] = useState(typeof params.email === 'string' ? params.email : '');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});

  const validate = () => {
    const newErrors: { email?: string; password?: string } = {};
    if (!email.trim()) newErrors.email = 'El correo es requerido';
    else if (!/\S+@\S+\.\S+/.test(email.trim())) newErrors.email = 'Correo inválido';
    if (!password || password.length < 1) newErrors.password = 'La contraseña es requerida';
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleLogin = async () => {
    setFormError(null);
    setNeedsVerification(false);
    if (!validate()) return;
    setLoading(true);
    try {
      await login(email.trim().toLowerCase(), password);
      router.replace('/(main)/home');
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'No se pudo iniciar sesión';
      setFormError(msg);
      if (msg.toLowerCase().includes('verificaci')) {
        setNeedsVerification(true);
      } else if (Platform.OS !== 'web') {
        Alert.alert('Error', msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    if (Platform.OS === 'web') return;
    setFormError(null);
    setGoogleLoading(true);
    try {
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      try {
        await GoogleSignin.signOut();
      } catch {
        // Ignorar si no había una sesión previa de Google en caché
      }
      const response = await GoogleSignin.signIn();
      if (isCancelledResponse(response)) return;
      if (isSuccessResponse(response) && response.data.idToken) {
        const result = await loginWithGoogle(response.data.idToken);
        if (result.isNewUser) {
          router.replace({
            pathname: '/(auth)/register',
            params: { mode: 'google' },
          });
        } else {
          router.replace('/(main)/home');
        }
      } else {
        const msg = 'No se pudo obtener el token de Google. Verifica tu cuenta e inténtalo de nuevo.';
        setFormError(msg);
        Alert.alert('Google Sign-In', msg);
      }
    } catch (error: unknown) {
      if (isErrorWithCode(error)) {
        if (error.code === statusCodes.SIGN_IN_CANCELLED || error.code === statusCodes.IN_PROGRESS) {
          return;
        }
        if (error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
          const msg = 'Google Play Services no está disponible en este dispositivo.';
          setFormError(msg);
          Alert.alert('Google Sign-In', msg);
          return;
        }
      }
      const msg =
        error instanceof Error && error.message
          ? error.message
          : 'No se pudo autenticar con Google. Inténtalo nuevamente.';
      setFormError(msg);
      Alert.alert('No se pudo iniciar sesión', msg);
    } finally {
      setGoogleLoading(false);
    }
  };

  const isWeb = Platform.OS === 'web';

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
              style={[styles.googleButton, isWeb && styles.googleButtonDisabled]}
              onPress={handleGoogleLogin}
              disabled={isWeb || googleLoading || loading}
              accessibilityState={{ disabled: isWeb || googleLoading || loading }}
            >
              <Text style={[styles.googleG, isWeb && { opacity: 0.6 }]}>G</Text>
              <Text style={[styles.googleBtnText, isWeb && styles.googleBtnTextDisabled]}>
                {googleLoading
                  ? 'Conectando con Google...'
                  : isWeb
                    ? 'Google disponible solo en app móvil'
                    : 'Continuar con Google'}
              </Text>
            </TouchableOpacity>
            {isWeb && (
              <Text style={styles.googleWebHint}>
                El acceso con Google nativo está habilitado en Android e iOS. En web usa tu correo y contraseña.
              </Text>
            )}

            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>o con email</Text>
              <View style={styles.dividerLine} />
            </View>

            {formError && (
              <View style={styles.errorBanner}>
                <Ionicons name="alert-circle" size={18} color={colors.error} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.errorBannerText}>{formError}</Text>
                  {needsVerification && (
                    <TouchableOpacity
                      style={{ marginTop: SPACING.xs }}
                      onPress={() =>
                        router.push({
                          pathname: '/(auth)/verify-email',
                          params: { email: email.trim().toLowerCase() },
                        })
                      }
                    >
                      <Text style={{ fontSize: FONT_SIZE.sm, color: colors.primary, fontWeight: '700' }}>
                        Ingresar código de verificación →
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            )}

            <Input
              label="Email"
              placeholder="tu@email.com"
              value={email}
              onChangeText={(t) => {
                setEmail(t);
                if (formError) setFormError(null);
              }}
              keyboardType="email-address"
              autoCapitalize="none"
              icon="mail-outline"
              error={errors.email}
            />
            <Input
              label="Contraseña"
              placeholder="••••••••"
              value={password}
              onChangeText={(t) => {
                setPassword(t);
                if (formError) setFormError(null);
              }}
              secureTextEntry
              icon="lock-closed-outline"
              error={errors.password}
            />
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
    container: { flex: 1, backgroundColor: colors.background },
    keyboardView: { flex: 1 },
    scrollContent: { flexGrow: 1, padding: SPACING.lg, justifyContent: 'center' },
    header: { alignItems: 'center', marginBottom: SPACING.xl },
    logoWrapper: { position: 'relative', marginBottom: SPACING.lg },
    logoGlow: { position: 'absolute', top: -8, left: -8, right: -8, bottom: -8, borderRadius: 56, backgroundColor: colors.primary, opacity: 0.12 },
    logoBorder: { width: 96, height: 96, borderRadius: 48, overflow: 'hidden', borderWidth: 2, borderColor: colors.primary + '40' },
    logoImage: { width: '100%', height: '100%' },
    title: { fontSize: FONT_SIZE.xxl, fontWeight: 'bold', color: colors.text, letterSpacing: 2 },
    subtitle: { fontSize: FONT_SIZE.md, color: colors.textSecondary, marginTop: SPACING.xs, textAlign: 'center' },
    formContainer: { backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xxl, padding: SPACING.lg, borderWidth: 1, borderColor: colors.primary + '20', marginBottom: SPACING.xl },
    loginButton: { marginTop: SPACING.sm },
    googleButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACING.sm, backgroundColor: '#fff', borderRadius: BORDER_RADIUS.lg, paddingVertical: 12, borderWidth: 1, borderColor: colors.border },
    googleButtonDisabled: { opacity: 0.6, backgroundColor: colors.surfaceHighlight },
    googleG: { fontSize: 18, fontWeight: '800', color: '#4285F4' },
    googleBtnText: { fontSize: FONT_SIZE.md, fontWeight: '600', color: '#1f2937' },
    googleBtnTextDisabled: { color: colors.textSecondary },
    googleWebHint: { fontSize: FONT_SIZE.xs, color: colors.textLight, textAlign: 'center', marginTop: SPACING.xs },
    dividerRow: { flexDirection: 'row', alignItems: 'center', marginVertical: SPACING.md, gap: SPACING.sm },
    dividerLine: { flex: 1, height: 1, backgroundColor: colors.border },
    dividerText: { fontSize: FONT_SIZE.xs, color: colors.textSecondary },
    errorBanner: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, backgroundColor: colors.error + '15', borderWidth: 1, borderColor: colors.error + '40', borderRadius: BORDER_RADIUS.lg, padding: SPACING.sm + 2, marginBottom: SPACING.md },
    errorBannerText: { flex: 1, fontSize: FONT_SIZE.sm, color: colors.error, fontWeight: '500' },
    forgotButton: { alignSelf: 'center', marginTop: SPACING.md },
    forgotText: { fontSize: FONT_SIZE.sm, color: colors.primary, fontWeight: '500' },
    footer: { flexDirection: 'row', justifyContent: 'center', gap: SPACING.xs },
    footerText: { fontSize: FONT_SIZE.md, color: colors.textSecondary },
    linkText: { fontSize: FONT_SIZE.md, color: colors.primary, fontWeight: '600' },
  });
}
