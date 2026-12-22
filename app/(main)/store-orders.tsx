import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Alert,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SPACING, FONT_SIZE, BORDER_RADIUS, type XuveColors } from '../../src/constants/theme';
import { useTheme } from '../../src/context/ThemeContext';
import { StatusBadge } from '../../src/components/StatusBadge';
import { marketApi } from '../../src/api/market';
import { getSafeErrorMessage } from '../../src/utils/security';

interface StoreOrder {
  order_id: string;
  status: string;
  delivery_address?: string | null;
  delivery_reference?: string | null;
  payment_method?: string;
  payment_reference?: string | null;
  items?: { name: string; quantity: number; price_usd: number }[];
  subtotal?: number;
  total_usd?: number;
  created_at?: string | null;
}

export default function StoreOrdersScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [tab, setTab] = useState<'active' | 'history'>('active');
  const [activeOrders, setActiveOrders] = useState<StoreOrder[]>([]);
  const [historyOrders, setHistoryOrders] = useState<StoreOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);

  const notify = (title: string, msg: string) => {
    if (Platform.OS === 'web') {
      window.alert(`${title}\n\n${msg}`);
    } else {
      Alert.alert(title, msg);
    }
  };

  const fetchOrders = useCallback(async () => {
    try {
      const [incRes, actRes, histRes] = await Promise.all([
        marketApi.comercialIncoming<{ orders?: StoreOrder[] }>().catch(() => ({ orders: [] })),
        marketApi.comercialActive<{ orders?: StoreOrder[] }>().catch(() => ({ orders: [] })),
        marketApi.comercialHistory<{ orders?: StoreOrder[] }>().catch(() => ({ orders: [] })),
      ]);
      const combinedActive = [
        ...(Array.isArray(incRes?.orders) ? incRes.orders : []),
        ...(Array.isArray(actRes?.orders) ? actRes.orders : []),
      ];
      setActiveOrders(combinedActive);
      setHistoryOrders(Array.isArray(histRes?.orders) ? histRes.orders : []);
    } catch {
      // Silent error
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchOrders();
    setRefreshing(false);
  };

  const runAction = async (orderId: string, fn: () => Promise<unknown>, okMsg: string) => {
    setBusyOrderId(orderId);
    try {
      await fn();
      await fetchOrders();
      notify('Actualizado', okMsg);
    } catch (e: unknown) {
      notify('Error', getSafeErrorMessage(e, 'No se pudo actualizar el pedido.'));
    } finally {
      setBusyOrderId(null);
    }
  };

  const list = tab === 'active' ? activeOrders : historyOrders;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={20} color={colors.textSecondary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>PEDIDOS DE TIENDA</Text>
        <TouchableOpacity style={styles.backBtn} onPress={fetchOrders}>
          <Ionicons name="refresh" size={18} color={colors.roleCommerce} />
        </TouchableOpacity>
      </View>

      <View style={styles.tabRow}>
        <TouchableOpacity
          style={[
            styles.tabBtn,
            tab === 'active' && {
              backgroundColor: colors.roleCommerce,
              borderColor: colors.roleCommerce,
            },
          ]}
          onPress={() => setTab('active')}
        >
          <Text style={[styles.tabText, tab === 'active' && { color: '#FFFFFF' }]}>
            Activos ({activeOrders.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.tabBtn,
            tab === 'history' && {
              backgroundColor: colors.roleCommerce,
              borderColor: colors.roleCommerce,
            },
          ]}
          onPress={() => setTab('history')}
        >
          <Text style={[styles.tabText, tab === 'history' && { color: '#FFFFFF' }]}>
            Historial ({historyOrders.length})
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scroll}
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
        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={colors.roleCommerce} />
          </View>
        ) : list.length === 0 ? (
          <View style={styles.centerBox}>
            <Ionicons name="receipt-outline" size={56} color={colors.textLight} />
            <Text style={styles.emptyTitle}>
              {tab === 'active' ? 'Sin pedidos activos' : 'Sin historial de pedidos'}
            </Text>
          </View>
        ) : (
          list.map((order) => {
            const isBusy = busyOrderId === order.order_id;
            return (
              <View key={order.order_id} style={styles.orderCard}>
                <View style={styles.orderHeader}>
                  <Text style={styles.orderId}>Pedido #{order.order_id.slice(0, 8)}</Text>
                  <StatusBadge kind="order" status={order.status} />
                </View>

                <Text style={styles.address}>
                  {order.delivery_address || 'Dirección no especificada'}
                </Text>
                {order.delivery_reference ? (
                  <Text style={styles.meta}>Ref. entrega: {order.delivery_reference}</Text>
                ) : null}

                <Text style={styles.itemsText}>
                  {order.items?.map((i) => `${i.quantity}x ${i.name}`).join(', ') || 'Productos'}
                </Text>

                {order.payment_reference ? (
                  <Text style={styles.refBadge}>
                    Ref. Pago Móvil: #{order.payment_reference}
                  </Text>
                ) : null}

                <View style={styles.footerRow}>
                  <Text style={styles.meta}>
                    {order.created_at
                      ? new Date(order.created_at).toLocaleDateString('es-VE', {
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : ''}
                  </Text>
                  <Text style={styles.total}>${Number(order.total_usd ?? 0).toFixed(2)}</Text>
                </View>

                {tab === 'active' && (
                  <View style={styles.actionsRow}>
                    {order.status === 'creada' && (
                      <>
                        <TouchableOpacity
                          style={[styles.primaryBtn, { flex: 2 }]}
                          disabled={isBusy}
                          onPress={() =>
                            runAction(
                              order.order_id,
                              () => marketApi.comercialAccept(order.order_id),
                              'Pedido aceptado'
                            )
                          }
                        >
                          <Text style={styles.primaryBtnText}>ACEPTAR</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.dangerBtn, { flex: 1 }]}
                          disabled={isBusy}
                          onPress={() =>
                            runAction(
                              order.order_id,
                              () => marketApi.comercialReject(order.order_id),
                              'Pedido rechazado'
                            )
                          }
                        >
                          <Text style={styles.dangerBtnText}>Rechazar</Text>
                        </TouchableOpacity>
                      </>
                    )}
                    {order.status === 'aceptada' && (
                      <>
                        <TouchableOpacity
                          style={[styles.primaryBtn, { flex: 2 }]}
                          disabled={isBusy}
                          onPress={() =>
                            runAction(
                              order.order_id,
                              () => marketApi.comercialConfirmPayment(order.order_id),
                              'Pago confirmado'
                            )
                          }
                        >
                          <Text style={styles.primaryBtnText}>CONFIRMAR PAGO</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.dangerBtn, { flex: 1 }]}
                          disabled={isBusy}
                          onPress={() =>
                            runAction(
                              order.order_id,
                              () => marketApi.comercialReject(order.order_id),
                              'Pedido rechazado'
                            )
                          }
                        >
                          <Text style={styles.dangerBtnText}>Rechazar</Text>
                        </TouchableOpacity>
                      </>
                    )}
                    {order.status === 'pagado_comercio' && (
                      <TouchableOpacity
                        style={[styles.primaryBtn, { flex: 1, backgroundColor: colors.primary }]}
                        disabled={isBusy}
                        onPress={() =>
                          runAction(
                            order.order_id,
                            () => marketApi.comercialPreparing(order.order_id),
                            'Pedido en preparación'
                          )
                        }
                      >
                        <Text style={styles.primaryBtnText}>MARCAR PREPARANDO</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                )}
              </View>
            );
          })
        )}
      </ScrollView>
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
    tabRow: { flexDirection: 'row', gap: SPACING.sm, padding: SPACING.md },
    tabBtn: {
      flex: 1,
      paddingVertical: SPACING.sm + 2,
      borderRadius: BORDER_RADIUS.lg,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
    },
    tabText: { fontSize: FONT_SIZE.sm, fontWeight: '700', color: colors.textSecondary },
    scroll: { flex: 1 },
    scrollContent: { padding: SPACING.md, paddingTop: 0, paddingBottom: 100, gap: SPACING.sm },
    centerBox: { alignItems: 'center', paddingVertical: SPACING.xxl * 2, gap: SPACING.sm },
    emptyTitle: { fontSize: FONT_SIZE.lg, fontWeight: '600', color: colors.text },
    orderCard: {
      backgroundColor: colors.surface,
      borderRadius: BORDER_RADIUS.xl,
      borderWidth: 1,
      borderColor: colors.border,
      padding: SPACING.md,
      gap: 6,
    },
    orderHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: SPACING.sm },
    orderId: { fontSize: FONT_SIZE.md, fontWeight: '700', color: colors.text },
    address: { fontSize: FONT_SIZE.sm, color: colors.textSecondary },
    meta: { fontSize: FONT_SIZE.xs, color: colors.textLight },
    itemsText: { fontSize: FONT_SIZE.xs, color: colors.textSecondary },
    refBadge: { fontSize: FONT_SIZE.xs, fontWeight: '700', color: colors.roleCommerce },
    footerRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingTop: 6,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    total: { fontSize: FONT_SIZE.lg, fontWeight: 'bold', color: colors.roleCommerce },
    actionsRow: { flexDirection: 'row', gap: SPACING.sm, marginTop: 4 },
    primaryBtn: {
      backgroundColor: colors.roleCommerce,
      borderRadius: BORDER_RADIUS.lg,
      paddingVertical: SPACING.sm + 2,
      alignItems: 'center',
    },
    primaryBtnText: { color: '#FFFFFF', fontSize: FONT_SIZE.xs, fontWeight: '700' },
    dangerBtn: {
      borderWidth: 1,
      borderColor: colors.error + '60',
      backgroundColor: colors.error + '12',
      borderRadius: BORDER_RADIUS.lg,
      paddingVertical: SPACING.sm + 2,
      alignItems: 'center',
    },
    dangerBtnText: { color: colors.error, fontSize: FONT_SIZE.xs, fontWeight: '700' },
  });
}
