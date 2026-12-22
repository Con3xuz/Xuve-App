import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Alert,
  TextInput,
  Modal,
  Switch,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../stores/authStore';
import { Button } from '../components/ui';
import { SPACING, FONT_SIZE, BORDER_RADIUS, type XuveColors } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import LocationSearchInput from '../components/LocationSearchInput';
import { useCurrentLocation } from '../hooks/useCurrentLocation';
import { SubscriptionBanner } from '../components/SubscriptionBanner';
import { StatusBadge } from '../components/StatusBadge';
import api from '../lib/api';
import { API_ROUTES } from '../lib/api-contract';
import { marketApi } from '../api/market';
import { getSafeErrorMessage } from '../utils/security';

const STORE_CATEGORIES = [
  { id: 'restaurante', label: 'Restaurante' },
  { id: 'farmacia', label: 'Farmacia' },
  { id: 'supermercado', label: 'Supermercado' },
  { id: 'licoreria', label: 'Licorería' },
  { id: 'panaderia', label: 'Panadería' },
  { id: 'general', label: 'General' },
] as const;

interface StoreData {
  store_id: string;
  name: string;
  description?: string | null;
  category: string;
  address?: string | null;
  lat?: number | null;
  lon?: number | null;
  phone?: string | null;
  is_open?: boolean;
  pago_movil?: {
    phone?: string | null;
    bank?: string | null;
    cedula?: string | null;
  };
}

interface ComercialOrder {
  order_id: string;
  status: string;
  delivery_address?: string | null;
  delivery_reference?: string | null;
  payment_method?: string;
  payment_reference?: string | null;
  items?: { name: string; quantity: number; price_usd: number }[];
  subtotal?: number;
  total_usd?: number;
  notes?: string | null;
  created_at?: string | null;
}

const POLL_MS = 10000;

