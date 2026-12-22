import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Image,
  Modal,
  Switch,
  TextInput,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../src/stores/authStore';
import { Button } from '../../src/components/ui';
import { RoleSwitcher } from '../../src/components/RoleSwitcher';
import { SPACING, FONT_SIZE, BORDER_RADIUS, type XuveColors } from '../../src/constants/theme';
import { useTheme } from '../../src/context/ThemeContext';
import api from '../../src/lib/api';
import { API_ROUTES } from '../../src/lib/api-contract';
import { authApi } from '../../src/api/auth';
import { getSafeErrorMessage, safeRenderableUrl } from '../../src/utils/security';
import { CONDUCTOR_SUB_ROLES, REPARTIDOR_SUB_ROLES } from '../../src/entities/user';

const KYC_STATUS: Record<string, { label: string; color: string; icon: string }> = {
  approved: { label: 'Verificado', color: '#4AB074', icon: 'checkmark-circle' },
  in_review: { label: 'En revisión', color: '#2EA2E5', icon: 'eye' },
  pending: { label: 'En revisión', color: '#EE921A', icon: 'time' },
  rejected: { label: 'Rechazado', color: '#F36356', icon: 'close-circle' },
  none: { label: 'Sin verificar', color: '#77706D', icon: 'alert-circle' },
};

