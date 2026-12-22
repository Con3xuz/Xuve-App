import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  Modal,
  TextInput,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SPACING, FONT_SIZE, BORDER_RADIUS, type XuveColors } from '../../src/constants/theme';
import { useTheme } from '../../src/context/ThemeContext';
import api from '../../src/lib/api';
import OmniMapView from '../../src/components/OmniMapView';
import { useCurrentLocation } from '../../src/hooks/useCurrentLocation';
import { API_ROUTES, normalizeServiceStatus, type CanonicalServiceStatus } from '../../src/lib/api-contract';
import { useAuthStore } from '../../src/stores/authStore';
import { getSafeErrorMessage } from '../../src/utils/security';
import { getLocalRatedServiceIds, markLocalServiceRated } from '../../src/utils/ratedServices';
import type { RideQuote } from '../../src/features/rides';

interface ActiveService {
  service_id: string;
  service_type?: string;
  status: string;
  driver_id?: string | null;
  pickup_address?: string;
  dropoff_address?: string;
  pickup_place_id?: string;
  dropoff_place_id?: string;
  pickup_reference?: string;
  dropoff_reference?: string;
  coverage_zone_id?: string;
  route_distance_meters?: number | null;
  route_duration_seconds?: number | null;
  route_provider?: string | null;
  pickup_pin_confirmed?: boolean | null;
  dropoff_pin_confirmed?: boolean | null;
  pickup_lat: number;
  pickup_lng: number;
  dropoff_lat: number;
  dropoff_lng: number;
  payment_method?: string;
  vehicle_preference?: string;
  estimated_fare?: number;
  fare?: number;
  created_at: string;
  started_at?: string | null;
  completed_at?: string | null;
  cancellation_reason?: string | null;
  client_arrival_confirmed?: boolean | null;
  driver_arrived_at?: string | null;
  passenger_boarded_at?: string | null;
  driver_completed_at?: string | null;
  pending_release_since?: string | null;
}

type QuoteApiResponse = {
  quote?: {
    provider?: string;
    distance_meters?: number;
    duration_seconds?: number;
    polyline?: string | null;
    route_coordinates?: { latitude: number; longitude: number }[];
  };
};

type ServiceAction = 'confirm_arrival' | 'confirm_payment' | 'cancel' | 'impugn' | 'rate';

const POLL_INTERVAL_MS = 15000;

const TRACKING_STEPS: {
  id: Exclude<CanonicalServiceStatus, 'cancelado'>;
  label: string;
  icon: string;
  color: string;
}[] = [
  { id: 'solicitado', label: 'Solicitud creada', icon: 'search', color: '#EE921A' },
  { id: 'asignado', label: 'Conductor asignado', icon: 'car', color: '#2EA2E5' },
  { id: 'conductor_llego', label: 'Conductor en el punto', icon: 'location', color: '#2EA2E5' },
  { id: 'en_curso', label: 'Viaje en curso', icon: 'navigate', color: '#8E71D6' },
  { id: 'pending_release', label: 'Pago pendiente', icon: 'wallet', color: '#C56A3E' },
  { id: 'en_disputa_cobro', label: 'Disputa abierta', icon: 'warning', color: '#F36356' },
  { id: 'finalizado', label: 'Servicio cerrado', icon: 'checkmark-circle', color: '#4AB074' },
];

const STATUS_COPY: Record<
  CanonicalServiceStatus,
  { title: string; description: string; icon: string; color: string }
> = {
  solicitado: {
    title: 'Buscando conductor',
    description: 'Estamos evaluando conductores cercanos. La pantalla se actualiza automáticamente.',
    icon: 'search',
    color: '#EE921A',
  },
  asignado: {
    title: 'Conductor asignado',
    description: 'El viaje ya tiene conductor. Mantente cerca del punto de recogida y usa el chat si hace falta.',
    icon: 'car',
    color: '#2EA2E5',
  },
  conductor_llego: {
    title: 'Conductor en el punto',
    description: 'El conductor marcó llegada. Confirma el abordaje para pasar el servicio a “en curso”.',
    icon: 'location',
    color: '#2EA2E5',
  },
  en_curso: {
    title: 'Viaje en curso',
    description: 'El servicio está activo y mostramos la ruta desde el backend con actualización periódica.',
    icon: 'navigate',
    color: '#8E71D6',
  },
  pending_release: {
    title: 'Pago pendiente por confirmar',
    description: 'El conductor marcó el viaje como completado. Confirma el pago si todo salió bien.',
    icon: 'wallet',
    color: '#C56A3E',
  },
  en_disputa_cobro: {
    title: 'Disputa en revisión',
    description: 'Hay una disputa de cobro abierta. Un administrador debe revisar el caso.',
    icon: 'warning',
    color: '#F36356',
  },
  finalizado: {
    title: 'Servicio finalizado',
    description: 'El viaje quedó cerrado. Aquí mantienes el resumen operativo y la ruta realizada.',
    icon: 'checkmark-circle',
    color: '#4AB074',
  },
  cancelado: {
    title: 'Servicio cancelado',
    description: 'El servicio ya no sigue activo. Revisa el motivo si está disponible y vuelve a solicitar si hace falta.',
    icon: 'close-circle',
    color: '#F36356',
  },
};

function normalizeQuoteResponse(data: QuoteApiResponse): RideQuote | null {
  if (!data.quote) return null;
  return {
    provider: data.quote.provider ?? 'fallback_haversine',
    distanceMeters: data.quote.distance_meters ?? 0,
    durationSeconds: data.quote.duration_seconds ?? 0,
    estimatedFare: 0,
    routeCoordinates: data.quote.route_coordinates ?? [],
    polyline: data.quote.polyline ?? null,
    coverage: { isCovered: true },
  };
}

