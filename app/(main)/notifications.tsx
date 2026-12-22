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
import api from '../../src/lib/api';
import { API_ROUTES } from '../../src/lib/api-contract';

interface NotificationItem {
  notification_id: string;
  type: string;
  title: string;
  body: string;
  status: 'unread' | 'read' | string;
  read_at?: string | null;
  created_at?: string | null;
}

export default function NotificationsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await api.get(API_ROUTES.notifications.list, {
        params: { unread_only: unreadOnly },
      });
      setNotifications(res.data?.notifications || []);
      setUnreadCount(res.data?.unread_count || 0);
    } catch {
      // Ignore silent error
    } finally {
      setLoading(false);
    }
  }, [unreadOnly]);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchNotifications();
    setRefreshing(false);
  };

  const markRead = async (notificationId: string) => {
    try {
      await api.post(API_ROUTES.notifications.markRead(notificationId));
      setNotifications((prev) =>
        prev.map((n) =>
          n.notification_id === notificationId ? { ...n, status: 'read' } : n
        )
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch {
      // Ignore error
    }
  };

  const markAllRead = async () => {
    try {
      await api.post(API_ROUTES.notifications.readAll);
      setNotifications((prev) => prev.map((n) => ({ ...n, status: 'read' })));
      setUnreadCount(0);
    } catch {
      // Ignore error
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={20} color={colors.textSecondary} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>NOTIFICACIONES</Text>
          {unreadCount > 0 && (
            <Text style={styles.unreadSub}>{unreadCount} sin leer</Text>
          )}
        </View>
        {unreadCount > 0 && (
          <TouchableOpacity style={styles.readAllBtn} onPress={markAllRead}>
            <Text style={styles.readAllText}>Marcar leídas</Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.filterRow}>
        <TouchableOpacity
          style={[styles.filterChip, !unreadOnly && styles.filterChipActive]}
          onPress={() => setUnreadOnly(false)}
        >
          <Text style={[styles.filterText, !unreadOnly && styles.filterTextActive]}>Todas</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.filterChip, unreadOnly && styles.filterChipActive]}
          onPress={() => setUnreadOnly(true)}
        >
          <Text style={[styles.filterText, unreadOnly && styles.filterTextActive]}>Sin leer</Text>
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
        ) : notifications.length === 0 ? (
          <View style={styles.centerBox}>
            <Ionicons name="notifications-off-outline" size={56} color={colors.textLight} />
            <Text style={styles.emptyTitle}>Sin notificaciones</Text>
            <Text style={styles.emptySub}>
              {unreadOnly ? 'No tienes notificaciones pendientes.' : 'Aquí verás tus alertas de viajes y pedidos.'}
            </Text>
          </View>
        ) : (
          notifications.map((item) => {
            const isUnread = item.status === 'unread';
            return (
              <TouchableOpacity
                key={item.notification_id}
                style={[styles.card, isUnread && styles.cardUnread]}
                onPress={() => isUnread && markRead(item.notification_id)}
                activeOpacity={0.8}
              >
                <View style={styles.cardHeader}>
                  <View style={styles.titleWrap}>
                    {isUnread && <View style={styles.unreadDot} />}
                    <Text style={styles.cardTitle}>{item.title}</Text>
                  </View>
                  {item.created_at && (
                    <Text style={styles.cardTime}>
                      {new Date(item.created_at).toLocaleDateString('es-VE', {
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </Text>
                  )}
                </View>
                <Text style={styles.cardBody}>{item.body}</Text>
              </TouchableOpacity>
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
      gap: SPACING.md,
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
    unreadSub: { fontSize: FONT_SIZE.xs, color: colors.primary, fontWeight: '600' },
    readAllBtn: {
      paddingHorizontal: SPACING.sm + 2,
      paddingVertical: SPACING.xs + 2,
      borderRadius: BORDER_RADIUS.full,
      backgroundColor: colors.primary + '18',
    },
    readAllText: { fontSize: FONT_SIZE.xs, color: colors.primary, fontWeight: '700' },
    filterRow: { flexDirection: 'row', gap: SPACING.sm, padding: SPACING.md, paddingBottom: SPACING.xs },
    filterChip: {
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.xs + 2,
      borderRadius: BORDER_RADIUS.full,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    filterChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
    filterText: { fontSize: FONT_SIZE.sm, fontWeight: '600', color: colors.textSecondary },
    filterTextActive: { color: colors.textOnPrimary },
    scroll: { flex: 1 },
    scrollContent: { padding: SPACING.md, paddingBottom: 80, gap: SPACING.sm },
    centerBox: { alignItems: 'center', paddingVertical: SPACING.xxl * 2, gap: SPACING.sm },
    emptyTitle: { fontSize: FONT_SIZE.lg, fontWeight: '600', color: colors.text },
    emptySub: { fontSize: FONT_SIZE.sm, color: colors.textLight, textAlign: 'center' },
    card: {
      backgroundColor: colors.surface,
      borderRadius: BORDER_RADIUS.xl,
      borderWidth: 1,
      borderColor: colors.border,
      padding: SPACING.md,
      gap: SPACING.xs,
    },
    cardUnread: {
      borderColor: colors.primary + '60',
      backgroundColor: colors.primary + '08',
    },
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: SPACING.sm },
    titleWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: SPACING.xs },
    unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary },
    cardTitle: { fontSize: FONT_SIZE.md, fontWeight: '700', color: colors.text, flex: 1 },
    cardTime: { fontSize: FONT_SIZE.xs, color: colors.textLight },
    cardBody: { fontSize: FONT_SIZE.sm, color: colors.textSecondary, lineHeight: 19 },
  });
}
