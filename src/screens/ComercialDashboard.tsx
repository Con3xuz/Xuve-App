import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  RefreshControl, Alert, TextInput, Modal, KeyboardAvoidingView, Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../stores/authStore';
import { Button } from '../components/ui';
import { SPACING, FONT_SIZE, BORDER_RADIUS, type XuveColors } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import LocationSearchInput from '../components/LocationSearchInput';
import { useCurrentLocation } from '../hooks/useCurrentLocation';
import api from '../lib/api';
import { API_ROUTES } from '../lib/api-contract';
import { getSafeErrorMessage } from '../utils/security';

const PURPLE = '#8B5CF6';

export default function ComercialDashboard() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user } = useAuthStore();
  const { location: userLocation } = useCurrentLocation();
  const [activeTab, setActiveTab] = useState<'pedidos' | 'productos' | 'tienda'>('pedidos');
  const [store, setStore] = useState<any>(null);
  const [products, setProducts] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showProductModal, setShowProductModal] = useState(false);
  const [showStoreModal, setShowStoreModal] = useState(false);
  const [todayStats, setTodayStats] = useState({ orders: 0, revenue: 0 });
  const [productForm, setProductForm] = useState({ name: '', description: '', price: '', category: 'comida', available: true });
  const [storeForm, setStoreForm] = useState({ store_name: '', category: 'restaurante', description: '', address: '', lat: 0, lng: 0, phone: '', opening_hours: '8:00 - 20:00' });
  const [selectedAddress, setSelectedAddress] = useState<{ latitude: number; longitude: number; name: string } | null>(null);
  const [showPagoMovilModal, setShowPagoMovilModal] = useState(false);
  const [pagoMovilForm, setPagoMovilForm] = useState({ phone: '', bank: '', cedula: '' });
  const [confirmingPayment, setConfirmingPayment] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    try {
      const [storesRes, incomingRes, activeRes] = await Promise.all([
        api.get(API_ROUTES.market.stores).catch(() => ({ data: [] })),
        api.get(API_ROUTES.market.comercialIncoming).catch(() => ({ data: { orders: [] } })),
        api.get(API_ROUTES.market.comercialActive).catch(() => ({ data: { orders: [] } })),
      ]);

      const storesPayload = storesRes.data?.stores ?? storesRes.data ?? [];
      const stores = Array.isArray(storesPayload) ? storesPayload : [];
      const ownedStore = stores.find((item: any) => item.owner_id === user?.user_id) ?? null;
      setStore(ownedStore);

      if (ownedStore?.store_id) {
        try {
          const prodRes = await api.get(API_ROUTES.market.storeProducts(ownedStore.store_id));
          setProducts(Array.isArray(prodRes.data) ? prodRes.data : []);
        } catch { setProducts([]); }
      } else { setProducts([]); }

      setOrders([...(incomingRes.data.orders || []), ...(activeRes.data.orders || [])]);

      try {
        const statsRes = await api.get(API_ROUTES.market.comercialStatsToday);
        setTodayStats({ orders: statsRes.data.total_orders || 0, revenue: statsRes.data.total_revenue || 0 });
      } catch { setTodayStats({ orders: 0, revenue: 0 }); }
    } catch { Alert.alert('Error de red', 'No se pudieron cargar los datos comerciales.'); }
    setLoading(false);
  }, [user?.user_id]);

  useEffect(() => { fetchData(); }, [fetchData]);
  const onRefresh = async () => { setRefreshing(true); await fetchData(); setRefreshing(false); };

  const handleCreateStore = async () => {
    if (!storeForm.store_name.trim()) { Alert.alert('Error', 'El nombre de tienda es obligatorio'); return; }
    if (!selectedAddress) { Alert.alert('Error', 'Selecciona la dirección de tu tienda en el mapa'); return; }
    try {
      const descriptionParts = [
        storeForm.category ? `Categoría: ${storeForm.category}` : '',
        storeForm.phone ? `Teléfono: ${storeForm.phone}` : '',
        storeForm.description || '',
      ].filter(Boolean);
      await api.post(API_ROUTES.market.stores, {
        name: storeForm.store_name.trim(),
        address: selectedAddress.name,
        lat: selectedAddress.latitude,
        lng: selectedAddress.longitude,
        description: descriptionParts.join(' · ').slice(0, 500) || undefined,
      });
      Alert.alert('Listo', 'Tienda creada correctamente');
      setShowStoreModal(false);
      setSelectedAddress(null);
      setStoreForm({ store_name: '', category: 'restaurante', description: '', address: '', lat: 0, lng: 0, phone: '', opening_hours: '8:00 - 20:00' });
      await fetchData();
    } catch (e: any) {
      Alert.alert('Error', getSafeErrorMessage(e, 'No se pudo crear la tienda', {
        400: 'Revisa los datos de la tienda.',
        409: 'Ya existe una tienda asociada a tu cuenta.',
        422: 'Revisa el nombre y la dirección de la tienda.',
      }));
    }
  };

  const handleAddProduct = async () => {
    if (!store?.store_id) { Alert.alert('Error', 'Primero debes crear una tienda'); return; }
    if (!productForm.name.trim() || !productForm.price.trim()) { Alert.alert('Error', 'Nombre y precio son obligatorios'); return; }
    try {
      await api.post(API_ROUTES.market.products, {
        store_id: store.store_id,
        name: productForm.name.trim(),
        price_usd: Number(productForm.price),
        description: productForm.description?.trim() || undefined,
        available: productForm.available,
      });
      Alert.alert('Listo', 'Producto agregado');
      setShowProductModal(false);
      setProductForm({ name: '', description: '', price: '', category: 'comida', available: true });
      await fetchData();
    } catch (e: any) {
      Alert.alert('Error', getSafeErrorMessage(e, 'No se pudo agregar el producto', {
        400: 'Revisa los datos del producto.',
        409: 'No se pudo agregar porque cambió el estado de la tienda.',
        422: 'Revisa el nombre, precio y descripción del producto.',
      }));
    }
  };

  const acceptOrder = async (orderId: string) => {
    try { await api.post(API_ROUTES.market.comercialAccept(orderId)); Alert.alert('Aceptado'); fetchData(); }
    catch (e: any) {
      Alert.alert('Error', getSafeErrorMessage(e, 'Error al aceptar el pedido', {
        400: 'No se pudo aceptar este pedido.',
        409: 'El pedido cambió de estado.',
        422: 'La solicitud del pedido no es válida.',
      }));
    }
  };

  const confirmPayment = async (orderId: string) => {
    setConfirmingPayment(orderId);
    try {
      await api.post(API_ROUTES.market.comercialConfirmPayment(orderId));
      Alert.alert('✓ Pago confirmado', 'Se está buscando un repartidor para el pedido.');
      fetchData();
    } catch (e: any) {
      Alert.alert('Error', getSafeErrorMessage(e, 'Error al confirmar pago', {
        400: 'No se pudo confirmar el pago.',
        409: 'El pedido cambió de estado.',
        422: 'La confirmación del pago no es válida.',
      }));
    } finally {
      setConfirmingPayment(null);
    }
  };

  const savePagoMovil = async () => {
    if (!store?.store_id) return;
    try {
      await api.patch(API_ROUTES.market.storePagoMovil(store.store_id), {
        pago_movil_phone:  pagoMovilForm.phone  || null,
        pago_movil_bank:   pagoMovilForm.bank   || null,
        pago_movil_cedula: pagoMovilForm.cedula || null,
      });
      Alert.alert('Guardado', 'Datos de Pago Móvil actualizados');
      setShowPagoMovilModal(false);
      fetchData();
    } catch (e: any) {
      Alert.alert('Error', getSafeErrorMessage(e, 'Error al guardar', {
        400: 'Revisa los datos de Pago Móvil.',
        422: 'Revisa teléfono, banco y cédula.',
      }));
    }
  };

  const TABS = [
    { id: 'pedidos' as const, label: 'Pedidos', count: orders.length },
    { id: 'productos' as const, label: 'Productos', count: products.length },
    { id: 'tienda' as const, label: 'Mi Tienda', count: 0 },
  ];

  const orderStatusColors: Record<string, { bg: string; text: string; label: string }> = {
    creada:          { bg: '#F59E0B20', text: '#F59E0B', label: 'Pendiente' },
    aceptada:        { bg: '#3B82F620', text: '#3B82F6', label: 'Aceptada — Espera pago' },
    pagado_comercio: { bg: '#16A34A20', text: '#16A34A', label: 'Pago recibido ✓' },
    preparando:      { bg: '#F9731620', text: '#F97316', label: 'Preparando' },
    recogida:        { bg: colors.secondary + '20', text: colors.secondary, label: 'En camino' },
    entregada:       { bg: colors.primary + '20', text: colors.primary, label: 'Completada' },
    cancelada:       { bg: colors.accent + '20', text: colors.accent, label: 'Cancelada' },
  };

  if (!store && !loading) {
    return (
      <View style={styles.emptyStoreContainer}>
        <Ionicons name="storefront-outline" size={64} color={colors.textLight} />
        <Text style={styles.emptyStoreTitle}>Crea tu Tienda</Text>
        <Text style={styles.emptyStoreSubtitle}>Configura tu comercio para empezar a vender</Text>
        <Button title="CREAR MI TIENDA" onPress={() => setShowStoreModal(true)} style={{ marginTop: SPACING.lg, backgroundColor: PURPLE }} />

        <Modal visible={showStoreModal} animationType="slide" transparent onRequestClose={() => setShowStoreModal(false)}>
          <KeyboardAvoidingView style={styles.modalOverlay} behavior="padding" keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 24}>
            <View style={styles.modalContent}>
              <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>Crear Tienda</Text>
                  <TouchableOpacity onPress={() => setShowStoreModal(false)}>
                    <Ionicons name="close" size={24} color={colors.text} />
                  </TouchableOpacity>
                </View>
                <Text style={styles.formLabel}>Nombre *</Text>
                <TextInput style={styles.formInput} placeholder="Mi Tienda" placeholderTextColor={colors.textLight}
                  value={storeForm.store_name} onChangeText={(t) => setStoreForm(p => ({ ...p, store_name: t }))} />
                <Text style={styles.formLabel}>Categoría</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  {['restaurante', 'farmacia', 'minimarket', 'supermercado', 'panaderia', 'otros'].map(cat => (
                    <TouchableOpacity key={cat} style={[styles.catChip, storeForm.category === cat && { borderColor: PURPLE, backgroundColor: PURPLE + '15' }]}
                      onPress={() => setStoreForm(p => ({ ...p, category: cat }))}>
                      <Text style={[styles.catChipText, storeForm.category === cat && { color: PURPLE }]}>{cat}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
                <Text style={styles.formLabel}>Dirección *</Text>
                {selectedAddress ? (
                  <TouchableOpacity
                    style={styles.addressSelected}
                    onPress={() => setSelectedAddress(null)}
                  >
                    <Ionicons name="location" size={16} color={PURPLE} />
                    <Text style={styles.addressSelectedText} numberOfLines={2}>{selectedAddress.name}</Text>
                    <Ionicons name="close-circle" size={18} color={colors.textLight} />
                  </TouchableOpacity>
                ) : (
                  <View style={styles.locationSearchWrapper}>
                    <LocationSearchInput
                      placeholder="Busca la dirección de tu tienda..."
                      value={null}
                      onLocationSelect={(loc) => {
                        if (loc) setSelectedAddress(loc);
                      }}
                      dotColor={PURPLE}
                      iconColor={PURPLE}
                      userLocation={userLocation}
                      inlineDropdown
                    />
                  </View>
                )}
                <Text style={styles.formLabel}>Teléfono</Text>
                <TextInput style={styles.formInput} placeholder="0412..." placeholderTextColor={colors.textLight} keyboardType="phone-pad"
                  value={storeForm.phone} onChangeText={(t) => setStoreForm(p => ({ ...p, phone: t }))} />
                <Text style={styles.formLabel}>Descripción</Text>
                <TextInput style={[styles.formInput, { minHeight: 60, textAlignVertical: 'top' }]} placeholder="Describe tu negocio" multiline placeholderTextColor={colors.textLight}
                  value={storeForm.description} onChangeText={(t) => setStoreForm(p => ({ ...p, description: t }))} />
                <Button title="CREAR TIENDA" onPress={handleCreateStore} style={{ marginTop: SPACING.lg, marginBottom: SPACING.xxl, backgroundColor: PURPLE }} />
              </ScrollView>
            </View>
          </KeyboardAvoidingView>
        </Modal>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={PURPLE} />}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.headerRow}>
        <View style={[styles.roleAvatar, { backgroundColor: PURPLE + '20' }]}>
          <Ionicons name="storefront" size={24} color={PURPLE} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.roleLabel, { color: PURPLE }]}>SOCIO COMERCIAL</Text>
          <Text style={styles.userName}>{store?.store_name || store?.name || user?.name}</Text>
        </View>
      </View>

      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Ionicons name="bag" size={20} color={PURPLE} />
          <Text style={styles.statValue}>{todayStats.orders}</Text>
          <Text style={styles.statLabel}>Pedidos hoy</Text>
        </View>
        <View style={styles.statCard}>
          <Ionicons name="cash" size={20} color={colors.primary} />
          <Text style={styles.statValue}>${todayStats.revenue.toFixed(2)}</Text>
          <Text style={styles.statLabel}>Ventas hoy</Text>
        </View>
        <View style={styles.statCard}>
          <Ionicons name="cube" size={20} color={colors.secondary} />
          <Text style={styles.statValue}>{products.length}</Text>
          <Text style={styles.statLabel}>Productos</Text>
        </View>
      </View>

      {/* Tabs */}
      <View style={styles.tabsRow}>
        {TABS.map(tab => (
          <TouchableOpacity key={tab.id} style={[styles.tabBtn, activeTab === tab.id && { backgroundColor: PURPLE, borderColor: PURPLE }]}
            onPress={() => setActiveTab(tab.id)}>
            <Text style={[styles.tabText, activeTab === tab.id && { color: '#fff' }]}>{tab.label}</Text>
            {tab.count > 0 && <Text style={[styles.tabCount, activeTab === tab.id && { color: 'rgba(255,255,255,0.8)' }]}>{tab.count}</Text>}
          </TouchableOpacity>
        ))}
      </View>

      {/* Orders Tab */}
      {activeTab === 'pedidos' && (
        <>
          {orders.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons name="bag-outline" size={40} color={colors.textLight} />
              <Text style={styles.emptyText}>No hay pedidos</Text>
            </View>
          ) : (
            orders.map((order: any) => {
              const ost = orderStatusColors[order.status] || orderStatusColors.creada;
              const isConfirming = confirmingPayment === order.order_id;
              return (
                <View key={order.order_id} style={styles.orderCard}>
                  <View style={styles.orderHeader}>
                    <Text style={styles.orderClient}>{order.client_name || 'Cliente'}</Text>
                    <View style={[styles.orderStatusBadge, { backgroundColor: ost.bg }]}>
                      <Text style={[styles.orderStatusText, { color: ost.text }]}>{ost.label}</Text>
                    </View>
                  </View>
                  <Text style={styles.orderAddress} numberOfLines={1}>{order.delivery_address || 'Dirección'}</Text>
                  <Text style={styles.orderItems}>{order.items?.length || 0} productos • ${(order.total_usd ?? 0).toFixed(2)}</Text>

                  {/* Acción: Aceptar pedido */}
                  {order.status === 'creada' && (
                    <TouchableOpacity style={[styles.acceptOrderBtn, { backgroundColor: PURPLE }]} onPress={() => acceptOrder(order.order_id)}>
                      <Text style={styles.acceptOrderText}>ACEPTAR PEDIDO</Text>
                    </TouchableOpacity>
                  )}

                  {/* Acción P2P: Confirmar que recibimos el Pago Móvil del cliente */}
                  {order.status === 'aceptada' && (
                    <View style={styles.p2pSection}>
                      <Text style={styles.p2pHint}>
                        El cliente debe pagarte vía Pago Móvil antes de confirmar.
                      </Text>
                      <TouchableOpacity
                        style={[styles.acceptOrderBtn, { backgroundColor: '#16A34A', opacity: isConfirming ? 0.6 : 1 }]}
                        onPress={() => confirmPayment(order.order_id)}
                        disabled={isConfirming}
                      >
                        <Ionicons name="checkmark-circle" size={16} color="#fff" />
                        <Text style={styles.acceptOrderText}>
                          {isConfirming ? 'CONFIRMANDO...' : '✓ RECIBÍ EL PAGO'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}

                  {/* Badge P2P confirmado */}
                  {order.status === 'pagado_comercio' && (
                    <View style={styles.p2pConfirmedBadge}>
                      <Ionicons name="checkmark-circle" size={14} color="#16A34A" />
                      <Text style={styles.p2pConfirmedText}>Pago confirmado — buscando repartidor</Text>
                    </View>
                  )}
                </View>
              );
            })
          )}
        </>
      )}

      {/* Products Tab */}
      {activeTab === 'productos' && (
        <>
          <TouchableOpacity style={[styles.addProductBtn, { borderColor: PURPLE }]} onPress={() => setShowProductModal(true)}>
            <Ionicons name="add" size={20} color={PURPLE} />
            <Text style={[styles.addProductText, { color: PURPLE }]}>AGREGAR PRODUCTO</Text>
          </TouchableOpacity>
          {products.map((product: any) => (
            <View key={product.product_id} style={styles.productCard}>
              <View style={styles.productIcon}><Ionicons name="cube" size={20} color={PURPLE + '80'} /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.productName}>{product.name}</Text>
                <Text style={styles.productDesc} numberOfLines={1}>{product.description}</Text>
              </View>
              <Text style={styles.productPrice}>${(product.price_usd ?? 0).toFixed(2)}</Text>
            </View>
          ))}
        </>
      )}

      {/* Store Tab */}
      {activeTab === 'tienda' && store && (
        <>
          <View style={styles.storeInfoCard}>
            {[
              { icon: 'storefront', label: 'Nombre', value: store.store_name || store.name },
              { icon: 'grid', label: 'Categoría', value: store.category },
              { icon: 'location', label: 'Dirección', value: store.address || 'No definida' },
              { icon: 'call', label: 'Teléfono', value: store.phone || 'No definido' },
            ].map((row, i) => (
              <View key={i} style={styles.storeInfoRow}>
                <Ionicons name={row.icon as any} size={18} color={PURPLE} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.storeInfoLabel}>{row.label}</Text>
                  <Text style={styles.storeInfoValue}>{row.value}</Text>
                </View>
              </View>
            ))}
          </View>

          {/* Pago Móvil P2P */}
          <View style={[styles.storeInfoCard, { marginTop: SPACING.md }]}>
            <View style={[styles.storeInfoRow, { borderBottomWidth: 0 }]}>
              <Ionicons name="phone-portrait" size={18} color={PURPLE} />
              <View style={{ flex: 1 }}>
                <Text style={styles.storeInfoLabel}>Pago Móvil (clientes te pagan aquí)</Text>
                {store.pago_movil?.phone ? (
                  <>
                    <Text style={styles.storeInfoValue}>{store.pago_movil.phone} · {store.pago_movil.bank || 'Sin banco'}</Text>
                    <Text style={[styles.storeInfoLabel, { marginTop: 2 }]}>CI: {store.pago_movil.cedula || 'No definida'}</Text>
                  </>
                ) : (
                  <Text style={[styles.storeInfoLabel, { color: colors.accent }]}>No configurado — los clientes no saben cómo pagarte</Text>
                )}
              </View>
              <TouchableOpacity
                style={styles.editPagoMovilBtn}
                onPress={() => {
                  setPagoMovilForm({
                    phone:  store.pago_movil?.phone  || '',
                    bank:   store.pago_movil?.bank   || '',
                    cedula: store.pago_movil?.cedula || '',
                  });
                  setShowPagoMovilModal(true);
                }}
              >
                <Ionicons name="pencil" size={16} color={PURPLE} />
              </TouchableOpacity>
            </View>
          </View>
        </>
      )}

      <Text style={styles.sectionTitle}>ACCIONES RAPIDAS</Text>
      <View style={styles.quickActionsRow}>
        <TouchableOpacity style={styles.quickAction} onPress={() => router.push('/(main)/service-history')}>
          <Ionicons name="time" size={20} color={PURPLE} />
          <Text style={styles.quickActionText}>Historial</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.quickAction} onPress={() => router.push('/(main)/chat')}>
          <Ionicons name="chatbubbles" size={20} color={colors.primary} />
          <Text style={styles.quickActionText}>Chat</Text>
        </TouchableOpacity>
      </View>

      {/* Add Product Modal */}
      <Modal visible={showProductModal} animationType="slide" transparent onRequestClose={() => setShowProductModal(false)}>
        <KeyboardAvoidingView style={styles.modalOverlay} behavior="padding" keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 24}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Agregar Producto</Text>
              <TouchableOpacity onPress={() => setShowProductModal(false)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <Text style={styles.formLabel}>Nombre *</Text>
              <TextInput style={styles.formInput} placeholder="Nombre del producto" placeholderTextColor={colors.textLight}
                value={productForm.name} onChangeText={(t) => setProductForm(p => ({ ...p, name: t }))} />
              <Text style={styles.formLabel}>Precio ($) *</Text>
              <TextInput style={styles.formInput} placeholder="0.00" placeholderTextColor={colors.textLight} keyboardType="numeric"
                value={productForm.price} onChangeText={(t) => setProductForm(p => ({ ...p, price: t }))} />
              <Text style={styles.formLabel}>Descripción</Text>
              <TextInput style={[styles.formInput, { minHeight: 60, textAlignVertical: 'top' }]} placeholder="Descripción..." multiline placeholderTextColor={colors.textLight}
                value={productForm.description} onChangeText={(t) => setProductForm(p => ({ ...p, description: t }))} />
              <Button title="AGREGAR PRODUCTO" onPress={handleAddProduct} style={{ marginTop: SPACING.lg, marginBottom: SPACING.xxl, backgroundColor: PURPLE }} />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modal: Configurar Pago Móvil de la tienda */}
      <Modal visible={showPagoMovilModal} animationType="slide" transparent onRequestClose={() => setShowPagoMovilModal(false)}>
        <KeyboardAvoidingView style={styles.modalOverlay} behavior="padding" keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 24}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Datos de Pago Móvil</Text>
              <TouchableOpacity onPress={() => setShowPagoMovilModal(false)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>
            <Text style={[styles.formLabel, { color: colors.textSecondary, marginBottom: SPACING.md }]}>
              Los clientes usarán estos datos para pagarte al hacer un pedido.
            </Text>
            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <Text style={styles.formLabel}>Teléfono Pago Móvil</Text>
              <TextInput style={styles.formInput} placeholder="04121234567" placeholderTextColor={colors.textLight}
                keyboardType="phone-pad" value={pagoMovilForm.phone}
                onChangeText={(t) => setPagoMovilForm(p => ({ ...p, phone: t }))} />
              <Text style={styles.formLabel}>Banco</Text>
              <TextInput style={styles.formInput} placeholder="Banesco, Provincial, Mercantil..." placeholderTextColor={colors.textLight}
                value={pagoMovilForm.bank}
                onChangeText={(t) => setPagoMovilForm(p => ({ ...p, bank: t }))} />
              <Text style={styles.formLabel}>Cédula / RIF</Text>
              <TextInput style={styles.formInput} placeholder="V-12345678" placeholderTextColor={colors.textLight}
                value={pagoMovilForm.cedula}
                onChangeText={(t) => setPagoMovilForm(p => ({ ...p, cedula: t }))} />
              <Button title="GUARDAR DATOS" onPress={savePagoMovil}
                style={{ marginTop: SPACING.lg, marginBottom: SPACING.xxl, backgroundColor: PURPLE }} />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </ScrollView>
  );
}

