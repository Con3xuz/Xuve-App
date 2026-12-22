import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Alert,
  Switch,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useAuthStore } from '../stores/authStore';
import { SPACING, FONT_SIZE, BORDER_RADIUS, type XuveColors } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import { marketApi } from '../api/market';
import { servicesApi } from '../api/services';
import { authApi } from '../api/auth';
import { SubscriptionBanner } from '../components/SubscriptionBanner';
import { StatusBadge } from '../components/StatusBadge';
import { getSafeErrorMessage } from '../utils/security';

interface DeliveryStats {
  today_deliveries: number;
  today_earnings_usd: number;
  total_deliveries: number;
}

interface DeliveryOrder {
  order_id: string;
  store_id?: string;
  store_name?: string | null;
  client_first_name?: string | null;
  delivery_address?: string | null;
  delivery_zone?: string | null;
  delivery_reference?: string | null;
  payment_method?: string | null;
  items?: { name: string; quantity: number; price_usd: number }[];
  subtotal?: number;
  delivery_fee?: number;
  total_usd?: number;
  status: string;
  assignment_status?: string | null;
  notes?: string | null;
}

const POLL_MS = 10000;
const LOCATION_REFRESH_MS = 30000;

const PAYMENT_LABELS: Record<string, string> = {
  pago_movil: 'Pago Móvil',
  efectivo: 'Efectivo',
  wallet: 'Wallet',
};