export default function ComercialDashboard() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user } = useAuthStore();
  const { location: userLocation } = useCurrentLocation();

  const [store, setStore] = useState<StoreData | null>(null);
  const [incomingOrders, setIncomingOrders] = useState<ComercialOrder[]>([]);
  const [activeOrders, setActiveOrders] = useState<ComercialOrder[]>([]);
  const [todayStats, setTodayStats] = useState({ total_orders: 0, total_revenue: 0, pending: 0 });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [togglingOpen, setTogglingOpen] = useState(false);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);

  // Create store form state
  const [storeForm, setStoreForm] = useState({
    name: '',
    category: 'restaurante',
    address: '',
    phone: '',
    description: '',
  });
  const [selectedAddress, setSelectedAddress] = useState<{
    latitude: number;
    longitude: number;
    name: string;
  } | null>(null);
  const [creatingStore, setCreatingStore] = useState(false);

  // Pago Movil modal state
  const [showPagoMovilModal, setShowPagoMovilModal] = useState(false);
  const [pagoMovilForm, setPagoMovilForm] = useState({ phone: '', bank: '', cedula: '' });
  const [savingPagoMovil, setSavingPagoMovil] = useState(false);

  // Reject order modal state
  const [rejectOrderId, setRejectOrderId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const notify = (title: string, msg: string) => {
    if (Platform.OS === 'web') {
      window.alert(`${title}\n\n${msg}`);
    } else {
      Alert.alert(title, msg);
    }
  };

  const fetchData = useCallback(async () => {
    try {
      const myStoreRes = await marketApi.getMyStore<{ store: StoreData | null }>();
      const owned = myStoreRes?.store ?? null;
      setStore(owned);

      if (!owned) {
        setIncomingOrders([]);
        setActiveOrders([]);
        setTodayStats({ total_orders: 0, total_revenue: 0, pending: 0 });
        return;
      }

      const [incomingRes, activeRes, statsRes] = await Promise.all([
        marketApi.comercialIncoming<{ orders?: ComercialOrder[] }>().catch(() => ({ orders: [] })),
        marketApi.comercialActive<{ orders?: ComercialOrder[] }>().catch(() => ({ orders: [] })),
        marketApi
          .comercialStatsToday<{ total_orders?: number; total_revenue?: number; pending?: number }>()
          .catch(() => null),
      ]);

      setIncomingOrders(Array.isArray(incomingRes?.orders) ? incomingRes.orders : []);
      setActiveOrders(Array.isArray(activeRes?.orders) ? activeRes.orders : []);
      if (statsRes) {
        setTodayStats({
          total_orders: statsRes.total_orders || 0,
          total_revenue: statsRes.total_revenue || 0,
          pending: statsRes.pending || 0,
        });
      }
    } catch {
      // Silent poll failure
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    const timer = setInterval(fetchData, POLL_MS);
    return () => clearInterval(timer);
  }, [fetchData]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchData();
    setRefreshing(false);
  };

  const handleCreateStore = async () => {
    if (!storeForm.name.trim() || storeForm.name.trim().length < 2) {
      notify('Error', 'El nombre de la tienda es obligatorio (mín. 2 caracteres).');
      return;
    }
    const finalAddress = selectedAddress?.name || storeForm.address.trim();
    if (!finalAddress) {
      notify('Error', 'Ingresa o selecciona la dirección de tu tienda.');
      return;
    }

    setCreatingStore(true);
    try {
      await marketApi.createStore({
        name: storeForm.name.trim(),
        category: storeForm.category,
        address: finalAddress,
        lat: selectedAddress?.latitude ?? userLocation?.latitude,
        lng: selectedAddress?.longitude ?? userLocation?.longitude,
        phone: storeForm.phone.trim() || undefined,
        description: storeForm.description.trim() || undefined,
      });
      setStoreForm({ name: '', category: 'restaurante', address: '', phone: '', description: '' });
      setSelectedAddress(null);
      await fetchData();
      notify('¡Tienda creada!', 'Tu comercio ya está activo en Xuve Market.');
    } catch (e: unknown) {
      notify('Error', getSafeErrorMessage(e, 'No se pudo crear la tienda.'));
    } finally {
      setCreatingStore(false);
    }
  };

  const toggleStoreOpen = async () => {
    if (!store) return;
    setTogglingOpen(true);
    const nextOpen = !(store.is_open !== false);
    try {
      const res = await marketApi.updateStore<{ store?: StoreData }>(store.store_id, {
        is_open: nextOpen,
      });
      if (res?.store) {
        setStore(res.store);
      } else {
        setStore((prev) => (prev ? { ...prev, is_open: nextOpen } : prev));
      }
    } catch (e: unknown) {
      notify('Error', getSafeErrorMessage(e, 'No se pudo cambiar el estado de la tienda.'));
    } finally {
      setTogglingOpen(false);
    }
  };

  const acceptOrder = async (orderId: string) => {
    setBusyOrderId(orderId);
    try {
      await marketApi.comercialAccept(orderId);
      await fetchData();
      notify('Pedido aceptado', 'Esperando verificación de pago o preparación.');
    } catch (e: unknown) {
      notify('Error', getSafeErrorMessage(e, 'No se pudo aceptar el pedido.'));
    } finally {
      setBusyOrderId(null);
    }
  };

  const confirmPayment = async (orderId: string) => {
    setBusyOrderId(orderId);
    try {
      await marketApi.comercialConfirmPayment(orderId);
      await fetchData();
      notify('Pago confirmado', 'El pedido pasó a pagado y se está buscando un repartidor.');
    } catch (e: unknown) {
      notify('Error', getSafeErrorMessage(e, 'No se pudo confirmar el pago.'));
    } finally {
      setBusyOrderId(null);
    }
  };

  const markPreparing = async (orderId: string) => {
    setBusyOrderId(orderId);
    try {
      await marketApi.comercialPreparing(orderId);
      await fetchData();
      notify('En preparación', 'Se actualizó el pedido a en preparación.');
    } catch (e: unknown) {
      notify('Error', getSafeErrorMessage(e, 'No se pudo marcar como preparando.'));
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleRejectOrder = async () => {
    if (!rejectOrderId) return;
    setBusyOrderId(rejectOrderId);
    try {
      await marketApi.comercialReject(rejectOrderId, rejectReason.trim() || undefined);
      setRejectOrderId(null);
      setRejectReason('');
      await fetchData();
      notify('Pedido rechazado', 'El pedido fue cancelado.');
    } catch (e: unknown) {
      notify('Error', getSafeErrorMessage(e, 'No se pudo rechazar el pedido.'));
    } finally {
      setBusyOrderId(null);
    }
  };

  const openPagoMovilModal = () => {
    setPagoMovilForm({
      phone: store?.pago_movil?.phone || '',
      bank: store?.pago_movil?.bank || '',
      cedula: store?.pago_movil?.cedula || '',
    });
    setShowPagoMovilModal(true);
  };

  const savePagoMovil = async () => {
    if (!store?.store_id) return;
    setSavingPagoMovil(true);
    try {
      await api.patch(API_ROUTES.market.storePagoMovil(store.store_id), {
        pago_movil_phone: pagoMovilForm.phone.trim() || null,
        pago_movil_bank: pagoMovilForm.bank.trim() || null,
        pago_movil_cedula: pagoMovilForm.cedula.trim() || null,
      });
      setShowPagoMovilModal(false);
      await fetchData();
      notify('Guardado', 'Datos de Pago Móvil de la tienda actualizados.');
    } catch (e: unknown) {
      notify('Error', getSafeErrorMessage(e, 'Error al guardar Pago Móvil.'));
    } finally {
      setSavingPagoMovil(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={colors.roleCommerce} />
      </View>
    );
  }

  // Create-store view when store === null
  if (!store) {
    return (
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.roleLabel}>SOCIO COMERCIAL</Text>
        <Text style={styles.userName}>Configura tu Comercio</Text>
        <Text style={styles.createSub}>
          Crea tu tienda en Xuve Market para publicar productos y recibir pedidos.
        </Text>

        <SubscriptionBanner accentColor={colors.roleCommerce} />

        <View style={styles.createCard}>
          <Text style={styles.formLabel}>Nombre de la tienda *</Text>
          <TextInput
            style={styles.formInput}
            placeholder="Ej: Arepas La Abuela"
            placeholderTextColor={colors.textLight}
            value={storeForm.name}
            onChangeText={(t) => setStoreForm((p) => ({ ...p, name: t }))}
          />

          <Text style={styles.formLabel}>Categoría *</Text>
          <View style={styles.catGrid}>
            {STORE_CATEGORIES.map((cat) => {
              const active = storeForm.category === cat.id;
              return (
                <TouchableOpacity
                  key={cat.id}
                  style={[
                    styles.catChip,
                    active && {
                      borderColor: colors.roleCommerce,
                      backgroundColor: colors.roleCommerce + '18',
                    },
                  ]}
                  onPress={() => setStoreForm((p) => ({ ...p, category: cat.id }))}
                >
                  <Text style={[styles.catChipText, active && { color: colors.roleCommerce, fontWeight: '700' }]}>
                    {cat.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.formLabel}>Buscar dirección en mapa</Text>
          {selectedAddress ? (
            <TouchableOpacity
              style={styles.addressSelected}
              onPress={() => setSelectedAddress(null)}
            >
              <Ionicons name="location" size={16} color={colors.roleCommerce} />
              <Text style={styles.addressSelectedText} numberOfLines={2}>
                {selectedAddress.name}
              </Text>
              <Ionicons name="close-circle" size={18} color={colors.textLight} />
            </TouchableOpacity>
          ) : (
            <View style={{ zIndex: 200 }}>
              <LocationSearchInput
                placeholder="Busca la ubicación de tu local..."
                value={null}
                onLocationSelect={(loc) => {
                  if (loc) setSelectedAddress(loc);
                }}
                dotColor={colors.roleCommerce}
                iconColor={colors.roleCommerce}
                userLocation={userLocation}
                inlineDropdown
              />
            </View>
          )}

          {!selectedAddress && (
            <>
              <Text style={styles.formLabel}>Dirección escrita *</Text>
              <TextInput
                style={styles.formInput}
                placeholder="Av. Principal, Local 4..."
                placeholderTextColor={colors.textLight}
                value={storeForm.address}
                onChangeText={(t) => setStoreForm((p) => ({ ...p, address: t }))}
              />
            </>
          )}

          <Text style={styles.formLabel}>Teléfono</Text>
          <TextInput
            style={styles.formInput}
            placeholder="04121234567"
            placeholderTextColor={colors.textLight}
            keyboardType="phone-pad"
            value={storeForm.phone}
            onChangeText={(t) => setStoreForm((p) => ({ ...p, phone: t }))}
          />

          <Text style={styles.formLabel}>Descripción</Text>
          <TextInput
            style={[styles.formInput, { minHeight: 72, textAlignVertical: 'top' }]}
            placeholder="Describe lo que vendes..."
            placeholderTextColor={colors.textLight}
            multiline
            value={storeForm.description}
            onChangeText={(t) => setStoreForm((p) => ({ ...p, description: t }))}
          />

          <Button
            title="CREAR MI TIENDA"
            onPress={handleCreateStore}
            loading={creatingStore}
            style={{ marginTop: SPACING.lg, backgroundColor: colors.roleCommerce }}
          />
        </View>
      </ScrollView>
    );
  }

  const isStoreOpen = store.is_open !== false;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={colors.roleCommerce}
        />
      }
      showsVerticalScrollIndicator={false}
    >
      {/* Store Header */}
      <View style={styles.storeHeaderCard}>
        <View style={styles.headerTopRow}>
          <View style={[styles.roleAvatar, { backgroundColor: colors.roleCommerce + '20' }]}>
            <Ionicons name="storefront" size={24} color={colors.roleCommerce} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.roleLabel}>SOCIO COMERCIAL · {store.category.toUpperCase()}</Text>
            <Text style={styles.userName}>{store.name || user?.name}</Text>
            {store.address ? (
              <Text style={styles.storeAddressText} numberOfLines={1}>
                {store.address}
              </Text>
            ) : null}
          </View>
          <View style={styles.openToggleCol}>
            <Text
              style={[
                styles.openLabel,
                { color: isStoreOpen ? colors.roleCommerce : colors.error },
              ]}
            >
              {isStoreOpen ? 'ABIERTA' : 'CERRADA'}
            </Text>
            <Switch
              value={isStoreOpen}
              onValueChange={toggleStoreOpen}
              disabled={togglingOpen}
              trackColor={{ false: colors.border, true: colors.roleCommerce + '50' }}
              thumbColor={isStoreOpen ? colors.roleCommerce : colors.textLight}
            />
          </View>
        </View>

        <View style={styles.pagoMovilStrip}>
          <View style={{ flex: 1 }}>
            <Text style={styles.pagoMovilLabel}>Pago Móvil de la tienda</Text>
            <Text style={styles.pagoMovilValue} numberOfLines={1}>
              {store.pago_movil?.phone
                ? `${store.pago_movil.bank || 'Banco'} · ${store.pago_movil.phone} · ${store.pago_movil.cedula || ''}`
                : 'No configurado (toca para agregar)'}
            </Text>
          </View>
          <TouchableOpacity style={styles.editPagoBtn} onPress={openPagoMovilModal}>
            <Ionicons name="pencil" size={16} color={colors.roleCommerce} />
            <Text style={styles.editPagoText}>Configurar</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Subscription Banner */}
      <SubscriptionBanner accentColor={colors.roleCommerce} />

      {/* Today Stats */}
      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Ionicons name="bag" size={20} color={colors.roleCommerce} />
          <Text style={styles.statValue}>{todayStats.total_orders}</Text>
          <Text style={styles.statLabel}>Pedidos hoy</Text>
        </View>
        <View style={styles.statCard}>
          <Ionicons name="cash" size={20} color={colors.primary} />
          <Text style={styles.statValue}>${todayStats.total_revenue.toFixed(2)}</Text>
          <Text style={styles.statLabel}>Ventas hoy</Text>
        </View>
        <View style={styles.statCard}>
          <Ionicons name="time" size={20} color={colors.secondary} />
          <Text style={styles.statValue}>{incomingOrders.length}</Text>
          <Text style={styles.statLabel}>Por aceptar</Text>
        </View>
      </View>

      {/* Quick Navigation */}
      <View style={styles.quickNavRow}>
        <TouchableOpacity
          style={styles.quickNavCard}
          onPress={() => router.push('/(main)/product-manager')}
        >
          <Ionicons name="cube" size={20} color={colors.roleCommerce} />
          <Text style={styles.quickNavText}>Productos</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.quickNavCard}
          onPress={() => router.push('/(main)/store-orders')}
        >
          <Ionicons name="receipt" size={20} color={colors.roleCommerce} />
          <Text style={styles.quickNavText}>Todos los pedidos</Text>
        </TouchableOpacity>
      </View>

      {/* Incoming Orders */}
      <Text style={styles.sectionTitle}>PEDIDOS ENTRANTES ({incomingOrders.length})</Text>
      {incomingOrders.length === 0 ? (
        <View style={styles.emptyBox}>
          <Ionicons name="notifications-outline" size={32} color={colors.textLight} />
          <Text style={styles.emptyText}>No hay pedidos nuevos por aceptar</Text>
        </View>
      ) : (
        incomingOrders.map((order) => {
          const isBusy = busyOrderId === order.order_id;
          return (
            <View key={order.order_id} style={styles.orderCard}>
              <View style={styles.orderHeader}>
                <Text style={styles.orderIdText}>Pedido #{order.order_id.slice(0, 8)}</Text>
                <StatusBadge kind="order" status={order.status} />
              </View>
              <Text style={styles.orderAddress}>
                {order.delivery_address || 'Dirección de entrega'}
              </Text>
              <Text style={styles.orderItems}>
                {order.items?.map((i) => `${i.quantity}x ${i.name}`).join(', ') || 'Productos'} ·{' '}
                <Text style={{ fontWeight: '700', color: colors.roleCommerce }}>
                  ${Number(order.total_usd ?? 0).toFixed(2)}
                </Text>
              </Text>
              <View style={styles.orderActionRow}>
                <TouchableOpacity
                  style={[styles.primaryActionBtn, { flex: 2 }, isBusy && { opacity: 0.6 }]}
                  onPress={() => acceptOrder(order.order_id)}
                  disabled={isBusy}
                >
                  <Text style={styles.primaryActionText}>ACEPTAR</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.rejectOutlineBtn, { flex: 1 }, isBusy && { opacity: 0.6 }]}
                  onPress={() => setRejectOrderId(order.order_id)}
                  disabled={isBusy}
                >
                  <Text style={styles.rejectOutlineText}>Rechazar</Text>
                </TouchableOpacity>
              </View>
            </View>
          );
        })
      )}

      {/* Active Orders */}
      <Text style={[styles.sectionTitle, { marginTop: SPACING.md }]}>
        PEDIDOS ACTIVOS ({activeOrders.length})
      </Text>
      {activeOrders.length === 0 ? (
        <View style={styles.emptyBox}>
          <Ionicons name="bag-outline" size={32} color={colors.textLight} />
          <Text style={styles.emptyText}>No hay pedidos activos en proceso</Text>
        </View>
      ) : (
        activeOrders.map((order) => {
          const isBusy = busyOrderId === order.order_id;
          return (
            <View key={order.order_id} style={styles.orderCard}>
              <View style={styles.orderHeader}>
                <Text style={styles.orderIdText}>Pedido #{order.order_id.slice(0, 8)}</Text>
                <StatusBadge kind="order" status={order.status} />
              </View>
              <Text style={styles.orderAddress}>
                {order.delivery_address || 'Dirección de entrega'}
              </Text>
              <Text style={styles.orderItems}>
                {order.items?.length || 0} productos · Total ${Number(order.total_usd ?? 0).toFixed(2)} ·{' '}
                {order.payment_method || 'pago_movil'}
              </Text>

              {order.payment_method === 'pago_movil' && (
                <View style={styles.refBanner}>
                  <Ionicons
                    name={order.payment_reference ? 'checkmark-circle' : 'time-outline'}
                    size={16}
                    color={order.payment_reference ? colors.roleCommerce : colors.warning}
                  />
                  <Text
                    style={[
                      styles.refText,
                      { color: order.payment_reference ? colors.roleCommerce : colors.textSecondary },
                    ]}
                  >
                    {order.payment_reference
                      ? `Ref. Pago Móvil reportada: #${order.payment_reference}`
                      : 'Esperando que el cliente reporte su referencia'}
                  </Text>
                </View>
              )}

              <View style={styles.orderActionRow}>
                {order.status === 'aceptada' && (
                  <>
                    <TouchableOpacity
                      style={[styles.primaryActionBtn, { flex: 2 }, isBusy && { opacity: 0.6 }]}
                      onPress={() => confirmPayment(order.order_id)}
                      disabled={isBusy}
                    >
                      <Text style={styles.primaryActionText}>CONFIRMAR PAGO</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.rejectOutlineBtn, { flex: 1 }, isBusy && { opacity: 0.6 }]}
                      onPress={() => setRejectOrderId(order.order_id)}
                      disabled={isBusy}
                    >
                      <Text style={styles.rejectOutlineText}>Rechazar</Text>
                    </TouchableOpacity>
                  </>
                )}
                {order.status === 'pagado_comercio' && (
                  <TouchableOpacity
                    style={[
                      styles.primaryActionBtn,
                      { flex: 1, backgroundColor: colors.primary },
                      isBusy && { opacity: 0.6 },
                    ]}
                    onPress={() => markPreparing(order.order_id)}
                    disabled={isBusy}
                  >
                    <Text style={styles.primaryActionText}>MARCAR PREPARANDO</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          );
        })
      )}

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
              <Text style={styles.modalTitle}>Pago Móvil de la tienda</Text>
              <TouchableOpacity onPress={() => setShowPagoMovilModal(false)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <Text style={styles.formLabel}>Teléfono</Text>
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
              <Text style={styles.formLabel}>Cédula / RIF</Text>
              <TextInput
                style={styles.formInput}
                placeholder="J-123456789"
                placeholderTextColor={colors.textLight}
                value={pagoMovilForm.cedula}
                onChangeText={(t) => setPagoMovilForm((p) => ({ ...p, cedula: t }))}
              />
              <Button
                title="GUARDAR PAGO MÓVIL"
                onPress={savePagoMovil}
                loading={savingPagoMovil}
                style={{
                  marginTop: SPACING.lg,
                  marginBottom: SPACING.xl,
                  backgroundColor: colors.roleCommerce,
                }}
              />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Reject Order Modal */}
      <Modal
        visible={Boolean(rejectOrderId)}
        animationType="fade"
        transparent
        onRequestClose={() => setRejectOrderId(null)}
      >
        <View style={styles.centerModalOverlay}>
          <View style={styles.centerModalCard}>
            <Text style={styles.modalTitle}>Rechazar pedido</Text>
            <Text style={styles.modalSub}>Indica un motivo opcional para el cliente:</Text>
            <TextInput
              style={styles.formInput}
              placeholder="Ej: Producto agotado, local por cerrar..."
              placeholderTextColor={colors.textLight}
              value={rejectReason}
              onChangeText={setRejectReason}
            />
            <View style={styles.orderActionRow}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => {
                  setRejectOrderId(null);
                  setRejectReason('');
                }}
              >
                <Text style={styles.modalCancelText}>Volver</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryActionBtn, { flex: 1, backgroundColor: colors.error }]}
                onPress={handleRejectOrder}
              >
                <Text style={styles.primaryActionText}>Rechazar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

