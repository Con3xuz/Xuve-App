import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  TouchableOpacity, Alert, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button } from '../components/ui';
import { SPACING, FONT_SIZE, BORDER_RADIUS, type XuveColors } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import api from '../lib/api';
import { API_ROUTES, normalizeServiceStatus } from '../lib/api-contract';

interface Service {
  service_id: string;
  service_type: string;
  status: string;
  driver_id?: string;
  pickup_address?: string;
  dropoff_address?: string;
  pickup_lat: number;
  pickup_lng: number;
  dropoff_lat?: number;
  dropoff_lng?: number;
  estimated_fare?: number;
  fare?: number;
  created_at: string;
}

const STATUS_CONFIG: Record<string, { label: string; color: string; icon: string }> = {
  solicitado: { label: 'Solicitado', color: '#EE921A', icon: 'search'         },
  asignado:   { label: 'Asignado',   color: '#2EA2E5', icon: 'car'            },
  en_curso:   { label: 'En curso',   color: '#8E71D6', icon: 'navigate'       },
  finalizado: { label: 'Completado', color: '#4AB074', icon: 'checkmark-done' },
  cancelado:  { label: 'Cancelado',  color: '#F36356', icon: 'close-circle'   },
};

export default function ServiceDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [service, setService] = useState<Service | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchServiceDetails = useCallback(async () => {
    try {
      const [activeRes, historyRes] = await Promise.all([
        api.get(API_ROUTES.services.active),
        api.get(API_ROUTES.services.history),
      ]);
      const all = [...(activeRes.data || []), ...(historyRes.data || [])];
      setService(all.find((s: Service) => s.service_id === id) || null);
    } catch {
      Alert.alert('Error', 'No se pudo cargar los detalles del servicio');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { fetchServiceDetails(); }, [fetchServiceDetails]);

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Cargando servicio...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!service) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.errorContainer}>
          <Ionicons name="alert-circle" size={64} color={colors.error} />
          <Text style={styles.errorText}>Servicio no encontrado</Text>
          <Button title="Volver" onPress={() => router.back()} />
        </View>
      </SafeAreaView>
    );
  }

  const normalizedStatus = normalizeServiceStatus(service.status);
  const currentStatus = STATUS_CONFIG[normalizedStatus] || STATUS_CONFIG.solicitado;

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.title}>Servicio #{service.service_id.slice(-8)}</Text>
          <TouchableOpacity onPress={fetchServiceDetails} style={styles.refreshButton}>
            <Ionicons name="refresh" size={24} color={colors.primary} />
          </TouchableOpacity>
        </View>

        <View style={styles.statusCard}>
          <View style={[styles.statusIcon, { backgroundColor: currentStatus.color + '20' }]}>
            <Ionicons name={currentStatus.icon as any} size={32} color={currentStatus.color} />
          </View>
          <View style={styles.statusInfo}>
            <Text style={styles.statusLabel}>{currentStatus.label}</Text>
            <Text style={styles.statusTime}>{new Date(service.created_at).toLocaleString('es-VE')}</Text>
          </View>
        </View>

        <View style={styles.detailsCard}>
          <Text style={styles.sectionTitle}>Detalles del Servicio</Text>
          <View style={styles.detailRow}>
            <Ionicons name="car" size={20} color={colors.primary} />
            <Text style={styles.detailText}>Tipo: {service.service_type === 'delivery' ? 'Delivery' : 'Viaje'}</Text>
          </View>
          <View style={styles.detailRow}>
            <Ionicons name="location" size={20} color={colors.primary} />
            <Text style={styles.detailText}>
              Origen: {service.pickup_address || `${service.pickup_lat?.toFixed(4)}, ${service.pickup_lng?.toFixed(4)}`}
            </Text>
          </View>
          {service.dropoff_lat && (
            <View style={styles.detailRow}>
              <Ionicons name="flag" size={20} color={colors.secondary} />
              <Text style={styles.detailText}>
                Destino: {service.dropoff_address || `${service.dropoff_lat.toFixed(4)}, ${service.dropoff_lng?.toFixed(4)}`}
              </Text>
            </View>
          )}
          <View style={styles.detailRow}>
            <Ionicons name="cash" size={20} color={colors.primary} />
            <Text style={styles.detailText}>Monto: ${(service.fare ?? service.estimated_fare ?? 0).toFixed(2)}</Text>
          </View>
        </View>

        <View style={styles.actionsCard}>
          {normalizedStatus === 'solicitado' && (
            <Button title="Buscar Nuevamente" onPress={fetchServiceDetails} style={styles.actionButton} />
          )}
          {normalizedStatus === 'asignado' && (
            <Button
              title="VER SEGUIMIENTO ACTIVO"
              onPress={() => router.push({ pathname: '/(main)/active-ride', params: { serviceId: service.service_id } })}
              style={styles.actionButton}
            />
          )}
          <Button
            title="Chat del Servicio"
            onPress={() => {
              const q = `?serviceType=${encodeURIComponent(service.service_type)}${service.driver_id ? `&providerId=${encodeURIComponent(service.driver_id)}` : ''}`;
              router.push(`/chat/${service.service_id}${q}`);
            }}
            style={{ ...styles.actionButton, backgroundColor: colors.secondary }}
          />
          <Button
            title="CENTRO DE CHATS"
            onPress={() => router.push('/(main)/chat')}
            style={{ ...styles.actionButton, backgroundColor: colors.categoryHealth }}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function makeStyles(colors: XuveColors) {
  return StyleSheet.create({
    container:        { flex: 1, backgroundColor: colors.background },
    scrollContent:    { padding: SPACING.md, backgroundColor: colors.background },
    loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background },
    loadingText:      { marginTop: SPACING.md, fontSize: FONT_SIZE.md, color: colors.textSecondary },
    errorContainer:   { flex: 1, justifyContent: 'center', alignItems: 'center', padding: SPACING.xl, backgroundColor: colors.background },
    errorText:        { fontSize: FONT_SIZE.lg, color: colors.error, marginTop: SPACING.md, marginBottom: SPACING.xl },
    header:           { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: SPACING.lg },
    backButton:       { padding: SPACING.sm },
    refreshButton:    { padding: SPACING.sm },
    title:            { fontSize: FONT_SIZE.xl, fontWeight: 'bold', color: colors.text, flex: 1, textAlign: 'center' },
    statusCard:       { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, padding: SPACING.lg, marginBottom: SPACING.md, borderWidth: 1, borderColor: colors.border },
    statusIcon:       { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', marginRight: SPACING.md },
    statusInfo:       { flex: 1 },
    statusLabel:      { fontSize: FONT_SIZE.lg, fontWeight: '600', color: colors.text, marginBottom: SPACING.xs },
    statusTime:       { fontSize: FONT_SIZE.sm, color: colors.textSecondary },
    detailsCard:      { backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, padding: SPACING.lg, marginBottom: SPACING.md, borderWidth: 1, borderColor: colors.border },
    sectionTitle:     { fontSize: FONT_SIZE.lg, fontWeight: '600', color: colors.text, marginBottom: SPACING.md },
    detailRow:        { flexDirection: 'row', alignItems: 'center', marginBottom: SPACING.sm },
    detailText:       { fontSize: FONT_SIZE.md, color: colors.text, marginLeft: SPACING.sm, flex: 1 },
    actionsCard:      { marginTop: SPACING.md },
    actionButton:     { marginBottom: SPACING.md },
  });
}
