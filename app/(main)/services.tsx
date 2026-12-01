import React, { useState, useEffect, useMemo } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SPACING, FONT_SIZE, BORDER_RADIUS, type XuveColors } from '../../src/constants/theme';
import { useTheme } from '../../src/context/ThemeContext';
import api from '../../src/lib/api';
import { API_ROUTES, type CanonicalServiceStatus } from '../../src/lib/api-contract';

interface Service {
  service_id: string;
  service_type: string;
  status: CanonicalServiceStatus;
  pickup_address?: string;
  dropoff_address?: string;
  pickup_lat: number;
  pickup_lng: number;
  dropoff_lat: number;
  dropoff_lng: number;
  fare?: number;
  estimated_fare?: number;
  created_at: string;
}

const STATUS_CONFIG: Record<string, { label: string; color: string }> = {
  solicitado: { label: 'Solicitado', color: '#EE921A' },
  asignado:   { label: 'Asignado',   color: '#2EA2E5' },
  en_curso:   { label: 'En curso',   color: '#8E71D6' },
  finalizado: { label: 'Completado', color: '#4AB074' },
  cancelado:  { label: 'Cancelado',  color: '#F36356' },
};

export default function ServicesScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [activeServices, setActiveServices]   = useState<Service[]>([]);
  const [historyServices, setHistoryServices] = useState<Service[]>([]);
  const [activeTab, setActiveTab]             = useState<'active' | 'history'>('active');
  const [refreshing, setRefreshing]           = useState(false);
  const [loading, setLoading]                 = useState(true);

  const fetchServices = async () => {
    try {
      const [activeRes, historyRes] = await Promise.all([
        api.get(API_ROUTES.services.active),
        api.get(API_ROUTES.services.history),
      ]);
      setActiveServices(activeRes.data || []);
      setHistoryServices(historyRes.data || []);
    } catch (error) {
      console.error('Error fetching services:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchServices(); }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchServices();
    setRefreshing(false);
  };

  const services = activeTab === 'active' ? activeServices : historyServices;

  const renderServiceCard = (service: Service) => {
    const statusConfig = STATUS_CONFIG[service.status] || STATUS_CONFIG.solicitado;
    return (
      <View key={service.service_id} style={styles.serviceCard}>
        <View style={styles.serviceHeader}>
          <View style={styles.serviceTypeRow}>
            <Ionicons name={service.service_type === 'delivery' ? 'bag-handle' : 'car'} size={18} color={colors.primary} />
            <Text style={styles.serviceType}>{service.service_type === 'delivery' ? 'Delivery' : 'Viaje'}</Text>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: statusConfig.color + '20' }]}>
            <Text style={[styles.statusText, { color: statusConfig.color }]}>{statusConfig.label}</Text>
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
          {(service.fare ?? service.estimated_fare ?? 0) > 0 && (
            <Text style={styles.serviceFare}>${(service.fare ?? service.estimated_fare ?? 0).toFixed(2)}</Text>
          )}
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.headerSection}>
        <Text style={styles.title}>MIS SERVICIOS</Text>
      </View>
      <View style={styles.tabContainer}>
        <TouchableOpacity style={[styles.tab, activeTab === 'active' && styles.tabActive]} onPress={() => setActiveTab('active')}>
          <Text style={[styles.tabText, activeTab === 'active' && styles.tabTextActive]}>Activos ({activeServices.length})</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.tab, activeTab === 'history' && styles.tabActive]} onPress={() => setActiveTab('history')}>
          <Text style={[styles.tabText, activeTab === 'history' && styles.tabTextActive]}>Historial ({historyServices.length})</Text>
        </TouchableOpacity>
      </View>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
        showsVerticalScrollIndicator={false}
      >
        {loading ? (
          <View style={styles.emptyContainer}><Text style={styles.emptyText}>Cargando...</Text></View>
        ) : services.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Ionicons name="car-outline" size={64} color={colors.textLight} />
            <Text style={styles.emptyText}>{activeTab === 'active' ? 'No tienes servicios activos' : 'No hay historial de servicios'}</Text>
            <Text style={styles.emptySubtext}>{activeTab === 'active' ? 'Solicita un taxi o delivery desde el inicio' : 'Tus viajes completados aparecerán aquí'}</Text>
          </View>
        ) : (
          services.map(renderServiceCard)
        )}
      </ScrollView>

      <TouchableOpacity style={styles.fab} onPress={() => router.push('/(main)/request-service')}>
        <Ionicons name="add" size={24} color={colors.textOnPrimary} />
      </TouchableOpacity>
    </SafeAreaView>
  );
}

function makeStyles(colors: XuveColors) {
  return StyleSheet.create({
    container:     { flex: 1, backgroundColor: colors.background },
    headerSection: { padding: SPACING.md, paddingBottom: 0, backgroundColor: colors.background },
    title:         { fontSize: FONT_SIZE.xxl, fontWeight: 'bold', color: colors.text, letterSpacing: 2 },
    tabContainer:  { flexDirection: 'row', padding: SPACING.md, gap: SPACING.sm, backgroundColor: colors.background },
    tab:           { flex: 1, paddingVertical: SPACING.sm + 2, alignItems: 'center', borderRadius: BORDER_RADIUS.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
    tabActive:     { backgroundColor: colors.primary, borderColor: colors.primary },
    tabText:       { fontSize: FONT_SIZE.md, color: colors.textSecondary, fontWeight: '600' },
    tabTextActive: { color: colors.textOnPrimary },
    scrollView:    { flex: 1, backgroundColor: colors.background },
    scrollContent: { padding: SPACING.md, paddingBottom: 100, backgroundColor: colors.background },
    serviceCard:   { backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, padding: SPACING.md, borderWidth: 1, borderColor: colors.border, marginBottom: SPACING.md },
    serviceHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: SPACING.md },
    serviceTypeRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
    serviceType:   { fontSize: FONT_SIZE.lg, fontWeight: '600', color: colors.text },
    statusBadge:   { paddingHorizontal: SPACING.sm, paddingVertical: SPACING.xs, borderRadius: BORDER_RADIUS.full },
    statusText:    { fontSize: FONT_SIZE.xs, fontWeight: '600' },
    addressContainer: { marginBottom: SPACING.md },
    addressRow:    { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
    dot:           { width: 10, height: 10, borderRadius: 5 },
    addressLine:   { width: 2, height: 16, backgroundColor: colors.border, marginLeft: 4, marginVertical: 2 },
    addressText:   { flex: 1, fontSize: FONT_SIZE.md, color: colors.text },
    serviceFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: SPACING.md, borderTopWidth: 1, borderTopColor: colors.border },
    serviceDate:   { fontSize: FONT_SIZE.sm, color: colors.textSecondary },
    serviceFare:   { fontSize: FONT_SIZE.lg, fontWeight: 'bold', color: colors.primary },
    emptyContainer: { alignItems: 'center', justifyContent: 'center', paddingVertical: SPACING.xxl * 2 },
    emptyText:     { fontSize: FONT_SIZE.lg, color: colors.textSecondary, marginTop: SPACING.md },
    emptySubtext:  { fontSize: FONT_SIZE.sm, color: colors.textLight, marginTop: SPACING.xs, textAlign: 'center' },
    fab: {
      position: 'absolute', bottom: 80, right: SPACING.lg,
      width: 56, height: 56, borderRadius: 28,
      backgroundColor: colors.primary,
      alignItems: 'center', justifyContent: 'center',
      elevation: 8, shadowColor: colors.primary,
      shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.4, shadowRadius: 8,
    },
  });
}
