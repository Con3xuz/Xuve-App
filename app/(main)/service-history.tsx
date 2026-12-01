import React, { useState, useEffect, useMemo } from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  TouchableOpacity, RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SPACING, FONT_SIZE, BORDER_RADIUS, type XuveColors } from '../../src/constants/theme';
import { useTheme } from '../../src/context/ThemeContext';
import api from '../../src/lib/api';
import { API_ROUTES } from '../../src/lib/api-contract';

const STATUS_COLORS: Record<string, { bg: string; text: string; label: string }> = {
  solicitado: { bg: '#EE921A20', text: '#EE921A', label: 'Solicitado'  },
  asignado:   { bg: '#2EA2E520', text: '#2EA2E5', label: 'Asignado'    },
  en_curso:   { bg: '#8E71D620', text: '#8E71D6', label: 'En progreso' },
  finalizado: { bg: '#4AB07420', text: '#4AB074', label: 'Completado'  },
  cancelado:  { bg: '#F3635620', text: '#F36356', label: 'Cancelado'   },
};

const FILTERS = [
  { id: 'all',       label: 'Todos'       },
  { id: 'finalizado',label: 'Completados' },
  { id: 'cancelado', label: 'Cancelados'  },
  { id: 'en_curso',  label: 'En progreso' },
];

