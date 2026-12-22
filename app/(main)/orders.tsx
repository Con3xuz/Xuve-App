import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Modal,
  TextInput,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SPACING, FONT_SIZE, BORDER_RADIUS, type XuveColors } from '../../src/constants/theme';
import { useTheme } from '../../src/context/ThemeContext';
import { Button } from '../../src/components/ui';
import { StatusBadge } from '../../src/components/StatusBadge';
import { marketApi } from '../../src/api/market';
import { getSafeErrorMessage } from '../../src/utils/security';

interface OrderItemSummary {
  product_id?: string | null;
  name: string;
  price_usd: number;
  quantity: number;
}

interface PagoMovilDetails {
  phone?: string | null;
  bank?: string | null;
  cedula?: string | null;
}

interface MarketOrder {
  order_id: string;
  store_id: string;
  store_name?: string | null;
  status: string;
  items: OrderItemSummary[];
  subtotal: number;
  delivery_fee: number;
  total_usd: number;
  delivery_address?: string | null;
  delivery_reference?: string | null;
  payment_method?: string;
  payment_reference?: string | null;
  notes?: string | null;
  created_at?: string | null;
  store_pago_movil?: PagoMovilDetails | null;
  driver_pago_movil?: PagoMovilDetails | null;
}

const POLL_MS = 15000;

const PAYMENT_LABELS: Record<string, string> = {
  pago_movil: 'Pago Móvil',
  efectivo: 'Efectivo',
  wallet: 'Wallet Xuve',
};

