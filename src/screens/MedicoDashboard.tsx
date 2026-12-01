import React, { useState, useEffect, useMemo } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  RefreshControl, Alert, Switch,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../stores/authStore';
import { SPACING, FONT_SIZE, BORDER_RADIUS, type XuveColors } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import api from '../lib/api';
import { API_ROUTES } from '../lib/api-contract';
import { getSafeErrorMessage } from '../utils/security';

const TEAL = '#2EA2E5';

export default function MedicoDashboard() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user, refreshUser } = useAuthStore();
  const [isAvailable, setIsAvailable] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [togglingAvailable, setTogglingAvailable] = useState(false);
  const [pendingConsultations, setPendingConsultations] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<'consultas' | 'historial'>('consultas');
  const [completedToday, setCompletedToday] = useState(0);
  const todayEarnings = 0;

  const availableBalance = (user?.wallet_balance || 0) - (user?.wallet_held || 0);

  const fetchData = async () => {
    try {
      const res = await api.get(API_ROUTES.services.driverPending);
      const medical = (res.data || []).filter((s: any) => s.service_type === 'medico' || s.service_category === 'salud');
      setPendingConsultations(medical);
    } catch {}
  };

  useEffect(() => { fetchData(); }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([fetchData(), refreshUser()]);
    setRefreshing(false);
  };

  const toggleAvailable = async () => {
    setTogglingAvailable(true);
    try {
      if (!isAvailable) {
        await api.post(API_ROUTES.services.providerAvailability, { is_available: true });
        setIsAvailable(true);
        Alert.alert('Disponible', '¡Estás recibiendo solicitudes de consulta!');
      } else {
        await api.post(API_ROUTES.services.providerAvailability, { is_available: false });
        setIsAvailable(false);
      }
      await refreshUser();
    } catch (e: any) {
      Alert.alert('Error', getSafeErrorMessage(e, 'Error al cambiar estado', {
        400: 'No se pudo actualizar tu disponibilidad.',
        403: 'Tu cuenta no tiene permisos para esta acción.',
        422: 'Revisa tu estado e inténtalo de nuevo.',
      }));
    } finally { setTogglingAvailable(false); }
  };

  const acceptConsultation = async (serviceId: string) => {
    try {
      await api.post(API_ROUTES.services.accept(serviceId));
      Alert.alert('Aceptada', '¡Consulta aceptada!');
      fetchData();
    } catch (e: any) {
      Alert.alert('Error', getSafeErrorMessage(e, 'Error al aceptar', {
        400: 'No se pudo aceptar esta consulta.',
        409: 'La consulta cambió de estado.',
        422: 'La solicitud no es válida.',
      }));
    }
  };

  const rejectConsultation = (serviceId: string) => {
    setPendingConsultations((prev) => prev.filter((c) => c.service_id !== serviceId));
  };

  const TABS = [
    { id: 'consultas' as const, label: 'Consultas', icon: 'medical' },
    { id: 'historial' as const, label: 'Historial', icon: 'time' },
  ];

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={TEAL} />}
      showsVerticalScrollIndicator={false}
    >
      {/* Header */}
      <View style={styles.statusHeader}>
        <View style={styles.doctorInfo}>
          <View style={styles.doctorAvatar}>
            <Ionicons name="medical" size={24} color={TEAL} />
          </View>
          <View>
            <Text style={styles.roleLabel}>MÉDICO / ESPECIALISTA</Text>
            <Text style={styles.userName}>{user?.name}</Text>
            <View style={styles.ratingRow}>
              <Ionicons name="star" size={14} color="#F59E0B" />
              <Text style={styles.ratingText}>{user?.avg_rating?.toFixed(1) || '5.0'}</Text>
            </View>
          </View>
        </View>
        <View style={styles.availableToggle}>
          <Text style={[styles.availableLabel, { color: isAvailable ? TEAL : colors.accent }]}>
            {isAvailable ? 'DISPONIBLE' : 'NO DISPONIBLE'}
          </Text>
          <Switch
            value={isAvailable}
            onValueChange={toggleAvailable}
            disabled={togglingAvailable}
            trackColor={{ false: colors.border, true: TEAL + '40' }}
            thumbColor={isAvailable ? TEAL : colors.textLight}
          />
        </View>
      </View>

      {/* Status card */}
      <View style={[styles.statusCard, { borderColor: isAvailable ? TEAL + '40' : colors.border }]}>
        <View style={[styles.statusDot, { backgroundColor: isAvailable ? TEAL : colors.accent }]} />
        <Ionicons name="pulse" size={56} color={isAvailable ? TEAL + '60' : colors.textLight + '40'} />
        <Text style={styles.statusText}>
          {isAvailable ? 'Recibiendo solicitudes de consulta' : 'Actívate para recibir consultas'}
        </Text>
      </View>

      {/* Stats */}
      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Ionicons name="calendar" size={20} color={TEAL} />
          <Text style={styles.statValue}>{completedToday}</Text>
          <Text style={styles.statLabel}>Consultas hoy</Text>
        </View>
        <View style={styles.statCard}>
          <Ionicons name="cash" size={20} color={colors.primary} />
          <Text style={styles.statValue}>${todayEarnings.toFixed(2)}</Text>
          <Text style={styles.statLabel}>Ganancias</Text>
        </View>
        <View style={styles.statCard}>
          <Ionicons name="wallet" size={20} color={colors.secondary} />
          <Text style={styles.statValue}>${availableBalance.toFixed(2)}</Text>
          <Text style={styles.statLabel}>Balance</Text>
        </View>
      </View>

      {/* Tabs */}
      <View style={styles.tabsRow}>
        {TABS.map(tab => (
          <TouchableOpacity
            key={tab.id}
            style={[styles.tabBtn, activeTab === tab.id && { backgroundColor: TEAL, borderColor: TEAL }]}
            onPress={() => setActiveTab(tab.id)}
          >
            <Ionicons name={tab.icon as any} size={16} color={activeTab === tab.id ? '#fff' : colors.textSecondary} />
            <Text style={[styles.tabText, activeTab === tab.id && { color: '#fff' }]}>{tab.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Consultas tab */}
      {activeTab === 'consultas' && (
        <>
          <Text style={styles.sectionTitle}>SOLICITUDES PENDIENTES</Text>
          {pendingConsultations.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons name="medical-outline" size={40} color={colors.textLight} />
              <Text style={styles.emptyText}>
                {isAvailable ? 'Esperando solicitudes de consulta...' : 'Actívate para recibir consultas'}
              </Text>
            </View>
          ) : (
            pendingConsultations.map((consult: any) => (
              <View key={consult.service_id} style={styles.consultCard}>
                <View style={styles.consultPatient}>
                  <View style={styles.patientAvatar}>
                    <Ionicons name="person" size={20} color={TEAL} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.patientName}>{consult.client_name || 'Paciente'}</Text>
                    <Text style={styles.consultType} numberOfLines={1}>
                      {consult.service_type || 'Consulta general'}
                    </Text>
                    <Text style={styles.consultFare}>${(consult.fare ?? consult.estimated_fare ?? 0).toFixed(2)}</Text>
                  </View>
                </View>
                <View style={styles.consultActions}>
                  <TouchableOpacity style={styles.acceptBtn} onPress={() => acceptConsultation(consult.service_id)}>
                    <Ionicons name="checkmark" size={20} color="#fff" />
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.rejectBtn} onPress={() => rejectConsultation(consult.service_id)}>
                    <Ionicons name="close" size={20} color={colors.accent} />
                  </TouchableOpacity>
                </View>
              </View>
            ))
          )}
        </>
      )}

      {/* Historial tab */}
      {activeTab === 'historial' && (
        <View style={styles.emptyBox}>
          <Ionicons name="time-outline" size={40} color={colors.textLight} />
          <Text style={styles.emptyText}>Sin consultas previas</Text>
          <TouchableOpacity onPress={() => router.push('/(main)/service-history')}>
            <Text style={[styles.linkText, { color: TEAL }]}>Ver historial completo</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Quick Actions */}
      <Text style={styles.sectionTitle}>ACCIONES RAPIDAS</Text>
      <View style={styles.quickActionsRow}>
        <TouchableOpacity style={styles.quickAction} onPress={() => router.push('/(main)/service-history')}>
          <Ionicons name="time" size={20} color={TEAL} />
          <Text style={styles.quickActionText}>Historial</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.quickAction} onPress={() => router.push('/(main)/chat')}>
          <Ionicons name="chatbubbles" size={20} color={colors.primary} />
          <Text style={styles.quickActionText}>Chat</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.quickAction} onPress={() => router.push('/(main)/wallet')}>
          <Ionicons name="wallet" size={20} color={colors.secondary} />
          <Text style={styles.quickActionText}>Wallet</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

