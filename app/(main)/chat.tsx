import React, { useState, useEffect, useMemo } from 'react';
import {
  View, Text, StyleSheet, FlatList,
  TouchableOpacity, ActivityIndicator, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SPACING, FONT_SIZE, BORDER_RADIUS, type XuveColors } from '../../src/constants/theme';
import { useTheme } from '../../src/context/ThemeContext';
import api from '../../src/lib/api';
import { API_ROUTES } from '../../src/lib/api-contract';

interface ActiveService {
  service_id: string; service_type: string; status: string;
  driver_id?: string; pickup_lat: number; pickup_lng: number;
  dropoff_lat?: number; dropoff_lng?: number; created_at: string;
}

export default function ChatHubScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [services, setServices] = useState<ActiveService[]>([]);
  const [loading, setLoading]   = useState(true);

  const fetchActiveServices = async () => {
    try {
      const response = await api.get(API_ROUTES.services.active);
      setServices(response.data || []);
    } catch {
      Alert.alert('Error', 'No se pudieron cargar los chats activos');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchActiveServices(); }, []);

  const handleOpenChat = (service: ActiveService) => {
    const sType = service.service_type || 'ride';
    const q = `?serviceType=${encodeURIComponent(sType)}${service.driver_id ? `&providerId=${encodeURIComponent(service.driver_id)}` : ''}`;
    router.push(`/chat/${service.service_id}${q}`);
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Chats de Servicios</Text>
        <TouchableOpacity style={styles.refreshBtn} onPress={fetchActiveServices}>
          <Ionicons name="refresh" size={22} color={colors.primary} />
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Cargando chats activos...</Text>
        </View>
      ) : services.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Ionicons name="chatbubbles-outline" size={64} color={colors.textLight} />
          <Text style={styles.emptyTitle}>Sin chats activos</Text>
          <Text style={styles.emptySubtitle}>Solicita un servicio para iniciar una conversación con tu proveedor.</Text>
        </View>
      ) : (
        <FlatList
          data={services}
          keyExtractor={(item) => item.service_id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.card} onPress={() => handleOpenChat(item)}>
              <View style={styles.cardHeader}>
                <Text style={styles.cardTitle}>Servicio #{item.service_id.slice(-8)}</Text>
                <Text style={styles.cardStatus}>{item.status}</Text>
              </View>
              <Text style={styles.cardText}>Tipo: {item.service_type}</Text>
              <Text style={styles.cardText}>Origen: {item.pickup_lat?.toFixed(4)}, {item.pickup_lng?.toFixed(4)}</Text>
              {item.dropoff_lat && <Text style={styles.cardText}>Destino: {item.dropoff_lat.toFixed(4)}, {item.dropoff_lng?.toFixed(4)}</Text>}
              <Text style={styles.cardFooter}>Creado: {new Date(item.created_at).toLocaleString('es-VE')}</Text>
            </TouchableOpacity>
          )}
        />
      )}
    </SafeAreaView>
  );
}

function makeStyles(colors: XuveColors) {
  return StyleSheet.create({
    container:        { flex: 1, backgroundColor: colors.background },
    header:           { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: SPACING.md, borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.surface },
    title:            { fontSize: FONT_SIZE.lg, fontWeight: '700', color: colors.text },
    refreshBtn:       { padding: SPACING.sm },
    loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background },
    loadingText:      { marginTop: SPACING.sm, color: colors.textSecondary, fontSize: FONT_SIZE.md },
    emptyContainer:   { flex: 1, justifyContent: 'center', alignItems: 'center', padding: SPACING.lg, backgroundColor: colors.background },
    emptyTitle:       { marginTop: SPACING.md, fontSize: FONT_SIZE.lg, fontWeight: '600', color: colors.text },
    emptySubtitle:    { marginTop: SPACING.sm, fontSize: FONT_SIZE.sm, color: colors.textSecondary, textAlign: 'center', maxWidth: '85%' },
    listContent:      { padding: SPACING.md, paddingBottom: SPACING.xl, backgroundColor: colors.background },
    card:             { backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.lg, padding: SPACING.md, marginBottom: SPACING.md, borderWidth: 1, borderColor: colors.border },
    cardHeader:       { flexDirection: 'row', justifyContent: 'space-between', marginBottom: SPACING.sm },
    cardTitle:        { fontSize: FONT_SIZE.md, fontWeight: '600', color: colors.text },
    cardStatus:       { fontSize: FONT_SIZE.xs, color: colors.primary, textTransform: 'uppercase' },
    cardText:         { fontSize: FONT_SIZE.sm, color: colors.textSecondary, marginBottom: SPACING.xs },
    cardFooter:       { marginTop: SPACING.sm, fontSize: FONT_SIZE.xs, color: colors.textLight },
  });
}