export default function ClientOrdersScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [orders, setOrders] = useState<MarketOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [selectedOrder, setSelectedOrder] = useState<MarketOrder | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [paymentRefInput, setPaymentRefInput] = useState('');
  const [reportingPayment, setReportingPayment] = useState(false);
  const [confirmingReceipt, setConfirmingReceipt] = useState(false);

  const [showDisputeBox, setShowDisputeBox] = useState(false);
  const [disputeReason, setDisputeReason] = useState('');
  const [submittingDispute, setSubmittingDispute] = useState(false);

  const [ratingScore, setRatingScore] = useState(5);
  const [ratingComment, setRatingComment] = useState('');
  const [submittingRating, setSubmittingRating] = useState(false);
  const [ratedOrderIds, setRatedOrderIds] = useState<Record<string, boolean>>({});

  const notify = (title: string, msg: string) => {
    if (Platform.OS === 'web') {
      window.alert(`${title}\n\n${msg}`);
    } else {
      Alert.alert(title, msg);
    }
  };

  const fetchOrders = useCallback(async () => {
    try {
      const data = await marketApi.listOrders<MarketOrder[]>();
      setOrders(Array.isArray(data) ? data : []);
    } catch {
      // Silent refresh failure
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOrders();
    const timer = setInterval(fetchOrders, POLL_MS);
    return () => clearInterval(timer);
  }, [fetchOrders]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchOrders();
    setRefreshing(false);
  };

  const openOrderDetail = async (order: MarketOrder) => {
    setSelectedOrder(order);
    setPaymentRefInput(order.payment_reference || '');
    setShowDisputeBox(false);
    setDisputeReason('');
    setRatingScore(5);
    setRatingComment('');
    setDetailLoading(true);
    try {
      const fresh = await marketApi.getOrderDetail<MarketOrder>(order.order_id);
      setSelectedOrder(fresh);
      setPaymentRefInput(fresh.payment_reference || '');
    } catch {
      // Keep list version
    } finally {
      setDetailLoading(false);
    }
  };

  const handleReportPayment = async () => {
    if (!selectedOrder) return;
    if (paymentRefInput.trim().length < 3) {
      notify('Error', 'Ingresa una referencia válida (mínimo 3 caracteres).');
      return;
    }
    setReportingPayment(true);
    try {
      const res = await marketApi.reportOrderPayment<{ order: MarketOrder }>(
        selectedOrder.order_id,
        paymentRefInput.trim()
      );
      if (res?.order) setSelectedOrder(res.order);
      await fetchOrders();
      notify('Referencia enviada', 'El comercio verificará tu Pago Móvil.');
    } catch (err: unknown) {
      notify('Error', getSafeErrorMessage(err, 'No se pudo reportar el pago.'));
    } finally {
      setReportingPayment(false);
    }
  };

  const handleConfirmReceipt = async () => {
    if (!selectedOrder) return;
    setConfirmingReceipt(true);
    try {
      const res = await marketApi.confirmOrderReceipt<{ order: MarketOrder; message?: string }>(
        selectedOrder.order_id
      );
      if (res?.order) setSelectedOrder(res.order);
      await fetchOrders();
      notify('¡Recepción confirmada!', res?.message || 'Ahora puedes valorar tu pedido.');
    } catch (err: unknown) {
      notify('Error', getSafeErrorMessage(err, 'No se pudo confirmar la recepción.'));
    } finally {
      setConfirmingReceipt(false);
    }
  };

  const handleOpenDispute = async () => {
    if (!selectedOrder) return;
    if (disputeReason.trim().length < 10) {
      notify('Error', 'Describe el motivo con al menos 10 caracteres.');
      return;
    }
    setSubmittingDispute(true);
    try {
      await marketApi.disputeOrder(selectedOrder.order_id, disputeReason.trim());
      const fresh = await marketApi.getOrderDetail<MarketOrder>(selectedOrder.order_id);
      setSelectedOrder(fresh);
      setShowDisputeBox(false);
      await fetchOrders();
      notify('Disputa abierta', 'Nuestro equipo de soporte revisará tu caso.');
    } catch (err: unknown) {
      notify('Error', getSafeErrorMessage(err, 'No se pudo abrir la disputa.'));
    } finally {
      setSubmittingDispute(false);
    }
  };

  const handleRateOrder = async () => {
    if (!selectedOrder) return;
    setSubmittingRating(true);
    try {
      await marketApi.rateOrder(selectedOrder.order_id, {
        score: ratingScore,
        comment: ratingComment.trim() || undefined,
      });
      setRatedOrderIds((prev) => ({ ...prev, [selectedOrder.order_id]: true }));
      notify('¡Gracias!', 'Tu valoración ha sido registrada.');
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 409) {
        setRatedOrderIds((prev) => ({ ...prev, [selectedOrder.order_id]: true }));
        notify('Aviso', 'Este pedido ya fue valorado.');
      } else {
        notify('Error', getSafeErrorMessage(err, 'No se pudo enviar la valoración.'));
      }
    } finally {
      setSubmittingRating(false);
    }
  };

  const canReportPayment =
    selectedOrder &&
    selectedOrder.payment_method === 'pago_movil' &&
    ['creada', 'aceptada'].includes(selectedOrder.status);

  const canConfirmReceipt = selectedOrder?.status === 'entregada';

  const canDispute =
    selectedOrder &&
    ['aceptada', 'pagado_comercio', 'preparando', 'recogida', 'entregada'].includes(
      selectedOrder.status
    );

  const canRate =
    selectedOrder?.status === 'completada' && !ratedOrderIds[selectedOrder.order_id];

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={20} color={colors.textSecondary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>MIS PEDIDOS</Text>
        <TouchableOpacity style={styles.backBtn} onPress={fetchOrders}>
          <Ionicons name="refresh" size={18} color={colors.primary} />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
        }
        showsVerticalScrollIndicator={false}
      >
        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        ) : orders.length === 0 ? (
          <View style={styles.centerBox}>
            <Ionicons name="bag-handle-outline" size={60} color={colors.textLight} />
            <Text style={styles.emptyTitle}>Sin pedidos todavía</Text>
            <Text style={styles.emptySub}>Explora las tiendas de Xuve Market para hacer tu primer pedido.</Text>
            <Button
              title="IR AL MARKET"
              onPress={() => router.push('/(main)/market')}
              style={{ marginTop: SPACING.md }}
            />
          </View>
        ) : (
          orders.map((order) => (
            <TouchableOpacity
              key={order.order_id}
              style={styles.orderCard}
              onPress={() => openOrderDetail(order)}
              activeOpacity={0.8}
            >
              <View style={styles.orderTopRow}>
                <Text style={styles.storeName}>{order.store_name || 'Tienda Market'}</Text>
                <StatusBadge kind="order" status={order.status} />
              </View>
              <Text style={styles.orderMeta}>
                {order.items?.length || 0} productos · {PAYMENT_LABELS[order.payment_method || 'pago_movil'] || order.payment_method}
              </Text>
              {order.delivery_address ? (
                <Text style={styles.orderAddress} numberOfLines={1}>
                  {order.delivery_address}
                </Text>
              ) : null}
              <View style={styles.orderFooter}>
                <Text style={styles.orderDate}>
                  {order.created_at
                    ? new Date(order.created_at).toLocaleDateString('es-VE', {
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : ''}
                </Text>
                <Text style={styles.orderTotal}>${Number(order.total_usd || 0).toFixed(2)}</Text>
              </View>
            </TouchableOpacity>
          ))
        )}
      </ScrollView>

      {/* Order Detail Modal */}
      <Modal
        visible={Boolean(selectedOrder)}
        animationType="slide"
        transparent
        onRequestClose={() => setSelectedOrder(null)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior="padding"
          keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 24}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle}>
                  {selectedOrder?.store_name || 'Detalle del pedido'}
                </Text>
                <Text style={styles.modalSubtitle}>
                  #{selectedOrder?.order_id.slice(0, 8)}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setSelectedOrder(null)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>

            {selectedOrder && (
              <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                <View style={{ marginBottom: SPACING.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <StatusBadge kind="order" status={selectedOrder.status} />
                  {detailLoading && <ActivityIndicator size="small" color={colors.primary} />}
                </View>

                {/* Items */}
                <View style={styles.detailCard}>
                  <Text style={styles.cardHeading}>Productos</Text>
                  {selectedOrder.items?.map((item, idx) => (
                    <View key={`${item.product_id || idx}`} style={styles.itemRow}>
                      <Text style={styles.itemName}>
                        {item.quantity}x {item.name}
                      </Text>
                      <Text style={styles.itemPrice}>
                        ${(item.price_usd * item.quantity).toFixed(2)}
                      </Text>
                    </View>
                  ))}
                  <View style={styles.divider} />
                  <View style={styles.itemRow}>
                    <Text style={styles.mutedLabel}>Subtotal</Text>
                    <Text style={styles.mutedLabel}>${Number(selectedOrder.subtotal || 0).toFixed(2)}</Text>
                  </View>
                  <View style={styles.itemRow}>
                    <Text style={styles.mutedLabel}>Delivery</Text>
                    <Text style={styles.mutedLabel}>${Number(selectedOrder.delivery_fee || 0).toFixed(2)}</Text>
                  </View>
                  <View style={[styles.itemRow, { marginTop: 4 }]}>
                    <Text style={styles.totalLabel}>Total</Text>
                    <Text style={styles.totalValue}>${Number(selectedOrder.total_usd || 0).toFixed(2)}</Text>
                  </View>
                </View>

                {/* Delivery Info */}
                <View style={styles.detailCard}>
                  <Text style={styles.cardHeading}>Entrega y pago</Text>
                  <Text style={styles.infoLine}>Dirección: {selectedOrder.delivery_address || 'No especificada'}</Text>
                  {selectedOrder.delivery_reference ? (
                    <Text style={styles.infoLine}>Referencia: {selectedOrder.delivery_reference}</Text>
                  ) : null}
                  <Text style={styles.infoLine}>
                    Método de pago: {PAYMENT_LABELS[selectedOrder.payment_method || 'pago_movil'] || selectedOrder.payment_method}
                  </Text>
                  {selectedOrder.payment_reference ? (
                    <Text style={[styles.infoLine, { color: colors.success, fontWeight: '700' }]}>
                      Referencia reportada: #{selectedOrder.payment_reference}
                    </Text>
                  ) : null}
                </View>

                {/* Store Pago Movil */}
                {selectedOrder.payment_method === 'pago_movil' && selectedOrder.store_pago_movil && (
                  <View style={styles.pagoMovilCard}>
                    <Text style={styles.cardHeading}>Datos Pago Móvil del Comercio</Text>
                    {selectedOrder.store_pago_movil.phone ? (
                      <>
                        <Text style={styles.infoLine}>Banco: {selectedOrder.store_pago_movil.bank || 'No indicado'}</Text>
                        <Text style={styles.infoLine}>Teléfono: {selectedOrder.store_pago_movil.phone}</Text>
                        <Text style={styles.infoLine}>Cédula/RIF: {selectedOrder.store_pago_movil.cedula || 'No indicado'}</Text>
                      </>
                    ) : (
                      <Text style={styles.mutedLabel}>
                        El comercio aún no ha configurado sus datos de Pago Móvil.
                      </Text>
                    )}
                  </View>
                )}

                {/* Driver Pago Movil */}
                {selectedOrder.driver_pago_movil?.phone && (
                  <View style={styles.pagoMovilCard}>
                    <Text style={styles.cardHeading}>Pago Móvil del Repartidor (Delivery)</Text>
                    <Text style={styles.infoLine}>Banco: {selectedOrder.driver_pago_movil.bank || 'No indicado'}</Text>
                    <Text style={styles.infoLine}>Teléfono: {selectedOrder.driver_pago_movil.phone}</Text>
                    <Text style={styles.infoLine}>Cédula: {selectedOrder.driver_pago_movil.cedula || 'No indicado'}</Text>
                  </View>
                )}

                {/* Report Payment */}
                {canReportPayment && (
                  <View style={styles.detailCard}>
                    <Text style={styles.cardHeading}>Reportar referencia de Pago Móvil</Text>
                    <TextInput
                      style={styles.input}
                      value={paymentRefInput}
                      onChangeText={setPaymentRefInput}
                      placeholder="Ej: 123456 (últimos dígitos)"
                      placeholderTextColor={colors.textLight}
                    />
                    <Button
                      title="REPORTAR PAGO"
                      onPress={handleReportPayment}
                      loading={reportingPayment}
                      style={{ marginTop: SPACING.sm }}
                    />
                  </View>
                )}

                {/* Confirm Receipt */}
                {canConfirmReceipt && (
                  <Button
                    title="CONFIRMAR RECEPCIÓN DEL PEDIDO"
                    onPress={handleConfirmReceipt}
                    loading={confirmingReceipt}
                    style={{ marginBottom: SPACING.md }}
                  />
                )}

                {/* Rate Completed Order */}
                {canRate && (
                  <View style={styles.detailCard}>
                    <Text style={styles.cardHeading}>Calificar pedido</Text>
                    <View style={styles.starsRow}>
                      {[1, 2, 3, 4, 5].map((star) => (
                        <TouchableOpacity key={star} onPress={() => setRatingScore(star)}>
                          <Ionicons
                            name={star <= ratingScore ? 'star' : 'star-outline'}
                            size={30}
                            color={colors.primary}
                          />
                        </TouchableOpacity>
                      ))}
                    </View>
                    <TextInput
                      style={styles.input}
                      value={ratingComment}
                      onChangeText={setRatingComment}
                      placeholder="Comentario opcional..."
                      placeholderTextColor={colors.textLight}
                    />
                    <Button
                      title="ENVIAR CALIFICACIÓN"
                      onPress={handleRateOrder}
                      loading={submittingRating}
                      style={{ marginTop: SPACING.sm }}
                    />
                  </View>
                )}

                {/* Dispute */}
                {canDispute && (
                  <View style={{ marginBottom: SPACING.xl }}>
                    {!showDisputeBox ? (
                      <Button
                        title="REPORTAR PROBLEMA / DISPUTA"
                        variant="outline"
                        onPress={() => setShowDisputeBox(true)}
                      />
                    ) : (
                      <View style={styles.detailCard}>
                        <Text style={styles.cardHeading}>Abrir disputa (mín. 10 caracteres)</Text>
                        <TextInput
                          style={[styles.input, { minHeight: 72, textAlignVertical: 'top' }]}
                          value={disputeReason}
                          onChangeText={setDisputeReason}
                          placeholder="Describe el inconveniente con tu pedido..."
                          placeholderTextColor={colors.textLight}
                          multiline
                        />
                        <View style={{ flexDirection: 'row', gap: SPACING.sm, marginTop: SPACING.sm }}>
                          <Button
                            title="Cancelar"
                            variant="outline"
                            onPress={() => setShowDisputeBox(false)}
                            style={{ flex: 1 }}
                          />
                          <Button
                            title="Enviar disputa"
                            variant="danger"
                            onPress={handleOpenDispute}
                            loading={submittingDispute}
                            style={{ flex: 1 }}
                          />
                        </View>
                      </View>
                    )}
                  </View>
                )}
              </ScrollView>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

function makeStyles(colors: XuveColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: SPACING.md,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      backgroundColor: colors.surface,
    },
    backBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: colors.surfaceHighlight,
      justifyContent: 'center',
      alignItems: 'center',
    },
    headerTitle: { fontSize: FONT_SIZE.lg, fontWeight: 'bold', color: colors.text, letterSpacing: 1.5 },
    scroll: { flex: 1 },
    scrollContent: { padding: SPACING.md, paddingBottom: 100, gap: SPACING.sm },
    centerBox: { alignItems: 'center', paddingVertical: SPACING.xxl * 2, gap: SPACING.sm },
    emptyTitle: { fontSize: FONT_SIZE.lg, fontWeight: '600', color: colors.text },
    emptySub: { fontSize: FONT_SIZE.sm, color: colors.textLight, textAlign: 'center', maxWidth: 280 },
    orderCard: {
      backgroundColor: colors.surface,
      borderRadius: BORDER_RADIUS.xl,
      borderWidth: 1,
      borderColor: colors.border,
      padding: SPACING.md,
      gap: 6,
    },
    orderTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: SPACING.sm },
    storeName: { fontSize: FONT_SIZE.md, fontWeight: '700', color: colors.text, flex: 1 },
    orderMeta: { fontSize: FONT_SIZE.xs, color: colors.textSecondary },
    orderAddress: { fontSize: FONT_SIZE.xs, color: colors.textLight },
    orderFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4, paddingTop: 6, borderTopWidth: 1, borderTopColor: colors.border },
    orderDate: { fontSize: FONT_SIZE.xs, color: colors.textLight },
    orderTotal: { fontSize: FONT_SIZE.lg, fontWeight: 'bold', color: colors.primary },
    modalOverlay: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
    modalContent: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: BORDER_RADIUS.xxl,
      borderTopRightRadius: BORDER_RADIUS.xxl,
      padding: SPACING.lg,
      maxHeight: '90%',
      borderWidth: 1,
      borderColor: colors.border,
    },
    modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: SPACING.md },
    modalTitle: { fontSize: FONT_SIZE.xl, fontWeight: 'bold', color: colors.text },
    modalSubtitle: { fontSize: FONT_SIZE.xs, color: colors.textLight },
    detailCard: {
      backgroundColor: colors.surfaceHighlight,
      borderRadius: BORDER_RADIUS.xl,
      padding: SPACING.md,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: SPACING.md,
      gap: 4,
    },
    pagoMovilCard: {
      backgroundColor: colors.primary + '12',
      borderRadius: BORDER_RADIUS.xl,
      padding: SPACING.md,
      borderWidth: 1,
      borderColor: colors.primary + '40',
      marginBottom: SPACING.md,
      gap: 4,
    },
    cardHeading: { fontSize: FONT_SIZE.sm, fontWeight: '700', color: colors.text, marginBottom: 4 },
    itemRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    itemName: { fontSize: FONT_SIZE.sm, color: colors.text, flex: 1 },
    itemPrice: { fontSize: FONT_SIZE.sm, fontWeight: '600', color: colors.text },
    divider: { height: 1, backgroundColor: colors.border, marginVertical: 6 },
    mutedLabel: { fontSize: FONT_SIZE.xs, color: colors.textSecondary },
    totalLabel: { fontSize: FONT_SIZE.md, fontWeight: '700', color: colors.text },
    totalValue: { fontSize: FONT_SIZE.lg, fontWeight: 'bold', color: colors.primary },
    infoLine: { fontSize: FONT_SIZE.sm, color: colors.textSecondary },
    input: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: BORDER_RADIUS.lg,
      padding: SPACING.md,
      fontSize: FONT_SIZE.md,
      color: colors.text,
      minHeight: 46,
      marginTop: 4,
    },
    starsRow: { flexDirection: 'row', gap: SPACING.sm, marginVertical: SPACING.xs },
  });
}
