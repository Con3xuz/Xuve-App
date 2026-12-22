import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SPACING, FONT_SIZE, BORDER_RADIUS, type XuveColors } from '../../src/constants/theme';
import { useTheme } from '../../src/context/ThemeContext';
import { useAuthStore } from '../../src/stores/authStore';
import { Button } from '../../src/components/ui';
import api from '../../src/lib/api';
import { API_ROUTES } from '../../src/lib/api-contract';
import { useCartStore } from '../../src/stores/cartStore';
import { useCurrentLocation } from '../../src/hooks/useCurrentLocation';
import { getSafeErrorMessage } from '../../src/utils/security';

type OrderPaymentMethod = 'pago_movil' | 'efectivo' | 'wallet';

const PAYMENT_OPTIONS: { id: OrderPaymentMethod; label: string; icon: string }[] = [
  { id: 'pago_movil', label: 'Pago Móvil', icon: 'phone-portrait' },
  { id: 'efectivo', label: 'Efectivo', icon: 'cash' },
  { id: 'wallet', label: 'Wallet', icon: 'wallet' },
];

const DELIVERY_FEE_USD = 1.5;

export default function CartScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const { user, refreshUser } = useAuthStore();
  const { items: cart, removeItem, updateQuantity, clearCart } = useCartStore();
  const { location: gpsLocation, isLoading: locationLoading } = useCurrentLocation();

  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryReference, setDeliveryReference] = useState('');
  const [notes, setNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<OrderPaymentMethod>('pago_movil');
  const [loading, setLoading] = useState(false);

  const cartTotal = cart.reduce((sum, i) => sum + i.price_usd * i.quantity, 0);
  const total = cartTotal + DELIVERY_FEE_USD;
  const availableBalance = (user?.wallet_balance || 0) - (user?.wallet_held || 0);

  const distinctStores = useMemo(() => new Set(cart.map((i) => i.store_id)), [cart]);
  const hasMultiStoreConflict = distinctStores.size > 1;
  const isWalletInsufficient = paymentMethod === 'wallet' && availableBalance < total;

  const notify = (title: string, msg: string) => {
    if (Platform.OS === 'web') {
      window.alert(`${title}\n\n${msg}`);
    } else {
      Alert.alert(title, msg);
    }
  };

  const handleCheckout = async () => {
    if (hasMultiStoreConflict) {
      notify(
        'Carrito multi-tienda',
        'Todos los productos del carrito deben pertenecer a una sola tienda. Vacía o elimina los productos de otra tienda.'
      );
      return;
    }
    if (deliveryAddress.trim().length < 4) {
      notify('Error', 'Ingresa una dirección de entrega válida (mínimo 4 caracteres).');
      return;
    }
    if (isWalletInsufficient) {
      notify(
        'Saldo insuficiente',
        `Necesitas $${(total - availableBalance).toFixed(2)} más en tu Wallet o elige Pago Móvil / Efectivo.`
      );
      return;
    }
    const storeId = cart[0]?.store_id;
    if (!storeId) {
      notify('Error', 'Carrito vacío');
      return;
    }

    setLoading(true);
    try {
      await api.post(API_ROUTES.market.orders, {
        store_id: storeId,
        items: cart.map((i) => ({ product_id: i.product_id, quantity: i.quantity })),
        delivery_address: deliveryAddress.trim(),
        delivery_lat: gpsLocation?.latitude,
        delivery_lng: gpsLocation?.longitude,
        delivery_reference: deliveryReference.trim() || undefined,
        payment_method: paymentMethod,
        notes: notes.trim() || undefined,
      });
      clearCart();
      await refreshUser();
      notify('¡Pedido creado!', 'Revisa los detalles y el pago en Mis Pedidos.');
      router.replace('/(main)/orders');
    } catch (error: unknown) {
      notify(
        'Error',
        getSafeErrorMessage(error, 'Error al procesar el pedido', {
          400: 'Revisa la dirección, tienda disponible y los productos del pedido.',
          409: 'El pedido no pudo procesarse porque cambió su estado.',
          422: 'Revisa la dirección de entrega e inténtalo de nuevo.',
        })
      );
    } finally {
      setLoading(false);
    }
  };

  if (cart.length === 0) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.emptyContainer}>
          <Ionicons name="bag-handle-outline" size={64} color={colors.textLight} />
          <Text style={styles.emptyTitle}>Carrito vacío</Text>
          <Text style={styles.emptySubtext}>Agrega productos desde Xuve Market</Text>
          <Button
            title="IR AL MARKET"
            onPress={() => router.replace('/(main)/market')}
            style={{ marginTop: SPACING.lg }}
          />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={20} color={colors.textSecondary} />
          <Text style={styles.backText}>Seguir comprando</Text>
        </TouchableOpacity>
        <View style={styles.headerRow}>
          <Text style={styles.title}>TU CARRITO</Text>
          <TouchableOpacity onPress={clearCart}>
            <Text style={styles.clearText}>Vaciar</Text>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {hasMultiStoreConflict && (
          <View style={styles.multiStoreBanner}>
            <Ionicons name="warning" size={20} color={colors.error} />
            <Text style={styles.multiStoreText}>
              Solo puedes pedir de una tienda a la vez. Elimina productos hasta dejar una sola tienda o vacía el carrito.
            </Text>
          </View>
        )}

        {cart.map((item) => (
          <View key={item.product_id} style={styles.cartItem}>
            <View style={styles.cartItemImage}>
              <Ionicons name="cube" size={24} color={colors.primary + '80'} />
            </View>
            <View style={styles.cartItemInfo}>
              <Text style={styles.cartItemName} numberOfLines={1}>{item.name}</Text>
              <Text style={styles.cartItemPrice}>${item.price_usd.toFixed(2)} c/u</Text>
            </View>
            <View style={styles.quantityControls}>
              <TouchableOpacity
                style={styles.qtyBtn}
                onPress={() => updateQuantity(item.product_id, item.quantity - 1)}
              >
                <Ionicons name="remove" size={16} color={colors.textSecondary} />
              </TouchableOpacity>
              <Text style={styles.qtyText}>{item.quantity}</Text>
              <TouchableOpacity
                style={styles.qtyBtn}
                onPress={() => updateQuantity(item.product_id, item.quantity + 1)}
              >
                <Ionicons name="add" size={16} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <TouchableOpacity style={styles.removeBtn} onPress={() => removeItem(item.product_id)}>
              <Ionicons name="trash" size={18} color={colors.accent} />
            </TouchableOpacity>
          </View>
        ))}

        {/* Delivery Info */}
        <View style={styles.addressSection}>
          <View style={styles.addressLabel}>
            <Ionicons name="location" size={16} color={colors.primary} />
            <Text style={styles.addressLabelText}>Dirección de entrega *</Text>
          </View>
          <TextInput
            style={styles.addressInput}
            placeholder="Av. Las Américas, Edificio..."
            placeholderTextColor={colors.textLight}
            value={deliveryAddress}
            onChangeText={setDeliveryAddress}
          />

          <View style={[styles.addressLabel, { marginTop: SPACING.md }]}>
            <Ionicons name="flag" size={16} color={colors.secondary} />
            <Text style={styles.addressLabelText}>Punto de referencia (opcional)</Text>
          </View>
          <TextInput
            style={styles.addressInput}
            placeholder="Ej: Frente a la farmacia, portón gris"
            placeholderTextColor={colors.textLight}
            value={deliveryReference}
            onChangeText={setDeliveryReference}
          />

          <View style={[styles.addressLabel, { marginTop: SPACING.md }]}>
            <Ionicons name="chatbox-ellipses-outline" size={16} color={colors.textSecondary} />
            <Text style={styles.addressLabelText}>Notas para la tienda / repartidor (opcional)</Text>
          </View>
          <TextInput
            style={styles.addressInput}
            placeholder="Ej: Tocar timbre, sin cebolla..."
            placeholderTextColor={colors.textLight}
            value={notes}
            onChangeText={setNotes}
          />

          <View style={styles.gpsRow}>
            <Ionicons
              name={gpsLocation ? 'navigate-circle' : 'locate-outline'}
              size={16}
              color={gpsLocation ? colors.success : colors.textLight}
            />
            <Text style={styles.gpsText}>
              {locationLoading
                ? 'Obteniendo ubicación GPS...'
                : gpsLocation
                  ? `GPS adjunto (${gpsLocation.latitude.toFixed(4)}, ${gpsLocation.longitude.toFixed(4)})`
                  : 'GPS no disponible — se usará la dirección escrita'}
            </Text>
          </View>
        </View>

        {/* Payment Method */}
        <Text style={styles.sectionLabel}>MÉTODO DE PAGO</Text>
        <View style={styles.paymentRow}>
          {PAYMENT_OPTIONS.map((opt) => {
            const active = paymentMethod === opt.id;
            return (
              <TouchableOpacity
                key={opt.id}
                style={[styles.paymentCard, active && styles.paymentCardActive]}
                onPress={() => setPaymentMethod(opt.id)}
              >
                <Ionicons
                  name={opt.icon as any}
                  size={22}
                  color={active ? colors.primary : colors.textSecondary}
                />
                <Text style={[styles.paymentLabel, active && styles.paymentLabelActive]}>
                  {opt.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Summary */}
        <View style={styles.summaryCard}>
          <Text style={styles.summaryTitle}>Resumen</Text>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>
              Subtotal ({cart.reduce((s, i) => s + i.quantity, 0)} items)
            </Text>
            <Text style={styles.summaryValue}>${cartTotal.toFixed(2)}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Delivery</Text>
            <Text style={styles.summaryValue}>${DELIVERY_FEE_USD.toFixed(2)}</Text>
          </View>
          <View style={[styles.summaryRow, styles.summaryTotal]}>
            <Text style={styles.totalLabel}>Total</Text>
            <Text style={styles.totalValue}>${total.toFixed(2)}</Text>
          </View>

          {paymentMethod === 'wallet' && (
            <View
              style={[
                styles.balanceCheck,
                {
                  borderColor: !isWalletInsufficient ? colors.primary + '30' : colors.accent + '30',
                  backgroundColor: !isWalletInsufficient ? colors.primary + '10' : colors.accent + '10',
                },
              ]}
            >
              <View style={styles.balanceRow}>
                <Text style={styles.summaryLabel}>Tu saldo disponible:</Text>
                <Text
                  style={[
                    styles.summaryValue,
                    { color: !isWalletInsufficient ? colors.primary : colors.accent },
                  ]}
                >
                  ${availableBalance.toFixed(2)}
                </Text>
              </View>
              {isWalletInsufficient && (
                <Text style={styles.insufficientText}>
                  Necesitas ${(total - availableBalance).toFixed(2)} más para pagar con Wallet.
                </Text>
              )}
            </View>
          )}
        </View>
      </ScrollView>

      <View style={styles.checkoutBar}>
        <Button
          title={`CONFIRMAR PEDIDO · $${total.toFixed(2)}`}
          onPress={handleCheckout}
          loading={loading}
          disabled={hasMultiStoreConflict || isWalletInsufficient || deliveryAddress.trim().length < 4}
        />
      </View>
    </SafeAreaView>
  );
}

function makeStyles(colors: XuveColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: SPACING.xl },
    emptyTitle: { fontSize: FONT_SIZE.xl, fontWeight: 'bold', color: colors.text, marginTop: SPACING.md },
    emptySubtext: { fontSize: FONT_SIZE.md, color: colors.textSecondary, marginTop: SPACING.xs },
    header: { padding: SPACING.md, borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.surface },
    backBtn: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs, marginBottom: SPACING.sm },
    backText: { fontSize: FONT_SIZE.sm, color: colors.textSecondary },
    headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    title: { fontSize: FONT_SIZE.xxl, fontWeight: 'bold', color: colors.text, letterSpacing: 2 },
    clearText: { fontSize: FONT_SIZE.sm, color: colors.accent, fontWeight: '600' },
    scrollView: { flex: 1 },
    scrollContent: { padding: SPACING.md, paddingBottom: 100 },
    multiStoreBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      padding: SPACING.md,
      borderRadius: BORDER_RADIUS.xl,
      backgroundColor: colors.error + '16',
      borderWidth: 1,
      borderColor: colors.error + '50',
      marginBottom: SPACING.md,
    },
    multiStoreText: { flex: 1, fontSize: FONT_SIZE.sm, color: colors.error, fontWeight: '600' },
    cartItem: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, padding: SPACING.md, borderWidth: 1, borderColor: colors.border, marginBottom: SPACING.sm },
    cartItemImage: { width: 48, height: 48, borderRadius: BORDER_RADIUS.lg, backgroundColor: colors.surfaceHighlight, justifyContent: 'center', alignItems: 'center' },
    cartItemInfo: { flex: 1 },
    cartItemName: { fontSize: FONT_SIZE.md, fontWeight: '500', color: colors.text },
    cartItemPrice: { fontSize: FONT_SIZE.sm, color: colors.textSecondary, marginTop: 2 },
    quantityControls: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
    qtyBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.surfaceHighlight, borderWidth: 1, borderColor: colors.border, justifyContent: 'center', alignItems: 'center' },
    qtyText: { fontSize: FONT_SIZE.md, fontWeight: '600', color: colors.text, width: 24, textAlign: 'center' },
    removeBtn: { padding: SPACING.sm },
    addressSection: { marginVertical: SPACING.md },
    addressLabel: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs, marginBottom: SPACING.xs + 2 },
    addressLabelText: { fontSize: FONT_SIZE.sm, color: colors.textSecondary, fontWeight: '500' },
    addressInput: { backgroundColor: colors.surfaceHighlight, borderWidth: 1, borderColor: colors.border, borderRadius: BORDER_RADIUS.lg, padding: SPACING.md, fontSize: FONT_SIZE.md, color: colors.text, minHeight: 48 },
    gpsRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: SPACING.sm },
    gpsText: { fontSize: FONT_SIZE.xs, color: colors.textSecondary },
    sectionLabel: { fontSize: FONT_SIZE.xs, fontWeight: '700', color: colors.textLight, letterSpacing: 1, marginBottom: SPACING.sm },
    paymentRow: { flexDirection: 'row', gap: SPACING.sm, marginBottom: SPACING.md },
    paymentCard: { flex: 1, alignItems: 'center', paddingVertical: SPACING.md, borderRadius: BORDER_RADIUS.xl, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, gap: 4 },
    paymentCardActive: { borderColor: colors.primary, borderWidth: 2, backgroundColor: colors.primary + '14' },
    paymentLabel: { fontSize: FONT_SIZE.xs, fontWeight: '600', color: colors.textSecondary },
    paymentLabelActive: { color: colors.primary },
    summaryCard: { backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, padding: SPACING.md, borderWidth: 1, borderColor: colors.border },
    summaryTitle: { fontSize: FONT_SIZE.lg, fontWeight: '600', color: colors.text, marginBottom: SPACING.md },
    summaryRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: SPACING.sm },
    summaryLabel: { fontSize: FONT_SIZE.sm, color: colors.textSecondary },
    summaryValue: { fontSize: FONT_SIZE.sm, color: colors.textSecondary, fontWeight: '500' },
    summaryTotal: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: SPACING.sm, marginTop: SPACING.xs },
    totalLabel: { fontSize: FONT_SIZE.md, fontWeight: '600', color: colors.text },
    totalValue: { fontSize: FONT_SIZE.lg, fontWeight: 'bold', color: colors.primary },
    balanceCheck: { marginTop: SPACING.md, padding: SPACING.sm, borderRadius: BORDER_RADIUS.lg, borderWidth: 1 },
    balanceRow: { flexDirection: 'row', justifyContent: 'space-between' },
    insufficientText: { fontSize: FONT_SIZE.xs, color: colors.accent, marginTop: SPACING.xs },
    checkoutBar: { padding: SPACING.md, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.background },
  });
}