function makeStyles(colors: XuveColors) {
  return StyleSheet.create({
    container:          { flex: 1, backgroundColor: colors.background },
    scrollContent:      { padding: SPACING.md, paddingBottom: 100 },
    emptyStoreContainer:{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: SPACING.xl, backgroundColor: colors.background },
    emptyStoreTitle:    { fontSize: FONT_SIZE.xl, fontWeight: 'bold', color: colors.text, marginTop: SPACING.md },
    emptyStoreSubtitle: { fontSize: FONT_SIZE.md, color: colors.textSecondary, textAlign: 'center', marginTop: SPACING.sm },
    headerRow:          { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, marginBottom: SPACING.md },
    roleAvatar:         { width: 48, height: 48, borderRadius: 24, justifyContent: 'center', alignItems: 'center' },
    roleLabel:          { fontSize: FONT_SIZE.xs, fontWeight: '700', letterSpacing: 2 },
    userName:           { fontSize: FONT_SIZE.xl, fontWeight: 'bold', color: colors.text },
    statsRow:           { flexDirection: 'row', gap: SPACING.sm, marginBottom: SPACING.md },
    statCard:           { flex: 1, backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, padding: SPACING.md, borderWidth: 1, borderColor: colors.border, alignItems: 'center', gap: SPACING.xs },
    statValue:          { fontSize: FONT_SIZE.xl, fontWeight: 'bold', color: colors.text },
    statLabel:          { fontSize: FONT_SIZE.xs, color: colors.textLight },
    tabsRow:            { flexDirection: 'row', gap: SPACING.sm, marginBottom: SPACING.md },
    tabBtn:             { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: SPACING.sm + 2, borderRadius: BORDER_RADIUS.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
    tabText:            { fontSize: FONT_SIZE.sm, fontWeight: '600', color: colors.textSecondary },
    tabCount:           { fontSize: FONT_SIZE.xs, color: colors.textLight },
    emptyBox:           { backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, borderWidth: 1, borderColor: colors.border, padding: SPACING.xl, alignItems: 'center', gap: SPACING.sm },
    emptyText:          { fontSize: FONT_SIZE.md, color: colors.textLight },
    orderCard:          { backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, borderWidth: 1, borderColor: colors.border, padding: SPACING.md, marginBottom: SPACING.sm },
    orderHeader:        { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: SPACING.xs },
    orderClient:        { fontSize: FONT_SIZE.md, fontWeight: '600', color: colors.text },
    orderStatusBadge:   { paddingHorizontal: SPACING.sm, paddingVertical: 2, borderRadius: BORDER_RADIUS.full },
    orderStatusText:    { fontSize: FONT_SIZE.xs, fontWeight: '600' },
    orderAddress:       { fontSize: FONT_SIZE.sm, color: colors.textSecondary },
    orderItems:         { fontSize: FONT_SIZE.xs, color: colors.textLight, marginTop: 4 },
    acceptOrderBtn:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACING.xs, marginTop: SPACING.sm, paddingVertical: SPACING.sm, borderRadius: BORDER_RADIUS.lg },
    acceptOrderText:    { color: '#fff', fontWeight: '700', fontSize: FONT_SIZE.sm, letterSpacing: 0.5 },
    addProductBtn:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACING.sm, paddingVertical: SPACING.md, borderRadius: BORDER_RADIUS.xl, borderWidth: 1.5, borderStyle: 'dashed', marginBottom: SPACING.md },
    addProductText:     { fontWeight: '700', fontSize: FONT_SIZE.md, letterSpacing: 0.5 },
    productCard:        { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, borderWidth: 1, borderColor: colors.border, padding: SPACING.md, marginBottom: SPACING.sm },
    productIcon:        { width: 44, height: 44, borderRadius: BORDER_RADIUS.lg, backgroundColor: colors.surfaceHighlight, justifyContent: 'center', alignItems: 'center' },
    productName:        { fontSize: FONT_SIZE.md, fontWeight: '600', color: colors.text },
    productDesc:        { fontSize: FONT_SIZE.xs, color: colors.textLight, marginTop: 2 },
    productPrice:       { fontSize: FONT_SIZE.lg, fontWeight: 'bold', color: colors.primary },
    storeInfoCard:        { backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
    storeInfoRow:         { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, padding: SPACING.md, borderBottomWidth: 1, borderBottomColor: colors.border },
    storeInfoLabel:       { fontSize: FONT_SIZE.xs, color: colors.textLight },
    storeInfoValue:       { fontSize: FONT_SIZE.md, color: colors.text, marginTop: 2 },
    editPagoMovilBtn:     { width: 32, height: 32, borderRadius: 16, backgroundColor: PURPLE + '15', justifyContent: 'center', alignItems: 'center' },
    p2pSection:           { marginTop: SPACING.sm, gap: SPACING.xs },
    p2pHint:              { fontSize: FONT_SIZE.xs, color: colors.textSecondary, marginBottom: SPACING.xs },
    p2pConfirmedBadge:    { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: SPACING.sm, backgroundColor: '#16A34A15', borderRadius: BORDER_RADIUS.lg, padding: SPACING.sm },
    p2pConfirmedText:     { fontSize: FONT_SIZE.xs, color: '#16A34A', fontWeight: '600' },
    acceptOrderBtnRow:    { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACING.sm },
    modalOverlay:       { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' },
    modalContent:       { backgroundColor: colors.surface, borderTopLeftRadius: BORDER_RADIUS.xxl, borderTopRightRadius: BORDER_RADIUS.xxl, padding: SPACING.lg, maxHeight: '90%', borderWidth: 1, borderColor: colors.border },
    modalHeader:        { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: SPACING.lg },
    modalTitle:         { fontSize: FONT_SIZE.xl, fontWeight: 'bold', color: colors.text },
    formLabel:          { fontSize: FONT_SIZE.sm, color: colors.textSecondary, marginBottom: SPACING.xs, marginTop: SPACING.md },
    formInput:          { backgroundColor: colors.surfaceHighlight, borderWidth: 1, borderColor: colors.border, borderRadius: BORDER_RADIUS.lg, padding: SPACING.md, fontSize: FONT_SIZE.md, color: colors.text, minHeight: 48 },
    locationSearchWrapper: { zIndex: 200 },
    addressSelected:    { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, backgroundColor: PURPLE + '12', borderWidth: 1, borderColor: PURPLE + '50', borderRadius: BORDER_RADIUS.lg, padding: SPACING.md, minHeight: 48 },
    addressSelectedText:{ flex: 1, fontSize: FONT_SIZE.sm, color: colors.text },
    catChip:            { paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm, borderRadius: BORDER_RADIUS.full, borderWidth: 1, borderColor: colors.border, marginRight: SPACING.sm },
    catChipText:        { fontSize: FONT_SIZE.sm, color: colors.textSecondary, textTransform: 'capitalize' },
    sectionTitle:       { fontSize: FONT_SIZE.sm, fontWeight: '700', color: colors.textSecondary, letterSpacing: 1, marginBottom: SPACING.md },
    quickActionsRow:    { flexDirection: 'row', gap: SPACING.sm, marginBottom: SPACING.lg },
    quickAction:        { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, borderWidth: 1, borderColor: colors.border, paddingVertical: SPACING.md },
    quickActionText:    { fontSize: FONT_SIZE.sm, fontWeight: '600', color: colors.textSecondary },
  });
}