export default function ServiceHistoryScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [services, setServices]   = useState<any[]>([]);
  const [loading, setLoading]     = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter]       = useState('all');

  const fetchServices = async () => {
    try {
      const res = await api.get(API_ROUTES.services.history);
      setServices(res.data || []);
    } catch {
      console.log('No service history');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchServices(); }, []);
  const onRefresh = async () => { setRefreshing(true); await fetchServices(); setRefreshing(false); };

  const filteredServices = services.filter((s) => {
    if (filter === 'all') return true;
    if (filter === 'en_curso') return ['solicitado', 'asignado', 'en_curso'].includes(s.status);
    return s.status === filter;
  });

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={20} color={colors.textSecondary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>HISTORIAL</Text>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filtersScroll}
        contentContainerStyle={styles.filtersContent}
      >
        {FILTERS.map(f => (
          <TouchableOpacity
            key={f.id}
            style={[styles.filterChip, filter === f.id && styles.filterChipActive]}
            onPress={() => setFilter(f.id)}
          >
            <Text style={[styles.filterText, filter === f.id && styles.filterTextActive]}>{f.label}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
        showsVerticalScrollIndicator={false}
      >
        {loading ? (
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyText}>Cargando...</Text>
          </View>
        ) : filteredServices.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Ionicons name="time-outline" size={64} color={colors.textLight} />
            <Text style={styles.emptyText}>No hay servicios</Text>
            <Text style={styles.emptySubtext}>Tu historial de viajes aparecerá aquí</Text>
          </View>
        ) : (
          filteredServices.map((service: any) => {
            const st = STATUS_COLORS[service.status] || STATUS_COLORS.solicitado;
            return (
              <View key={service.service_id} style={styles.serviceCard}>
                <View style={styles.serviceHeader}>
                  <View style={styles.serviceTypeRow}>
                    <Ionicons name={service.service_type === 'delivery' ? 'bag-handle' : 'car'} size={16} color={colors.primary} />
                    <Text style={styles.serviceType}>{service.service_type === 'delivery' ? 'Delivery' : 'Viaje'}</Text>
                  </View>
                  <View style={[styles.statusBadge, { backgroundColor: st.bg }]}>
                    <Text style={[styles.statusText, { color: st.text }]}>{st.label}</Text>
                  </View>
                </View>

                <View style={styles.addressContainer}>
                  <View style={styles.addressRow}>
                    <View style={[styles.dot, { backgroundColor: colors.primary }]} />
                    <Text style={styles.addressText} numberOfLines={1}>
                      {service.pickup_address || `${(service.pickup_lat ?? 0).toFixed(4)}, ${(service.pickup_lng ?? 0).toFixed(4)}`}
                    </Text>
                  </View>
                  <View style={styles.addressLine} />
                  <View style={styles.addressRow}>
                    <View style={[styles.dot, { backgroundColor: colors.accent }]} />
                    <Text style={styles.addressText} numberOfLines={1}>
                      {service.dropoff_address || `${(service.dropoff_lat ?? 0).toFixed(4)}, ${(service.dropoff_lng ?? 0).toFixed(4)}`}
                    </Text>
                  </View>
                </View>

                <View style={styles.serviceFooter}>
                  <Text style={styles.serviceDate}>
                    {new Date(service.created_at).toLocaleDateString('es-VE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                  </Text>
                  <Text style={styles.serviceFare}>${(service.fare ?? service.estimated_fare ?? 0).toFixed(2)}</Text>
                </View>

                {service.rated && (
                  <View style={styles.ratedRow}>
                    {[1, 2, 3, 4, 5].map(s => (
                      <Ionicons key={s} name="star" size={14} color={s <= (service.rating || 0) ? '#F59E0B' : colors.border} />
                    ))}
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
    container:       { flex: 1, backgroundColor: colors.background },
    header:          { flexDirection: 'row', alignItems: 'center', padding: SPACING.md, gap: SPACING.md, borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.background },
    backBtn:         { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, justifyContent: 'center', alignItems: 'center' },
    headerTitle:     { fontSize: FONT_SIZE.lg, fontWeight: 'bold', color: colors.text, letterSpacing: 2 },
    filtersScroll:   { flexGrow: 0, borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.background },
    filtersContent:  { padding: SPACING.sm, paddingHorizontal: SPACING.md, gap: SPACING.sm },
    filterChip:      { paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm, borderRadius: BORDER_RADIUS.full, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
    filterChipActive:{ backgroundColor: colors.primary, borderColor: colors.primary },
    filterText:      { fontSize: FONT_SIZE.sm, color: colors.textSecondary, fontWeight: '600' },
    filterTextActive:{ color: colors.textOnPrimary },
    scrollView:      { flex: 1, backgroundColor: colors.background },
    scrollContent:   { padding: SPACING.md, paddingBottom: 100, backgroundColor: colors.background },
    emptyContainer:  { alignItems: 'center', paddingVertical: SPACING.xxl * 2 },
    emptyText:       { fontSize: FONT_SIZE.lg, color: colors.textSecondary, marginTop: SPACING.md },
    emptySubtext:    { fontSize: FONT_SIZE.sm, color: colors.textLight, marginTop: SPACING.xs },
    serviceCard:     { backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, padding: SPACING.md, borderWidth: 1, borderColor: colors.border, marginBottom: SPACING.sm },
    serviceHeader:   { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: SPACING.sm },
    serviceTypeRow:  { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
    serviceType:     { fontSize: FONT_SIZE.md, fontWeight: '600', color: colors.text },
    statusBadge:     { paddingHorizontal: SPACING.sm, paddingVertical: 2, borderRadius: BORDER_RADIUS.full },
    statusText:      { fontSize: FONT_SIZE.xs, fontWeight: '600' },
    addressContainer:{ marginBottom: SPACING.sm },
    addressRow:      { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
    dot:             { width: 10, height: 10, borderRadius: 5 },
    addressLine:     { width: 2, height: 12, backgroundColor: colors.border, marginLeft: 4, marginVertical: 2 },
    addressText:     { flex: 1, fontSize: FONT_SIZE.sm, color: colors.text },
    serviceFooter:   { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: SPACING.sm, borderTopWidth: 1, borderTopColor: colors.border },
    serviceDate:     { fontSize: FONT_SIZE.sm, color: colors.textSecondary },
    serviceFare:     { fontSize: FONT_SIZE.lg, fontWeight: 'bold', color: colors.primary },
    ratedRow:        { flexDirection: 'row', gap: 2, marginTop: SPACING.sm, justifyContent: 'center' },
  });
}