export default function RepartidorDashboard() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user, refreshUser } = useAuthStore();

  const [isOnline, setIsOnline] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [togglingOnline, setTogglingOnline] = useState(false);

  const [stats, setStats] = useState<DeliveryStats>({
    today_deliveries: 0,
    today_earnings_usd: 0,
    total_deliveries: 0,
  });
  const [pendingDeliveries, setPendingDeliveries] = useState<DeliveryOrder[]>([]);
  const [activeDeliveries, setActiveDeliveries] = useState<DeliveryOrder[]>([]);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);

  const [showPagoMovilModal, setShowPagoMovilModal] = useState(false);
  const [pagoMovilForm, setPagoMovilForm] = useState({ phone: '', bank: '', cedula: '' });
  const [savingPagoMovil, setSavingPagoMovil] = useState(false);

  const isOnlineRef = useRef(isOnline);
  isOnlineRef.current = isOnline;

  const availableBalance = (user?.wallet_balance || 0) - (user?.wallet_held || 0);

  const notify = (title: string, msg: string) => {
    if (Platform.OS === 'web') {
      window.alert(`${title}\n\n${msg}`);
    } else {
      Alert.alert(title, msg);
    }
  };

  const getCurrentCoords = async (): Promise<{ latitude: number; longitude: number }> => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === 'granted') {
        const pos = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        return { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
      }
    } catch {
      // Fallback
    }
    return { latitude: 10.4806, longitude: -66.9036 };
  };

  const fetchData = useCallback(async () => {
    try {
      const [availRes, statsRes, pendingRes, activeRes] = await Promise.all([
        servicesApi
          .getProviderAvailability<{ availability?: { is_available?: boolean } }>()
          .catch(() => null),
        marketApi.getDeliveryStats<DeliveryStats>().catch(() => null),
        marketApi.listDeliveryPending<{ deliveries?: DeliveryOrder[] }>().catch(() => ({ deliveries: [] })),
        marketApi.listDeliveryActive<{ deliveries?: DeliveryOrder[] }>().catch(() => ({ deliveries: [] })),
      ]);

      if (typeof availRes?.availability?.is_available === 'boolean') {
        setIsOnline(availRes.availability.is_available);
      }
      if (statsRes) {
        setStats(statsRes);
      }
      setPendingDeliveries(Array.isArray(pendingRes?.deliveries) ? pendingRes.deliveries : []);
      setActiveDeliveries(Array.isArray(activeRes?.deliveries) ? activeRes.deliveries : []);
    } catch {
      // Silent poll failure
    }
  }, []);

  useEffect(() => {
    fetchData();
    const timer = setInterval(fetchData, POLL_MS);
    return () => clearInterval(timer);
  }, [fetchData]);

  useEffect(() => {
    if (!isOnline) return;
    const timer = setInterval(async () => {
      if (!isOnlineRef.current) return;
      try {
        const coords = await getCurrentCoords();
        await servicesApi.setProviderAvailability(true, coords);
      } catch {
        // Ignore silent background location update errors
      }
    }, LOCATION_REFRESH_MS);
    return () => clearInterval(timer);
  }, [isOnline]);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([fetchData(), refreshUser()]);
    setRefreshing(false);
  };

  const toggleOnline = async () => {
    setTogglingOnline(true);
    try {
      if (!isOnline) {
        const coords = await getCurrentCoords();
        await servicesApi.setProviderAvailability(true, coords);
        setIsOnline(true);
        notify('En línea', '¡Estás conectado para recibir pedidos de delivery!');
      } else {
        await servicesApi.setProviderAvailability(false);
        setIsOnline(false);
      }
      await Promise.all([fetchData(), refreshUser()]);
    } catch (e: unknown) {
      notify(
        'Error',
        getSafeErrorMessage(e, 'Error al cambiar disponibilidad', {
          400: 'No se pudo actualizar tu disponibilidad.',
          403: 'Tu cuenta no tiene permisos para esta acción.',
          422: 'Revisa tu ubicación e inténtalo de nuevo.',
        })
      );
    } finally {
      setTogglingOnline(false);
    }
  };

  const acceptDelivery = async (orderId: string) => {
    setBusyOrderId(orderId);
    try {
      await marketApi.acceptDelivery(orderId);
      await fetchData();
      notify('Entrega aceptada', 'Dirígete al comercio para retirar el pedido.');
    } catch (e: unknown) {
      notify('Error', getSafeErrorMessage(e, 'Error al aceptar entrega.'));
    } finally {
      setBusyOrderId(null);
    }
  };

  const confirmFeeReceived = async (orderId: string) => {
    setBusyOrderId(orderId);
    try {
      await marketApi.confirmDeliveryFee(orderId);
      await fetchData();
      notify('Entrega completada', 'Confirmaste la entrega y el cobro del delivery. ¡Gracias!');
    } catch (e: unknown) {
      notify('Error', getSafeErrorMessage(e, 'Error al confirmar la entrega.'));
    } finally {
      setBusyOrderId(null);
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

  const savePagoMovil = async () => {
    setSavingPagoMovil(true);
    try {
      await authApi.updatePagoMovil({
        phone: pagoMovilForm.phone.trim() || null,
        pago_movil_bank: pagoMovilForm.bank.trim() || null,
        cedula: pagoMovilForm.cedula.trim() || null,
      });
      await refreshUser();
      setShowPagoMovilModal(false);
      notify('Guardado', 'El cliente verá tus datos al recibir su pedido.');
    } catch (e: unknown) {
      notify('Error', getSafeErrorMessage(e, 'Error al guardar datos de Pago Móvil.'));
    } finally {
      setSavingPagoMovil(false);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.roleDelivery} />
      }
      showsVerticalScrollIndicator={false}
    >
      {/* Header */}
      <View style={styles.statusHeader}>
        <View style={{ flex: 1 }}>
          <Text style={styles.roleLabel}>SOCIO REPARTIDOR</Text>
          <Text style={styles.userName}>{user?.name}</Text>
          <View style={styles.ratingRow}>
            <Ionicons name="star" size={14} color={colors.roleDelivery} />
            <Text style={styles.ratingText}>
              {user?.avg_rating?.toFixed(1) || '5.0'} · {stats.total_deliveries} entregas
            </Text>
          </View>
        </View>
        <View style={styles.onlineToggle}>
          <Text
            style={[
              styles.onlineLabel,
              { color: isOnline ? colors.roleDelivery : colors.textLight },
            ]}
          >
            {isOnline ? 'EN LÍNEA' : 'DESCONECTADO'}
          </Text>
          <Switch
            value={isOnline}
            onValueChange={toggleOnline}
            disabled={togglingOnline}
            trackColor={{ false: colors.border, true: colors.roleDelivery + '50' }}
            thumbColor={isOnline ? colors.roleDelivery : colors.textLight}
          />
        </View>
      </View>

      {/* Subscription Banner */}
      <SubscriptionBanner accentColor={colors.roleDelivery} />

      {/* Stats */}
      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Ionicons name="bag-handle" size={20} color={colors.roleDelivery} />
          <Text style={styles.statValue}>{stats.today_deliveries}</Text>
          <Text style={styles.statLabel}>Entregas hoy</Text>
        </View>
        <View style={styles.statCard}>
          <Ionicons name="cash" size={20} color={colors.success} />
          <Text style={styles.statValue}>${stats.today_earnings_usd.toFixed(2)}</Text>
          <Text style={styles.statLabel}>Ganancias</Text>
        </View>
        <View style={styles.statCard}>
          <Ionicons name="wallet" size={20} color={colors.primary} />
          <Text style={styles.statValue}>${availableBalance.toFixed(2)}</Text>
          <Text style={styles.statLabel}>Balance</Text>
        </View>
      </View>

      {/* Active Deliveries */}
      {activeDeliveries.length > 0 && (
        <View style={{ marginBottom: SPACING.lg }}>
          <Text style={styles.sectionTitle}>ENTREGAS ACTIVAS</Text>
          {activeDeliveries.map((del) => {
            const isBusy = busyOrderId === del.order_id;
            const canConfirmFee = del.status === 'recogida';
            return (
              <View key={del.order_id} style={styles.activeCard}>
                <View style={styles.cardHeaderRow}>
                  <Text style={styles.activeStore}>
                    {del.store_name || 'Comercio Market'}
                  </Text>
                  <StatusBadge kind="order" status={del.status} />
                </View>

                <View style={styles.infoBlock}>
                  <Text style={styles.infoLabel}>Dirección de entrega:</Text>
                  <Text style={styles.infoValue}>
                    {del.delivery_address || 'Sin dirección especificada'}
                  </Text>
                  {del.delivery_reference ? (
                    <Text style={styles.refValue}>Ref: {del.delivery_reference}</Text>
                  ) : null}
                </View>

                <View style={styles.metaFooterRow}>
                  <Text style={styles.metaText}>
                    Total: ${(del.total_usd ?? 0).toFixed(2)} ·{' '}
                    {PAYMENT_LABELS[del.payment_method || 'pago_movil'] || del.payment_method}
                  </Text>
                  <Text style={styles.feeHighlight}>
                    Fee: ${(del.delivery_fee ?? 1.5).toFixed(2)}
                  </Text>
                </View>

                {canConfirmFee ? (
                  <TouchableOpacity
                    style={[styles.confirmFeeBtn, isBusy && { opacity: 0.6 }]}
                    onPress={() => confirmFeeReceived(del.order_id)}
                    disabled={isBusy}
                  >
                    {isBusy ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <Ionicons name="checkmark-circle" size={18} color="#FFFFFF" />
                        <Text style={styles.confirmFeeText}>Confirmar entrega y cobro</Text>
                      </>
                    )}
                  </TouchableOpacity>
                ) : (
                  <View style={styles.waitingBanner}>
                    <Ionicons name="time-outline" size={16} color={colors.textSecondary} />
                    <Text style={styles.waitingText}>
                      Retira el pedido en el comercio cuando esté listo.
                    </Text>
                  </View>
                )}
              </View>
            );
          })}
        </View>
      )}

      {/* Pending Deliveries */}
      <Text style={styles.sectionTitle}>ENTREGAS DISPONIBLES</Text>
      {pendingDeliveries.length === 0 ? (
        <View style={styles.emptyBox}>
          <Ionicons name="bicycle-outline" size={40} color={colors.textLight} />
          <Text style={styles.emptyText}>
            {isOnline
              ? 'Esperando pedidos listos para entrega...'
              : 'Conéctate para ver pedidos disponibles'}
          </Text>
        </View>
      ) : (
        pendingDeliveries.map((del) => {
          const isBusy = busyOrderId === del.order_id;
          return (
            <View key={del.order_id} style={styles.deliveryCard}>
              <View style={{ flex: 1, gap: 4 }}>
                <View style={styles.cardHeaderRow}>
                  <Text style={styles.deliveryStore}>
                    {del.store_name || `Pedido #${del.order_id.slice(0, 8)}`}
                  </Text>
                  <StatusBadge kind="order" status={del.status} showIcon={false} />
                </View>
                <Text style={styles.deliveryAddress} numberOfLines={2}>
                  Zona: {del.delivery_address || del.delivery_zone || 'Zona local'}
                </Text>
                <Text style={styles.deliveryItems}>
                  {del.items?.length || 0} productos · Total ${(del.total_usd ?? 0).toFixed(2)} ·{' '}
                  <Text style={{ color: colors.roleDelivery, fontWeight: '700' }}>
                    Ganancia ${(del.delivery_fee ?? 1.5).toFixed(2)}
                  </Text>
                </Text>
              </View>
              <TouchableOpacity
                style={[styles.acceptBtn, isBusy && { opacity: 0.6 }]}
                onPress={() => acceptDelivery(del.order_id)}
                disabled={isBusy}
              >
                {isBusy ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Ionicons name="checkmark" size={22} color="#FFFFFF" />
                )}
              </TouchableOpacity>
            </View>
          );
        })
      )}

      {/* Quick Actions */}
      <Text style={[styles.sectionTitle, { marginTop: SPACING.md }]}>ACCIONES RÁPIDAS</Text>
      <View style={styles.quickActionsRow}>
        <TouchableOpacity
          style={styles.quickAction}
          onPress={() => router.push('/(main)/deliveries')}
        >
          <Ionicons name="time" size={20} color={colors.roleDelivery} />
          <Text style={styles.quickActionText}>Historial</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.quickAction} onPress={openPagoMovilModal}>
          <Ionicons name="phone-portrait" size={20} color={colors.roleDelivery} />
          <Text style={styles.quickActionText}>Pago Móvil</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.quickAction}
          onPress={() => router.push('/(main)/profile')}
        >
          <Ionicons name="bicycle" size={20} color={colors.secondary} />
          <Text style={styles.quickActionText}>Mi Vehículo</Text>
        </TouchableOpacity>
      </View>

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
            <Text style={styles.modalHint}>
              El cliente verá estos datos para pagarte el fee de delivery al recibir su pedido.
            </Text>
            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <Text style={styles.formLabel}>Teléfono Pago Móvil</Text>
              <TextInput
                style={styles.formInput}
                placeholder="04121234567"
                placeholderTextColor={colors.textLight}
                keyboardType="phone-pad"
                value={pagoMovilForm.phone}
                onChangeText={(t) => setPagoMovilForm((p) => ({ ...p, phone: t }))}
              />
              <Text style={styles.formLabel}>Banco</Text>
              <TextInput
                style={styles.formInput}
                placeholder="Banesco, Provincial..."
                placeholderTextColor={colors.textLight}
                value={pagoMovilForm.bank}
                onChangeText={(t) => setPagoMovilForm((p) => ({ ...p, bank: t }))}
              />
              <Text style={styles.formLabel}>Cédula</Text>
              <TextInput
                style={styles.formInput}
                placeholder="V-12345678"
                placeholderTextColor={colors.textLight}
                value={pagoMovilForm.cedula}
                onChangeText={(t) => setPagoMovilForm((p) => ({ ...p, cedula: t }))}
              />
              <TouchableOpacity
                style={[styles.saveBtn, savingPagoMovil && { opacity: 0.65 }]}
                onPress={savePagoMovil}
                disabled={savingPagoMovil}
              >
                <Text style={styles.saveBtnText}>
                  {savingPagoMovil ? 'GUARDANDO...' : 'GUARDAR'}
                </Text>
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
    container: { flex: 1, backgroundColor: colors.background },
    scrollContent: { padding: SPACING.md, paddingBottom: 100 },
    statusHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: SPACING.md },
    roleLabel: { fontSize: FONT_SIZE.xs, color: colors.roleDelivery, fontWeight: '700', letterSpacing: 2 },
    userName: { fontSize: FONT_SIZE.xl, fontWeight: 'bold', color: colors.text },
    ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
    ratingText: { fontSize: FONT_SIZE.sm, color: colors.textSecondary },
    onlineToggle: { alignItems: 'center', gap: SPACING.xs },
    onlineLabel: { fontSize: FONT_SIZE.xs, fontWeight: '700', letterSpacing: 1 },
    statsRow: { flexDirection: 'row', gap: SPACING.sm, marginBottom: SPACING.lg },
    statCard: { flex: 1, backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, padding: SPACING.md, borderWidth: 1, borderColor: colors.border, alignItems: 'center', gap: SPACING.xs },
    statValue: { fontSize: FONT_SIZE.xl, fontWeight: 'bold', color: colors.text },
    statLabel: { fontSize: FONT_SIZE.xs, color: colors.textLight },
    sectionTitle: { fontSize: FONT_SIZE.sm, fontWeight: '700', color: colors.textSecondary, letterSpacing: 1, marginBottom: SPACING.md },
    activeCard: {
      backgroundColor: colors.surface,
      borderRadius: BORDER_RADIUS.xxl,
      borderWidth: 2,
      borderColor: colors.roleDelivery,
      padding: SPACING.md,
      marginBottom: SPACING.sm,
      gap: SPACING.sm,
    },
    cardHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: SPACING.sm },
    activeStore: { fontSize: FONT_SIZE.lg, fontWeight: 'bold', color: colors.text, flex: 1 },
    infoBlock: { backgroundColor: colors.surfaceHighlight, borderRadius: BORDER_RADIUS.lg, padding: SPACING.sm + 2, gap: 2 },
    infoLabel: { fontSize: FONT_SIZE.xs, color: colors.textLight, fontWeight: '600' },
    infoValue: { fontSize: FONT_SIZE.sm, color: colors.text, fontWeight: '500' },
    refValue: { fontSize: FONT_SIZE.xs, color: colors.textSecondary, marginTop: 2 },
    metaFooterRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    metaText: { fontSize: FONT_SIZE.xs, color: colors.textSecondary },
    feeHighlight: { fontSize: FONT_SIZE.md, fontWeight: 'bold', color: colors.roleDelivery },
    confirmFeeBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: SPACING.xs,
      backgroundColor: colors.success,
      paddingVertical: SPACING.md,
      borderRadius: BORDER_RADIUS.xl,
      marginTop: 4,
    },
    confirmFeeText: { fontSize: FONT_SIZE.sm, fontWeight: '700', color: '#FFFFFF' },
    waitingBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.xs,
      padding: SPACING.sm + 2,
      borderRadius: BORDER_RADIUS.lg,
      backgroundColor: colors.surfaceHighlight,
    },
    waitingText: { fontSize: FONT_SIZE.xs, color: colors.textSecondary, flex: 1 },
    emptyBox: { backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, borderWidth: 1, borderColor: colors.border, padding: SPACING.xl, alignItems: 'center', gap: SPACING.sm, marginBottom: SPACING.md },
    emptyText: { fontSize: FONT_SIZE.md, color: colors.textLight, textAlign: 'center' },
    deliveryCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, borderWidth: 1, borderColor: colors.border, padding: SPACING.md, marginBottom: SPACING.sm, gap: SPACING.md },
    deliveryStore: { fontSize: FONT_SIZE.md, fontWeight: '700', color: colors.text, flex: 1 },
    deliveryAddress: { fontSize: FONT_SIZE.sm, color: colors.textSecondary },
    deliveryItems: { fontSize: FONT_SIZE.xs, color: colors.textLight },
    acceptBtn: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.roleDelivery, justifyContent: 'center', alignItems: 'center' },
    quickActionsRow: { flexDirection: 'row', gap: SPACING.sm, marginBottom: SPACING.lg },
    quickAction: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, borderWidth: 1, borderColor: colors.border, paddingVertical: SPACING.md },
    quickActionText: { fontSize: FONT_SIZE.xs, fontWeight: '600', color: colors.textSecondary },
    modalOverlay: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
    modalContent: { backgroundColor: colors.surface, borderTopLeftRadius: BORDER_RADIUS.xxl, borderTopRightRadius: BORDER_RADIUS.xxl, padding: SPACING.lg, maxHeight: '85%', borderWidth: 1, borderColor: colors.border },
    modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: SPACING.sm },
    modalTitle: { fontSize: FONT_SIZE.xl, fontWeight: 'bold', color: colors.text },
    modalHint: { fontSize: FONT_SIZE.sm, color: colors.textSecondary, marginBottom: SPACING.md },
    formLabel: { fontSize: FONT_SIZE.sm, color: colors.textSecondary, marginBottom: SPACING.xs, marginTop: SPACING.md },
    formInput: { backgroundColor: colors.surfaceHighlight, borderWidth: 1, borderColor: colors.border, borderRadius: BORDER_RADIUS.lg, padding: SPACING.md, fontSize: FONT_SIZE.md, color: colors.text, minHeight: 48 },
    saveBtn: { marginTop: SPACING.lg, marginBottom: SPACING.xxl, paddingVertical: SPACING.md, borderRadius: BORDER_RADIUS.xl, alignItems: 'center', backgroundColor: colors.roleDelivery },
    saveBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: FONT_SIZE.md, letterSpacing: 1 },
  });
}
