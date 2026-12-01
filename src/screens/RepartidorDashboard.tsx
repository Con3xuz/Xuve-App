import React, { useState, useEffect, useMemo } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  RefreshControl, Alert, Switch, Modal, TextInput, KeyboardAvoidingView, Platform,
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

export default function RepartidorDashboard() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user, refreshUser } = useAuthStore();
  const [isOnline, setIsOnline] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [togglingOnline, setTogglingOnline] = useState(false);
  const [pendingDeliveries, setPendingDeliveries] = useState<any[]>([]);
  const todayDeliveries = 0;
  const todayEarnings = 0;

  const availableBalance = (user?.wallet_balance || 0) - (user?.wallet_held || 0);
  const [showPagoMovilModal, setShowPagoMovilModal] = useState(false);
  const [pagoMovilForm, setPagoMovilForm] = useState({ phone: '', bank: '', cedula: '' });
  const [confirmingFee, setConfirmingFee] = useState<string | null>(null);

  const fetchData = async () => {
    try {
      const delRes = await api.get(API_ROUTES.market.deliveryPending);
      setPendingDeliveries(delRes.data.deliveries || []);
    } catch {}
  };

  useEffect(() => { fetchData(); }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([fetchData(), refreshUser()]);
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
        Alert.alert('En línea', '¡Recibiendo pedidos de delivery!');
      } else {
        await api.post(API_ROUTES.services.providerAvailability, { is_available: false });
        setIsOnline(false);
      }
      await refreshUser();
    } catch (e: any) {
      Alert.alert('Error', getSafeErrorMessage(e, 'Error al cambiar estado', {
        400: 'No se pudo actualizar tu disponibilidad.',
        403: 'Tu cuenta no tiene permisos para esta acción.',
        422: 'Revisa tu ubicación e inténtalo de nuevo.',
      }));
    } finally { setTogglingOnline(false); }
  };

  const acceptDelivery = async (orderId: string) => {
    try {
      await api.post(API_ROUTES.market.acceptDelivery(orderId));
      Alert.alert('Aceptado', '¡Delivery aceptado!');
      fetchData();
    } catch (e: any) {
      Alert.alert('Error', getSafeErrorMessage(e, 'Error al aceptar delivery', {
        400: 'No se pudo aceptar este delivery.',
        409: 'El pedido cambió de estado.',
        422: 'La solicitud del delivery no es válida.',
      }));
    }
  };

  const confirmFeeReceived = async (orderId: string) => {
    setConfirmingFee(orderId);
    try {
      await api.post(API_ROUTES.market.confirmDeliveryFee(orderId));
      Alert.alert('✓ Entrega completada', 'Confirmaste que recibiste el pago. ¡Gracias!');
      fetchData();
    } catch (e: any) {
      Alert.alert('Error', getSafeErrorMessage(e, 'Error al confirmar', {
        400: 'No se pudo confirmar el pago de entrega.',
        409: 'El pedido cambió de estado.',
        422: 'La confirmación no es válida.',
      }));
    } finally { setConfirmingFee(null); }
  };

  const savePagoMovil = async () => {
    try {
      await api.patch(API_ROUTES.profile.pagoMovil, {
        phone:           pagoMovilForm.phone  || null,
        pago_movil_bank: pagoMovilForm.bank   || null,
        cedula:          pagoMovilForm.cedula || null,
      });
      Alert.alert('Guardado', 'El cliente verá tus datos al recibir su pedido.');
      setShowPagoMovilModal(false);
    } catch (e: any) {
      Alert.alert('Error', getSafeErrorMessage(e, 'Error al guardar', {
        400: 'Revisa los datos de Pago Móvil.',
        422: 'Revisa teléfono, banco y cédula.',
      }));
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.secondary} />}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.statusHeader}>
        <View>
          <Text style={styles.roleLabel}>SOCIO REPARTIDOR</Text>
          <Text style={styles.userName}>{user?.name}</Text>
          <View style={styles.ratingRow}>
            <Ionicons name="star" size={14} color="#F59E0B" />
            <Text style={styles.ratingText}>{user?.avg_rating?.toFixed(1) || '5.0'}</Text>
          </View>
        </View>
        <View style={styles.onlineToggle}>
          <Text style={[styles.onlineLabel, { color: isOnline ? colors.secondary : colors.accent }]}>
            {isOnline ? 'EN LÍNEA' : 'DESCONECTADO'}
          </Text>
          <Switch
            value={isOnline}
            onValueChange={toggleOnline}
            disabled={togglingOnline}
            trackColor={{ false: colors.border, true: colors.secondary + '40' }}
            thumbColor={isOnline ? colors.secondary : colors.textLight}
          />
        </View>
      </View>

      <View style={[styles.mapPlaceholder, { borderColor: isOnline ? colors.secondary + '40' : colors.border }]}>
        <View style={[styles.statusDot, { backgroundColor: isOnline ? colors.secondary : colors.accent }]} />
        <Ionicons name="bicycle" size={64} color={isOnline ? colors.secondary + '50' : colors.textLight + '30'} />
        <Text style={styles.mapText}>{isOnline ? 'Buscando deliveries...' : 'Conéctate para recibir pedidos'}</Text>
      </View>

      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Ionicons name="bag-handle" size={20} color={colors.secondary} />
          <Text style={styles.statValue}>{todayDeliveries}</Text>
          <Text style={styles.statLabel}>Entregas hoy</Text>
        </View>
        <View style={styles.statCard}>
          <Ionicons name="cash" size={20} color={colors.secondary} />
          <Text style={styles.statValue}>${todayEarnings.toFixed(2)}</Text>
          <Text style={styles.statLabel}>Ganancias</Text>
        </View>
        <View style={styles.statCard}>
          <Ionicons name="wallet" size={20} color={colors.primary} />
          <Text style={styles.statValue}>${availableBalance.toFixed(2)}</Text>
          <Text style={styles.statLabel}>Balance</Text>
        </View>
      </View>

      <Text style={styles.sectionTitle}>PEDIDOS PENDIENTES</Text>
      {pendingDeliveries.length === 0 ? (
        <View style={styles.emptyBox}>
          <Ionicons name="bag-handle-outline" size={40} color={colors.textLight} />
          <Text style={styles.emptyText}>{isOnline ? 'Esperando pedidos...' : 'Conéctate para ver pedidos'}</Text>
        </View>
      ) : (
        pendingDeliveries.map((del: any) => {
          const isActive = del.assignment_status === 'aceptado' || del.assignment_status === 'recogida';
          const isPendingFee = del.status === 'recogida';
          return (
            <View key={del.order_id || del.delivery_id} style={styles.deliveryCard}>
              <View style={{ flex: 1 }}>
                <Text style={styles.deliveryStore}>{del.store_name || del.store_id || 'Tienda'}</Text>
                <Text style={styles.deliveryAddress} numberOfLines={1}>{del.delivery_address || 'Dirección'}</Text>
                <Text style={styles.deliveryItems}>
                  {del.items_count || del.items?.length || 0} productos • ${(del.total_usd ?? 0).toFixed(2)}
                </Text>
                {/* Datos P2P del cliente para pago de delivery fee */}
                {isActive && del.driver_pago_movil === null && (
                  <Text style={styles.p2pHint}>El cliente te pagará en efectivo o Pago Móvil al entregar.</Text>
                )}
              </View>
              {/* Botón: Aceptar pedido nuevo */}
              {!isActive && (
                <TouchableOpacity style={styles.acceptBtn} onPress={() => acceptDelivery(del.order_id)}>
                  <Ionicons name="checkmark" size={22} color={colors.textOnPrimary} />
                </TouchableOpacity>
              )}
              {/* Botón P2P: Confirmar que recibí el fee al entregar */}
              {isPendingFee && (
                <TouchableOpacity
                  style={[styles.acceptBtn, { backgroundColor: '#16A34A', opacity: confirmingFee === del.order_id ? 0.6 : 1 }]}
                  onPress={() => confirmFeeReceived(del.order_id)}
                  disabled={confirmingFee === del.order_id}
                >
                  <Ionicons name="cash" size={22} color="#fff" />
                </TouchableOpacity>
              )}
            </View>
          );
        })
      )}

      <Text style={styles.sectionTitle}>ACCIONES RAPIDAS</Text>
      <View style={styles.quickActionsRow}>
        <TouchableOpacity style={styles.quickAction} onPress={() => router.push('/(main)/service-history')}>
          <Ionicons name="time" size={20} color={colors.primary} />
          <Text style={styles.quickActionText}>Historial</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.quickAction} onPress={() => router.push('/(main)/chat')}>
          <Ionicons name="chatbubbles" size={20} color={colors.secondary} />
          <Text style={styles.quickActionText}>Chat</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.quickAction} onPress={() => setShowPagoMovilModal(true)}>
          <Ionicons name="phone-portrait" size={20} color={colors.secondary} />
          <Text style={styles.quickActionText}>Pago Móvil</Text>
        </TouchableOpacity>
      </View>

      {/* Modal: Configurar Pago Móvil del repartidor */}
      <Modal visible={showPagoMovilModal} animationType="slide" transparent onRequestClose={() => setShowPagoMovilModal(false)}>
        <KeyboardAvoidingView style={styles.modalOverlay} behavior="padding" keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 24}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Mi Pago Móvil</Text>
              <TouchableOpacity onPress={() => setShowPagoMovilModal(false)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalHint}>
              El cliente verá estos datos para pagarte el fee de delivery al recibirlo.
            </Text>
            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <Text style={styles.formLabel}>Teléfono Pago Móvil</Text>
              <TextInput style={styles.formInput} placeholder="04121234567" placeholderTextColor={colors.textLight}
                keyboardType="phone-pad" value={pagoMovilForm.phone}
                onChangeText={(t) => setPagoMovilForm(p => ({ ...p, phone: t }))} />
              <Text style={styles.formLabel}>Banco</Text>
              <TextInput style={styles.formInput} placeholder="Banesco, Provincial..." placeholderTextColor={colors.textLight}
                value={pagoMovilForm.bank}
                onChangeText={(t) => setPagoMovilForm(p => ({ ...p, bank: t }))} />
              <Text style={styles.formLabel}>Cédula</Text>
              <TextInput style={styles.formInput} placeholder="V-12345678" placeholderTextColor={colors.textLight}
                value={pagoMovilForm.cedula}
                onChangeText={(t) => setPagoMovilForm(p => ({ ...p, cedula: t }))} />
              <TouchableOpacity
                style={[styles.saveBtn, { backgroundColor: colors.secondary }]}
                onPress={savePagoMovil}
              >
                <Text style={styles.saveBtnText}>GUARDAR</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </ScrollView>
  );
}