function makeStyles(colors: XuveColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    scrollContent: { padding: SPACING.md, paddingBottom: 100 },
    roleLabel: { fontSize: FONT_SIZE.xs, fontWeight: '700', color: colors.roleCommerce, letterSpacing: 1.5 },
    userName: { fontSize: FONT_SIZE.xl, fontWeight: 'bold', color: colors.text },
    createSub: { fontSize: FONT_SIZE.sm, color: colors.textSecondary, marginTop: 4, marginBottom: SPACING.md },
    createCard: {
      backgroundColor: colors.surface,
      borderRadius: BORDER_RADIUS.xxl,
      borderWidth: 1,
      borderColor: colors.border,
      padding: SPACING.lg,
    },
    catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.xs, marginBottom: SPACING.sm },
    catChip: {
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.sm,
      borderRadius: BORDER_RADIUS.full,
      backgroundColor: colors.surfaceHighlight,
      borderWidth: 1,
      borderColor: colors.border,
    },
    catChipText: { fontSize: FONT_SIZE.xs, color: colors.textSecondary },
    addressSelected: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      backgroundColor: colors.roleCommerce + '14',
      borderWidth: 1,
      borderColor: colors.roleCommerce + '50',
      borderRadius: BORDER_RADIUS.lg,
      padding: SPACING.md,
      minHeight: 48,
    },
    addressSelectedText: { flex: 1, fontSize: FONT_SIZE.sm, color: colors.text },
    storeHeaderCard: {
      backgroundColor: colors.surface,
      borderRadius: BORDER_RADIUS.xxl,
      borderWidth: 1,
      borderColor: colors.border,
      padding: SPACING.md,
      marginBottom: SPACING.md,
      gap: SPACING.md,
    },
    headerTopRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
    roleAvatar: { width: 48, height: 48, borderRadius: 24, justifyContent: 'center', alignItems: 'center' },
    storeAddressText: { fontSize: FONT_SIZE.xs, color: colors.textSecondary, marginTop: 2 },
    openToggleCol: { alignItems: 'center', gap: 2 },
    openLabel: { fontSize: 10, fontWeight: '700', letterSpacing: 0.8 },
    pagoMovilStrip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      backgroundColor: colors.surfaceHighlight,
      borderRadius: BORDER_RADIUS.lg,
      padding: SPACING.sm + 2,
      borderWidth: 1,
      borderColor: colors.border,
    },
    pagoMovilLabel: { fontSize: 10, fontWeight: '700', color: colors.textLight, textTransform: 'uppercase' },
    pagoMovilValue: { fontSize: FONT_SIZE.xs, color: colors.text, marginTop: 2 },
    editPagoBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: SPACING.sm + 2,
      paddingVertical: SPACING.xs + 2,
      borderRadius: BORDER_RADIUS.full,
      backgroundColor: colors.roleCommerce + '18',
    },
    editPagoText: { fontSize: FONT_SIZE.xs, fontWeight: '700', color: colors.roleCommerce },
    statsRow: { flexDirection: 'row', gap: SPACING.sm, marginBottom: SPACING.md },
    statCard: { flex: 1, backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, padding: SPACING.md, borderWidth: 1, borderColor: colors.border, alignItems: 'center', gap: SPACING.xs },
    statValue: { fontSize: FONT_SIZE.xl, fontWeight: 'bold', color: colors.text },
    statLabel: { fontSize: FONT_SIZE.xs, color: colors.textLight },
    quickNavRow: { flexDirection: 'row', gap: SPACING.sm, marginBottom: SPACING.lg },
    quickNavCard: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: SPACING.xs,
      backgroundColor: colors.surface,
      borderRadius: BORDER_RADIUS.xl,
      borderWidth: 1,
      borderColor: colors.roleCommerce + '50',
      paddingVertical: SPACING.md,
    },
    quickNavText: { fontSize: FONT_SIZE.sm, fontWeight: '700', color: colors.text },
    sectionTitle: { fontSize: FONT_SIZE.sm, fontWeight: '700', color: colors.textSecondary, letterSpacing: 1, marginBottom: SPACING.sm },
    emptyBox: { backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, borderWidth: 1, borderColor: colors.border, padding: SPACING.lg, alignItems: 'center', gap: SPACING.xs, marginBottom: SPACING.md },
    emptyText: { fontSize: FONT_SIZE.sm, color: colors.textLight },
    orderCard: { backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, borderWidth: 1, borderColor: colors.border, padding: SPACING.md, marginBottom: SPACING.sm, gap: 6 },
    orderHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: SPACING.sm },
    orderIdText: { fontSize: FONT_SIZE.md, fontWeight: '700', color: colors.text },
    orderAddress: { fontSize: FONT_SIZE.sm, color: colors.textSecondary },
    orderItems: { fontSize: FONT_SIZE.xs, color: colors.textLight },
    refBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.surfaceHighlight,
      borderRadius: BORDER_RADIUS.lg,
      padding: SPACING.sm,
      marginTop: 2,
    },
    refText: { fontSize: FONT_SIZE.xs, fontWeight: '600', flex: 1 },
    orderActionRow: { flexDirection: 'row', gap: SPACING.sm, marginTop: SPACING.xs },
    primaryActionBtn: {
      backgroundColor: colors.roleCommerce,
      borderRadius: BORDER_RADIUS.lg,
      paddingVertical: SPACING.sm + 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    primaryActionText: { color: '#FFFFFF', fontSize: FONT_SIZE.xs, fontWeight: '700', letterSpacing: 0.6 },
    rejectOutlineBtn: {
      borderWidth: 1,
      borderColor: colors.error + '60',
      backgroundColor: colors.error + '12',
      borderRadius: BORDER_RADIUS.lg,
      paddingVertical: SPACING.sm + 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rejectOutlineText: { color: colors.error, fontSize: FONT_SIZE.xs, fontWeight: '700' },
    modalOverlay: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
    modalContent: { backgroundColor: colors.surface, borderTopLeftRadius: BORDER_RADIUS.xxl, borderTopRightRadius: BORDER_RADIUS.xxl, padding: SPACING.lg, maxHeight: '85%', borderWidth: 1, borderColor: colors.border },
    modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: SPACING.md },
    modalTitle: { fontSize: FONT_SIZE.xl, fontWeight: 'bold', color: colors.text },
    modalSub: { fontSize: FONT_SIZE.sm, color: colors.textSecondary },
    formLabel: { fontSize: FONT_SIZE.sm, color: colors.textSecondary, marginBottom: SPACING.xs, marginTop: SPACING.md },
    formInput: { backgroundColor: colors.surfaceHighlight, borderWidth: 1, borderColor: colors.border, borderRadius: BORDER_RADIUS.lg, padding: SPACING.md, fontSize: FONT_SIZE.md, color: colors.text, minHeight: 48 },
    centerModalOverlay: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'center', alignItems: 'center', padding: SPACING.lg },
    centerModalCard: { width: '100%', maxWidth: 400, backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xxl, padding: SPACING.lg, borderWidth: 1, borderColor: colors.border, gap: SPACING.sm },
    modalCancelBtn: { flex: 1, borderWidth: 1, borderColor: colors.border, borderRadius: BORDER_RADIUS.lg, paddingVertical: SPACING.sm + 2, alignItems: 'center', justifyContent: 'center' },
    modalCancelText: { fontSize: FONT_SIZE.xs, fontWeight: '600', color: colors.textSecondary },
  });
}
