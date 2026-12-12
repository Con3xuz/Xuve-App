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

const ROLES = [
  { id: 'cliente', label: 'Cliente', icon: 'person', desc: 'Solicita servicios', maintenance: false },
  { id: 'conductor', label: 'Conductor', icon: 'car', desc: 'Conduce y gana', maintenance: false },
  { id: 'repartidor', label: 'Repartidor', icon: 'bicycle', desc: 'En mantenimiento', maintenance: true },
];

export default function RegisterScreen() {
  const router = useRouter();
  const { register } = useAuthStore();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [step, setStep] = useState(1); // 1: role, 2: form
  const [selectedRole, setSelectedRole] = useState('cliente');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [pagoMovilBank, setPagoMovilBank] = useState('');
  const [cedula, setCedula] = useState('');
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
    if (selectedRole === 'conductor') {
      if (!pagoMovilBank.trim()) {
        newErrors.pagoMovilBank = 'El banco de Pago Móvil es requerido';
      }
      if (!cedula.trim() || cedula.trim().length < 6) {
        newErrors.cedula = 'Ingresa tu cédula o RIF (mínimo 6 caracteres)';
      }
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
        role: selectedRole === 'conductor' ? 'conductor' : 'cliente',
        ...(selectedRole === 'conductor'
          ? {
              pago_movil_bank: pagoMovilBank.trim(),
              cedula: cedula.trim().toUpperCase(),
            }
          : {}),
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

  const renderStep1 = () => (
    <View style={styles.stepContainer}>

      {/* Role Selection */}
      <Text style={styles.sectionTitle}>Selecciona tu rol inicial</Text>
      <View style={styles.rolesGrid}>
        {ROLES.map((role) => (
          <TouchableOpacity
            key={role.id}
            disabled={role.maintenance}
            style={[
              styles.roleCard,
              selectedRole === role.id && styles.roleCardActive,
              role.maintenance && styles.roleCardDisabled,
            ]}
            onPress={() => {
              if (!role.maintenance) setSelectedRole(role.id);
            }}
          >
            <Ionicons
              name={role.icon as any}
              size={24}
              color={
                role.maintenance
                  ? colors.textLight
                  : selectedRole === role.id
                    ? colors.primary
                    : colors.textSecondary
              }
            />
            <Text
              style={[
                styles.roleLabel,
                selectedRole === role.id && styles.roleLabelActive,
                role.maintenance && styles.roleLabelDisabled,
              ]}
            >
              {role.label}
            </Text>
            {role.maintenance ? (
              <View style={styles.maintenanceBadge}>
                <Text style={styles.maintenanceBadgeText}>En mantenimiento</Text>
              </View>
            ) : (
              <Text style={styles.roleDesc}>{role.desc}</Text>
            )}
          </TouchableOpacity>
        ))}
      </View>

      <Button
        title="CONTINUAR"
        onPress={() => setStep(2)}
        style={styles.continueButton}
      />
    </View>
  );

  const renderStep2 = () => (
    <View style={styles.stepContainer}>
      {/* Back to step 1 */}
      <TouchableOpacity style={styles.backToStep} onPress={() => setStep(1)}>
        <Ionicons name="arrow-back" size={20} color={colors.textSecondary} />
        <Text style={styles.backText}>Cambiar rol</Text>
      </TouchableOpacity>

      {/* Selected role badge */}
      <View style={styles.selectedRoleBadge}>
        <Ionicons
          name={ROLES.find(r => r.id === selectedRole)?.icon as any}
          size={16}
          color={colors.primary}
        />
        <Text style={styles.selectedRoleText}>
          {ROLES.find(r => r.id === selectedRole)?.label}
        </Text>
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
          label={selectedRole === 'conductor' ? 'Teléfono (Pago Móvil)' : 'Teléfono'}
          placeholder="+58 412 123 4567"
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
          icon="call-outline"
          error={errors.phone}
        />
        {selectedRole === 'conductor' && (
          <View style={styles.pagoMovilSection}>
            <View style={styles.pagoMovilHeader}>
              <Ionicons name="card-outline" size={18} color={colors.primary} />
              <Text style={styles.pagoMovilTitle}>Configurar Pago Móvil</Text>
            </View>
            <Text style={styles.pagoMovilHint}>
              Aquí recibirás las transferencias de tus viajes (se usará el teléfono indicado arriba).
            </Text>
            <Input
              label="Banco"
              placeholder="Banesco, Mercantil, Venezuela..."
              value={pagoMovilBank}
              onChangeText={setPagoMovilBank}
              autoCapitalize="words"
              icon="business-outline"
              error={errors.pagoMovilBank}
            />
            <Input
              label="Cédula / RIF"
              placeholder="V-12345678"
              value={cedula}
              onChangeText={setCedula}
              autoCapitalize="characters"
              icon="id-card-outline"
              error={errors.cedula}
            />
          </View>
        )}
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
    </View>
  );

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
          {/* Back */}
          <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={24} color={colors.textSecondary} />
            <Text style={styles.backButtonText}>Volver</Text>
          </TouchableOpacity>

          {/* Header */}
          <View style={styles.header}>
            <Text style={styles.title}>
              {step === 2 && selectedRole === 'conductor' ? 'CUENTA CONDUCTOR' : 'CREAR CUENTA'}
            </Text>
            <Text style={styles.subtitle}>
              {step === 1
                ? 'Elige tu rol para comenzar'
                : selectedRole === 'conductor'
                  ? 'Configura tu perfil y Pago Móvil para recibir pagos'
                  : 'Completa tu información'}
            </Text>
            {/* Step indicator */}
            <View style={styles.stepIndicator}>
              <View style={[styles.stepDot, styles.stepDotActive]} />
              <View style={[styles.stepLine, step >= 2 && styles.stepLineActive]} />
              <View style={[styles.stepDot, step >= 2 && styles.stepDotActive]} />
            </View>
          </View>

          {step === 1 ? renderStep1() : renderStep2()}

          {/* Footer */}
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

function makeStyles(colors: XuveColors) { return StyleSheet.create({
  container:         { flex: 1, backgroundColor: colors.background },
  keyboardView:      { flex: 1 },
  scrollContent:     { flexGrow: 1, padding: SPACING.lg },
  backButton:        { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, marginBottom: SPACING.md, height: 44 },
  backButtonText:    { fontSize: FONT_SIZE.md, color: colors.textSecondary },
  header:            { marginBottom: SPACING.lg },
  title:             { fontSize: FONT_SIZE.xxl, fontWeight: 'bold', color: colors.text, letterSpacing: 2 },
  subtitle:          { fontSize: FONT_SIZE.md, color: colors.textSecondary, marginTop: SPACING.xs },
  stepIndicator:     { flexDirection: 'row', alignItems: 'center', marginTop: SPACING.md },
  stepDot:           { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.border },
  stepDotActive:     { backgroundColor: colors.primary },
  stepLine:          { flex: 1, height: 2, backgroundColor: colors.border, maxWidth: 80 },
  stepLineActive:    { backgroundColor: colors.primary },
  stepContainer:     {},
  sectionTitle:      { fontSize: FONT_SIZE.lg, fontWeight: '600', color: colors.text, marginBottom: SPACING.md, letterSpacing: 0.5 },
  rolesGrid:         { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm, marginBottom: SPACING.lg },
  roleCard:          { width: '48%', flexGrow: 1, flexBasis: '45%', padding: SPACING.md, borderRadius: BORDER_RADIUS.xl, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: 'center', gap: SPACING.xs },
  roleCardActive:    { borderColor: colors.primary, borderWidth: 2, backgroundColor: colors.primary + '10' },
  roleCardDisabled:  { opacity: 0.55 },
  roleLabel:         { fontSize: FONT_SIZE.md, fontWeight: '600', color: colors.text },
  roleLabelActive:   { color: colors.primary },
  roleLabelDisabled: { color: colors.textLight },
  roleDesc:          { fontSize: FONT_SIZE.xs, color: colors.textLight, textAlign: 'center' },
  maintenanceBadge:  { backgroundColor: colors.border, paddingHorizontal: 8, paddingVertical: 2, borderRadius: BORDER_RADIUS.full },
  maintenanceBadgeText: { fontSize: 10, fontWeight: '600', color: colors.textSecondary },
  pagoMovilSection:  { marginTop: SPACING.xs, marginBottom: SPACING.sm, padding: SPACING.md, borderRadius: BORDER_RADIUS.lg, backgroundColor: colors.primary + '0D', borderWidth: 1, borderColor: colors.primary + '30' },
  pagoMovilHeader:   { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs, marginBottom: 4 },
  pagoMovilTitle:    { fontSize: FONT_SIZE.sm, fontWeight: '700', color: colors.primary },
  pagoMovilHint:     { fontSize: FONT_SIZE.xs, color: colors.textSecondary, marginBottom: SPACING.sm },
  continueButton:    { marginTop: SPACING.sm },
  backToStep:        { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, marginBottom: SPACING.md },
  backText:          { fontSize: FONT_SIZE.md, color: colors.textSecondary },
  selectedRoleBadge: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, alignSelf: 'flex-start', paddingHorizontal: SPACING.md, paddingVertical: SPACING.xs + 2, borderRadius: BORDER_RADIUS.full, backgroundColor: colors.primary + '15', borderWidth: 1, borderColor: colors.primary + '30', marginBottom: SPACING.md },
  selectedRoleText:  { fontSize: FONT_SIZE.sm, fontWeight: '600', color: colors.primary },
  formContainer:     { backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xxl, padding: SPACING.lg, borderWidth: 1, borderColor: colors.primary + '20', marginBottom: SPACING.lg },
  registerButton:    { marginTop: SPACING.sm },
  footer:            { flexDirection: 'row', justifyContent: 'center', gap: SPACING.xs, paddingBottom: SPACING.xl },
  footerText:        { fontSize: FONT_SIZE.md, color: colors.textSecondary },
  linkText:          { fontSize: FONT_SIZE.md, color: colors.primary, fontWeight: '600' },
}); }