function makeStyles(colors: XuveColors) {
  return StyleSheet.create({
    container:        { flex: 1, backgroundColor: colors.background },
    scrollContent:    { padding: SPACING.md, paddingBottom: 100 },
    statusHeader:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: SPACING.md },
    doctorInfo:       { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, flex: 1 },
    doctorAvatar:     { width: 48, height: 48, borderRadius: 24, backgroundColor: TEAL + '20', justifyContent: 'center', alignItems: 'center' },
    roleLabel:        { fontSize: FONT_SIZE.xs, color: TEAL, fontWeight: '700', letterSpacing: 2 },
    userName:         { fontSize: FONT_SIZE.lg, fontWeight: 'bold', color: colors.text },
    ratingRow:        { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
    ratingText:       { fontSize: FONT_SIZE.sm, color: '#F59E0B' },
    availableToggle:  { alignItems: 'center', gap: SPACING.xs },
    availableLabel:   { fontSize: FONT_SIZE.xs, fontWeight: '700', letterSpacing: 1 },
    statusCard:       { height: 160, backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xxl, borderWidth: 1, justifyContent: 'center', alignItems: 'center', marginBottom: SPACING.md, position: 'relative', gap: SPACING.sm },
    statusDot:        { width: 12, height: 12, borderRadius: 6, position: 'absolute', top: SPACING.md, right: SPACING.md },
    statusText:       { fontSize: FONT_SIZE.sm, color: colors.textSecondary },
    statsRow:         { flexDirection: 'row', gap: SPACING.sm, marginBottom: SPACING.md },
    statCard:         { flex: 1, backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, padding: SPACING.md, borderWidth: 1, borderColor: colors.border, alignItems: 'center', gap: SPACING.xs },
    statValue:        { fontSize: FONT_SIZE.xl, fontWeight: 'bold', color: colors.text },
    statLabel:        { fontSize: FONT_SIZE.xs, color: colors.textLight },
    tabsRow:          { flexDirection: 'row', gap: SPACING.sm, marginBottom: SPACING.md },
    tabBtn:           { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: SPACING.sm + 2, borderRadius: BORDER_RADIUS.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
    tabText:          { fontSize: FONT_SIZE.sm, fontWeight: '600', color: colors.textSecondary },
    sectionTitle:     { fontSize: FONT_SIZE.sm, fontWeight: '700', color: colors.textSecondary, letterSpacing: 1, marginBottom: SPACING.md },
    emptyBox:         { backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, borderWidth: 1, borderColor: colors.border, padding: SPACING.xl, alignItems: 'center', gap: SPACING.sm },
    emptyText:        { fontSize: FONT_SIZE.md, color: colors.textLight, textAlign: 'center' },
    linkText:         { fontSize: FONT_SIZE.sm, fontWeight: '600', marginTop: SPACING.xs },
    consultCard:      { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, borderWidth: 1, borderColor: colors.border, padding: SPACING.md, marginBottom: SPACING.sm, gap: SPACING.md },
    consultPatient:   { flex: 1, flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
    patientAvatar:    { width: 40, height: 40, borderRadius: 20, backgroundColor: TEAL + '15', justifyContent: 'center', alignItems: 'center' },
    patientName:      { fontSize: FONT_SIZE.md, fontWeight: '600', color: colors.text },
    consultType:      { fontSize: FONT_SIZE.sm, color: colors.textSecondary, marginTop: 2 },
    consultFare:      { fontSize: FONT_SIZE.md, fontWeight: 'bold', color: TEAL, marginTop: 2 },
    consultActions:   { gap: SPACING.sm },
    acceptBtn:        { width: 40, height: 40, borderRadius: 20, backgroundColor: TEAL, justifyContent: 'center', alignItems: 'center' },
    rejectBtn:        { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.accent + '20', borderWidth: 1, borderColor: colors.accent, justifyContent: 'center', alignItems: 'center' },
    quickActionsRow:  { flexDirection: 'row', gap: SPACING.sm, marginBottom: SPACING.lg },
    quickAction:      { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, borderWidth: 1, borderColor: colors.border, paddingVertical: SPACING.md },
    quickActionText:  { fontSize: FONT_SIZE.xs, fontWeight: '600', color: colors.textSecondary },
  });
}
