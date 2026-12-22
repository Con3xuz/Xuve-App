import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Alert,
  Switch,
  Modal,
  TextInput,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useAuthStore } from '../stores/authStore';
import { SPACING, FONT_SIZE, BORDER_RADIUS, type XuveColors } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import { servicesApi } from '../api/services';
import { SubscriptionBanner } from '../components/SubscriptionBanner';
import { StatusBadge } from '../components/StatusBadge';
import { getSafeErrorMessage } from '../utils/security';
import { getLocalRatedServiceIds, markLocalServiceRated } from '../utils/ratedServices';
import { normalizeServiceStatus } from '../lib/api-contract';

interface DriverStats {
  today_trips: number;
  today_earnings_usd: number;
  total_trips: number;
  availability?: {
    is_available?: boolean;
    status?: string;
  };
}

interface DriverService {
  service_id: string;
  client_id?: string;
  driver_id?: string;
  service_type?: string;
  status: string;
  pickup_address?: string | null;
  dropoff_address?: string | null;
  pickup_reference?: string | null;
  dropoff_reference?: string | null;
  pickup_lat?: number;
  pickup_lng?: number;
  dropoff_lat?: number;
  dropoff_lng?: number;
  fare?: number | null;
  estimated_fare?: number | null;
  payment_method?: string | null;
  vehicle_preference?: string | null;
  assignment_expires_at?: string | null;
  created_at?: string | null;
}

const POLL_MS = 10000;
const LOCATION_REFRESH_MS = 30000;