function formatAddress(service: ActiveService, type: 'pickup' | 'dropoff'): string {
  if (type === 'pickup') {
    return service.pickup_address || `${service.pickup_lat.toFixed(5)}, ${service.pickup_lng.toFixed(5)}`;
  }
  return service.dropoff_address || `${service.dropoff_lat.toFixed(5)}, ${service.dropoff_lng.toFixed(5)}`;
}

function formatDistance(distanceMeters?: number | null): string {
  if (!distanceMeters) return '0 km';
  const km = distanceMeters / 1000;
  return `${km.toFixed(km >= 10 ? 0 : 1)} km`;
}

function formatDuration(durationSeconds?: number | null): string {
  if (!durationSeconds) return '0 min';
  const minutes = Math.max(1, Math.round(durationSeconds / 60));
  return `${minutes} min`;
}

function formatMoney(amount?: number | null): string {
  return `$${Number(amount ?? 0).toFixed(2)}`;
}

function formatDateTime(value?: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString('es-VE', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatElapsed(value?: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  const diffMs = Date.now() - date.getTime();
  if (diffMs < 60_000) return 'hace menos de 1 min';

  const minutes = Math.round(diffMs / 60_000);
  if (minutes < 60) return `hace ${minutes} min`;

  const hours = Math.round(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;

  const days = Math.round(hours / 24);
  return `hace ${days} d`;
}

function getCurrentStatusTimestamp(service: ActiveService, status: CanonicalServiceStatus): string | null {
  switch (status) {
    case 'conductor_llego':
      return service.driver_arrived_at ?? null;
    case 'en_curso':
      return service.passenger_boarded_at ?? service.started_at ?? null;
    case 'pending_release':
    case 'en_disputa_cobro':
      return service.pending_release_since ?? service.driver_completed_at ?? null;
    case 'finalizado':
      return service.completed_at ?? null;
    case 'cancelado':
      return null;
    case 'asignado':
    case 'solicitado':
    default:
      return service.created_at ?? null;
  }
}

export default function ActiveRideScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user } = useAuthStore();
  const { location: userLocation } = useCurrentLocation();

  const serviceId = typeof params.serviceId === 'string' ? params.serviceId : undefined;
  const paramFare = typeof params.estimatedFare === 'string' ? parseFloat(params.estimatedFare) : 0;
  const paramType = typeof params.serviceType === 'string' ? params.serviceType : '';
  const paramVehicle = typeof params.vehiclePreference === 'string' ? params.vehiclePreference : '';
  const paramPayment = typeof params.paymentMethod === 'string' ? params.paymentMethod : '';

  const [service, setService] = useState<ActiveService | null>(null);
  const [loading, setLoading] = useState(true);
  const [routeQuote, setRouteQuote] = useState<RideQuote | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState<ServiceAction | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);

  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [showImpugnModal, setShowImpugnModal] = useState(false);
  const [impugnReason, setImpugnReason] = useState('');
  const [ratingScore, setRatingScore] = useState(5);
  const [ratingComment, setRatingComment] = useState('');
  const [alreadyRated, setAlreadyRated] = useState(false);

  const loadService = useCallback(
    async ({ silent = false }: { silent?: boolean } = {}) => {
      if (!silent) setLoading(true);
      try {
        const [activeRes, historyRes] = await Promise.all([
          api.get(API_ROUTES.services.active),
          api.get(API_ROUTES.services.history),
        ]);
        const activeServices = Array.isArray(activeRes.data) ? activeRes.data : [];
        const historyServices = Array.isArray(historyRes.data) ? historyRes.data : [];
        const allServices = [...activeServices, ...historyServices];
        const nextService = serviceId
          ? allServices.find((item) => item.service_id === serviceId) ?? null
          : activeServices[0] ?? historyServices[0] ?? null;

        setService(nextService);
        setLastSyncedAt(new Date());
      } catch {
        if (!silent) {
          Alert.alert('Error', 'No se pudo cargar el servicio activo');
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [serviceId],
  );

  useEffect(() => {
    loadService();
  }, [loadService]);

  useEffect(() => {
    const interval = setInterval(() => {
      loadService({ silent: true });
    }, POLL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [loadService]);

  const routeRequestKey = useMemo(() => {
    if (!service) return null;
    return [
      service.pickup_lat,
      service.pickup_lng,
      service.dropoff_lat,
      service.dropoff_lng,
      service.pickup_place_id ?? '',
      service.dropoff_place_id ?? '',
    ].join(':');
  }, [service]);

  useEffect(() => {
    if (!service || !routeRequestKey) {
      setRouteQuote(null);
      return;
    }

    let cancelled = false;
    setRouteLoading(true);

    api.post<QuoteApiResponse>(API_ROUTES.geo.quote, {
      service_type: service.service_type || paramType || 'ride',
      origin: {
        latitude: service.pickup_lat,
        longitude: service.pickup_lng,
        place_id: service.pickup_place_id,
        address: service.pickup_address ?? formatAddress(service, 'pickup'),
      },
      destination: {
        latitude: service.dropoff_lat,
        longitude: service.dropoff_lng,
        place_id: service.dropoff_place_id,
        address: service.dropoff_address ?? formatAddress(service, 'dropoff'),
      },
    })
      .then(({ data }) => {
        if (cancelled) return;
        setRouteQuote(normalizeQuoteResponse(data));
      })
      .catch(() => {
        if (!cancelled) setRouteQuote(null);
      })
      .finally(() => {
        if (!cancelled) setRouteLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [paramType, routeRequestKey, service]);

  const normalizedStatus = useMemo(
    () => normalizeServiceStatus(service?.status || 'solicitado'),
    [service?.status],
  );

  const statusCopy = STATUS_COPY[normalizedStatus];
  const currentStep = TRACKING_STEPS.findIndex((step) => step.id === normalizedStatus);
  const amount = service?.fare ?? service?.estimated_fare ?? (paramFare > 0 ? paramFare : 0);
  const serviceLabel = (service?.service_type || paramType) === 'delivery' ? 'Delivery' : 'Viaje';
  const serviceRouteDistance = service?.route_distance_meters ?? routeQuote?.distanceMeters ?? 0;
  const serviceRouteDuration = service?.route_duration_seconds ?? routeQuote?.durationSeconds ?? 0;
  const serviceRouteProvider = service?.route_provider ?? routeQuote?.provider ?? 'backend';
  const statusTimestamp = service ? getCurrentStatusTimestamp(service, normalizedStatus) : null;

  const serviceEvents = useMemo(() => {
    if (!service) return [];
    return [
      {
        id: 'created',
        icon: 'search',
        label: 'Solicitud creada',
        timestamp: service.created_at,
      },
      service.driver_arrived_at
        ? {
            id: 'driver_arrived',
            icon: 'location',
            label: 'Conductor llegó al punto',
            timestamp: service.driver_arrived_at,
          }
        : null,
      service.passenger_boarded_at
        ? {
            id: 'boarded',
            icon: 'checkmark-done-circle',
            label: 'Abordaje confirmado',
            timestamp: service.passenger_boarded_at,
          }
        : null,
      service.driver_completed_at
        ? {
            id: 'driver_completed',
            icon: 'flag',
            label: 'Conductor marcó completado',
            timestamp: service.driver_completed_at,
          }
        : null,
      service.completed_at
        ? {
            id: 'completed',
            icon: 'checkmark-circle',
            label: 'Servicio cerrado',
            timestamp: service.completed_at,
          }
        : null,
    ].filter(Boolean) as { id: string; icon: string; label: string; timestamp: string }[];
  }, [service]);

  const primaryAction = useMemo(() => {
    if (!service) return null;
    if (normalizedStatus === 'conductor_llego') {
      return {
        id: 'confirm_arrival' as const,
        icon: 'checkmark-circle',
        label: 'Confirmar abordaje',
        description: 'Marca que ya abordaste la unidad para iniciar formalmente el viaje.',
      };
    }
    if (normalizedStatus === 'pending_release') {
      return {
        id: 'confirm_payment' as const,
        icon: 'wallet',
        label: 'Confirmar pago',
        description: 'Libera el pago retenido y cierra el servicio si el viaje terminó correctamente.',
      };
    }
    return null;
  }, [normalizedStatus, service]);

  const handleLifecycleAction = useCallback(
    async (action: ServiceAction) => {
      if (!service) return;

      const endpoint =
        action === 'confirm_arrival'
          ? API_ROUTES.services.confirmArrival(service.service_id)
          : API_ROUTES.services.confirmPayment(service.service_id);

      setActionLoading(action);
      try {
        const response = await api.post(endpoint);
        const nextService = response.data?.service as ActiveService | undefined;
        if (nextService) {
          setService((current) => ({
            ...(current ?? service),
            ...nextService,
            service_type: nextService.service_type ?? current?.service_type ?? service.service_type ?? paramType,
            payment_method: nextService.payment_method ?? current?.payment_method ?? service.payment_method ?? paramPayment,
            vehicle_preference: nextService.vehicle_preference ?? current?.vehicle_preference ?? service.vehicle_preference ?? paramVehicle,
          }));
        }
        setLastSyncedAt(new Date());
        Alert.alert(
          'Actualizado',
          action === 'confirm_arrival'
            ? 'Abordaje confirmado. El viaje quedó en curso.'
            : 'Pago confirmado. El servicio quedó cerrado.',
        );
        await loadService({ silent: true });
      } catch (error: any) {
        const detail = error?.response?.data?.detail;
        Alert.alert(
          'Error',
          typeof detail === 'string' ? detail : 'No se pudo actualizar el estado del servicio.',
        );
      } finally {
        setActionLoading(null);
      }
    },
    [loadService, paramPayment, paramType, paramVehicle, service],
  );

  useEffect(() => {
    if (!service?.service_id || !user?.user_id) return;
    getLocalRatedServiceIds(user.user_id).then((ids) => {
      if (ids.has(service.service_id)) {
        setAlreadyRated(true);
      }
    });
  }, [service?.service_id, user?.user_id]);

  const notify = (title: string, msg: string) => {
    if (Platform.OS === 'web') {
      window.alert(`${title}\n\n${msg}`);
    } else {
      Alert.alert(title, msg);
    }
  };

  const handleCancelService = useCallback(async () => {
    if (!service) return;
    setActionLoading('cancel');
    try {
      await api.post(API_ROUTES.services.cancel(service.service_id), {
        reason: cancelReason.trim() || undefined,
      });
      setShowCancelModal(false);
      setCancelReason('');
      await loadService({ silent: true });
      notify('Servicio cancelado', 'Tu solicitud fue cancelada correctamente.');
    } catch (error: unknown) {
      notify('Error', getSafeErrorMessage(error, 'No se pudo cancelar el servicio.'));
    } finally {
      setActionLoading(null);
    }
  }, [cancelReason, loadService, service]);

  const handleImpugnService = useCallback(async () => {
    if (!service) return;
    if (!impugnReason.trim()) {
      notify('Error', 'Debes indicar el motivo de la impugnación.');
      return;
    }
    setActionLoading('impugn');
    try {
      await api.post(API_ROUTES.services.impugn(service.service_id), {
        reason: impugnReason.trim(),
      });
      setShowImpugnModal(false);
      setImpugnReason('');
      await loadService({ silent: true });
      notify('Impugnación enviada', 'Un administrador revisará el caso.');
    } catch (error: unknown) {
      notify('Error', getSafeErrorMessage(error, 'No se pudo enviar la impugnación.'));
    } finally {
      setActionLoading(null);
    }
  }, [impugnReason, loadService, service]);

  const handleRateService = useCallback(async () => {
    if (!service) return;
    setActionLoading('rate');
    try {
      await api.post(API_ROUTES.services.rate(service.service_id), {
        score: ratingScore,
        comment: ratingComment.trim() || undefined,
      });
      if (user?.user_id) {
        await markLocalServiceRated(user.user_id, service.service_id);
      }
      setAlreadyRated(true);
      notify('¡Gracias!', 'Calificación registrada correctamente.');
    } catch (error: unknown) {
      notify('Error', getSafeErrorMessage(error, 'No se pudo registrar la calificación.'));
    } finally {
      setActionLoading(null);
    }
  }, [ratingComment, ratingScore, service, user?.user_id]);

  const canCancel =
    normalizedStatus === 'solicitado' ||
    normalizedStatus === 'asignado' ||
    normalizedStatus === 'conductor_llego';

  const canImpugn = normalizedStatus === 'pending_release';
  const canRate = normalizedStatus === 'finalizado' && Boolean(service?.driver_id) && !alreadyRated;

  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Cargando servicio...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!service) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.emptyContainer}>
          <Ionicons name="car-outline" size={64} color={colors.textLight} />
          <Text style={styles.emptyTitle}>No hay un viaje activo</Text>
          <Text style={styles.emptySub}>Solicita un viaje desde Inicio para ver el seguimiento aquí.</Text>
          <TouchableOpacity style={styles.primaryButton} onPress={() => router.back()}>
            <Text style={styles.primaryButtonText}>VOLVER</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerButton} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={20} color={colors.textSecondary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>SERVICIO ACTIVO</Text>
        <TouchableOpacity style={styles.headerButton} onPress={() => loadService()}>
          <Ionicons name="refresh" size={20} color={colors.primary} />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.mapCard}>
          <OmniMapView
            origin={{
              latitude: service.pickup_lat,
              longitude: service.pickup_lng,
              name: formatAddress(service, 'pickup'),
            }}
            destination={{
              latitude: service.dropoff_lat,
              longitude: service.dropoff_lng,
              name: formatAddress(service, 'dropoff'),
            }}
            routeCoordinates={routeQuote?.routeCoordinates}
            showUserLocation={Boolean(userLocation)}
            userLocation={userLocation}
            style={styles.mapView}
          />
          <View style={styles.mapStatusRow}>
            <View style={styles.liveBadge}>
              <Ionicons name="pulse" size={14} color={colors.primary} />
              <Text style={styles.liveBadgeText}>Seguimiento operativo</Text>
            </View>
            <Text style={styles.liveMetaText}>
              {lastSyncedAt ? `Actualizado ${formatDateTime(lastSyncedAt.toISOString())}` : 'Sincronizando...'}
            </Text>
          </View>
          {routeLoading ? (
            <View style={styles.mapLoadingRow}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={styles.mapLoadingText}>Calculando trazo de ruta desde el backend...</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.statusCard}>
          <View style={[styles.statusIcon, { backgroundColor: statusCopy.color + '20' }]}>
            <Ionicons name={statusCopy.icon as any} size={24} color={statusCopy.color} />
          </View>
          <View style={styles.statusContent}>
            <Text style={styles.statusTitle}>{statusCopy.title}</Text>
            <Text style={styles.statusDescription}>{statusCopy.description}</Text>
            {statusTimestamp ? (
              <Text style={styles.statusMeta}>
                Último hito: {formatDateTime(statusTimestamp)}
                {normalizedStatus === 'pending_release' && service.pending_release_since
                  ? ` • ${formatElapsed(service.pending_release_since)}`
                  : ''}
              </Text>
            ) : service.cancellation_reason ? (
              <Text style={styles.statusMeta}>Motivo: {service.cancellation_reason}</Text>
            ) : null}
          </View>
        </View>

        {normalizedStatus !== 'cancelado' ? (
          <View style={styles.stepsContainer}>
            <Text style={styles.cardTitle}>Flujo del servicio</Text>
            {TRACKING_STEPS.map((step, index) => {
              const isDone = index <= currentStep;
              return (
                <View key={step.id} style={styles.stepRow}>
                  <View style={[styles.stepDot, isDone && { backgroundColor: step.color }]}>
                    <Ionicons
                      name={step.icon as any}
                      size={14}
                      color={isDone ? '#FFFFFF' : colors.textLight}
                    />
                  </View>
                  {index < TRACKING_STEPS.length - 1 ? (
                    <View
                      style={[
                        styles.stepLine,
                        index < currentStep && { backgroundColor: step.color },
                      ]}
                    />
                  ) : null}
                  <Text style={[styles.stepLabel, isDone && styles.stepLabelActive]}>{step.label}</Text>
                </View>
              );
            })}
          </View>
        ) : null}

        <View style={styles.metricsCard}>
          <View style={styles.metricBox}>
            <Text style={styles.metricLabel}>Distancia</Text>
            <Text style={styles.metricValue}>{formatDistance(serviceRouteDistance)}</Text>
          </View>
          <View style={styles.metricBox}>
            <Text style={styles.metricLabel}>ETA de ruta</Text>
            <Text style={styles.metricValue}>{formatDuration(serviceRouteDuration)}</Text>
          </View>
          <View style={styles.metricBox}>
            <Text style={styles.metricLabel}>Monto</Text>
            <Text style={styles.metricValue}>{formatMoney(amount)}</Text>
          </View>
        </View>

        <View style={styles.routeCard}>
          <Text style={styles.cardTitle}>Ruta y referencias</Text>
          <View style={styles.routeRow}>
            <View style={[styles.routeDot, { backgroundColor: colors.primary }]} />
            <View style={styles.routeTextBlock}>
              <Text style={styles.routeLabel}>Recogida</Text>
              <Text style={styles.routeAddress}>{formatAddress(service, 'pickup')}</Text>
              {service.pickup_reference ? (
                <Text style={styles.routeReference}>Referencia: {service.pickup_reference}</Text>
              ) : null}
            </View>
          </View>
          <View style={styles.routeDivider} />
          <View style={styles.routeRow}>
            <View style={[styles.routeDot, { backgroundColor: colors.accent }]} />
            <View style={styles.routeTextBlock}>
              <Text style={styles.routeLabel}>Destino</Text>
              <Text style={styles.routeAddress}>{formatAddress(service, 'dropoff')}</Text>
              {service.dropoff_reference ? (
                <Text style={styles.routeReference}>Referencia: {service.dropoff_reference}</Text>
              ) : null}
            </View>
          </View>

          <View style={styles.tagsRow}>
            <View style={styles.tag}>
              <Ionicons
                name={service.pickup_pin_confirmed ? 'checkmark-circle' : 'alert-circle'}
                size={14}
                color={service.pickup_pin_confirmed ? colors.success : colors.warning}
              />
              <Text style={styles.tagText}>
                {service.pickup_pin_confirmed ? 'Pin origen confirmado' : 'Pin origen pendiente'}
              </Text>
            </View>
            <View style={styles.tag}>
              <Ionicons
                name={service.dropoff_pin_confirmed ? 'flag' : 'navigate-circle'}
                size={14}
                color={service.dropoff_pin_confirmed ? colors.secondary : colors.textLight}
              />
              <Text style={styles.tagText}>
                {service.dropoff_pin_confirmed ? 'Destino ajustado' : 'Destino base'}
              </Text>
            </View>
          </View>

          <View style={styles.routeMetaRow}>
            <Text style={styles.routeMetaText}>Proveedor: {serviceRouteProvider}</Text>
            {service.coverage_zone_id ? (
              <Text style={styles.routeMetaText}>Zona: {service.coverage_zone_id}</Text>
            ) : null}
          </View>
          <Text style={styles.fareLabel}>
            {serviceLabel}
            {(service.vehicle_preference || paramVehicle) ? ` • ${service.vehicle_preference || paramVehicle}` : ''}
            {(service.payment_method || paramPayment) ? ` • ${service.payment_method || paramPayment}` : ''}
          </Text>
        </View>

        {serviceEvents.length > 0 ? (
          <View style={styles.eventsCard}>
            <Text style={styles.cardTitle}>Eventos registrados</Text>
            {serviceEvents.map((event, index) => (
              <View key={event.id} style={styles.eventRow}>
                <View style={styles.eventIconWrap}>
                  <Ionicons name={event.icon as any} size={14} color={colors.primary} />
                </View>
                <View style={styles.eventContent}>
                  <Text style={styles.eventTitle}>{event.label}</Text>
                  <Text style={styles.eventTime}>{formatDateTime(event.timestamp) || 'Sin hora disponible'}</Text>
                </View>
                {index < serviceEvents.length - 1 ? <View style={styles.eventDivider} /> : null}
              </View>
            ))}
          </View>
        ) : null}

        {primaryAction ? (
          <View style={styles.actionCard}>
            <Text style={styles.cardTitle}>Acción requerida</Text>
            <Text style={styles.cardSubtitle}>{primaryAction.description}</Text>
            <TouchableOpacity
              style={[styles.primaryActionButton, actionLoading && styles.primaryActionButtonDisabled]}
              disabled={Boolean(actionLoading)}
              onPress={() => handleLifecycleAction(primaryAction.id)}
            >
              {actionLoading === primaryAction.id ? (
                <ActivityIndicator size="small" color={colors.textOnPrimary} />
              ) : (
                <>
                  <Ionicons name={primaryAction.icon as any} size={18} color={colors.textOnPrimary} />
                  <Text style={styles.primaryActionText}>{primaryAction.label}</Text>
                </>
              )}
            </TouchableOpacity>
            {canImpugn ? (
              <TouchableOpacity
                style={[styles.secondaryActionButton, { marginTop: SPACING.sm }]}
                disabled={Boolean(actionLoading)}
                onPress={() => setShowImpugnModal(true)}
              >
                <Ionicons name="warning-outline" size={18} color={colors.error} />
                <Text style={styles.secondaryActionErrorText}>Impugnar cobro / viaje</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : null}

        {canCancel ? (
          <TouchableOpacity
            style={styles.cancelServiceBtn}
            disabled={Boolean(actionLoading)}
            onPress={() => setShowCancelModal(true)}
          >
            <Ionicons name="close-circle-outline" size={18} color={colors.error} />
            <Text style={styles.cancelServiceText}>Cancelar servicio</Text>
          </TouchableOpacity>
        ) : null}

        {canRate ? (
          <View style={styles.actionCard}>
            <Text style={styles.cardTitle}>Califica tu experiencia</Text>
            <Text style={styles.cardSubtitle}>
              El viaje finalizó. Califica a tu conductor para completar el ciclo.
            </Text>
            <View style={styles.ratingRow}>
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
              style={styles.modalInput}
              placeholder="Comentario opcional..."
              placeholderTextColor={colors.textLight}
              value={ratingComment}
              onChangeText={setRatingComment}
            />
            <TouchableOpacity
              style={[styles.primaryActionButton, { marginTop: SPACING.sm }]}
              disabled={Boolean(actionLoading)}
              onPress={handleRateService}
            >
              {actionLoading === 'rate' ? (
                <ActivityIndicator size="small" color={colors.textOnPrimary} />
              ) : (
                <Text style={styles.primaryActionText}>Enviar calificación</Text>
              )}
            </TouchableOpacity>
          </View>
        ) : null}

        <View style={styles.driverCard}>
          <View style={styles.driverHeader}>
            <View style={styles.driverAvatar}>
              <Ionicons name="person" size={28} color={colors.primary} />
            </View>
            <View style={styles.driverContent}>
              <Text style={styles.driverName}>
                {service.driver_id ? 'Conductor asignado' : 'Esperando asignación'}
              </Text>
              <Text style={styles.driverMeta}>
                {service.driver_id
                  ? `ID: ${service.driver_id.slice(0, 8)}...`
                  : 'Aún no hay un conductor asociado a esta solicitud.'}
              </Text>
              <Text style={styles.driverHint}>
                {service.driver_id
                  ? normalizedStatus === 'conductor_llego'
                    ? 'Tu conductor indicó que ya está en el punto de recogida.'
                    : normalizedStatus === 'pending_release'
                      ? 'Si hubo un inconveniente, usa el chat antes de confirmar el pago.'
                      : 'Puedes usar el chat del servicio para coordinar detalles.'
                  : 'Seguimos actualizando la asignación automáticamente.'}
              </Text>
            </View>
          </View>

          <View style={styles.driverActions}>
            <TouchableOpacity
              style={[styles.actionBtn, !service.driver_id && styles.actionBtnDisabled]}
              disabled={!service.driver_id}
              onPress={() => {
                const st = encodeURIComponent(service.service_type || paramType || 'ride');
                const pid = service.driver_id
                  ? `&providerId=${encodeURIComponent(service.driver_id)}`
                  : '';
                router.push(`/chat/${service.service_id}?serviceType=${st}${pid}`);
              }}
            >
              <Ionicons
                name="chatbubble"
                size={18}
                color={service.driver_id ? colors.primary : colors.textLight}
              />
              <Text style={[styles.actionBtnText, !service.driver_id && styles.actionBtnTextDisabled]}>
                Chat
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() =>
                Alert.alert(
                  'Contacto directo',
                  'La llamada directa estará disponible cuando el conductor comparta su número.',
                )
              }
            >
              <Ionicons name="call" size={18} color={colors.secondary} />
              <Text style={[styles.actionBtnText, { color: colors.secondary }]}>Llamar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>

      {/* Cancel Modal */}
      <Modal
        visible={showCancelModal}
        animationType="fade"
        transparent
        onRequestClose={() => setShowCancelModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Cancelar servicio</Text>
            <Text style={styles.modalSubtitle}>Puedes indicar un motivo opcional:</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Ej: Cambio de planes, demora..."
              placeholderTextColor={colors.textLight}
              value={cancelReason}
              onChangeText={setCancelReason}
            />
            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                style={styles.modalBtnSecondary}
                onPress={() => setShowCancelModal(false)}
              >
                <Text style={styles.modalBtnSecondaryText}>Volver</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalBtnDanger}
                onPress={handleCancelService}
                disabled={actionLoading === 'cancel'}
              >
                <Text style={styles.modalBtnDangerText}>
                  {actionLoading === 'cancel' ? 'Cancelando...' : 'Confirmar'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Impugn Modal */}
      <Modal
        visible={showImpugnModal}
        animationType="fade"
        transparent
        onRequestClose={() => setShowImpugnModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Impugnar cobro</Text>
            <Text style={styles.modalSubtitle}>
              Si el conductor marcó el viaje finalizado sin llegar o hubo un problema, describe qué ocurrió:
            </Text>
            <TextInput
              style={[styles.modalInput, { minHeight: 80, textAlignVertical: 'top' }]}
              placeholder="Describe el motivo..."
              placeholderTextColor={colors.textLight}
              value={impugnReason}
              onChangeText={setImpugnReason}
              multiline
            />
            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                style={styles.modalBtnSecondary}
                onPress={() => setShowImpugnModal(false)}
              >
                <Text style={styles.modalBtnSecondaryText}>Cerrar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalBtnDanger}
                onPress={handleImpugnService}
                disabled={actionLoading === 'impugn'}
              >
                <Text style={styles.modalBtnDangerText}>
                  {actionLoading === 'impugn' ? 'Enviando...' : 'Impugnar'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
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
      backgroundColor: colors.background,
    },
    headerButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: colors.surface,
      justifyContent: 'center',
      alignItems: 'center',
    },
    headerTitle: {
      fontSize: FONT_SIZE.lg,
      fontWeight: 'bold',
      color: colors.text,
      letterSpacing: 2,
    },
    scrollView: { flex: 1, backgroundColor: colors.background },
    scrollContent: {
      padding: SPACING.md,
      paddingBottom: 100,
      backgroundColor: colors.background,
      gap: SPACING.md,
    },
    loadingContainer: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      gap: SPACING.sm,
      backgroundColor: colors.background,
    },
    loadingText: { fontSize: FONT_SIZE.md, color: colors.textSecondary },
    emptyContainer: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      padding: SPACING.xl,
      gap: SPACING.sm,
      backgroundColor: colors.background,
    },
    emptyTitle: { fontSize: FONT_SIZE.xl, fontWeight: '700', color: colors.text },
    emptySub: { fontSize: FONT_SIZE.sm, color: colors.textSecondary, textAlign: 'center' },
    primaryButton: {
      marginTop: SPACING.md,
      backgroundColor: colors.primary,
      paddingHorizontal: SPACING.xl,
      paddingVertical: SPACING.md,
      borderRadius: BORDER_RADIUS.xl,
    },
    primaryButtonText: {
      color: colors.textOnPrimary,
      fontWeight: '700',
      letterSpacing: 1,
    },
    mapCard: {
      backgroundColor: colors.surface,
      borderRadius: BORDER_RADIUS.xxl,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: 'hidden',
    },
    mapView: { height: 240 },
    mapStatusRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.sm,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      gap: SPACING.sm,
    },
    liveBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: SPACING.sm,
      paddingVertical: 6,
      borderRadius: BORDER_RADIUS.full,
      backgroundColor: colors.primary + '16',
    },
    liveBadgeText: { fontSize: FONT_SIZE.xs, fontWeight: '700', color: colors.primary },
    liveMetaText: { flex: 1, fontSize: FONT_SIZE.xs, color: colors.textLight, textAlign: 'right' },
    mapLoadingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      paddingHorizontal: SPACING.md,
      paddingBottom: SPACING.md,
    },
    mapLoadingText: { fontSize: FONT_SIZE.sm, color: colors.textSecondary },
    statusCard: {
      flexDirection: 'row',
      gap: SPACING.md,
      backgroundColor: colors.surface,
      borderRadius: BORDER_RADIUS.xxl,
      padding: SPACING.md,
      borderWidth: 1,
      borderColor: colors.border,
    },
    statusIcon: {
      width: 48,
      height: 48,
      borderRadius: 24,
      justifyContent: 'center',
      alignItems: 'center',
    },
    statusContent: { flex: 1 },
    statusTitle: { fontSize: FONT_SIZE.lg, fontWeight: '700', color: colors.text, marginBottom: 4 },
    statusDescription: { fontSize: FONT_SIZE.sm, color: colors.textSecondary, lineHeight: 20 },
    statusMeta: { marginTop: 6, fontSize: FONT_SIZE.xs, color: colors.textLight },
    stepsContainer: {
      backgroundColor: colors.surface,
      borderRadius: BORDER_RADIUS.xxl,
      padding: SPACING.md,
      borderWidth: 1,
      borderColor: colors.border,
    },
    cardTitle: { fontSize: FONT_SIZE.md, fontWeight: '700', color: colors.text, marginBottom: SPACING.md },
    cardSubtitle: { fontSize: FONT_SIZE.sm, color: colors.textSecondary, lineHeight: 20, marginBottom: SPACING.md },
    stepRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      marginBottom: SPACING.sm,
      position: 'relative',
    },
    stepDot: {
      width: 28,
      height: 28,
      borderRadius: 14,
      backgroundColor: colors.surfaceHighlight,
      justifyContent: 'center',
      alignItems: 'center',
    },
    stepLine: {
      position: 'absolute',
      left: 13,
      top: 28,
      width: 2,
      height: 16,
      backgroundColor: colors.border,
    },
    stepLabel: { fontSize: FONT_SIZE.sm, color: colors.textLight },
    stepLabelActive: { color: colors.text, fontWeight: '500' },
    metricsCard: {
      flexDirection: 'row',
      gap: SPACING.sm,
    },
    metricBox: {
      flex: 1,
      backgroundColor: colors.surface,
      borderRadius: BORDER_RADIUS.xl,
      padding: SPACING.md,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      gap: 4,
    },
    metricLabel: { fontSize: FONT_SIZE.xs, color: colors.textLight, textAlign: 'center' },
    metricValue: { fontSize: FONT_SIZE.lg, fontWeight: '700', color: colors.text },
    routeCard: {
      backgroundColor: colors.surface,
      borderRadius: BORDER_RADIUS.xxl,
      padding: SPACING.md,
      borderWidth: 1,
      borderColor: colors.border,
    },
    routeRow: { flexDirection: 'row', alignItems: 'flex-start', gap: SPACING.md },
    routeDot: { width: 12, height: 12, borderRadius: 6, marginTop: 4 },
    routeTextBlock: { flex: 1, gap: 2 },
    routeLabel: { fontSize: FONT_SIZE.xs, fontWeight: '700', color: colors.textLight, letterSpacing: 1 },
    routeAddress: { fontSize: FONT_SIZE.md, color: colors.text, lineHeight: 20 },
    routeReference: { fontSize: FONT_SIZE.sm, color: colors.textSecondary },
    routeDivider: { width: 2, height: 24, backgroundColor: colors.border, marginLeft: 5, marginVertical: 6 },
    tagsRow: { flexDirection: 'row', gap: SPACING.sm, flexWrap: 'wrap', marginTop: SPACING.md },
    tag: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: SPACING.sm,
      paddingVertical: 6,
      borderRadius: BORDER_RADIUS.full,
      backgroundColor: colors.surfaceHighlight,
      borderWidth: 1,
      borderColor: colors.border,
    },
    tagText: { fontSize: FONT_SIZE.xs, color: colors.textSecondary, fontWeight: '500' },
    routeMetaRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: SPACING.sm,
      marginTop: SPACING.md,
      paddingTop: SPACING.md,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    routeMetaText: { flex: 1, fontSize: FONT_SIZE.sm, color: colors.textLight },
    fareLabel: { marginTop: SPACING.sm, fontSize: FONT_SIZE.sm, color: colors.textSecondary },
    eventsCard: {
      backgroundColor: colors.surface,
      borderRadius: BORDER_RADIUS.xxl,
      padding: SPACING.md,
      borderWidth: 1,
      borderColor: colors.border,
    },
    eventRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: SPACING.xs, position: 'relative' },
    eventIconWrap: {
      width: 28,
      height: 28,
      borderRadius: 14,
      backgroundColor: colors.primary + '14',
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: SPACING.md,
    },
    eventContent: { flex: 1 },
    eventTitle: { fontSize: FONT_SIZE.sm, fontWeight: '600', color: colors.text },
    eventTime: { fontSize: FONT_SIZE.xs, color: colors.textLight, marginTop: 2 },
    eventDivider: {
      position: 'absolute',
      left: 13,
      bottom: -6,
      width: 2,
      height: 12,
      backgroundColor: colors.border,
    },
    actionCard: {
      backgroundColor: colors.surface,
      borderRadius: BORDER_RADIUS.xxl,
      padding: SPACING.md,
      borderWidth: 1,
      borderColor: colors.border,
    },
    primaryActionButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: SPACING.sm,
      backgroundColor: colors.primary,
      borderRadius: BORDER_RADIUS.xl,
      paddingVertical: SPACING.md,
    },
    primaryActionButtonDisabled: { opacity: 0.65 },
    primaryActionText: { fontSize: FONT_SIZE.sm, fontWeight: '700', color: colors.textOnPrimary },
    driverCard: {
      backgroundColor: colors.surface,
      borderRadius: BORDER_RADIUS.xxl,
      padding: SPACING.md,
      borderWidth: 1,
      borderColor: colors.border,
    },
    driverHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: SPACING.md, marginBottom: SPACING.md },
    driverAvatar: {
      width: 56,
      height: 56,
      borderRadius: 28,
      backgroundColor: colors.primary + '20',
      justifyContent: 'center',
      alignItems: 'center',
    },
    driverContent: { flex: 1 },
    driverName: { fontSize: FONT_SIZE.lg, fontWeight: '600', color: colors.text },
    driverMeta: { fontSize: FONT_SIZE.sm, color: colors.textLight, marginTop: 2 },
    driverHint: { fontSize: FONT_SIZE.sm, color: colors.textSecondary, marginTop: SPACING.sm, lineHeight: 20 },
    driverActions: { flexDirection: 'row', gap: SPACING.sm },
    actionBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: SPACING.md,
      borderRadius: BORDER_RADIUS.xl,
      backgroundColor: colors.surfaceHighlight,
      borderWidth: 1,
      borderColor: colors.border,
    },
    actionBtnDisabled: { opacity: 0.55 },
    actionBtnText: { fontSize: FONT_SIZE.sm, fontWeight: '600', color: colors.primary },
    actionBtnTextDisabled: { color: colors.textLight },
    secondaryActionButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: SPACING.xs,
      borderRadius: BORDER_RADIUS.xl,
      paddingVertical: SPACING.md,
      borderWidth: 1,
      borderColor: colors.error + '60',
      backgroundColor: colors.error + '12',
    },
    secondaryActionErrorText: { fontSize: FONT_SIZE.sm, fontWeight: '700', color: colors.error },
    cancelServiceBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: SPACING.xs,
      paddingVertical: SPACING.md,
      borderRadius: BORDER_RADIUS.xl,
      borderWidth: 1,
      borderColor: colors.error + '50',
      backgroundColor: colors.surface,
    },
    cancelServiceText: { fontSize: FONT_SIZE.sm, fontWeight: '700', color: colors.error },
    ratingRow: { flexDirection: 'row', justifyContent: 'center', gap: SPACING.sm, marginBottom: SPACING.md },
    modalOverlay: {
      flex: 1,
      backgroundColor: colors.overlay,
      justifyContent: 'center',
      alignItems: 'center',
      padding: SPACING.lg,
    },
    modalCard: {
      width: '100%',
      maxWidth: 400,
      backgroundColor: colors.surface,
      borderRadius: BORDER_RADIUS.xxl,
      padding: SPACING.lg,
      borderWidth: 1,
      borderColor: colors.border,
      gap: SPACING.sm,
    },
    modalTitle: { fontSize: FONT_SIZE.lg, fontWeight: 'bold', color: colors.text },
    modalSubtitle: { fontSize: FONT_SIZE.sm, color: colors.textSecondary, lineHeight: 19 },
    modalInput: {
      backgroundColor: colors.surfaceHighlight,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: BORDER_RADIUS.lg,
      padding: SPACING.md,
      fontSize: FONT_SIZE.sm,
      color: colors.text,
      minHeight: 46,
    },
    modalBtnRow: { flexDirection: 'row', gap: SPACING.sm, marginTop: SPACING.sm },
    modalBtnSecondary: {
      flex: 1,
      paddingVertical: SPACING.md,
      borderRadius: BORDER_RADIUS.xl,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
    },
    modalBtnSecondaryText: { fontSize: FONT_SIZE.sm, fontWeight: '600', color: colors.textSecondary },
    modalBtnDanger: {
      flex: 1,
      paddingVertical: SPACING.md,
      borderRadius: BORDER_RADIUS.xl,
      backgroundColor: colors.error,
      alignItems: 'center',
    },
    modalBtnDangerText: { fontSize: FONT_SIZE.sm, fontWeight: '700', color: '#FFFFFF' },
  });
}