function makeStyles(colors: XuveColors) {
  return StyleSheet.create({
    container:       { flex: 1, backgroundColor: colors.background },
    scrollContent:   { padding: SPACING.md, paddingBottom: 100 },
    statusHeader:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: SPACING.md },
    roleLabel:       { fontSize: FONT_SIZE.xs, color: colors.secondary, fontWeight: '700', letterSpacing: 2 },
    userName:        { fontSize: FONT_SIZE.xl, fontWeight: 'bold', color: colors.text },
    ratingRow:       { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
    ratingText:      { fontSize: FONT_SIZE.sm, color: '#F59E0B' },
    onlineToggle:    { alignItems: 'center', gap: SPACING.xs },
    onlineLabel:     { fontSize: FONT_SIZE.xs, fontWeight: '700', letterSpacing: 1 },
    mapPlaceholder:  { height: 180, backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xxl, borderWidth: 1, justifyContent: 'center', alignItems: 'center', marginBottom: SPACING.md, position: 'relative' },
    statusDot:       { width: 12, height: 12, borderRadius: 6, position: 'absolute', top: SPACING.md, right: SPACING.md },
    mapText:         { fontSize: FONT_SIZE.sm, color: colors.textSecondary, marginTop: SPACING.sm },
    statsRow:        { flexDirection: 'row', gap: SPACING.sm, marginBottom: SPACING.lg },
    statCard:        { flex: 1, backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, padding: SPACING.md, borderWidth: 1, borderColor: colors.border, alignItems: 'center', gap: SPACING.xs },
    statValue:       { fontSize: FONT_SIZE.xl, fontWeight: 'bold', color: colors.text },
    statLabel:       { fontSize: FONT_SIZE.xs, color: colors.textLight },
    sectionTitle:    { fontSize: FONT_SIZE.sm, fontWeight: '700', color: colors.textSecondary, letterSpacing: 1, marginBottom: SPACING.md },
    emptyBox:        { backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, borderWidth: 1, borderColor: colors.border, padding: SPACING.xl, alignItems: 'center', gap: SPACING.sm },
    emptyText:       { fontSize: FONT_SIZE.md, color: colors.textLight },
    deliveryCard:    { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, borderWidth: 1, borderColor: colors.border, padding: SPACING.md, marginBottom: SPACING.sm, gap: SPACING.md },
    deliveryStore:   { fontSize: FONT_SIZE.md, fontWeight: '600', color: colors.text },
    deliveryAddress: { fontSize: FONT_SIZE.sm, color: colors.textSecondary, marginTop: 2 },
    deliveryItems:   { fontSize: FONT_SIZE.xs, color: colors.textLight, marginTop: 4 },
    acceptBtn:       { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.secondary, justifyContent: 'center', alignItems: 'center' },
    quickActionsRow: { flexDirection: 'row', gap: SPACING.sm, marginBottom: SPACING.lg },
    quickAction:     { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, borderWidth: 1, borderColor: colors.border, paddingVertical: SPACING.md },
    quickActionText: { fontSize: FONT_SIZE.xs, fontWeight: '600', color: colors.textSecondary },
    p2pHint:         { fontSize: FONT_SIZE.xs, color: colors.textLight, marginTop: 4, fontStyle: 'italic' },
    modalOverlay:    { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' },
    modalContent:    { backgroundColor: colors.surface, borderTopLeftRadius: BORDER_RADIUS.xxl, borderTopRightRadius: BORDER_RADIUS.xxl, padding: SPACING.lg, maxHeight: '85%', borderWidth: 1, borderColor: colors.border },
    modalHeader:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: SPACING.sm },
    modalTitle:      { fontSize: FONT_SIZE.xl, fontWeight: 'bold', color: colors.text },
    modalHint:       { fontSize: FONT_SIZE.sm, color: colors.textSecondary, marginBottom: SPACING.md },
    formLabel:       { fontSize: FONT_SIZE.sm, color: colors.textSecondary, marginBottom: SPACING.xs, marginTop: SPACING.md },
    formInput:       { backgroundColor: colors.surfaceHighlight, borderWidth: 1, borderColor: colors.border, borderRadius: BORDER_RADIUS.lg, padding: SPACING.md, fontSize: FONT_SIZE.md, color: colors.text, minHeight: 48 },
    saveBtn:         { marginTop: SPACING.lg, marginBottom: SPACING.xxl, paddingVertical: SPACING.md, borderRadius: BORDER_RADIUS.xl, alignItems: 'center' },
    saveBtnText:     { color: '#fff', fontWeight: '700', fontSize: FONT_SIZE.md, letterSpacing: 1 },
  });
}
