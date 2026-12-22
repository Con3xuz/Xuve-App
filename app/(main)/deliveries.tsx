import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SPACING, FONT_SIZE, BORDER_RADIUS, type XuveColors } from '../../src/constants/theme';
import { useTheme } from '../../src/context/ThemeContext';
import { StatusBadge } from '../../src/components/StatusBadge';
import { marketApi } from '../../src/api/market';

interface DeliveryHistoryItem {
  order_id: string;
  store_name?: string | null;
  delivery_address?: string | null;
  delivery_fee?: number;
  total_usd?: number;
  status: string;
  items?: { name: string; quantity: number }[];
  created_at?: string | null;
}

export default function DeliveriesHistoryScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [deliveries, setDeliveries] = useState<DeliveryHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchHistory = useCallback(async () => {
    try {
      const res = await marketApi.listDeliveryHistory<{ deliveries?: DeliveryHistoryItem[] }>();
      setDeliveries(Array.isArray(res?.deliveries) ? res.deliveries : []);
    } catch {
      // Silent error
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchHistory();
    setRefreshing(false);
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={20} color={colors.textSecondary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>MIS ENTREGAS</Text>
        <TouchableOpacity style={styles.backBtn} onPress={fetchHistory}>
          <Ionicons name="refresh" size={18} color={colors.roleDelivery} />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.roleDelivery}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={colors.roleDelivery} />
          </View>
        ) : deliveries.length === 0 ? (
          <View style={styles.centerBox}>
            <Ionicons name="bicycle-outline" size={60} color={colors.textLight} />
            <Text style={styles.emptyTitle}>Sin entregas registradas</Text>
            <Text style={styles.emptySub}>
              Tus pedidos entregados aparecerán aquí con tu ganancia por envío.
            </Text>
          </View>
        ) : (
          deliveries.map((item) => (
            <View key={item.order_id} style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.storeName}>
                  {item.store_name || `Pedido #${item.order_id.slice(0, 8)}`}
                </Text>
                <StatusBadge kind="order" status={item.status} />
              </View>
              <Text style={styles.address} numberOfLines={2}>
                {item.delivery_address || 'Dirección no especificada'}
              </Text>
              <View style={styles.footer}>
                <Text style={styles.dateText}>
                  {item.created_at
                    ? new Date(item.created_at).toLocaleDateString('es-VE', {
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : ''}
                </Text>
                <Text style={styles.feeText}>
                  Fee: ${(item.delivery_fee ?? 1.5).toFixed(2)} · Total ${(item.total_usd ?? 0).toFixed(2)}
                </Text>
              </View>
            </View>
          ))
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
    scroll: { flex: 1 },
    scrollContent: { padding: SPACING.md, paddingBottom: 100, gap: SPACING.sm },
    centerBox: { alignItems: 'center', paddingVertical: SPACING.xxl * 2, gap: SPACING.sm },
    emptyTitle: { fontSize: FONT_SIZE.lg, fontWeight: '600', color: colors.text },
    emptySub: { fontSize: FONT_SIZE.sm, color: colors.textLight, textAlign: 'center', maxWidth: 280 },
    card: {
      backgroundColor: colors.surface,
      borderRadius: BORDER_RADIUS.xl,
      borderWidth: 1,
      borderColor: colors.border,
      padding: SPACING.md,
      gap: 6,
    },
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: SPACING.sm },
    storeName: { fontSize: FONT_SIZE.md, fontWeight: '700', color: colors.text, flex: 1 },
    address: { fontSize: FONT_SIZE.sm, color: colors.textSecondary },
    footer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4, paddingTop: 6, borderTopWidth: 1, borderTopColor: colors.border },
    dateText: { fontSize: FONT_SIZE.xs, color: colors.textLight },
    feeText: { fontSize: FONT_SIZE.sm, fontWeight: '700', color: colors.roleDelivery },
  });
}