export default function ProfileScreen() {
  const router = useRouter();
  const { user, roles, logout, refreshUser, updateUser } = useAuthStore();
  const { colors, isDark, toggleTheme } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [loggingOut, setLoggingOut] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editForm, setEditForm] = useState({ name: user?.name || '', phone: user?.phone || '' });
  const [saving, setSaving] = useState(false);

  const [showVehicleModal, setShowVehicleModal] = useState(false);
  const [vehicleForm, setVehicleForm] = useState({
    vehicle_type: '',
    plate_number: '',
    vehicle_brand: '',
    vehicle_model: '',
    vehicle_year: '',
    vehicle_color: '',
    license_category: '',
  });
  const [savingVehicle, setSavingVehicle] = useState(false);

  const [showPagoMovilModal, setShowPagoMovilModal] = useState(false);
  const [pagoMovilForm, setPagoMovilForm] = useState({ phone: '', bank: '', cedula: '' });
  const [savingPagoMovil, setSavingPagoMovil] = useState(false);

  const roleMeta = useMemo(() => {
    const map: Record<string, { label: string; color: string; icon: string }> = {
      cliente: { label: 'Cliente', color: colors.roleUser, icon: 'person' },
      conductor: { label: 'Conductor', color: colors.roleDriver, icon: 'car' },
      repartidor: { label: 'Repartidor', color: colors.roleDelivery, icon: 'bicycle' },
      comercio: { label: 'Comercio', color: colors.roleCommerce, icon: 'storefront' },
      medico: { label: 'Médico', color: colors.roleDoctor, icon: 'medical' },
      rent_owner: { label: 'Rent Owner', color: colors.roleRent, icon: 'key' },
      admin: { label: 'Administrador', color: colors.roleAdmin, icon: 'shield' },
      admin_ops: { label: 'Administrador Ops', color: colors.roleAdmin, icon: 'shield' },
      admin_kyc: { label: 'Administrador KYC', color: colors.roleAdmin, icon: 'shield' },
    };
    return map[user?.role || 'cliente'] || map.cliente;
  }, [colors, user?.role]);

  const kycInfo = KYC_STATUS[user?.kyc_status || 'none'] || KYC_STATUS.none;
  const safePicture = safeRenderableUrl(user?.picture);

  const showVehicleSection =
    user?.role === 'conductor' ||
    user?.role === 'repartidor' ||
    roles.includes('conductor') ||
    roles.includes('repartidor');

  const vehicleTypeOptions =
    user?.role === 'repartidor' ? REPARTIDOR_SUB_ROLES : CONDUCTOR_SUB_ROLES;

  const notifyMessage = (title: string, msg: string) => {
    if (Platform.OS === 'web') {
      window.alert(`${title}\n\n${msg}`);
    } else {
      Alert.alert(title, msg);
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
    } catch {
      // Ignore logout failure
    }
    if (Platform.OS === 'web') {
      try {
        (window as any).location.href = '/';
      } catch {
        router.replace('/(auth)/login');
      }
    } else {
      router.replace('/(auth)/login');
    }
  };

  const openEditModal = () => {
    setEditForm({ name: user?.name || '', phone: user?.phone || '' });
    setShowEditModal(true);
  };

  const handleSaveProfile = async () => {
    if (!editForm.name.trim()) {
      notifyMessage('Error', 'El nombre es requerido');
      return;
    }
    setSaving(true);
    try {
      const payload: { name: string; phone?: string } = {
        name: editForm.name.trim(),
      };
      if (editForm.phone.trim()) {
        payload.phone = editForm.phone.trim();
      }
      await api.patch(API_ROUTES.auth.profile, payload);
      await refreshUser();
      setShowEditModal(false);
      notifyMessage('Listo', 'Perfil actualizado correctamente');
    } catch (e: unknown) {
      notifyMessage(
        'Error',
        getSafeErrorMessage(e, 'Error al actualizar perfil', {
          401: 'Tu sesión expiró. Inicia sesión nuevamente.',
          409: 'Este número de teléfono ya está registrado en otra cuenta.',
          422: 'Revisa los datos del perfil e inténtalo de nuevo.',
        })
      );
    } finally {
      setSaving(false);
    }
  };

  const openVehicleModal = () => {
    const v = user?.vehicle;
    setVehicleForm({
      vehicle_type:
        v?.vehicle_type ||
        user?.sub_role ||
        (user?.role === 'repartidor' ? 'moto_delivery' : 'carro_particular'),
      plate_number: v?.plate_number || '',
      vehicle_brand: v?.vehicle_brand || '',
      vehicle_model: v?.vehicle_model || '',
      vehicle_year: v?.vehicle_year ? String(v.vehicle_year) : '',
      vehicle_color: v?.vehicle_color || '',
      license_category: v?.license_category || '',
    });
    setShowVehicleModal(true);
  };

  const handleSaveVehicle = async () => {
    const yearNum = vehicleForm.vehicle_year.trim()
      ? parseInt(vehicleForm.vehicle_year.trim(), 10)
      : null;
    if (yearNum !== null && (Number.isNaN(yearNum) || yearNum < 1980 || yearNum > 2100)) {
      notifyMessage('Error', 'Ingresa un año válido (entre 1980 y 2100)');
      return;
    }
    setSavingVehicle(true);
    try {
      const res = await authApi.updateDriverProfile({
        vehicle_type: vehicleForm.vehicle_type.trim() || null,
        plate_number: vehicleForm.plate_number.trim() || null,
        vehicle_brand: vehicleForm.vehicle_brand.trim() || null,
        vehicle_model: vehicleForm.vehicle_model.trim() || null,
        vehicle_year: yearNum,
        vehicle_color: vehicleForm.vehicle_color.trim() || null,
        license_category: vehicleForm.license_category.trim() || null,
      });
      if (res.user) {
        updateUser(res.user);
      } else {
        await refreshUser();
      }
      setShowVehicleModal(false);
      notifyMessage('Listo', 'Datos del vehículo actualizados');
    } catch (e: unknown) {
      notifyMessage('Error', getSafeErrorMessage(e, 'No se pudo actualizar el vehículo'));
    } finally {
      setSavingVehicle(false);
    }
  };

  const openPagoMovilModal = () => {
    setPagoMovilForm({
      phone: user?.pago_movil?.phone || user?.phone || '',
      bank: user?.pago_movil?.bank || '',
      cedula: user?.pago_movil?.cedula || '',
    });
    setShowPagoMovilModal(true);
  };

  const handleSavePagoMovil = async () => {
    setSavingPagoMovil(true);
    try {
      await authApi.updatePagoMovil({
        phone: pagoMovilForm.phone.trim() || null,
        pago_movil_bank: pagoMovilForm.bank.trim() || null,
        cedula: pagoMovilForm.cedula.trim() || null,
      });
      await refreshUser();
      setShowPagoMovilModal(false);
      notifyMessage('Listo', 'Datos de Pago Móvil actualizados');
    } catch (e: unknown) {
      notifyMessage('Error', getSafeErrorMessage(e, 'No se pudo guardar Pago Móvil'));
    } finally {
      setSavingPagoMovil(false);
    }
  };

  const vehicleSummary = user?.vehicle
    ? [user.vehicle.vehicle_brand, user.vehicle.vehicle_model, user.vehicle.plate_number]
        .filter(Boolean)
        .join(' · ') || user.vehicle.vehicle_type || 'Configurado'
    : 'Sin configurar';

  const pagoMovilSummary = user?.pago_movil?.bank
    ? `${user.pago_movil.bank} · ${user.pago_movil.phone || ''}`
    : 'Sin configurar';

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.pageTitle}>MI PERFIL</Text>

        {/* Profile Card */}
        <View style={styles.profileCard}>
          <View style={styles.avatarHeader}>
            <View style={styles.avatarWrapper}>
              {safePicture ? (
                <Image source={{ uri: safePicture }} style={styles.avatar} />
              ) : (
                <View style={styles.avatarPlaceholder}>
                  <Text style={styles.avatarLetter}>
                    {user?.name?.charAt(0)?.toUpperCase() || 'U'}
                  </Text>
                </View>
              )}
              <TouchableOpacity style={styles.editAvatarBtn} onPress={openEditModal}>
                <Ionicons name="pencil" size={14} color={colors.textOnPrimary} />
              </TouchableOpacity>
            </View>
          </View>
          <View style={styles.profileInfo}>
            <Text style={styles.profileName}>{user?.name || 'Usuario'}</Text>
            <View style={[styles.roleChip, { backgroundColor: roleMeta.color + '20' }]}>
              <Ionicons name={roleMeta.icon as any} size={14} color={roleMeta.color} />
              <Text style={[styles.roleChipText, { color: roleMeta.color }]}>
                {roleMeta.label}
              </Text>
            </View>
          </View>
          <View style={styles.statsRow}>
            <View style={styles.statItem}>
              <Ionicons name="star" size={16} color={colors.primary} />
              <Text style={styles.statVal}>{user?.avg_rating?.toFixed(1) || '5.0'}</Text>
              <Text style={styles.statLbl}>Rating ({user?.total_ratings ?? 0})</Text>
            </View>
            <View style={styles.statDiv} />
            <View style={styles.statItem}>
              <Ionicons name="time" size={16} color={colors.secondary} />
              <Text style={styles.statVal}>{user?.total_trips || 0}</Text>
              <Text style={styles.statLbl}>Servicios</Text>
            </View>
            <View style={styles.statDiv} />
            <View style={styles.statItem}>
              <Ionicons name="wallet" size={16} color={colors.success} />
              <Text style={styles.statVal}>${user?.wallet_balance?.toFixed(2) || '0.00'}</Text>
              <Text style={styles.statLbl}>Balance</Text>
            </View>
          </View>
        </View>

        {/* Role Switcher */}
        <RoleSwitcher />

        {/* Contact Details */}
        <View style={styles.detailsList}>
          <View style={styles.detailItem}>
            <View style={[styles.detailIcon, { backgroundColor: colors.success + '20' }]}>
              <Ionicons name="mail" size={18} color={colors.success} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.detailLabel}>Email</Text>
              <Text style={styles.detailValue}>{user?.email}</Text>
            </View>
          </View>
          <View style={styles.detailItem}>
            <View style={[styles.detailIcon, { backgroundColor: colors.secondary + '20' }]}>
              <Ionicons name="call" size={18} color={colors.secondary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.detailLabel}>Teléfono</Text>
              <Text style={styles.detailValue}>{user?.phone || 'No registrado'}</Text>
            </View>
          </View>
          <View style={styles.detailItem}>
            <View style={[styles.detailIcon, { backgroundColor: kycInfo.color + '20' }]}>
              <Ionicons name={kycInfo.icon as any} size={18} color={kycInfo.color} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.detailLabel}>Estado KYC</Text>
              <Text style={[styles.detailValue, { color: kycInfo.color }]}>{kycInfo.label}</Text>
            </View>
          </View>
        </View>

        {/* Menu Section 1 */}
        <View style={styles.menuSection}>
          <MenuItem icon="person-outline" label="Editar Perfil" onPress={openEditModal} />
          {showVehicleSection && (
            <MenuItem
              icon="car-sport-outline"
              label="Mi Vehículo"
              rightText={vehicleSummary}
              onPress={openVehicleModal}
            />
          )}
          <MenuItem
            icon="phone-portrait-outline"
            label="Pago Móvil"
            rightText={pagoMovilSummary}
            onPress={openPagoMovilModal}
          />
          <MenuItem
            icon="shield-checkmark-outline"
            label="Verificación KYC"
            onPress={() => router.push('/(main)/kyc')}
            rightText={kycInfo.label}
          />
          <MenuItem
            icon="notifications-outline"
            label="Notificaciones"
            onPress={() => router.push('/(main)/notifications')}
          />
        </View>

        {/* Menu Section 2 */}
        <View style={styles.menuSection}>
          <MenuItem
            icon="time-outline"
            label="Historial de Viajes"
            onPress={() => router.push('/(main)/service-history')}
          />
          <MenuItem
            icon="bag-check-outline"
            label="Mis Pedidos Market"
            onPress={() => router.push('/(main)/orders')}
          />
          <MenuItem
            icon="wallet-outline"
            label="Mi Billetera"
            onPress={() => router.push('/(main)/wallet')}
          />
          <MenuItem
            icon="cart-outline"
            label="Market"
            onPress={() => router.push('/(main)/market')}
          />
          <MenuItem
            icon="chatbubbles-outline"
            label="Chat"
            onPress={() => router.push('/(main)/chat')}
          />
        </View>

        {/* Menu Section 3 — Apariencia */}
        <View style={styles.menuSection}>
          <View style={styles.themeRow}>
            <View style={styles.themeRowLeft}>
              <Ionicons name={isDark ? 'moon' : 'sunny'} size={20} color={colors.primary} />
              <Text style={styles.themeLabel}>{isDark ? 'Modo oscuro' : 'Modo claro'}</Text>
            </View>
            <Switch
              value={isDark}
              onValueChange={toggleTheme}
              trackColor={{ false: colors.border, true: colors.primary + '80' }}
              thumbColor={isDark ? colors.primary : colors.surfaceHighlight}
            />
          </View>
        </View>

        {/* Menu Section 4 */}
        <View style={styles.menuSection}>
          <MenuItem
            icon="information-circle-outline"
            label="Acerca de Xuve"
            onPress={() =>
              notifyMessage(
                'Xuve',
                'Versión 2.0\nMovilidad & Comercio para Venezuela\n\nContacto: soporte@xuve.ve'
              )
            }
          />
          <MenuItem
            icon="help-circle-outline"
            label="Ayuda y Soporte"
            onPress={() =>
              notifyMessage(
                'Soporte Xuve',
                'Para soporte contacta:\nWhatsApp: +58 412-000-0000\nEmail: soporte@xuve.ve'
              )
            }
          />
        </View>

        {/* Logout */}
        <TouchableOpacity
          style={styles.logoutBtn}
          onPress={handleLogout}
          disabled={loggingOut}
          accessibilityRole="button"
          accessibilityLabel="Cerrar Sesión"
        >
          {loggingOut ? (
            <ActivityIndicator size="small" color={colors.error} />
          ) : (
            <>
              <Ionicons name="log-out-outline" size={20} color={colors.error} />
              <Text style={styles.logoutText}>CERRAR SESIÓN</Text>
            </>
          )}
        </TouchableOpacity>

        <Text style={styles.versionText}>Xuve v2.0</Text>
      </ScrollView>

      {/* Edit Profile Modal */}
      <Modal
        visible={showEditModal}
        animationType="slide"
        transparent
        onRequestClose={() => setShowEditModal(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior="padding"
          keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 24}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Editar Perfil</Text>
              <TouchableOpacity onPress={() => setShowEditModal(false)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>

            <Text style={styles.inputLabel}>Nombre</Text>
            <TextInput
              style={styles.input}
              value={editForm.name}
              onChangeText={(t) => setEditForm((p) => ({ ...p, name: t }))}
              placeholder="Tu nombre"
              placeholderTextColor={colors.textLight}
            />

            <Text style={styles.inputLabel}>Teléfono</Text>
            <TextInput
              style={styles.input}
              value={editForm.phone}
              onChangeText={(t) => setEditForm((p) => ({ ...p, phone: t }))}
              placeholder="+58 412-000-0000"
              placeholderTextColor={colors.textLight}
              keyboardType="phone-pad"
            />

            <Button
              title={saving ? 'Guardando...' : 'GUARDAR CAMBIOS'}
              onPress={handleSaveProfile}
              loading={saving}
              style={{ marginTop: SPACING.lg }}
            />
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Vehicle Profile Modal (Conductor / Repartidor) */}
      <Modal
        visible={showVehicleModal}
        animationType="slide"
        transparent
        onRequestClose={() => setShowVehicleModal(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior="padding"
          keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 24}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Perfil de Vehículo</Text>
              <TouchableOpacity onPress={() => setShowVehicleModal(false)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <Text style={styles.inputLabel}>Tipo de vehículo</Text>
              <View style={styles.chipRow}>
                {vehicleTypeOptions.map((opt) => {
                  const active = vehicleForm.vehicle_type === opt.id;
                  return (
                    <TouchableOpacity
                      key={opt.id}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => setVehicleForm((p) => ({ ...p, vehicle_type: opt.id }))}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.inputLabel}>Placa</Text>
              <TextInput
                style={styles.input}
                value={vehicleForm.plate_number}
                onChangeText={(t) => setVehicleForm((p) => ({ ...p, plate_number: t }))}
                placeholder="ABC-123"
                placeholderTextColor={colors.textLight}
                autoCapitalize="characters"
              />

              <View style={styles.twoColRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>Marca</Text>
                  <TextInput
                    style={styles.input}
                    value={vehicleForm.vehicle_brand}
                    onChangeText={(t) => setVehicleForm((p) => ({ ...p, vehicle_brand: t }))}
                    placeholder="Toyota, Bera..."
                    placeholderTextColor={colors.textLight}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>Modelo</Text>
                  <TextInput
                    style={styles.input}
                    value={vehicleForm.vehicle_model}
                    onChangeText={(t) => setVehicleForm((p) => ({ ...p, vehicle_model: t }))}
                    placeholder="Corolla, SBR..."
                    placeholderTextColor={colors.textLight}
                  />
                </View>
              </View>

              <View style={styles.twoColRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>Año</Text>
                  <TextInput
                    style={styles.input}
                    value={vehicleForm.vehicle_year}
                    onChangeText={(t) => setVehicleForm((p) => ({ ...p, vehicle_year: t }))}
                    placeholder="2022"
                    placeholderTextColor={colors.textLight}
                    keyboardType="numeric"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>Color</Text>
                  <TextInput
                    style={styles.input}
                    value={vehicleForm.vehicle_color}
                    onChangeText={(t) => setVehicleForm((p) => ({ ...p, vehicle_color: t }))}
                    placeholder="Blanco, Negro..."
                    placeholderTextColor={colors.textLight}
                  />
                </View>
              </View>

              <Text style={styles.inputLabel}>Categoría de licencia</Text>
              <View style={styles.chipRow}>
                {['2da', '3ra', '5ta'].map((cat) => {
                  const active = vehicleForm.license_category === cat;
                  return (
                    <TouchableOpacity
                      key={cat}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => setVehicleForm((p) => ({ ...p, license_category: cat }))}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>{cat}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Button
                title={savingVehicle ? 'Guardando...' : 'GUARDAR VEHÍCULO'}
                onPress={handleSaveVehicle}
                loading={savingVehicle}
                style={{ marginTop: SPACING.lg, marginBottom: SPACING.lg }}
              />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Pago Móvil Modal */}
      <Modal
        visible={showPagoMovilModal}
        animationType="slide"
        transparent
        onRequestClose={() => setShowPagoMovilModal(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior="padding"
          keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 24}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Mi Pago Móvil</Text>
              <TouchableOpacity onPress={() => setShowPagoMovilModal(false)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <Text style={styles.inputLabel}>Teléfono</Text>
              <TextInput
                style={styles.input}
                value={pagoMovilForm.phone}
                onChangeText={(t) => setPagoMovilForm((p) => ({ ...p, phone: t }))}
                placeholder="04121234567"
                placeholderTextColor={colors.textLight}
                keyboardType="phone-pad"
              />
              <Text style={styles.inputLabel}>Banco</Text>
              <TextInput
                style={styles.input}
                value={pagoMovilForm.bank}
                onChangeText={(t) => setPagoMovilForm((p) => ({ ...p, bank: t }))}
                placeholder="Banesco, Provincial, Mercantil..."
                placeholderTextColor={colors.textLight}
              />
              <Text style={styles.inputLabel}>Cédula</Text>
              <TextInput
                style={styles.input}
                value={pagoMovilForm.cedula}
                onChangeText={(t) => setPagoMovilForm((p) => ({ ...p, cedula: t }))}
                placeholder="V-12345678"
                placeholderTextColor={colors.textLight}
              />
              <Button
                title={savingPagoMovil ? 'Guardando...' : 'GUARDAR PAGO MÓVIL'}
                onPress={handleSavePagoMovil}
                loading={savingPagoMovil}
                style={{ marginTop: SPACING.lg, marginBottom: SPACING.lg }}
              />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

function MenuItem({
  icon,
  label,
  onPress,
  rightText,
  color,
}: {
  icon: string;
  label: string;
  onPress: () => void;
  rightText?: string;
  color?: string;
}) {
  const { colors } = useTheme();
  const c = color ?? colors.text;
  return (
    <TouchableOpacity
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: SPACING.md,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        minHeight: 52,
      }}
      onPress={onPress}
      activeOpacity={0.6}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACING.md, flex: 1 }}>
        <Ionicons name={icon as any} size={20} color={c} />
        <Text style={{ fontSize: FONT_SIZE.md, color: c }}>{label}</Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, maxWidth: '48%' }}>
        {rightText ? (
          <Text style={{ fontSize: FONT_SIZE.xs, color: colors.textSecondary }} numberOfLines={1}>
            {rightText}
          </Text>
        ) : null}
        <Ionicons name="chevron-forward" size={18} color={colors.textLight} />
      </View>
    </TouchableOpacity>
  );
}

function makeStyles(colors: XuveColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    scroll: { flex: 1 },
    scrollContent: { padding: SPACING.md, paddingBottom: 100 },
    pageTitle: { fontSize: FONT_SIZE.xxl, fontWeight: 'bold', color: colors.text, letterSpacing: 2, marginBottom: SPACING.md },
    profileCard: { backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xxl, overflow: 'hidden', borderWidth: 1, borderColor: colors.border, marginBottom: SPACING.md },
    avatarHeader: { height: 100, backgroundColor: colors.primary + '15', justifyContent: 'flex-end', alignItems: 'center' },
    avatarWrapper: { position: 'absolute', bottom: -36 },
    avatar: { width: 72, height: 72, borderRadius: 36, borderWidth: 3, borderColor: colors.surface },
    avatarPlaceholder: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.primary, justifyContent: 'center', alignItems: 'center', borderWidth: 3, borderColor: colors.surface },
    avatarLetter: { fontSize: FONT_SIZE.xxl, fontWeight: 'bold', color: colors.textOnPrimary },
    editAvatarBtn: { position: 'absolute', bottom: 0, right: 0, width: 28, height: 28, borderRadius: 14, backgroundColor: colors.primary, justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: colors.surface },
    profileInfo: { alignItems: 'center', paddingTop: 44, paddingBottom: SPACING.md },
    profileName: { fontSize: FONT_SIZE.xl, fontWeight: 'bold', color: colors.text },
    roleChip: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: SPACING.sm, paddingHorizontal: SPACING.md, paddingVertical: SPACING.xs, borderRadius: BORDER_RADIUS.full },
    roleChipText: { fontSize: FONT_SIZE.sm, fontWeight: '600' },
    statsRow: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: colors.border },
    statItem: { flex: 1, alignItems: 'center', paddingVertical: SPACING.md },
    statDiv: { width: 1, backgroundColor: colors.border },
    statVal: { fontSize: FONT_SIZE.lg, fontWeight: 'bold', color: colors.text, marginTop: 4 },
    statLbl: { fontSize: 10, color: colors.textLight, marginTop: 2 },
    detailsList: { gap: SPACING.sm, marginBottom: SPACING.md },
    detailItem: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, backgroundColor: colors.surface, padding: SPACING.md, borderRadius: BORDER_RADIUS.xl, borderWidth: 1, borderColor: colors.border },
    detailIcon: { width: 40, height: 40, borderRadius: 20, justifyContent: 'center', alignItems: 'center' },
    detailLabel: { fontSize: FONT_SIZE.xs, color: colors.textLight },
    detailValue: { fontSize: FONT_SIZE.md, color: colors.text, marginTop: 2 },
    menuSection: { backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, borderWidth: 1, borderColor: colors.border, overflow: 'hidden', marginBottom: SPACING.md },
    logoutBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACING.sm, marginTop: SPACING.md, paddingVertical: SPACING.md, borderRadius: BORDER_RADIUS.xl, borderWidth: 1.5, borderColor: colors.error + '40' },
    logoutText: { fontSize: FONT_SIZE.md, fontWeight: '700', color: colors.error, letterSpacing: 1 },
    versionText: { textAlign: 'center', fontSize: FONT_SIZE.sm, color: colors.textLight, marginTop: SPACING.lg, letterSpacing: 1 },
    modalOverlay: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
    modalContent: { backgroundColor: colors.surface, borderTopLeftRadius: BORDER_RADIUS.xxl, borderTopRightRadius: BORDER_RADIUS.xxl, padding: SPACING.lg, maxHeight: '88%', borderWidth: 1, borderColor: colors.border },
    modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: SPACING.md },
    modalTitle: { fontSize: FONT_SIZE.xl, fontWeight: 'bold', color: colors.text },
    inputLabel: { fontSize: FONT_SIZE.sm, color: colors.textSecondary, marginBottom: SPACING.xs, marginTop: SPACING.md },
    input: { backgroundColor: colors.surfaceHighlight, borderWidth: 1, borderColor: colors.border, borderRadius: BORDER_RADIUS.lg, padding: SPACING.md, fontSize: FONT_SIZE.md, color: colors.text, minHeight: 48 },
    twoColRow: { flexDirection: 'row', gap: SPACING.sm },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
    chip: { paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm, borderRadius: BORDER_RADIUS.full, backgroundColor: colors.surfaceHighlight, borderWidth: 1, borderColor: colors.border },
    chipActive: { borderColor: colors.primary, backgroundColor: colors.primary + '18' },
    chipText: { fontSize: FONT_SIZE.sm, color: colors.textSecondary, fontWeight: '500' },
    chipTextActive: { color: colors.primary, fontWeight: '700' },
    themeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: SPACING.md, minHeight: 52 },
    themeRowLeft: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
    themeLabel: { fontSize: FONT_SIZE.md, color: colors.text },
  });
}
