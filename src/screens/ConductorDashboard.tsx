import React, { useState, useEffect, useMemo } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  RefreshControl, Alert, Switch, TextInput, ActivityIndicator, Image,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { useAuthStore } from '../stores/authStore';
import { SPACING, FONT_SIZE, BORDER_RADIUS, type XuveColors } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import api from '../lib/api';
import { API_ROUTES } from '../lib/api-contract';
import { getSafeErrorMessage } from '../utils/security';

const VEHICLE_TYPES = [
  { id: 'carro_particular', label: 'Carro Particular', icon: 'car' },
  { id: 'taxi_linea', label: 'Taxi de Línea', icon: 'car-sport' },
  { id: 'mototaxi', label: 'Mototaxi', icon: 'bicycle' },
] as const;

interface DriverSetupData {
  vehicleType: string;
  plate: string;
  licensePhotoUri: string;
}

const DRIVER_SETUP_KEY_PREFIX = 'xuve_driver_setup_';

export default function ConductorDashboard() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user, refreshUser } = useAuthStore();

  const [loadingSetup, setLoadingSetup] = useState(true);
  const [driverSetup, setDriverSetup] = useState<DriverSetupData | null>(null);
  const [editingSetup, setEditingSetup] = useState(false);

  const [vehicleType, setVehicleType] = useState<string>('carro_particular');
  const [plate, setPlate] = useState('');
  const [licensePhotoUri, setLicensePhotoUri] = useState('');
  const [savingSetup, setSavingSetup] = useState(false);

  const [isOnline, setIsOnline] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [togglingOnline, setTogglingOnline] = useState(false);
  const [pendingRequests, setPendingRequests] = useState<any[]>([]);
  const todayEarnings = 0;
  const todayTrips = 0;

  const availableBalance = (user?.wallet_balance || 0) - (user?.wallet_held || 0);
  const setupStorageKey = `${DRIVER_SETUP_KEY_PREFIX}${user?.user_id || 'default'}`;

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(setupStorageKey);
        if (raw && active) {
          const parsed = JSON.parse(raw) as DriverSetupData;
          if (parsed.vehicleType && parsed.plate && parsed.licensePhotoUri) {
            setDriverSetup(parsed);
            setVehicleType(parsed.vehicleType);
            setPlate(parsed.plate);
            setLicensePhotoUri(parsed.licensePhotoUri);
          }
        }
      } catch {
        // Ignore storage errors
      } finally {
        if (active) setLoadingSetup(false);
      }
    })();
    return () => { active = false; };
  }, [setupStorageKey]);

  const fetchPendingRequests = async () => {
    try {
      const res = await api.get(API_ROUTES.services.driverPending);
      setPendingRequests(res.data || []);
    } catch {}
  };

  useEffect(() => {
    if (driverSetup) {
      fetchPendingRequests();
    }
  }, [driverSetup]);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([fetchPendingRequests(), refreshUser()]);
    setRefreshing(false);
  };

  const handlePickLicensePhoto = async () => {
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permiso requerido', 'Necesitamos acceso a tu galería para subir la foto de tu licencia.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.75,
      });
      if (!result.canceled && result.assets[0]?.uri) {
        setLicensePhotoUri(result.assets[0].uri);
      }
    } catch {
      Alert.alert('Error', 'No se pudo seleccionar la imagen.');
    }
  };

  const handleSaveDriverSetup = async () => {
    const cleanPlate = plate.trim().toUpperCase();
    if (!vehicleType) {
      Alert.alert('Falta información', 'Selecciona el tipo de vehículo.');
      return;
    }
    if (cleanPlate.length < 4) {
      Alert.alert('Placa inválida', 'Ingresa la placa de tu vehículo (mínimo 4 caracteres).');
      return;
    }
    if (!licensePhotoUri) {
      Alert.alert('Foto requerida', 'Sube una foto de tu licencia o identificación de conducir.');
      return;
    }

    setSavingSetup(true);
    try {
      const nextSetup: DriverSetupData = {
        vehicleType,
        plate: cleanPlate,
        licensePhotoUri,
      };
      await AsyncStorage.setItem(setupStorageKey, JSON.stringify(nextSetup));
      setDriverSetup(nextSetup);
      setEditingSetup(false);
      Alert.alert('Cuenta configurada', 'Ya puedes conectarte y ver los viajes disponibles.');
    } catch {
      Alert.alert('Error', 'No se pudo guardar la configuración de tu cuenta.');
    } finally {
      setSavingSetup(false);
    }
  };

  const toggleOnline = async () => {
    setTogglingOnline(true);
    try {
      if (!isOnline) {
        let coords = { latitude: 9.3665, longitude: -70.4368 };
        try {
          const { status } = await Location.requestForegroundPermissionsAsync();
          if (status === 'granted') {
            const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
            coords = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
          }
        } catch {
          // Fallback to default Trujillo coordinates if GPS fails
        }
        await api.post(API_ROUTES.services.providerAvailability, { is_available: true, location: coords });
        setIsOnline(true);
        fetchPendingRequests();
        Alert.alert('En línea', '¡Estás recibiendo solicitudes de viaje!');
      } else {
        await api.post(API_ROUTES.services.providerAvailability, { is_available: false });
        setIsOnline(false);
      }
      await refreshUser();
    } catch (error: any) {
      Alert.alert('Error', getSafeErrorMessage(error, 'Error al cambiar estado', {
        400: 'No se pudo actualizar tu disponibilidad.',
        402: 'Se requiere suscripción activa para conectarse.',
        403: 'Tu cuenta no tiene permisos para esta acción.',
        422: 'Revisa tu ubicación e inténtalo de nuevo.',
      }));
    } finally { setTogglingOnline(false); }
  };

  const acceptRequest = async (serviceId: string) => {
    try {
      await api.post(API_ROUTES.services.accept(serviceId));
      Alert.alert('Aceptado', '¡Viaje aceptado!');
      fetchPendingRequests();
    } catch (error: any) {
      Alert.alert('Error', getSafeErrorMessage(error, 'Error al aceptar', {
        400: 'No se pudo aceptar esta solicitud.',
        409: 'La solicitud cambió de estado.',
        422: 'La solicitud no es válida.',
      }));
    }
  };

  const rejectRequest = (serviceId: string) => {
    setPendingRequests((prev) => prev.filter((r) => r.service_id !== serviceId));
  };

  if (loadingSetup) {
    return (
      <View style={styles.loadingWrap}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const showSetupForm = !driverSetup || editingSetup;
  const vehicleLabel =
    VEHICLE_TYPES.find((v) => v.id === driverSetup?.vehicleType)?.label || 'Vehículo';

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      showsVerticalScrollIndicator={false}
    >
      {/* Status Header */}
      <View style={styles.statusHeader}>
        <View>
          <Text style={styles.roleLabel}>SOCIO CONDUCTOR</Text>
          <Text style={styles.userName}>{user?.name}</Text>
          <View style={styles.ratingRow}>
            <Ionicons name="star" size={14} color="#F59E0B" />
            <Text style={styles.ratingText}>{user?.avg_rating?.toFixed(1) || '5.0'}</Text>
          </View>
        </View>
        {!showSetupForm && (
          <View style={styles.onlineToggle}>
            <Text style={[styles.onlineLabel, { color: isOnline ? colors.primary : colors.accent }]}>
              {isOnline ? 'EN LÍNEA' : 'DESCONECTADO'}
            </Text>
            <Switch
              value={isOnline}
              onValueChange={toggleOnline}
              disabled={togglingOnline}
              trackColor={{ false: colors.border, true: colors.primary + '40' }}
              thumbColor={isOnline ? colors.primary : colors.textLight}
            />
          </View>
        )}
      </View>

      {showSetupForm ? (
        <View style={styles.setupCard}>
          <Text style={styles.setupTitle}>CONFIGURAR CUENTA DE CONDUCTOR</Text>
          <Text style={styles.setupDesc}>
            Completa los datos de tu vehículo y licencia para ver y aceptar los viajes disponibles.
          </Text>

          <Text style={styles.inputLabel}>Tipo de vehículo</Text>
          <View style={styles.vehicleGrid}>
            {VEHICLE_TYPES.map((vt) => {
              const active = vehicleType === vt.id;
              return (
                <TouchableOpacity
                  key={vt.id}
                  style={[styles.vehicleChip, active && styles.vehicleChipActive]}
                  onPress={() => setVehicleType(vt.id)}
                >
                  <Ionicons
                    name={vt.icon as any}
                    size={18}
                    color={active ? colors.primary : colors.textSecondary}
                  />
                  <Text style={[styles.vehicleChipText, active && styles.vehicleChipTextActive]}>
                    {vt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.inputLabel}>Placa del vehículo</Text>
          <TextInput
            style={styles.textInput}
            placeholder="Ej. AB123CD"
            placeholderTextColor={colors.textLight}
            autoCapitalize="characters"
            value={plate}
            onChangeText={setPlate}
          />

          <Text style={styles.inputLabel}>Foto de licencia / identificación de conducir</Text>
          <TouchableOpacity style={styles.photoPickerBtn} onPress={handlePickLicensePhoto}>
            {licensePhotoUri ? (
              <Image source={{ uri: licensePhotoUri }} style={styles.photoPreview} />
            ) : (
              <View style={styles.photoPlaceholder}>
                <Ionicons name="camera-outline" size={28} color={colors.primary} />
                <Text style={styles.photoPlaceholderText}>Subir foto de licencia de conducir</Text>
              </View>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.saveBtn, savingSetup && { opacity: 0.7 }]}
            disabled={savingSetup}
            onPress={handleSaveDriverSetup}
          >
            {savingSetup ? (
              <ActivityIndicator size="small" color={colors.textOnPrimary} />
            ) : (
              <Text style={styles.saveBtnText}>GUARDAR Y VER VIAJES</Text>
            )}
          </TouchableOpacity>

          {driverSetup && (
            <TouchableOpacity style={styles.cancelEditBtn} onPress={() => setEditingSetup(false)}>
              <Text style={styles.cancelEditText}>Cancelar</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : (
        <>
          {/* Resumen del vehículo configurado */}
          <TouchableOpacity style={styles.vehicleSummaryCard} onPress={() => setEditingSetup(true)}>
            <View style={styles.vehicleSummaryIcon}>
              <Ionicons name="car" size={20} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.vehicleSummaryTitle}>{vehicleLabel} · Placa {driverSetup.plate}</Text>
              <Text style={styles.vehicleSummarySub}>Licencia de conducir cargada</Text>
            </View>
            <View style={styles.editBadge}>
              <Text style={styles.editBadgeText}>Editar</Text>
            </View>
          </TouchableOpacity>

          {/* Map placeholder */}
          <View style={styles.mapPlaceholder}>
            <View style={[styles.statusDot, { backgroundColor: isOnline ? colors.primary : colors.accent }]} />
            <Ionicons name="navigate-circle" size={64} color={isOnline ? colors.primary + '50' : colors.textLight + '30'} />
            <Text style={styles.mapText}>{isOnline ? 'Buscando pasajeros...' : 'Conéctate para recibir viajes'}</Text>
          </View>

          {/* Stats Cards */}
          <View style={styles.statsRow}>
            <View style={styles.statCard}>
              <Ionicons name="car" size={20} color={colors.primary} />
              <Text style={styles.statValue}>{todayTrips}</Text>
              <Text style={styles.statLabel}>Viajes hoy</Text>
            </View>
            <View style={styles.statCard}>
              <Ionicons name="cash" size={20} color={colors.primary} />
              <Text style={styles.statValue}>${todayEarnings.toFixed(2)}</Text>
              <Text style={styles.statLabel}>Ganancias</Text>
            </View>
            <View style={styles.statCard}>
              <Ionicons name="wallet" size={20} color={colors.secondary} />
              <Text style={styles.statValue}>${availableBalance.toFixed(2)}</Text>
              <Text style={styles.statLabel}>Balance</Text>
            </View>
          </View>

          {/* Pending Requests */}
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>VIAJES DISPONIBLES</Text>
            <TouchableOpacity onPress={fetchPendingRequests}>
              <Text style={styles.refreshLink}>Actualizar</Text>
            </TouchableOpacity>
          </View>
          {pendingRequests.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons name="car-outline" size={40} color={colors.textLight} />
              <Text style={styles.emptyText}>
                {isOnline ? 'No hay solicitudes de viaje en este momento' : 'Conéctate para ver los viajes que te piden'}
              </Text>
            </View>
          ) : (
            pendingRequests.map((req: any) => (
              <View key={req.service_id} style={styles.requestCard}>
                <View style={styles.requestInfo}>
                  <View style={styles.requestRow}>
                    <View style={[styles.dot, { backgroundColor: colors.primary }]} />
                    <Text style={styles.requestAddress} numberOfLines={1}>
                      {req.pickup_address || `${(req.pickup_lat ?? 0).toFixed(4)}, ${(req.pickup_lng ?? 0).toFixed(4)}`}
                    </Text>
                  </View>
                  <View style={styles.dividerLine} />
                  <View style={styles.requestRow}>
                    <View style={[styles.dot, { backgroundColor: colors.accent }]} />
                    <Text style={styles.requestAddress} numberOfLines={1}>
                      {req.dropoff_address || `${(req.dropoff_lat ?? 0).toFixed(4)}, ${(req.dropoff_lng ?? 0).toFixed(4)}`}
                    </Text>
                  </View>
                  <View style={styles.requestMeta}>
                    <Text style={styles.requestFare}>${(req.fare ?? req.estimated_fare ?? 0).toFixed(2)}</Text>
                    <Text style={styles.requestType}>{req.vehicle_preference || req.service_type || 'ride'}</Text>
                  </View>
                </View>
                <View style={styles.requestActions}>
                  <TouchableOpacity style={styles.acceptBtn} onPress={() => acceptRequest(req.service_id)}>
                    <Ionicons name="checkmark" size={22} color={colors.textOnPrimary} />
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.rejectBtn} onPress={() => rejectRequest(req.service_id)}>
                    <Ionicons name="close" size={22} color={colors.accent} />
                  </TouchableOpacity>
                </View>
              </View>
            ))
          )}

          {/* Quick Actions */}
          <Text style={[styles.sectionTitle, { marginTop: SPACING.lg }]}>ACCIONES RAPIDAS</Text>
          <View style={styles.quickActionsRow}>
            <TouchableOpacity style={styles.quickAction} onPress={() => router.push('/(main)/service-history')}>
              <Ionicons name="time" size={20} color={colors.secondary} />
              <Text style={styles.quickActionText}>Historial</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.quickAction} onPress={() => router.push('/(main)/chat')}>
              <Ionicons name="chatbubbles" size={20} color={colors.primary} />
              <Text style={styles.quickActionText}>Chat</Text>
            </TouchableOpacity>
          </View>
        </>
      )}
    </ScrollView>
  );
}

function makeStyles(colors: XuveColors) {
  return StyleSheet.create({
    container:        { flex: 1, backgroundColor: colors.background },
    loadingWrap:      { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background },
    scrollContent:    { padding: SPACING.md, paddingBottom: 100 },
    statusHeader:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: SPACING.md },
    roleLabel:        { fontSize: FONT_SIZE.xs, color: colors.primary, fontWeight: '700', letterSpacing: 2 },
    userName:         { fontSize: FONT_SIZE.xl, fontWeight: 'bold', color: colors.text },
    ratingRow:        { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
    ratingText:       { fontSize: FONT_SIZE.sm, color: '#F59E0B' },
    onlineToggle:     { alignItems: 'center', gap: SPACING.xs },
    onlineLabel:      { fontSize: FONT_SIZE.xs, fontWeight: '700', letterSpacing: 1 },
    setupCard:        { backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xxl, borderWidth: 1, borderColor: colors.primary + '30', padding: SPACING.lg, marginBottom: SPACING.lg },
    setupTitle:       { fontSize: FONT_SIZE.md, fontWeight: '700', color: colors.text, letterSpacing: 0.5 },
    setupDesc:        { fontSize: FONT_SIZE.sm, color: colors.textSecondary, marginTop: 4, marginBottom: SPACING.md, lineHeight: 20 },
    inputLabel:       { fontSize: FONT_SIZE.xs, fontWeight: '600', color: colors.textSecondary, marginBottom: 6, marginTop: SPACING.sm },
    vehicleGrid:      { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.xs, marginBottom: SPACING.xs },
    vehicleChip:      { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 10, borderRadius: BORDER_RADIUS.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background },
    vehicleChipActive:{ borderColor: colors.primary, backgroundColor: colors.primary + '1A' },
    vehicleChipText:  { fontSize: FONT_SIZE.xs, fontWeight: '600', color: colors.textSecondary },
    vehicleChipTextActive: { color: colors.primary },
    textInput:        { backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border, borderRadius: BORDER_RADIUS.lg, paddingHorizontal: SPACING.md, paddingVertical: 12, color: colors.text, fontSize: FONT_SIZE.md },
    photoPickerBtn:   { borderRadius: BORDER_RADIUS.xl, borderWidth: 1, borderColor: colors.border, borderStyle: 'dashed', overflow: 'hidden', backgroundColor: colors.background, minHeight: 140, justifyContent: 'center', alignItems: 'center' },
    photoPlaceholder: { alignItems: 'center', gap: SPACING.xs, padding: SPACING.lg },
    photoPlaceholderText: { fontSize: FONT_SIZE.sm, color: colors.textSecondary, textAlign: 'center' },
    photoPreview:     { width: '100%', height: 180, resizeMode: 'cover' },
    saveBtn:          { backgroundColor: colors.primary, borderRadius: BORDER_RADIUS.lg, paddingVertical: 14, alignItems: 'center', marginTop: SPACING.lg },
    saveBtnText:      { color: colors.textOnPrimary, fontSize: FONT_SIZE.md, fontWeight: '700', letterSpacing: 0.5 },
    cancelEditBtn:    { alignItems: 'center', paddingVertical: SPACING.md },
    cancelEditText:   { fontSize: FONT_SIZE.sm, color: colors.textSecondary, fontWeight: '600' },
    vehicleSummaryCard: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, borderWidth: 1, borderColor: colors.primary + '40', padding: SPACING.md, marginBottom: SPACING.md },
    vehicleSummaryIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primary + '1A', alignItems: 'center', justifyContent: 'center' },
    vehicleSummaryTitle:{ fontSize: FONT_SIZE.sm, fontWeight: '700', color: colors.text },
    vehicleSummarySub:  { fontSize: FONT_SIZE.xs, color: colors.textSecondary, marginTop: 2 },
    editBadge:          { backgroundColor: colors.primary + '20', paddingHorizontal: 10, paddingVertical: 5, borderRadius: BORDER_RADIUS.full },
    editBadgeText:      { fontSize: FONT_SIZE.xs, fontWeight: '700', color: colors.primary },
    mapPlaceholder:   { height: 160, backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xxl, borderWidth: 1, borderColor: colors.border, justifyContent: 'center', alignItems: 'center', marginBottom: SPACING.md, position: 'relative' },
    statusDot:        { width: 12, height: 12, borderRadius: 6, position: 'absolute', top: SPACING.md, right: SPACING.md },
    mapText:          { fontSize: FONT_SIZE.sm, color: colors.textSecondary, marginTop: SPACING.sm },
    statsRow:         { flexDirection: 'row', gap: SPACING.sm, marginBottom: SPACING.lg },
    statCard:         { flex: 1, backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, padding: SPACING.md, borderWidth: 1, borderColor: colors.border, alignItems: 'center', gap: SPACING.xs },
    statValue:        { fontSize: FONT_SIZE.xl, fontWeight: 'bold', color: colors.text },
    statLabel:        { fontSize: FONT_SIZE.xs, color: colors.textLight },
    sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: SPACING.md },
    sectionTitle:     { fontSize: FONT_SIZE.sm, fontWeight: '700', color: colors.textSecondary, letterSpacing: 1 },
    refreshLink:      { fontSize: FONT_SIZE.xs, fontWeight: '700', color: colors.primary },
    emptyBox:         { backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, borderWidth: 1, borderColor: colors.border, padding: SPACING.xl, alignItems: 'center', gap: SPACING.sm },
    emptyText:        { fontSize: FONT_SIZE.md, color: colors.textLight, textAlign: 'center' },
    requestCard:      { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, borderWidth: 1, borderColor: colors.border, padding: SPACING.md, marginBottom: SPACING.sm },
    requestInfo:      { flex: 1 },
    requestRow:       { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
    dot:              { width: 10, height: 10, borderRadius: 5 },
    dividerLine:      { width: 2, height: 16, backgroundColor: colors.border, marginLeft: 4, marginVertical: 2 },
    requestAddress:   { flex: 1, fontSize: FONT_SIZE.sm, color: colors.text },
    requestMeta:      { flexDirection: 'row', justifyContent: 'space-between', marginTop: SPACING.sm },
    requestFare:      { fontSize: FONT_SIZE.lg, fontWeight: 'bold', color: colors.primary },
    requestType:      { fontSize: FONT_SIZE.sm, color: colors.textSecondary },
    requestActions:   { justifyContent: 'center', gap: SPACING.sm, marginLeft: SPACING.md },
    acceptBtn:        { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primary, justifyContent: 'center', alignItems: 'center' },
    rejectBtn:        { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.accent + '20', borderWidth: 1, borderColor: colors.accent, justifyContent: 'center', alignItems: 'center' },
    quickActionsRow:  { flexDirection: 'row', gap: SPACING.sm, marginBottom: SPACING.lg },
    quickAction:      { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, borderWidth: 1, borderColor: colors.border, paddingVertical: SPACING.md },
    quickActionText:  { fontSize: FONT_SIZE.sm, fontWeight: '600', color: colors.textSecondary },
  });
}
