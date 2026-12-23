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
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../src/stores/authStore';
import { Button, Input } from '../../src/components/ui';
import { SPACING, FONT_SIZE, BORDER_RADIUS, type XuveColors } from '../../src/constants/theme';
import { useTheme } from '../../src/context/ThemeContext';
import {
  CONDUCTOR_SUB_ROLES,
  type SelfServiceRole,
} from '../../src/entities/user';
import {
  pickVehiclePhoto,
  submitDriverVehicleVerification,
  type PickedVehicleImage,
} from '../../src/utils/vehicleUpload';

const ROLES: { id: SelfServiceRole; label: string; icon: string; desc: string }[] = [
  { id: 'cliente', label: 'Cliente', icon: 'person', desc: 'Solicita viajes y servicios' },
  { id: 'conductor', label: 'Conductor', icon: 'car', desc: 'Conduce y genera ingresos' },
];

export default function RegisterScreen() {
  const router = useRouter();
  const { register, updateUser } = useAuthStore();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [step, setStep] = useState(1); // 1: role + sub_role, 2: form
  const [selectedRole, setSelectedRole] = useState<SelfServiceRole>('cliente');
  const [subRole, setSubRole] = useState<string>('carro_particular');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [plateNumber, setPlateNumber] = useState('');
  const [vehiclePhoto, setVehiclePhoto] = useState<PickedVehicleImage | null>(null);
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const subRoleOptions = useMemo(() => {
    if (selectedRole === 'conductor') return CONDUCTOR_SUB_ROLES;
    return null;
  }, [selectedRole]);

  const handleSelectRole = (role: SelfServiceRole) => {
    setSelectedRole(role);
    if (role === 'conductor') {
      setSubRole('carro_particular');
    } else {
      setSubRole('');
    }
  };

  const validate = () => {
    const newErrors: Record<string, string> = {};
    if (!name.trim() || name.trim().length < 2) {
      newErrors.name = 'El nombre es requerido (mín. 2 caracteres)';
    }
    if (!email.trim()) {
      newErrors.email = 'El correo es requerido';
    } else if (!/\S+@\S+\.\S+/.test(email.trim())) {
      newErrors.email = 'Correo inválido';
    }
    const cleanPhone = phone.trim();
    if (cleanPhone.length > 0 && cleanPhone.length < 7) {
      newErrors.phone = 'Teléfono inválido (mínimo 7 dígitos si lo ingresas)';
    }
    if (!password) {
      newErrors.password = 'La contraseña es requerida';
    } else if (password.length < 8) {
      newErrors.password = 'Mínimo 8 caracteres';
    } else if (
      !/[A-Z]/.test(password) ||
      !/\d/.test(password) ||
      !/[^A-Za-z0-9\s]/.test(password)
    ) {
      newErrors.password = 'Debe incluir mayúscula, número y símbolo (ej. Xuve2026!)';
    }
    if (password !== confirmPassword) {
      newErrors.confirmPassword = 'Las contraseñas no coinciden';
    }
    if (selectedRole === 'conductor') {
      if (!plateNumber.trim() || plateNumber.trim().length < 4) {
        newErrors.plateNumber = 'Ingresa la placa de tu vehículo (mín. 4 caracteres)';
      }
      if (!vehiclePhoto) {
        newErrors.vehiclePhoto = 'Sube o toma una foto clara de tu vehículo';
      }
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handlePickPhoto = async (source: 'camera' | 'gallery') => {
    try {
      const picked = await pickVehiclePhoto(source);
      if (picked) {
        setVehiclePhoto(picked);
        setErrors((prev) => {
          const next = { ...prev };
          delete next.vehiclePhoto;
          return next;
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'No se pudo seleccionar la foto';
      if (Platform.OS === 'web') window.alert(msg);
      else Alert.alert('Foto del vehículo', msg);
    }
  };

  const handleRegister = async () => {
    setFormError(null);
    if (!validate()) return;
    setLoading(true);
    try {
      const effectiveSubRole =
        selectedRole === 'conductor' ? subRole || undefined : undefined;
      const cleanEmail = email.trim().toLowerCase();
      const result = await register({
        name: name.trim(),
        email: cleanEmail,
        phone: phone.trim() || undefined,
        password,
        role: selectedRole,
        sub_role: effectiveSubRole,
      });

      if (result.autoLoggedIn) {
        if (selectedRole === 'conductor' && vehiclePhoto && plateNumber.trim()) {
          try {
            const updated = await submitDriverVehicleVerification({
              plateNumber: plateNumber.trim(),
              vehicleType: effectiveSubRole,
              image: vehiclePhoto,
            });
            if (updated) updateUser(updated);
          } catch {
            // Si falla la subida aquí, el conductor podrá subirla desde su panel
          }
        }
        router.replace('/(main)/home');
        return;
      }

      router.replace({
        pathname: '/(auth)/verify-email',
        params: { email: cleanEmail },
      });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'No se pudo registrar';
      setFormError(msg);
      if (Platform.OS !== 'web') {
        Alert.alert('Error', msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const renderStep1 = () => (
    <View style={styles.stepContainer}>
      <Text style={styles.sectionTitle}>Selecciona tu rol inicial</Text>
      <View style={styles.rolesGrid}>
        {ROLES.map((role) => (
          <TouchableOpacity
            key={role.id}
            style={[
              styles.roleCard,
              selectedRole === role.id && styles.roleCardActive,
            ]}
            onPress={() => handleSelectRole(role.id)}
          >
            <Ionicons
              name={role.icon as any}
              size={24}
              color={selectedRole === role.id ? colors.primary : colors.textSecondary}
            />
            <Text style={[styles.roleLabel, selectedRole === role.id && styles.roleLabelActive]}>
              {role.label}
            </Text>
            <Text style={styles.roleDesc}>{role.desc}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {subRoleOptions && (
        <View style={styles.subRoleSection}>
          <Text style={styles.subRoleTitle}>
            {selectedRole === 'conductor' ? 'Tipo de vehículo' : 'Medio de entrega'}
          </Text>
          <View style={styles.subRoleRow}>
            {subRoleOptions.map((opt) => {
              const active = subRole === opt.id;
              return (
                <TouchableOpacity
                  key={opt.id}
                  style={[styles.subRoleChip, active && styles.subRoleChipActive]}
                  onPress={() => setSubRole(opt.id)}
                >
                  <Ionicons
                    name={opt.icon as any}
                    size={16}
                    color={active ? colors.primary : colors.textSecondary}
                  />
                  <Text style={[styles.subRoleText, active && styles.subRoleTextActive]}>
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      )}

      <Button
        title="CONTINUAR"
        onPress={() => setStep(2)}
        style={styles.continueButton}
      />
    </View>
  );

  const selectedRoleConfig = ROLES.find((r) => r.id === selectedRole);
  const selectedSubRoleLabel = subRoleOptions?.find((o) => o.id === subRole)?.label;

  const renderStep2 = () => (
    <View style={styles.stepContainer}>
      <TouchableOpacity style={styles.backToStep} onPress={() => setStep(1)}>
        <Ionicons name="arrow-back" size={20} color={colors.textSecondary} />
        <Text style={styles.backText}>Cambiar rol</Text>
      </TouchableOpacity>

      <View style={styles.selectedRoleBadge}>
        <Ionicons
          name={(selectedRoleConfig?.icon || 'person') as any}
          size={16}
          color={colors.primary}
        />
        <Text style={styles.selectedRoleText}>
          {selectedRoleConfig?.label}
          {selectedSubRoleLabel ? ` · ${selectedSubRoleLabel}` : ''}
        </Text>
      </View>

      <View style={styles.formContainer}>
        {formError && (
          <View style={styles.errorBanner}>
            <Ionicons name="alert-circle" size={18} color={colors.error} />
            <Text style={styles.errorBannerText}>{formError}</Text>
          </View>
        )}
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
          label="Teléfono (opcional)"
          placeholder="+58 412 123 4567"
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
          icon="call-outline"
          error={errors.phone}
        />
        <Input
          label="Contraseña"
          placeholder="Mín. 8 caracteres (ej. Xuve2026!)"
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

        {selectedRole === 'conductor' && (
          <View style={styles.vehicleVerifyBox}>
            <View style={styles.vehicleVerifyHeader}>
              <Ionicons name="shield-checkmark" size={18} color={colors.primary} />
              <Text style={styles.vehicleVerifyTitle}>Verificación del vehículo</Text>
            </View>
            <Text style={styles.vehicleVerifyHint}>
              Ingresa la placa y una foto clara de tu vehículo. Un administrador la aprobará antes de que puedas ponerte en línea.
            </Text>

            <Input
              label="Placa del vehículo"
              placeholder="Ej: AB123CD"
              value={plateNumber}
              onChangeText={(t) => setPlateNumber(t.toUpperCase())}
              autoCapitalize="characters"
              icon="car-outline"
              error={errors.plateNumber}
            />

            <Text style={styles.photoLabel}>Foto del vehículo</Text>
            {vehiclePhoto ? (
              <View style={styles.photoPreviewWrap}>
                <Image source={{ uri: vehiclePhoto.uri }} style={styles.photoPreview} resizeMode="cover" />
                <TouchableOpacity
                  style={styles.removePhotoBtn}
                  onPress={() => setVehiclePhoto(null)}
                >
                  <Ionicons name="close-circle" size={24} color={colors.error} />
                </TouchableOpacity>
              </View>
            ) : null}

            <View style={styles.photoButtonsRow}>
              <TouchableOpacity
                style={styles.photoPickBtn}
                onPress={() => handlePickPhoto('camera')}
              >
                <Ionicons name="camera-outline" size={18} color={colors.primary} />
                <Text style={styles.photoPickBtnText}>Tomar foto</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.photoPickBtn}
                onPress={() => handlePickPhoto('gallery')}
              >
                <Ionicons name="images-outline" size={18} color={colors.secondary} />
                <Text style={[styles.photoPickBtnText, { color: colors.secondary }]}>Galería</Text>
              </TouchableOpacity>
            </View>
            {errors.vehiclePhoto ? (
              <Text style={styles.photoErrorText}>{errors.vehiclePhoto}</Text>
            ) : null}
          </View>
        )}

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
          <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={24} color={colors.textSecondary} />
            <Text style={styles.backButtonText}>Volver</Text>
          </TouchableOpacity>

          <View style={styles.header}>
            <Text style={styles.title}>CREAR CUENTA</Text>
            <Text style={styles.subtitle}>
              {step === 1 ? 'Elige tu rol para comenzar' : 'Completa tu información'}
            </Text>
            <View style={styles.stepIndicator}>
              <View style={[styles.stepDot, styles.stepDotActive]} />
              <View style={[styles.stepLine, step >= 2 && styles.stepLineActive]} />
              <View style={[styles.stepDot, step >= 2 && styles.stepDotActive]} />
            </View>
          </View>

          {step === 1 ? renderStep1() : renderStep2()}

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
    container: { flex: 1, backgroundColor: colors.background },
    keyboardView: { flex: 1 },
    scrollContent: { flexGrow: 1, padding: SPACING.lg },
    backButton: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, marginBottom: SPACING.md, height: 44 },
    backButtonText: { fontSize: FONT_SIZE.md, color: colors.textSecondary },
    header: { marginBottom: SPACING.lg },
    title: { fontSize: FONT_SIZE.xxl, fontWeight: 'bold', color: colors.text, letterSpacing: 2 },
    subtitle: { fontSize: FONT_SIZE.md, color: colors.textSecondary, marginTop: SPACING.xs },
    stepIndicator: { flexDirection: 'row', alignItems: 'center', marginTop: SPACING.md },
    stepDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.border },
    stepDotActive: { backgroundColor: colors.primary },
    stepLine: { flex: 1, height: 2, backgroundColor: colors.border, maxWidth: 80 },
    stepLineActive: { backgroundColor: colors.primary },
    stepContainer: {},
    sectionTitle: { fontSize: FONT_SIZE.lg, fontWeight: '600', color: colors.text, marginBottom: SPACING.md, letterSpacing: 0.5 },
    rolesGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm, marginBottom: SPACING.lg },
    roleCard: { width: '48%', flexGrow: 1, flexBasis: '45%', padding: SPACING.md, borderRadius: BORDER_RADIUS.xl, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: 'center', gap: SPACING.xs },
    roleCardActive: { borderColor: colors.primary, borderWidth: 2, backgroundColor: colors.primary + '10' },
    roleLabel: { fontSize: FONT_SIZE.md, fontWeight: '600', color: colors.text },
    roleLabelActive: { color: colors.primary },
    roleDesc: { fontSize: FONT_SIZE.xs, color: colors.textLight, textAlign: 'center' },
    subRoleSection: { marginBottom: SPACING.lg },
    subRoleTitle: { fontSize: FONT_SIZE.sm, fontWeight: '600', color: colors.textSecondary, marginBottom: SPACING.sm, textTransform: 'uppercase', letterSpacing: 0.8 },
    subRoleRow: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
    subRoleChip: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs, paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm + 2, borderRadius: BORDER_RADIUS.full, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
    subRoleChipActive: { borderColor: colors.primary, backgroundColor: colors.primary + '18' },
    subRoleText: { fontSize: FONT_SIZE.sm, color: colors.textSecondary, fontWeight: '500' },
    subRoleTextActive: { color: colors.primary, fontWeight: '700' },
    continueButton: { marginTop: SPACING.sm },
    backToStep: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, marginBottom: SPACING.md },
    backText: { fontSize: FONT_SIZE.md, color: colors.textSecondary },
    selectedRoleBadge: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, alignSelf: 'flex-start', paddingHorizontal: SPACING.md, paddingVertical: SPACING.xs + 2, borderRadius: BORDER_RADIUS.full, backgroundColor: colors.primary + '15', borderWidth: 1, borderColor: colors.primary + '30', marginBottom: SPACING.md },
    selectedRoleText: { fontSize: FONT_SIZE.sm, fontWeight: '600', color: colors.primary },
    formContainer: { backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xxl, padding: SPACING.lg, borderWidth: 1, borderColor: colors.primary + '20', marginBottom: SPACING.lg },
    errorBanner: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, backgroundColor: colors.error + '15', borderWidth: 1, borderColor: colors.error + '40', borderRadius: BORDER_RADIUS.lg, padding: SPACING.sm + 2, marginBottom: SPACING.md },
    errorBannerText: { flex: 1, fontSize: FONT_SIZE.sm, color: colors.error, fontWeight: '500' },
    vehicleVerifyBox: {
      marginTop: SPACING.sm,
      marginBottom: SPACING.md,
      padding: SPACING.md,
      borderRadius: BORDER_RADIUS.xl,
      backgroundColor: colors.surfaceHighlight,
      borderWidth: 1,
      borderColor: colors.primary + '35',
    },
    vehicleVerifyHeader: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs, marginBottom: 4 },
    vehicleVerifyTitle: { fontSize: FONT_SIZE.md, fontWeight: '700', color: colors.text },
    vehicleVerifyHint: { fontSize: FONT_SIZE.xs, color: colors.textSecondary, lineHeight: 17, marginBottom: SPACING.md },
    photoLabel: { fontSize: FONT_SIZE.sm, fontWeight: '600', color: colors.textSecondary, marginBottom: SPACING.xs },
    photoPreviewWrap: { position: 'relative', marginBottom: SPACING.sm, borderRadius: BORDER_RADIUS.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.border },
    photoPreview: { width: '100%', height: 160, backgroundColor: colors.surface },
    removePhotoBtn: { position: 'absolute', top: 8, right: 8, backgroundColor: colors.surface, borderRadius: 12 },
    photoButtonsRow: { flexDirection: 'row', gap: SPACING.sm },
    photoPickBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 11, borderRadius: BORDER_RADIUS.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
    photoPickBtnText: { fontSize: FONT_SIZE.sm, fontWeight: '600', color: colors.primary },
    photoErrorText: { fontSize: FONT_SIZE.xs, color: colors.error, marginTop: SPACING.xs },
    registerButton: { marginTop: SPACING.sm },
    footer: { flexDirection: 'row', justifyContent: 'center', gap: SPACING.xs, paddingBottom: SPACING.xl },
    footerText: { fontSize: FONT_SIZE.md, color: colors.textSecondary },
    linkText: { fontSize: FONT_SIZE.md, color: colors.primary, fontWeight: '600' },
  });
}
