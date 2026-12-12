import React, { useState, useEffect, useMemo } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  RefreshControl, Alert, Switch, Modal, TextInput, ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../stores/authStore';
import { SPACING, FONT_SIZE, BORDER_RADIUS, type XuveColors } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import * as Location from 'expo-location';
import api from '../lib/api';
import { API_ROUTES } from '../lib/api-contract';
import { getSafeErrorMessage } from '../utils/security';

export default function ConductorDashboard() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user, refreshUser } = useAuthStore();
  const [isOnline, setIsOnline] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [togglingOnline, setTogglingOnline] = useState(false);
  const [pendingRequests, setPendingRequests] = useState<any[]>([]);
  const [showPagoMovilModal, setShowPagoMovilModal] = useState(false);
  const [savingPagoMovil, setSavingPagoMovil] = useState(false);
  const [pagoMovilBank, setPagoMovilBank] = useState('');
  const [pagoMovilCedula, setPagoMovilCedula] = useState('');
  const [pagoMovilPhone, setPagoMovilPhone] = useState(user?.phone || '');
  const [pagoMovilConfigured, setPagoMovilConfigured] = useState(false);
  const todayEarnings = 0;
  const todayTrips = 0;

  const availableBalance = (user?.wallet_balance || 0) - (user?.wallet_held || 0);

  const fetchPendingRequests = async () => {
    try {
      const res = await api.get(API_ROUTES.services.driverPending);
      setPendingRequests(res.data || []);
    } catch {}
  };

  useEffect(() => { fetchPendingRequests(); }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([fetchPendingRequests(), refreshUser()]);
    setRefreshing(false);
  };

  const toggleOnline = async () => {
    setTogglingOnline(true);
    try {
      if (!isOnline) {
        const { status } = await Location.requestForegroundPermissionsAsync();
        let coords = { latitude: 0, longitude: 0 };
        if (status === 'granted') {
          const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
          coords = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
        }
        await api.post(API_ROUTES.services.providerAvailability, { is_available: true, location: coords });
        setIsOnline(true);
        Alert.alert('En línea', '¡Estás recibiendo solicitudes!');
      } else {
        await api.post(API_ROUTES.services.providerAvailability, { is_available: false });
        setIsOnline(false);
      }
      await refreshUser();
    } catch (error: any) {
      Alert.alert('Error', getSafeErrorMessage(error, 'Error al cambiar estado', {
        400: 'No se pudo actualizar tu disponibilidad.',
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

  const openPagoMovilModal = () => {
    setPagoMovilPhone(pagoMovilPhone || user?.phone || '');
    setShowPagoMovilModal(true);
  };

  const savePagoMovil = async () => {
    if (!pagoMovilBank.trim() || !pagoMovilCedula.trim() || !pagoMovilPhone.trim()) {
      Alert.alert('Campos requeridos', 'Completa banco, cédula/RIF y teléfono de Pago Móvil.');
      return;
    }
    setSavingPagoMovil(true);
    try {
      await api.patch(API_ROUTES.profile.pagoMovil, {
        pago_movil_bank: pagoMovilBank.trim(),
        cedula: pagoMovilCedula.trim().toUpperCase(),
        phone: pagoMovilPhone.trim(),
      });
      setPagoMovilConfigured(true);
      setShowPagoMovilModal(false);
      await refreshUser();
      Alert.alert('Pago Móvil guardado', 'Tu cuenta de conductor quedó configurada para recibir transferencias.');
    } catch (error: any) {
      Alert.alert('Error', getSafeErrorMessage(error, 'No se pudo guardar Pago Móvil'));
    } finally {
      setSavingPagoMovil(false);
    }
  };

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
      </View>

      {/* Registro / Configuración de cuenta conductor (Pago Móvil) */}
      <TouchableOpacity style={styles.pagoMovilCard} onPress={openPagoMovilModal}>
        <View style={styles.pagoMovilIcon}>
          <Ionicons name="card-outline" size={22} color={colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.pagoMovilTitle}>
            {pagoMovilConfigured ? 'Cuenta Pago Móvil configurada' : 'Configurar cuenta conductor'}
          </Text>
          <Text style={styles.pagoMovilSubtitle} numberOfLines={2}>
            {pagoMovilConfigured
              ? `${pagoMovilBank} · ${pagoMovilCedula} · ${pagoMovilPhone}`
              : 'Registra tu Pago Móvil (banco, cédula y teléfono) para recibir transferencias de tus viajes'}
          </Text>
        </View>
        <View style={styles.pagoMovilBadge}>
          <Text style={styles.pagoMovilBadgeText}>{pagoMovilConfigured ? 'Editar' : 'Configurar'}</Text>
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
      <Text style={styles.sectionTitle}>SOLICITUDES PENDIENTES</Text>
      {pendingRequests.length === 0 ? (
        <View style={styles.emptyBox}>
          <Ionicons name="car-outline" size={40} color={colors.textLight} />
          <Text style={styles.emptyText}>{isOnline ? 'Esperando solicitudes...' : 'Conéctate para ver solicitudes'}</Text>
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
      <Text style={styles.sectionTitle}>ACCIONES RAPIDAS</Text>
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

      {/* Modal de configuración Pago Móvil */}
      <Modal
        visible={showPagoMovilModal}
        animationType="slide"
        transparent
        onRequestClose={() => setShowPagoMovilModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Configurar Pago Móvil</Text>
              <TouchableOpacity onPress={() => setShowPagoMovilModal(false)}>
                <Ionicons name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalDesc}>
              Ingresa los datos de tu Pago Móvil donde los clientes o la plataforma te transferirán tus ganancias.
            </Text>

            <Text style={styles.inputLabel}>Banco</Text>
            <TextInput
              style={styles.textInput}
              placeholder="Ej. Banesco, Mercantil, Venezuela"
              placeholderTextColor={colors.textLight}
              value={pagoMovilBank}
              onChangeText={setPagoMovilBank}
            />

            <Text style={styles.inputLabel}>Cédula / RIF</Text>
            <TextInput
              style={styles.textInput}
              placeholder="Ej. V-12345678"
              placeholderTextColor={colors.textLight}
              autoCapitalize="characters"
              value={pagoMovilCedula}
              onChangeText={setPagoMovilCedula}
            />

            <Text style={styles.inputLabel}>Teléfono Pago Móvil</Text>
            <TextInput
              style={styles.textInput}
              placeholder="Ej. 04121234567"
              placeholderTextColor={colors.textLight}
              keyboardType="phone-pad"
              value={pagoMovilPhone}
              onChangeText={setPagoMovilPhone}
            />

            <TouchableOpacity
              style={[styles.saveBtn, savingPagoMovil && { opacity: 0.7 }]}
              disabled={savingPagoMovil}
              onPress={savePagoMovil}
            >
              {savingPagoMovil ? (
                <ActivityIndicator size="small" color={colors.textOnPrimary} />
              ) : (
                <Text style={styles.saveBtnText}>GUARDAR PAGO MÓVIL</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

function makeStyles(colors: XuveColors) {
  return StyleSheet.create({
    container:        { flex: 1, backgroundColor: colors.background },
    scrollContent:    { padding: SPACING.md, paddingBottom: 100 },
    statusHeader:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: SPACING.md },
    roleLabel:        { fontSize: FONT_SIZE.xs, color: colors.primary, fontWeight: '700', letterSpacing: 2 },
    userName:         { fontSize: FONT_SIZE.xl, fontWeight: 'bold', color: colors.text },
    ratingRow:        { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
    ratingText:       { fontSize: FONT_SIZE.sm, color: '#F59E0B' },
    onlineToggle:     { alignItems: 'center', gap: SPACING.xs },
    onlineLabel:      { fontSize: FONT_SIZE.xs, fontWeight: '700', letterSpacing: 1 },
    mapPlaceholder:   { height: 180, backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xxl, borderWidth: 1, borderColor: colors.border, justifyContent: 'center', alignItems: 'center', marginBottom: SPACING.md, position: 'relative' },
    statusDot:        { width: 12, height: 12, borderRadius: 6, position: 'absolute', top: SPACING.md, right: SPACING.md },
    mapText:          { fontSize: FONT_SIZE.sm, color: colors.textSecondary, marginTop: SPACING.sm },
    statsRow:         { flexDirection: 'row', gap: SPACING.sm, marginBottom: SPACING.lg },
    statCard:         { flex: 1, backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, padding: SPACING.md, borderWidth: 1, borderColor: colors.border, alignItems: 'center', gap: SPACING.xs },
    statValue:        { fontSize: FONT_SIZE.xl, fontWeight: 'bold', color: colors.text },
    statLabel:        { fontSize: FONT_SIZE.xs, color: colors.textLight },
    sectionTitle:     { fontSize: FONT_SIZE.sm, fontWeight: '700', color: colors.textSecondary, letterSpacing: 1, marginBottom: SPACING.md },
    emptyBox:         { backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, borderWidth: 1, borderColor: colors.border, padding: SPACING.xl, alignItems: 'center', gap: SPACING.sm },
    emptyText:        { fontSize: FONT_SIZE.md, color: colors.textLight },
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
    pagoMovilCard:    { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, borderWidth: 1, borderColor: colors.primary + '40', padding: SPACING.md, marginBottom: SPACING.md },
    pagoMovilIcon:    { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.primary + '1A', alignItems: 'center', justifyContent: 'center' },
    pagoMovilTitle:   { fontSize: FONT_SIZE.sm, fontWeight: '700', color: colors.text },
    pagoMovilSubtitle:{ fontSize: FONT_SIZE.xs, color: colors.textSecondary, marginTop: 2 },
    pagoMovilBadge:   { backgroundColor: colors.primary + '20', paddingHorizontal: 10, paddingVertical: 6, borderRadius: BORDER_RADIUS.full },
    pagoMovilBadgeText:{ fontSize: FONT_SIZE.xs, fontWeight: '700', color: colors.primary },
    modalOverlay:     { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
    modalContent:     { backgroundColor: colors.surface, borderTopLeftRadius: BORDER_RADIUS.xxl, borderTopRightRadius: BORDER_RADIUS.xxl, padding: SPACING.lg, paddingBottom: SPACING.xl },
    modalHeader:      { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: SPACING.sm },
    modalTitle:       { fontSize: FONT_SIZE.lg, fontWeight: '700', color: colors.text },
    modalDesc:        { fontSize: FONT_SIZE.sm, color: colors.textSecondary, marginBottom: SPACING.md, lineHeight: 20 },
    inputLabel:       { fontSize: FONT_SIZE.xs, fontWeight: '600', color: colors.textSecondary, marginBottom: 4, marginTop: SPACING.sm },
    textInput:        { backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border, borderRadius: BORDER_RADIUS.lg, paddingHorizontal: SPACING.md, paddingVertical: 12, color: colors.text, fontSize: FONT_SIZE.md },
    saveBtn:          { backgroundColor: colors.primary, borderRadius: BORDER_RADIUS.lg, paddingVertical: 14, alignItems: 'center', marginTop: SPACING.lg },
    saveBtnText:      { color: colors.textOnPrimary, fontSize: FONT_SIZE.md, fontWeight: '700', letterSpacing: 0.5 },
  });
}