export default function ConductorDashboard() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user, refreshUser } = useAuthStore();

  const [isOnline, setIsOnline] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [togglingOnline, setTogglingOnline] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  const [stats, setStats] = useState<DriverStats>({
    today_trips: 0,
    today_earnings_usd: 0,
    total_trips: 0,
  });
  const [pendingRequests, setPendingRequests] = useState<DriverService[]>([]);
  const [activeRide, setActiveRide] = useState<DriverService | null>(null);
  const [unratedFinalized, setUnratedFinalized] = useState<DriverService | null>(null);

  // Modals / Inputs
  const [showCompleteModal, setShowCompleteModal] = useState(false);
  const [finalFareInput, setFinalFareInput] = useState('');
  const [showDisputeModal, setShowDisputeModal] = useState(false);
  const [disputeReason, setDisputeReason] = useState('');
  const [ratingScore, setRatingScore] = useState(5);
  const [ratingComment, setRatingComment] = useState('');

  const isOnlineRef = useRef(isOnline);
  isOnlineRef.current = isOnline;

  const availableBalance = (user?.wallet_balance || 0) - (user?.wallet_held || 0);

  const notify = (title: string, msg: string) => {
    if (Platform.OS === 'web') {
      window.alert(`${title}\n\n${msg}`);
    } else {
      Alert.alert(title, msg);
    }
  };

  const getCurrentCoords = async (): Promise<{ latitude: number; longitude: number }> => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === 'granted') {
        const pos = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        return { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
      }
    } catch {
      // Fallback to default Caracas coords when GPS unavailable
    }
    return { latitude: 10.4806, longitude: -66.9036 };
  };

  const fetchDashboardData = useCallback(async () => {
    try {
      const [statsRes, pendingRes, activeRes, historyRes, localRated] = await Promise.all([
        servicesApi.getDriverStats<DriverStats>().catch(() => null),
        servicesApi.getDriverPending<DriverService[]>().catch(() => []),
        servicesApi.getDriverActive<DriverService[]>().catch(() => []),
        servicesApi.getDriverHistory<DriverService[]>().catch(() => []),
        user?.user_id ? getLocalRatedServiceIds(user.user_id) : Promise.resolve(new Set<string>()),
      ]);

      if (statsRes) {
        setStats(statsRes);
        if (typeof statsRes.availability?.is_available === 'boolean') {
          setIsOnline(statsRes.availability.is_available);
        }
      }

      setPendingRequests(Array.isArray(pendingRes) ? pendingRes : []);
      const activeList = Array.isArray(activeRes) ? activeRes : [];
      setActiveRide(activeList[0] ?? null);

      const historyList = Array.isArray(historyRes) ? historyRes : [];
      const recentUnrated = historyList.find(
        (item) =>
          item.status === 'finalizado' &&
          item.client_id &&
          !localRated.has(String(item.service_id))
      );
      setUnratedFinalized(recentUnrated ?? null);
    } catch {
      // Silent poll failure
    }
  }, [user?.user_id]);

  useEffect(() => {
    fetchDashboardData();
    const poll = setInterval(fetchDashboardData, POLL_MS);
    return () => clearInterval(poll);
  }, [fetchDashboardData]);

  // Refresh driver location every 30s while online
  useEffect(() => {
    if (!isOnline) return;
    const timer = setInterval(async () => {
      if (!isOnlineRef.current) return;
      try {
        const coords = await getCurrentCoords();
        await servicesApi.setProviderAvailability(true, coords);
      } catch {
        // If 402 or offline, fetchDashboardData / interceptor handles it
      }
    }, LOCATION_REFRESH_MS);
    return () => clearInterval(timer);
  }, [isOnline]);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([fetchDashboardData(), refreshUser()]);
    setRefreshing(false);
  };

  const toggleOnline = async () => {
    setTogglingOnline(true);
    try {
      if (!isOnline) {
        const coords = await getCurrentCoords();
        await servicesApi.setProviderAvailability(true, coords);
        setIsOnline(true);
        notify('En línea', '¡Estás conectado y listo para recibir solicitudes!');
      } else {
        await servicesApi.setProviderAvailability(false);
        setIsOnline(false);
      }
      await Promise.all([fetchDashboardData(), refreshUser()]);
    } catch (error: unknown) {
      notify(
        'Error',
        getSafeErrorMessage(error, 'Error al cambiar disponibilidad', {
          400: 'No se pudo actualizar tu disponibilidad.',
          403: 'Tu cuenta no tiene permisos para esta acción.',
          422: 'Revisa tu ubicación e inténtalo de nuevo.',
        })
      );
    } finally {
      setTogglingOnline(false);
    }
  };

  const acceptRequest = async (serviceId: string) => {
    setActionBusy(true);
    try {
      await servicesApi.accept(serviceId);
      await fetchDashboardData();
      notify('Viaje aceptado', 'Dirígete al punto de recogida.');
    } catch (error: unknown) {
      notify('Error', getSafeErrorMessage(error, 'Error al aceptar el viaje.'));
    } finally {
      setActionBusy(false);
    }
  };

  const rejectRequest = async (serviceId: string) => {
    setActionBusy(true);
    try {
      await servicesApi.reject(serviceId);
      setPendingRequests((prev) => prev.filter((r) => r.service_id !== serviceId));
      await fetchDashboardData();
    } catch (error: unknown) {
      notify('Error', getSafeErrorMessage(error, 'Error al rechazar la oferta.'));
    } finally {
      setActionBusy(false);
    }
  };

  const handleArrivedAtPickup = async (serviceId: string) => {
    setActionBusy(true);
    try {
      await servicesApi.start(serviceId);
      await fetchDashboardData();
      notify('Llegada confirmada', 'El pasajero recibió el aviso para confirmar abordaje.');
    } catch (error: unknown) {
      notify('Error', getSafeErrorMessage(error, 'No se pudo marcar llegada.'));
    } finally {
      setActionBusy(false);
    }
  };

  const handleCancelActiveRide = async (serviceId: string) => {
    const proceed = async () => {
      setActionBusy(true);
      try {
        await servicesApi.cancel(serviceId, 'driver_cancelled');
        await fetchDashboardData();
        notify('Viaje cancelado', 'El viaje ha sido cancelado.');
      } catch (error: unknown) {
        notify('Error', getSafeErrorMessage(error, 'No se pudo cancelar el viaje.'));
      } finally {
        setActionBusy(false);
      }
    };

    if (Platform.OS === 'web') {
      if (window.confirm('¿Seguro que deseas cancelar este viaje?')) {
        await proceed();
      }
    } else {
      Alert.alert('Cancelar viaje', '¿Seguro que deseas cancelar este viaje?', [
        { text: 'No', style: 'cancel' },
        { text: 'Sí, cancelar', style: 'destructive', onPress: proceed },
      ]);
    }
  };

  const handleNotifyCompleted = async () => {
    if (!activeRide) return;
    const parsedFare = finalFareInput.trim() ? Number(finalFareInput.trim()) : undefined;
    if (parsedFare !== undefined && (Number.isNaN(parsedFare) || parsedFare <= 0)) {
      notify('Error', 'Ingresa una tarifa numérica válida o deja vacío para usar la estimada.');
      return;
    }
    setActionBusy(true);
    try {
      await servicesApi.notifyCompleted(activeRide.service_id, parsedFare);
      setShowCompleteModal(false);
      setFinalFareInput('');
      await fetchDashboardData();
      notify('Viaje finalizado', 'Esperando que el pasajero confirme el pago.');
    } catch (error: unknown) {
      notify('Error', getSafeErrorMessage(error, 'No se pudo finalizar el viaje.'));
    } finally {
      setActionBusy(false);
    }
  };

  const handleOpenPaymentDispute = async () => {
    if (!activeRide) return;
    if (!disputeReason.trim()) {
      notify('Error', 'Indica el motivo de la disputa de cobro.');
      return;
    }
    setActionBusy(true);
    try {
      await servicesApi.openPaymentDispute(activeRide.service_id, {
        reason: disputeReason.trim(),
      });
      setShowDisputeModal(false);
      setDisputeReason('');
      await fetchDashboardData();
      notify('Disputa abierta', 'Un administrador revisará el caso.');
    } catch (error: unknown) {
      notify('Error', getSafeErrorMessage(error, 'No se pudo abrir la disputa.'));
    } finally {
      setActionBusy(false);
    }
  };

  const handleRateClient = async (ride: DriverService) => {
    setActionBusy(true);
    try {
      await servicesApi.rate(ride.service_id, {
        score: ratingScore,
        comment: ratingComment.trim() || undefined,
      });
      if (user?.user_id) {
        await markLocalServiceRated(user.user_id, ride.service_id);
      }
      setUnratedFinalized(null);
      setRatingScore(5);
      setRatingComment('');
      await fetchDashboardData();
      notify('¡Gracias!', 'Calificación al pasajero registrada.');
    } catch (error: unknown) {
      notify('Error', getSafeErrorMessage(error, 'No se pudo enviar la calificación.'));
    } finally {
      setActionBusy(false);
    }
  };

  const formatPoint = (addr?: string | null, lat?: number, lng?: number) =>
    addr || `${(lat ?? 0).toFixed(4)}, ${(lng ?? 0).toFixed(4)}`;

  const activeStatus = activeRide ? normalizeServiceStatus(activeRide.status) : null;
  const rideToRate = activeStatus === 'finalizado' ? activeRide : !activeRide ? unratedFinalized : null;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.roleDriver} />
      }
      showsVerticalScrollIndicator={false}
    >
      {/* Header */}
      <View style={styles.statusHeader}>
        <View style={{ flex: 1 }}>
          <Text style={styles.roleLabel}>SOCIO CONDUCTOR</Text>
          <Text style={styles.userName}>{user?.name}</Text>
          <View style={styles.ratingRow}>
            <Ionicons name="star" size={14} color={colors.roleDriver} />
            <Text style={styles.ratingText}>
              {user?.avg_rating?.toFixed(1) || '5.0'} · {stats.total_trips} viajes
            </Text>
          </View>
        </View>
        <View style={styles.onlineToggle}>
          <Text
            style={[
              styles.onlineLabel,
              { color: isOnline ? colors.roleDriver : colors.accent },
            ]}
          >
            {isOnline ? 'EN LÍNEA' : 'DESCONECTADO'}
          </Text>
          <Switch
            value={isOnline}
            onValueChange={toggleOnline}
            disabled={togglingOnline}
            trackColor={{ false: colors.border, true: colors.roleDriver + '50' }}
            thumbColor={isOnline ? colors.roleDriver : colors.textLight}
          />
        </View>
      </View>

      {/* Subscription Banner */}
      <SubscriptionBanner accentColor={colors.roleDriver} />

      {/* Stats */}
      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Ionicons name="car" size={20} color={colors.roleDriver} />
          <Text style={styles.statValue}>{stats.today_trips}</Text>
          <Text style={styles.statLabel}>Viajes hoy</Text>
        </View>
        <View style={styles.statCard}>
          <Ionicons name="cash" size={20} color={colors.success} />
          <Text style={styles.statValue}>${stats.today_earnings_usd.toFixed(2)}</Text>
          <Text style={styles.statLabel}>Ganado hoy</Text>
        </View>
        <View style={styles.statCard}>
          <Ionicons name="wallet" size={20} color={colors.secondary} />
          <Text style={styles.statValue}>${availableBalance.toFixed(2)}</Text>
          <Text style={styles.statLabel}>Balance</Text>
        </View>
      </View>

      {/* Active Ride Panel */}
      {activeRide && activeStatus && (
        <View style={styles.activeRideCard}>
          <View style={styles.activeHeader}>
            <Text style={styles.activeTitle}>VIAJE EN CURSO</Text>
            <StatusBadge kind="service" status={activeRide.status} />
          </View>

          <View style={styles.routeBlock}>
            <View style={styles.requestRow}>
              <View style={[styles.dot, { backgroundColor: colors.roleDriver }]} />
              <View style={{ flex: 1 }}>
                <Text style={styles.requestAddress}>
                  {formatPoint(activeRide.pickup_address, activeRide.pickup_lat, activeRide.pickup_lng)}
                </Text>
                {activeRide.pickup_reference ? (
                  <Text style={styles.refText}>Ref: {activeRide.pickup_reference}</Text>
                ) : null}
              </View>
            </View>
            <View style={styles.dividerLine} />
            <View style={styles.requestRow}>
              <View style={[styles.dot, { backgroundColor: colors.accent }]} />
              <View style={{ flex: 1 }}>
                <Text style={styles.requestAddress}>
                  {formatPoint(activeRide.dropoff_address, activeRide.dropoff_lat, activeRide.dropoff_lng)}
                </Text>
                {activeRide.dropoff_reference ? (
                  <Text style={styles.refText}>Ref: {activeRide.dropoff_reference}</Text>
                ) : null}
              </View>
            </View>
          </View>

          <View style={styles.fareRow}>
            <Text style={styles.fareText}>
              Tarifa: ${(activeRide.fare ?? activeRide.estimated_fare ?? 0).toFixed(2)}
            </Text>
            <TouchableOpacity
              style={styles.chatChipBtn}
              onPress={() => {
                const pid = activeRide.client_id
                  ? `&providerId=${encodeURIComponent(activeRide.client_id)}`
                  : '';
                router.push(`/chat/${activeRide.service_id}?serviceType=ride${pid}`);
              }}
            >
              <Ionicons name="chatbubble-ellipses" size={16} color={colors.secondary} />
              <Text style={styles.chatChipText}>Chat con cliente</Text>
            </TouchableOpacity>
          </View>

          {/* Status-driven actions */}
          {activeStatus === 'asignado' && (
            <View style={styles.actionBtnRow}>
              <TouchableOpacity
                style={[styles.primaryRideBtn, { flex: 2 }]}
                onPress={() => handleArrivedAtPickup(activeRide.service_id)}
                disabled={actionBusy}
              >
                {actionBusy ? (
                  <ActivityIndicator size="small" color={colors.textOnPrimary} />
                ) : (
                  <Text style={styles.primaryRideBtnText}>LLEGUÉ AL PUNTO</Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.dangerOutlineBtn, { flex: 1 }]}
                onPress={() => handleCancelActiveRide(activeRide.service_id)}
                disabled={actionBusy}
              >
                <Text style={styles.dangerOutlineText}>Cancelar</Text>
              </TouchableOpacity>
            </View>
          )}

          {activeStatus === 'conductor_llego' && (
            <View style={{ gap: SPACING.sm }}>
              <View style={styles.waitingBanner}>
                <Ionicons name="time-outline" size={18} color={colors.secondary} />
                <Text style={styles.waitingText}>
                  Esperando que el cliente confirme que abordó la unidad.
                </Text>
              </View>
              <TouchableOpacity
                style={styles.dangerOutlineBtn}
                onPress={() => handleCancelActiveRide(activeRide.service_id)}
                disabled={actionBusy}
              >
                <Text style={styles.dangerOutlineText}>Cancelar viaje</Text>
              </TouchableOpacity>
            </View>
          )}

          {activeStatus === 'en_curso' && (
            <TouchableOpacity
              style={styles.primaryRideBtn}
              onPress={() => {
                setFinalFareInput(
                  String(activeRide.fare ?? activeRide.estimated_fare ?? '')
                );
                setShowCompleteModal(true);
              }}
              disabled={actionBusy}
            >
              <Ionicons name="flag" size={18} color={colors.textOnPrimary} />
              <Text style={styles.primaryRideBtnText}>FINALIZAR VIAJE</Text>
            </TouchableOpacity>
          )}

          {activeStatus === 'pending_release' && (
            <View style={{ gap: SPACING.sm }}>
              <View style={styles.waitingBanner}>
                <Ionicons name="wallet-outline" size={18} color={colors.roleDriver} />
                <Text style={styles.waitingText}>
                  Esperando confirmación de pago del cliente.
                </Text>
              </View>
              <TouchableOpacity
                style={styles.dangerOutlineBtn}
                onPress={() => setShowDisputeModal(true)}
                disabled={actionBusy}
              >
                <Ionicons name="warning-outline" size={16} color={colors.error} />
                <Text style={styles.dangerOutlineText}>Abrir disputa de cobro</Text>
              </TouchableOpacity>
            </View>
          )}

          {activeStatus === 'en_disputa_cobro' && (
            <View style={[styles.waitingBanner, { borderColor: colors.error + '50' }]}>
              <Ionicons name="warning" size={18} color={colors.error} />
              <Text style={[styles.waitingText, { color: colors.error }]}>
                Disputa de cobro en revisión por soporte.
              </Text>
            </View>
          )}
        </View>
      )}

      {/* Rating card after finalized ride */}
      {rideToRate && (
        <View style={styles.rateCard}>
          <Text style={styles.rateTitle}>Califica a tu último pasajero</Text>
          <Text style={styles.rateSub}>
            {formatPoint(rideToRate.pickup_address, rideToRate.pickup_lat, rideToRate.pickup_lng)} →{' '}
            {formatPoint(rideToRate.dropoff_address, rideToRate.dropoff_lat, rideToRate.dropoff_lng)}
          </Text>
          <View style={styles.starsRow}>
            {[1, 2, 3, 4, 5].map((star) => (
              <TouchableOpacity key={star} onPress={() => setRatingScore(star)}>
                <Ionicons
                  name={star <= ratingScore ? 'star' : 'star-outline'}
                  size={30}
                  color={colors.roleDriver}
                />
              </TouchableOpacity>
            ))}
          </View>
          <TextInput
            style={styles.modalInput}
            placeholder="Comentario opcional..."
            placeholderTextColor={colors.textLight}
            value={ratingComment}
            onChangeText={setRatingComment}
          />
          <TouchableOpacity
            style={[styles.primaryRideBtn, { marginTop: SPACING.sm }]}
            onPress={() => handleRateClient(rideToRate)}
            disabled={actionBusy}
          >
            <Text style={styles.primaryRideBtnText}>ENVIAR CALIFICACIÓN</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Pending Offers */}
      <Text style={styles.sectionTitle}>OFERTAS PENDIENTES</Text>
      {pendingRequests.length === 0 ? (
        <View style={styles.emptyBox}>
          <Ionicons name="car-outline" size={40} color={colors.textLight} />
          <Text style={styles.emptyText}>
            {isOnline ? 'Buscando pasajeros cercanos...' : 'Conéctate para recibir ofertas de viaje'}
          </Text>
        </View>
      ) : (
        pendingRequests.map((req) => (
          <View key={req.service_id} style={styles.requestCard}>
            <View style={styles.requestInfo}>
              <View style={styles.requestRow}>
                <View style={[styles.dot, { backgroundColor: colors.roleDriver }]} />
                <Text style={styles.requestAddress} numberOfLines={1}>
                  {formatPoint(req.pickup_address, req.pickup_lat, req.pickup_lng)}
                </Text>
              </View>
              <View style={styles.dividerLine} />
              <View style={styles.requestRow}>
                <View style={[styles.dot, { backgroundColor: colors.accent }]} />
                <Text style={styles.requestAddress} numberOfLines={1}>
                  {formatPoint(req.dropoff_address, req.dropoff_lat, req.dropoff_lng)}
                </Text>
              </View>
              <View style={styles.requestMeta}>
                <Text style={styles.requestFare}>
                  ${(req.fare ?? req.estimated_fare ?? 0).toFixed(2)}
                </Text>
                <Text style={styles.requestType}>
                  {req.vehicle_preference || req.payment_method || 'Viaje'}
                </Text>
              </View>
            </View>
            <View style={styles.requestActions}>
              <TouchableOpacity
                style={styles.acceptBtn}
                onPress={() => acceptRequest(req.service_id)}
                disabled={actionBusy}
              >
                <Ionicons name="checkmark" size={22} color={colors.textOnPrimary} />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.rejectBtn}
                onPress={() => rejectRequest(req.service_id)}
                disabled={actionBusy}
              >
                <Ionicons name="close" size={22} color={colors.accent} />
              </TouchableOpacity>
            </View>
          </View>
        ))
      )}

      {/* Quick Actions */}
      <Text style={[styles.sectionTitle, { marginTop: SPACING.md }]}>ACCIONES RÁPIDAS</Text>
      <View style={styles.quickActionsRow}>
        <TouchableOpacity
          style={styles.quickAction}
          onPress={() => router.push('/(main)/service-history')}
        >
          <Ionicons name="time" size={20} color={colors.secondary} />
          <Text style={styles.quickActionText}>Historial</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.quickAction}
          onPress={() => router.push('/(main)/profile')}
        >
          <Ionicons name="car-sport" size={20} color={colors.roleDriver} />
          <Text style={styles.quickActionText}>Mi Vehículo</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.quickAction} onPress={() => router.push('/(main)/chat')}>
          <Ionicons name="chatbubbles" size={20} color={colors.primary} />
          <Text style={styles.quickActionText}>Chats</Text>
        </TouchableOpacity>
      </View>

      {/* Complete Ride Modal */}
      <Modal
        visible={showCompleteModal}
        animationType="fade"
        transparent
        onRequestClose={() => setShowCompleteModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Finalizar viaje</Text>
            <Text style={styles.modalSub}>
              Puedes confirmar la tarifa final en USD (máximo ±20% de la tarifa estimada) o dejarla igual:
            </Text>
            <TextInput
              style={styles.modalInput}
              keyboardType="numeric"
              placeholder="Ej: 4.50"
              placeholderTextColor={colors.textLight}
              value={finalFareInput}
              onChangeText={setFinalFareInput}
            />
            <View style={styles.actionBtnRow}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setShowCompleteModal(false)}
              >
                <Text style={styles.modalCancelText}>Volver</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryRideBtn, { flex: 1 }]}
                onPress={handleNotifyCompleted}
                disabled={actionBusy}
              >
                <Text style={styles.primaryRideBtnText}>
                  {actionBusy ? 'Enviando...' : 'FINALIZAR'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Payment Dispute Modal */}
      <Modal
        visible={showDisputeModal}
        animationType="fade"
        transparent
        onRequestClose={() => setShowDisputeModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Disputa de cobro</Text>
            <Text style={styles.modalSub}>
              Indica el motivo por el cual abres una disputa de cobro contra el pasajero:
            </Text>
            <TextInput
              style={[styles.modalInput, { minHeight: 80, textAlignVertical: 'top' }]}
              placeholder="Ej: El pasajero no liberó el pago al finalizar..."
              placeholderTextColor={colors.textLight}
              value={disputeReason}
              onChangeText={setDisputeReason}
              multiline
            />
            <View style={styles.actionBtnRow}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setShowDisputeModal(false)}
              >
                <Text style={styles.modalCancelText}>Cerrar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.dangerSolidBtn, { flex: 1 }]}
                onPress={handleOpenPaymentDispute}
                disabled={actionBusy}
              >
                <Text style={styles.dangerSolidText}>
                  {actionBusy ? 'Enviando...' : 'ABRIR DISPUTA'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

function makeStyles(colors: XuveColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    scrollContent: { padding: SPACING.md, paddingBottom: 100 },
    statusHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: SPACING.md },
    roleLabel: { fontSize: FONT_SIZE.xs, color: colors.roleDriver, fontWeight: '700', letterSpacing: 2 },
    userName: { fontSize: FONT_SIZE.xl, fontWeight: 'bold', color: colors.text },
    ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
    ratingText: { fontSize: FONT_SIZE.sm, color: colors.textSecondary },
    onlineToggle: { alignItems: 'center', gap: SPACING.xs },
    onlineLabel: { fontSize: FONT_SIZE.xs, fontWeight: '700', letterSpacing: 1 },
    statsRow: { flexDirection: 'row', gap: SPACING.sm, marginBottom: SPACING.lg },
    statCard: { flex: 1, backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, padding: SPACING.md, borderWidth: 1, borderColor: colors.border, alignItems: 'center', gap: SPACING.xs },
    statValue: { fontSize: FONT_SIZE.xl, fontWeight: 'bold', color: colors.text },
    statLabel: { fontSize: FONT_SIZE.xs, color: colors.textLight },
    activeRideCard: {
      backgroundColor: colors.surface,
      borderRadius: BORDER_RADIUS.xxl,
      borderWidth: 2,
      borderColor: colors.roleDriver,
      padding: SPACING.md,
      marginBottom: SPACING.lg,
      gap: SPACING.md,
    },
    activeHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    activeTitle: { fontSize: FONT_SIZE.sm, fontWeight: '800', color: colors.roleDriver, letterSpacing: 1 },
    routeBlock: { backgroundColor: colors.surfaceHighlight, borderRadius: BORDER_RADIUS.lg, padding: SPACING.md },
    refText: { fontSize: FONT_SIZE.xs, color: colors.textSecondary, marginTop: 2 },
    fareRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    fareText: { fontSize: FONT_SIZE.lg, fontWeight: 'bold', color: colors.text },
    chatChipBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.xs + 2,
      borderRadius: BORDER_RADIUS.full,
      backgroundColor: colors.secondary + '18',
      borderWidth: 1,
      borderColor: colors.secondary + '40',
    },
    chatChipText: { fontSize: FONT_SIZE.xs, fontWeight: '700', color: colors.secondary },
    actionBtnRow: { flexDirection: 'row', gap: SPACING.sm },
    primaryRideBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.roleDriver,
      borderRadius: BORDER_RADIUS.xl,
      paddingVertical: SPACING.md,
      minHeight: 46,
    },
    primaryRideBtnText: { fontSize: FONT_SIZE.sm, fontWeight: '700', color: colors.textOnPrimary },
    dangerOutlineBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      borderRadius: BORDER_RADIUS.xl,
      paddingVertical: SPACING.md,
      borderWidth: 1,
      borderColor: colors.error + '60',
      backgroundColor: colors.error + '12',
    },
    dangerOutlineText: { fontSize: FONT_SIZE.sm, fontWeight: '700', color: colors.error },
    waitingBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      padding: SPACING.md,
      borderRadius: BORDER_RADIUS.lg,
      backgroundColor: colors.surfaceHighlight,
      borderWidth: 1,
      borderColor: colors.border,
    },
    waitingText: { flex: 1, fontSize: FONT_SIZE.sm, color: colors.textSecondary },
    rateCard: {
      backgroundColor: colors.surface,
      borderRadius: BORDER_RADIUS.xl,
      borderWidth: 1,
      borderColor: colors.roleDriver + '50',
      padding: SPACING.md,
      marginBottom: SPACING.lg,
      gap: SPACING.sm,
    },
    rateTitle: { fontSize: FONT_SIZE.md, fontWeight: '700', color: colors.text },
    rateSub: { fontSize: FONT_SIZE.xs, color: colors.textSecondary },
    starsRow: { flexDirection: 'row', justifyContent: 'center', gap: SPACING.sm, paddingVertical: SPACING.xs },
    sectionTitle: { fontSize: FONT_SIZE.sm, fontWeight: '700', color: colors.textSecondary, letterSpacing: 1, marginBottom: SPACING.md },
    emptyBox: { backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, borderWidth: 1, borderColor: colors.border, padding: SPACING.xl, alignItems: 'center', gap: SPACING.sm, marginBottom: SPACING.md },
    emptyText: { fontSize: FONT_SIZE.md, color: colors.textLight, textAlign: 'center' },
    requestCard: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, borderWidth: 1, borderColor: colors.border, padding: SPACING.md, marginBottom: SPACING.sm },
    requestInfo: { flex: 1 },
    requestRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
    dot: { width: 10, height: 10, borderRadius: 5 },
    dividerLine: { width: 2, height: 16, backgroundColor: colors.border, marginLeft: 4, marginVertical: 2 },
    requestAddress: { flex: 1, fontSize: FONT_SIZE.sm, color: colors.text },
    requestMeta: { flexDirection: 'row', justifyContent: 'space-between', marginTop: SPACING.sm },
    requestFare: { fontSize: FONT_SIZE.lg, fontWeight: 'bold', color: colors.roleDriver },
    requestType: { fontSize: FONT_SIZE.sm, color: colors.textSecondary },
    requestActions: { justifyContent: 'center', gap: SPACING.sm, marginLeft: SPACING.md },
    acceptBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.roleDriver, justifyContent: 'center', alignItems: 'center' },
    rejectBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.accent + '20', borderWidth: 1, borderColor: colors.accent, justifyContent: 'center', alignItems: 'center' },
    quickActionsRow: { flexDirection: 'row', gap: SPACING.sm, marginBottom: SPACING.lg },
    quickAction: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, borderWidth: 1, borderColor: colors.border, paddingVertical: SPACING.md },
    quickActionText: { fontSize: FONT_SIZE.xs, fontWeight: '600', color: colors.textSecondary },
    modalOverlay: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'center', alignItems: 'center', padding: SPACING.lg },
    modalCard: { width: '100%', maxWidth: 400, backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xxl, padding: SPACING.lg, borderWidth: 1, borderColor: colors.border, gap: SPACING.md },
    modalTitle: { fontSize: FONT_SIZE.lg, fontWeight: 'bold', color: colors.text },
    modalSub: { fontSize: FONT_SIZE.sm, color: colors.textSecondary, lineHeight: 19 },
    modalInput: { backgroundColor: colors.surfaceHighlight, borderWidth: 1, borderColor: colors.border, borderRadius: BORDER_RADIUS.lg, padding: SPACING.md, fontSize: FONT_SIZE.md, color: colors.text, minHeight: 46 },
    modalCancelBtn: { flex: 1, paddingVertical: SPACING.md, borderRadius: BORDER_RADIUS.xl, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
    modalCancelText: { fontSize: FONT_SIZE.sm, fontWeight: '600', color: colors.textSecondary },
    dangerSolidBtn: { backgroundColor: colors.error, borderRadius: BORDER_RADIUS.xl, paddingVertical: SPACING.md, alignItems: 'center', justifyContent: 'center' },
    dangerSolidText: { fontSize: FONT_SIZE.sm, fontWeight: '700', color: '#FFFFFF' },
  });
}
