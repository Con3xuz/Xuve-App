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
  Modal,
  Platform,
  TextInput,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../stores/authStore';
import { SPACING, FONT_SIZE, BORDER_RADIUS, SHADOWS, type XuveColors } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import OmniMapView from '../components/OmniMapView';
import LocationSearchInput from '../components/LocationSearchInput';
import { useCurrentLocation } from '../hooks/useCurrentLocation';
import api from '../lib/api';
import { API_ROUTES } from '../lib/api-contract';
import { getSafeErrorMessage } from '../utils/security';
import { getLocalRatedServiceIds, markLocalServiceRated } from '../utils/ratedServices';
import {
  PAYMENT_OPTIONS,
  VEHICLE_OPTIONS,
  useRequestRide,
  type CoverageInfo,
  type GeoLocation,
  type PaymentMethod,
  type RideQuote,
  type VehicleType,
} from '../features/rides';

type PinTarget = 'origin' | 'destination';

type CoverageApiResponse = {
  coverage?: {
    is_covered?: boolean;
    zone_id?: string | null;
    zone_name?: string | null;
    nearest_zone_name?: string | null;
    distance_to_nearest_zone_meters?: number | null;
  };
};

type QuoteApiResponse = {
  quote?: {
    provider?: string;
    distance_meters?: number;
    duration_seconds?: number;
    estimated_fare?: number;
    polyline?: string | null;
    route_coordinates?: { latitude: number; longitude: number }[];
  };
  coverage?: CoverageApiResponse['coverage'];
};

const SERVICE_TABS = [
  { id: 'viajes', label: 'Viajes', icon: 'car' },
  { id: 'market', label: 'Market', icon: 'storefront' },
] as const;

function normalizeCoverage(coverage?: CoverageApiResponse['coverage'] | null): CoverageInfo | null {
  if (!coverage) return null;
  return {
    isCovered: Boolean(coverage.is_covered),
    zoneId: coverage.zone_id ?? null,
    zoneName: coverage.zone_name ?? null,
    nearestZoneName: coverage.nearest_zone_name ?? null,
    distanceToNearestZoneMeters: coverage.distance_to_nearest_zone_meters ?? null,
  };
}

function normalizeQuoteResponse(data: QuoteApiResponse): RideQuote | null {
  if (!data.quote) return null;
  return {
    provider: data.quote.provider ?? 'fallback_haversine',
    distanceMeters: data.quote.distance_meters ?? 0,
    durationSeconds: data.quote.duration_seconds ?? 0,
    estimatedFare: data.quote.estimated_fare ?? 0,
    routeCoordinates: data.quote.route_coordinates ?? [],
    polyline: data.quote.polyline ?? null,
    coverage: normalizeCoverage(data.coverage) ?? { isCovered: false },
  };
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

function formatCoordinateAddress(latitude: number, longitude: number): string {
  return `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
}

function buildPinnedLocation(
  _previous: GeoLocation | null,
  coords: { latitude: number; longitude: number },
  label: string,
): GeoLocation {
  const coordinateAddress = formatCoordinateAddress(coords.latitude, coords.longitude);
  return {
    latitude: coords.latitude,
    longitude: coords.longitude,
    name: label,
    address: coordinateAddress,
    shortAddress: coordinateAddress,
    placeId: undefined,
    source: 'pin',
  };
}

const QUICK_PICKUP_REFS = [
  'En la entrada principal',
  'En la esquina',
  'Portón principal',
  'Frente al edificio',
] as const;

export default function ClienteDashboard() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user, refreshUser } = useAuthStore();
  const { requestRide, isLoading: isRequestingRide, isError, error, reset } = useRequestRide();
  const { location: gpsLocation } = useCurrentLocation();

  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<(typeof SERVICE_TABS)[number]['id']>('viajes');
  const [rideStep, setRideStep] = useState<1 | 2>(1);
  const [selectedVehicle, setSelectedVehicle] = useState<VehicleType | null>(VEHICLE_OPTIONS[0]?.id ?? null);
  const [selectedPayment, setSelectedPayment] = useState<PaymentMethod | null>(PAYMENT_OPTIONS[0]?.id ?? null);
  const [origin, setOrigin] = useState<GeoLocation | null>(null);
  const [destination, setDestination] = useState<GeoLocation | null>(null);
  const [activePinTarget, setActivePinTarget] = useState<PinTarget>('destination');
  const [pickupReference, setPickupReference] = useState('');
  const [dropoffReference, setDropoffReference] = useState('');
  const [showDropoffRef, setShowDropoffRef] = useState(false);
  const [pickupPinConfirmed, setPickupPinConfirmed] = useState(false);
  const [dropoffPinConfirmed, setDropoffPinConfirmed] = useState(false);
  const [coverageInfo, setCoverageInfo] = useState<CoverageInfo | null>(null);
  const [quote, setQuote] = useState<RideQuote | null>(null);
  const [isCoverageLoading, setIsCoverageLoading] = useState(false);
  const [isQuoteLoading, setIsQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [pendingRatingRide, setPendingRatingRide] = useState<any | null>(null);
  const [ratingModalVisible, setRatingModalVisible] = useState(false);
  const [ratingDismissedForSession, setRatingDismissedForSession] = useState(false);
  const [ratingScore, setRatingScore] = useState(5);
  const [ratingComment, setRatingComment] = useState('');
  const [submittingRating, setSubmittingRating] = useState(false);

  const walletBalance = user?.wallet_balance || 0;
  const walletHeld = user?.wallet_held || 0;
  const availableBalance = walletBalance - walletHeld;

  const checkUnratedFinalizedRide = useCallback(
    async (forceOpen = false) => {
      if (!user?.user_id) return;
      try {
        const [historyRes, localRated] = await Promise.all([
          api.get(API_ROUTES.services.history),
          getLocalRatedServiceIds(user.user_id),
        ]);
        const history = Array.isArray(historyRes.data) ? historyRes.data : [];
        const unrated = history.find(
          (item: any) =>
            item.status === 'finalizado' &&
            item.driver_id &&
            !item.rated &&
            !localRated.has(String(item.service_id))
        );
        if (unrated) {
          setPendingRatingRide(unrated);
          if (forceOpen || !ratingDismissedForSession) {
            setRatingScore(5);
            setRatingComment('');
            setRatingModalVisible(true);
          }
        }
      } catch {
        // Silent check failure
      }
    },
    [ratingDismissedForSession, user?.user_id]
  );

  useEffect(() => {
    checkUnratedFinalizedRide(false);
  }, [checkUnratedFinalizedRide]);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([refreshUser(), checkUnratedFinalizedRide(false)]);
    setRefreshing(false);
  };

  useEffect(() => {
    if (gpsLocation && !origin) {
      setOrigin({
        latitude: gpsLocation.latitude,
        longitude: gpsLocation.longitude,
        name: 'Mi ubicación actual',
        address: 'Ubicación actual',
        shortAddress: 'Ubicación actual',
        source: 'device',
      });
      setPickupPinConfirmed(true);
      setActivePinTarget('destination');
    }
  }, [gpsLocation, origin]);

  useEffect(() => {
    if (isError && error) {
      const msg = error.message || 'No se pudo solicitar el viaje';
      if (msg.toLowerCase().includes('calificar')) {
        setRatingDismissedForSession(false);
        checkUnratedFinalizedRide(true);
      } else if (Platform.OS === 'web') {
        window.alert(msg);
      } else {
        Alert.alert('Error', msg);
      }
      reset();
    }
  }, [checkUnratedFinalizedRide, isError, error, reset]);

  const handleSubmitPendingRating = async () => {
    if (!pendingRatingRide || !user?.user_id) return;
    setSubmittingRating(true);
    try {
      await api.post(API_ROUTES.services.rate(pendingRatingRide.service_id), {
        score: ratingScore,
        comment: ratingComment.trim() || undefined,
      });
      await markLocalServiceRated(user.user_id, String(pendingRatingRide.service_id));
      setRatingModalVisible(false);
      setPendingRatingRide(null);
      if (Platform.OS !== 'web') {
        Alert.alert('¡Gracias!', 'Calificación registrada. Ya puedes solicitar tu próximo viaje.');
      }
    } catch (err: unknown) {
      const msg = getSafeErrorMessage(err, 'No se pudo enviar la calificación.');
      if (Platform.OS === 'web') {
        window.alert(msg);
      } else {
        Alert.alert('Error', msg);
      }
    } finally {
      setSubmittingRating(false);
    }
  };

  useEffect(() => {
    if (!origin) {
      setCoverageInfo(null);
      return;
    }

    let cancelled = false;
    setIsCoverageLoading(true);

    api.post<CoverageApiResponse>(API_ROUTES.geo.validateCoverage, {
      latitude: origin.latitude,
      longitude: origin.longitude,
    })
      .then(({ data }) => {
        if (cancelled) return;
        setCoverageInfo(normalizeCoverage(data.coverage));
      })
      .catch(() => {
        if (cancelled) return;
        setCoverageInfo(null);
      })
      .finally(() => {
        if (!cancelled) setIsCoverageLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [origin]);

  useEffect(() => {
    if (!origin || !destination) {
      setQuote(null);
      setQuoteError(null);
      return;
    }

    let cancelled = false;
    const timeout = setTimeout(() => {
      setIsQuoteLoading(true);
      setQuoteError(null);

      api.post<QuoteApiResponse>(API_ROUTES.geo.quote, {
        service_type: 'ride',
        origin: {
          latitude: origin.latitude,
          longitude: origin.longitude,
          place_id: origin.placeId,
          address: origin.address ?? origin.name,
        },
        destination: {
          latitude: destination.latitude,
          longitude: destination.longitude,
          place_id: destination.placeId,
          address: destination.address ?? destination.name,
        },
      })
        .then(({ data }) => {
          if (cancelled) return;
          const nextQuote = normalizeQuoteResponse(data);
          setQuote(nextQuote);
          setCoverageInfo(nextQuote?.coverage ?? null);
        })
        .catch((err) => {
          if (cancelled) return;
          const detail = err?.response?.data?.detail;
          setQuote(null);
          setQuoteError(typeof detail === 'string' ? detail : 'No se pudo cotizar el viaje en este momento.');
        })
        .finally(() => {
          if (!cancelled) setIsQuoteLoading(false);
        });
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [destination, origin]);

  const applyLocationChange = useCallback((target: PinTarget, location: GeoLocation | null) => {
    if (target === 'origin') {
      setOrigin(location);
      setPickupPinConfirmed(Boolean(location));
      if (location) setActivePinTarget('destination');
    } else {
      setDestination(location);
      setDropoffPinConfirmed(Boolean(location));
    }
    setQuote(null);
    setQuoteError(null);
  }, []);

  const handleSwapLocations = useCallback(() => {
    if (!origin && !destination) return;
    const prevOrigin = origin;
    const prevDest = destination;
    setOrigin(prevDest);
    setDestination(prevOrigin);
    setPickupPinConfirmed(Boolean(prevDest));
    setDropoffPinConfirmed(Boolean(prevOrigin));
    setQuote(null);
    setQuoteError(null);
  }, [destination, origin]);

  const handleOriginSelect = useCallback((location: GeoLocation | null) => {
    applyLocationChange('origin', location);
  }, [applyLocationChange]);

  const handleDestinationSelect = useCallback((location: GeoLocation | null) => {
    applyLocationChange('destination', location);
  }, [applyLocationChange]);

  const handleConfirmPin = useCallback((target: PinTarget) => {
    if (target === 'origin') {
      if (!origin) {
        Alert.alert('Atención', 'Primero selecciona el origen.');
        return;
      }
      setPickupPinConfirmed(true);
      setActivePinTarget('destination');
      return;
    }

    if (!destination) {
      Alert.alert('Atención', 'Primero selecciona el destino.');
      return;
    }
    setDropoffPinConfirmed(true);
  }, [destination, origin]);

  const handleMapPinUpdate = useCallback((target: PinTarget, coords: { latitude: number; longitude: number }) => {
    if (target === 'origin') {
      setOrigin((current) => buildPinnedLocation(current, coords, 'Origen confirmado en mapa'));
      setPickupPinConfirmed(true);
      return;
    }

    setDestination((current) => buildPinnedLocation(current, coords, 'Destino ajustado en mapa'));
    setDropoffPinConfirmed(true);
  }, []);

  const handleMapPress = useCallback((coords: { latitude: number; longitude: number }) => {
    const target: PinTarget = activePinTarget === 'destination' || origin ? activePinTarget : 'origin';
    handleMapPinUpdate(target, coords);
  }, [activePinTarget, handleMapPinUpdate, origin]);

  const activeCoverage = quote?.coverage ?? coverageInfo;
  const isPickupCovered = activeCoverage?.isCovered ?? true;
  const canRequestRide = Boolean(
    origin
    && destination
    && selectedVehicle
    && selectedPayment
    && pickupReference.trim().length >= 4
    && pickupPinConfirmed
    && quote
    && isPickupCovered
    && !isQuoteLoading
    && !isRequestingRide
  );

  const handleRequestRide = () => {
    if (!origin) { Alert.alert('Atención', 'Selecciona el punto de origen.'); return; }
    if (!destination) { Alert.alert('Atención', 'Selecciona el destino.'); return; }
    if (!selectedVehicle) { Alert.alert('Atención', 'Selecciona un tipo de vehículo.'); return; }
    if (!selectedPayment) { Alert.alert('Atención', 'Selecciona un método de pago.'); return; }
    if (!pickupReference.trim()) {
      Alert.alert('Atención', 'Agrega un punto de referencia para el origen.');
      return;
    }
    if (!pickupPinConfirmed) {
      Alert.alert('Atención', 'Confirma el pin del origen en el mapa antes de solicitar.');
      return;
    }
    if (!quote) {
      Alert.alert('Atención', 'Espera la cotización antes de solicitar el viaje.');
      return;
    }
    if (!quote.coverage.isCovered) {
      Alert.alert('Zona sin cobertura', 'El punto de recogida está fuera de la zona de cobertura.');
      return;
    }

    requestRide({
      origin,
      destination,
      vehicleType: selectedVehicle,
      paymentMethod: selectedPayment,
      pickupReference: pickupReference.trim(),
      dropoffReference: dropoffReference.trim() || undefined,
      pickupPinConfirmed,
      dropoffPinConfirmed,
      quote,
    });
  };

  const renderCoverageCard = () => {
    if (!origin) return null;
    if (isCoverageLoading) {
      return (
        <View style={styles.infoCard}>
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={styles.infoCardText}>Validando cobertura del origen...</Text>
        </View>
      );
    }
    if (!activeCoverage) return null;

    const isCovered = activeCoverage.isCovered;
    return (
      <View style={[styles.coverageCard, !isCovered && styles.coverageCardError]}>
        <View style={styles.coverageHeader}>
          <Ionicons
            name={isCovered ? 'shield-checkmark' : 'alert-circle'}
            size={18}
            color={isCovered ? colors.success : colors.error}
          />
          <Text style={[styles.coverageTitle, !isCovered && { color: colors.error }]}>
            {isCovered ? 'Origen dentro de cobertura' : 'Origen fuera de cobertura'}
          </Text>
        </View>
        {isCovered ? (
          <Text style={styles.coverageText}>
            Zona activa: {activeCoverage.zoneName || activeCoverage.zoneId || 'Cobertura disponible'}.
          </Text>
        ) : (
          <Text style={styles.coverageText}>
            {activeCoverage.nearestZoneName
              ? `Zona más cercana: ${activeCoverage.nearestZoneName}`
              : 'No hay una zona cercana configurada.'}
            {typeof activeCoverage.distanceToNearestZoneMeters === 'number'
              ? ` (${activeCoverage.distanceToNearestZoneMeters} m)`
              : ''}
          </Text>
        )}
      </View>
    );
  };

  const renderQuoteCard = () => {
    if (!origin || !destination) {
      return (
        <View style={styles.infoCard}>
          <Ionicons name="map-outline" size={18} color={colors.textLight} />
          <Text style={styles.infoCardText}>Selecciona origen y destino para calcular la ruta y la tarifa.</Text>
        </View>
      );
    }

    if (isQuoteLoading) {
      return (
        <View style={styles.infoCard}>
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={styles.infoCardText}>Calculando ruta, ETA y tarifa desde el backend...</Text>
        </View>
      );
    }

    if (quoteError) {
      return (
        <View style={[styles.infoCard, styles.infoCardError]}>
          <Ionicons name="warning" size={18} color={colors.error} />
          <Text style={[styles.infoCardText, { color: colors.error }]}>{quoteError}</Text>
        </View>
      );
    }

    if (!quote) return null;

    return (
      <View style={styles.quoteCard}>
        <View style={styles.quoteRow}>
          <View style={styles.quoteMetric}>
            <Text style={styles.quoteMetricLabel}>Tarifa estimada</Text>
            <Text style={styles.quoteMetricValue}>{formatMoney(quote.estimatedFare)}</Text>
          </View>
          <View style={styles.quoteMetric}>
            <Text style={styles.quoteMetricLabel}>ETA</Text>
            <Text style={styles.quoteMetricValue}>{formatDuration(quote.durationSeconds)}</Text>
          </View>
          <View style={styles.quoteMetric}>
            <Text style={styles.quoteMetricLabel}>Distancia</Text>
            <Text style={styles.quoteMetricValue}>{formatDistance(quote.distanceMeters)}</Text>
          </View>
        </View>
        <View style={styles.quoteMetaRow}>
          <Text style={styles.quoteMetaText}>Proveedor de ruta: {quote.provider}</Text>
          {quote.coverage.zoneName ? (
            <Text style={styles.quoteMetaText}>Zona: {quote.coverage.zoneName}</Text>
          ) : null}
        </View>
      </View>
    );
  };

  const canAdvanceToStep2 = Boolean(origin && destination && isPickupCovered);

  const missingRideReason = !origin
    ? 'Selecciona tu punto de origen'
    : !destination
      ? 'Selecciona tu destino'
      : !isPickupCovered
        ? 'Tu punto de recogida está fuera de cobertura'
        : isQuoteLoading
          ? 'Calculando tarifa...'
          : !quote
            ? 'Esperando cotización de ruta'
            : pickupReference.trim().length < 4
              ? 'Elige o escribe una referencia de recogida'
              : !selectedVehicle
                ? 'Selecciona un vehículo'
                : !selectedPayment
                  ? 'Selecciona un método de pago'
                  : null;

  const renderViajesTab = () => (
    <View style={styles.tabContent}>
      {/* Stepper indicator */}
      <View style={styles.rideStepperRow}>
        <TouchableOpacity
          style={[styles.rideStepPill, rideStep === 1 && styles.rideStepPillActive]}
          onPress={() => setRideStep(1)}
        >
          <Text style={[styles.rideStepPillText, rideStep === 1 && styles.rideStepPillTextActive]}>
            1. Ruta
          </Text>
        </TouchableOpacity>
        <Ionicons name="chevron-forward" size={14} color={colors.textLight} />
        <TouchableOpacity
          style={[
            styles.rideStepPill,
            rideStep === 2 && styles.rideStepPillActive,
            !canAdvanceToStep2 && { opacity: 0.5 },
          ]}
          disabled={!canAdvanceToStep2}
          onPress={() => setRideStep(2)}
        >
          <Text style={[styles.rideStepPillText, rideStep === 2 && styles.rideStepPillTextActive]}>
            2. Confirmar y pedir
          </Text>
        </TouchableOpacity>
      </View>

      {rideStep === 1 ? (
        <>
          {/* Route inputs with swap button */}
          <View style={styles.locationContainer}>
            <View style={styles.locationInputsRow}>
              <View style={{ flex: 1 }}>
                <View style={{ zIndex: 200 }}>
                  <LocationSearchInput
                    placeholder="¿Dónde te recogemos?"
                    value={origin}
                    onLocationSelect={handleOriginSelect}
                    dotColor={colors.primary}
                    iconColor={colors.primary}
                    userLocation={gpsLocation}
                  />
                </View>
                <View style={styles.locationDivider} />
                <View style={{ zIndex: 100 }}>
                  <LocationSearchInput
                    placeholder="¿A dónde vas?"
                    value={destination}
                    onLocationSelect={handleDestinationSelect}
                    dotColor={colors.accent}
                    iconColor={colors.accent}
                    userLocation={gpsLocation}
                  />
                </View>
              </View>
              <TouchableOpacity
                style={styles.swapBtn}
                onPress={handleSwapLocations}
                accessibilityLabel="Intercambiar origen y destino"
              >
                <Ionicons name="swap-vertical" size={20} color={colors.primary} />
              </TouchableOpacity>
            </View>
          </View>

          {renderCoverageCard()}

          {/* Interactive Map Card */}
          <View style={styles.pinCard}>
            <View style={styles.pinToggleRow}>
              <TouchableOpacity
                style={[styles.pinToggle, activePinTarget === 'origin' && styles.pinToggleActive]}
                onPress={() => setActivePinTarget('origin')}
              >
                <Ionicons
                  name="radio-button-on"
                  size={14}
                  color={activePinTarget === 'origin' ? colors.primary : colors.textLight}
                />
                <Text
                  style={[
                    styles.pinToggleText,
                    activePinTarget === 'origin' && styles.pinToggleTextActive,
                  ]}
                >
                  Ajustar origen
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.pinToggle, activePinTarget === 'destination' && styles.pinToggleActive]}
                onPress={() => setActivePinTarget('destination')}
              >
                <Ionicons
                  name="flag"
                  size={14}
                  color={activePinTarget === 'destination' ? colors.primary : colors.textLight}
                />
                <Text
                  style={[
                    styles.pinToggleText,
                    activePinTarget === 'destination' && styles.pinToggleTextActive,
                  ]}
                >
                  Ajustar destino
                </Text>
              </TouchableOpacity>
            </View>

            <OmniMapView
              origin={origin}
              destination={destination}
              activePinTarget={activePinTarget}
              showUserLocation
              userLocation={gpsLocation}
              onMapPress={handleMapPress}
              onOriginDragEnd={(coords) => {
                setActivePinTarget('origin');
                handleMapPinUpdate('origin', coords);
              }}
              onDestinationDragEnd={(coords) => {
                setActivePinTarget('destination');
                handleMapPinUpdate('destination', coords);
              }}
              routeCoordinates={quote?.routeCoordinates}
              style={styles.mapView}
            />
            <Text style={styles.mapHintText}>
              Toca o arrastra en el mapa para ajustar el {activePinTarget === 'origin' ? 'origen' : 'destino'}.
            </Text>
          </View>

          {origin && destination ? renderQuoteCard() : null}

          <TouchableOpacity
            style={[styles.requestButton, !canAdvanceToStep2 && styles.requestButtonDisabled]}
            disabled={!canAdvanceToStep2}
            onPress={() => {
              if (!pickupPinConfirmed && origin) setPickupPinConfirmed(true);
              setRideStep(2);
            }}
          >
            <Text style={styles.requestButtonText}>
              {quote
                ? `CONTINUAR • ${formatMoney(quote.estimatedFare)}`
                : !destination
                  ? 'SELECCIONA TU DESTINO'
                  : !isPickupCovered
                    ? 'ZONA SIN COBERTURA'
                    : 'CONTINUAR'}
            </Text>
            <Ionicons name="arrow-forward" size={18} color={colors.textOnPrimary} />
          </TouchableOpacity>
        </>
      ) : (
        <>
          {/* Compact Route Summary with Edit */}
          <View style={styles.routeSummaryCard}>
            <View style={{ flex: 1, gap: 6 }}>
              <View style={styles.routeSummaryLine}>
                <View style={[styles.routeDot, { backgroundColor: colors.primary }]} />
                <Text style={styles.routeSummaryText} numberOfLines={1}>
                  {origin?.shortAddress || origin?.address || origin?.name || 'Origen'}
                </Text>
              </View>
              <View style={styles.routeSummaryLine}>
                <View style={[styles.routeDot, { backgroundColor: colors.accent }]} />
                <Text style={styles.routeSummaryText} numberOfLines={1}>
                  {destination?.shortAddress || destination?.address || destination?.name || 'Destino'}
                </Text>
              </View>
            </View>
            <TouchableOpacity style={styles.editRouteBtn} onPress={() => setRideStep(1)}>
              <Ionicons name="pencil" size={14} color={colors.primary} />
              <Text style={styles.editRouteBtnText}>Editar</Text>
            </TouchableOpacity>
          </View>

          {renderQuoteCard()}

          {/* Vehicle Selection */}
          <Text style={styles.sectionLabel}>VEHÍCULO</Text>
          <View style={styles.optionsRow}>
            {VEHICLE_OPTIONS.map((vehicle) => (
              <TouchableOpacity
                key={vehicle.id}
                style={[styles.optionCard, selectedVehicle === vehicle.id && styles.optionCardActive]}
                onPress={() => setSelectedVehicle(vehicle.id)}
              >
                <Ionicons
                  name={vehicle.icon as any}
                  size={24}
                  color={selectedVehicle === vehicle.id ? colors.primary : colors.textSecondary}
                />
                <Text style={[styles.optionLabel, selectedVehicle === vehicle.id && styles.optionLabelActive]}>
                  {vehicle.label}
                </Text>
                <Text style={styles.optionTime}>{vehicle.estimatedTime}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Payment Selection */}
          <Text style={styles.sectionLabel}>MÉTODO DE PAGO</Text>
          <View style={styles.optionsRow}>
            {PAYMENT_OPTIONS.map((payment) => (
              <TouchableOpacity
                key={payment.id}
                style={[styles.optionCard, selectedPayment === payment.id && styles.optionCardCyan]}
                onPress={() => setSelectedPayment(payment.id)}
              >
                <Ionicons
                  name={payment.icon as any}
                  size={24}
                  color={selectedPayment === payment.id ? colors.secondary : colors.textSecondary}
                />
                <Text style={[styles.optionLabel, selectedPayment === payment.id && { color: colors.secondary }]}>
                  {payment.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Reference with Quick Chips */}
          <View style={styles.referenceCard}>
            <Text style={styles.cardTitle}>Punto de referencia (obligatorio)</Text>
            <View style={styles.quickChipsWrap}>
              {QUICK_PICKUP_REFS.map((chip) => {
                const active = pickupReference.trim().toLowerCase() === chip.toLowerCase();
                return (
                  <TouchableOpacity
                    key={chip}
                    style={[styles.quickChip, active && styles.quickChipActive]}
                    onPress={() => setPickupReference(chip)}
                  >
                    <Text style={[styles.quickChipText, active && styles.quickChipTextActive]}>
                      {chip}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <TextInput
              style={styles.referenceInput}
              value={pickupReference}
              onChangeText={setPickupReference}
              placeholder="Ej: Torre A, frente a la panadería, portón gris"
              placeholderTextColor={colors.textLight}
            />
            <TouchableOpacity
              style={styles.toggleOptionalRefBtn}
              onPress={() => setShowDropoffRef((v) => !v)}
            >
              <Ionicons
                name={showDropoffRef ? 'remove-circle-outline' : 'add-circle-outline'}
                size={15}
                color={colors.secondary}
              />
              <Text style={styles.toggleOptionalRefText}>
                {showDropoffRef ? 'Ocultar referencia de destino' : 'Agregar referencia de destino (opcional)'}
              </Text>
            </TouchableOpacity>
            {showDropoffRef && (
              <TextInput
                style={[styles.referenceInput, styles.referenceInputSecondary]}
                value={dropoffReference}
                onChangeText={setDropoffReference}
                placeholder="Referencia del destino (opcional)"
                placeholderTextColor={colors.textLight}
              />
            )}
          </View>

          {missingRideReason && !isRequestingRide ? (
            <View style={styles.missingHintRow}>
              <Ionicons name="information-circle-outline" size={16} color={colors.primary} />
              <Text style={styles.missingHintText}>{missingRideReason}</Text>
            </View>
          ) : null}

          <TouchableOpacity
            style={[styles.requestButton, !canRequestRide && styles.requestButtonDisabled]}
            onPress={handleRequestRide}
            disabled={!canRequestRide}
          >
            {isRequestingRide ? (
              <ActivityIndicator size="small" color={colors.textOnPrimary} />
            ) : (
              <Ionicons name="navigate" size={20} color={colors.textOnPrimary} />
            )}
            <Text style={styles.requestButtonText}>
              {isRequestingRide
                ? 'BUSCANDO CONDUCTOR...'
                : quote
                  ? `PEDIR VIAJE • ${formatMoney(quote.estimatedFare)}`
                  : 'PEDIR VIAJE'}
            </Text>
          </TouchableOpacity>
        </>
      )}

      <View style={styles.quickActionsRow}>
        <TouchableOpacity style={styles.quickActionLink} onPress={() => router.push('/(main)/service-history')}>
          <Ionicons name="time" size={18} color={colors.secondary} />
          <Text style={styles.quickActionText}>Historial</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.quickActionLink} onPress={() => router.push('/(main)/chat')}>
          <Ionicons name="chatbubbles" size={18} color={colors.primary} />
          <Text style={styles.quickActionText}>Chat</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderMarketTab = () => (
    <View style={styles.tabContent}>
      <Text style={styles.tabTitle}>Xuve Market</Text>
      <Text style={styles.tabSubtitle}>Compra en comercios locales con delivery</Text>
      <TouchableOpacity style={styles.serviceLink} onPress={() => router.push('/(main)/market')}>
        <View style={[styles.serviceLinkIcon, { backgroundColor: colors.primary + '30' }]}>
          <Ionicons name="storefront" size={24} color={colors.primary} />
        </View>
        <View style={styles.serviceLinkContent}>
          <Text style={styles.serviceLinkTitle}>Explorar Tiendas</Text>
          <Text style={styles.serviceLinkDesc}>Restaurantes, farmacias, minimarkets</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.textLight} />
      </TouchableOpacity>
      <TouchableOpacity style={styles.serviceLink} onPress={() => router.push('/(main)/cart')}>
        <View style={[styles.serviceLinkIcon, { backgroundColor: colors.secondary + '30' }]}>
          <Ionicons name="bag-handle" size={24} color={colors.secondary} />
        </View>
        <View style={styles.serviceLinkContent}>
          <Text style={styles.serviceLinkTitle}>Mi Carrito</Text>
          <Text style={styles.serviceLinkDesc}>Ver productos agregados</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.textLight} />
      </TouchableOpacity>
      <TouchableOpacity style={styles.serviceLink} onPress={() => router.push('/(main)/orders')}>
        <View style={[styles.serviceLinkIcon, { backgroundColor: colors.roleCommerce + '25' }]}>
          <Ionicons name="receipt" size={24} color={colors.roleCommerce} />
        </View>
        <View style={styles.serviceLinkContent}>
          <Text style={styles.serviceLinkTitle}>Mis Pedidos</Text>
          <Text style={styles.serviceLinkDesc}>Seguimiento, Pago Móvil y calificación</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.textLight} />
      </TouchableOpacity>
    </View>
  );

  const renderTabContent = () => {
    switch (activeTab) {
      case 'market':
        return renderMarketTab();
      case 'viajes':
      default:
        return renderViajesTab();
    }
  };

  return (
    <>
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <View>
            <Text style={styles.welcomeLabel}>BIENVENIDO</Text>
            <Text style={styles.userName}>{user?.name?.split(' ')[0] || 'Usuario'}</Text>
          </View>
          <View style={styles.headerActions}>
            <TouchableOpacity style={styles.walletBadge} onPress={() => router.push('/(main)/wallet')}>
              <Ionicons name="wallet" size={14} color={colors.primary} />
              <Text style={styles.walletBadgeText}>{formatMoney(availableBalance)}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.iconButton} onPress={() => router.push('/(main)/profile')}>
              <Ionicons name="menu" size={20} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.tabsScrollView}
          contentContainerStyle={styles.tabsContainer}
        >
          {SERVICE_TABS.map((tab) => (
            <TouchableOpacity
              key={tab.id}
              style={[styles.tabButton, activeTab === tab.id && styles.tabButtonActive]}
              onPress={() => setActiveTab(tab.id)}
            >
              <Ionicons name={tab.icon as any} size={16} color={activeTab === tab.id ? colors.textOnPrimary : colors.textSecondary} />
              <Text style={[styles.tabButtonText, activeTab === tab.id && styles.tabButtonTextActive]}>{tab.label}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
        showsVerticalScrollIndicator={false}
      >
        {renderTabContent()}
      </ScrollView>

      <TouchableOpacity style={styles.sosButton} onPress={() => Alert.alert('SOS', 'Alerta SOS enviada')}>
        <Ionicons name="warning" size={20} color="#fff" />
      </TouchableOpacity>

      {/* Pending Rating Modal */}
      <Modal
        visible={ratingModalVisible && Boolean(pendingRatingRide)}
        animationType="fade"
        transparent
        onRequestClose={() => {
          setRatingDismissedForSession(true);
          setRatingModalVisible(false);
        }}
      >
        <View style={styles.ratingOverlay}>
          <View style={styles.ratingCard}>
            <View style={styles.ratingHeader}>
              <Ionicons name="star" size={28} color={colors.primary} />
              <Text style={styles.ratingTitle}>Califica tu último viaje</Text>
              <Text style={styles.ratingSubtitle}>
                Para seguir solicitando viajes, cuéntanos cómo te fue con tu conductor.
              </Text>
            </View>

            {pendingRatingRide && (
              <View style={styles.ratingRouteBox}>
                <Text style={styles.ratingRouteText} numberOfLines={1}>
                  Origen: {pendingRatingRide.pickup_address || 'Recogida'}
                </Text>
                <Text style={styles.ratingRouteText} numberOfLines={1}>
                  Destino: {pendingRatingRide.dropoff_address || 'Destino'}
                </Text>
              </View>
            )}

            <View style={styles.ratingStarsRow}>
              {[1, 2, 3, 4, 5].map((star) => (
                <TouchableOpacity key={star} onPress={() => setRatingScore(star)}>
                  <Ionicons
                    name={star <= ratingScore ? 'star' : 'star-outline'}
                    size={34}
                    color={colors.primary}
                  />
                </TouchableOpacity>
              ))}
            </View>

            <TextInput
              style={styles.ratingCommentInput}
              placeholder="Comentario opcional..."
              placeholderTextColor={colors.textLight}
              value={ratingComment}
              onChangeText={setRatingComment}
              multiline
            />

            <View style={styles.ratingActions}>
              <TouchableOpacity
                style={styles.ratingLaterBtn}
                onPress={() => {
                  setRatingDismissedForSession(true);
                  setRatingModalVisible(false);
                }}
              >
                <Text style={styles.ratingLaterText}>Más tarde</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.ratingSubmitBtn, submittingRating && { opacity: 0.6 }]}
                onPress={handleSubmitPendingRating}
                disabled={submittingRating}
              >
                <Text style={styles.ratingSubmitText}>
                  {submittingRating ? 'Enviando...' : 'Calificar'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

function makeStyles(colors: XuveColors) {
  return StyleSheet.create({
    header: {
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      paddingHorizontal: SPACING.md,
      paddingTop: SPACING.sm,
      paddingBottom: SPACING.sm,
    },
    headerTop: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: SPACING.sm,
    },
    welcomeLabel: {
      fontSize: FONT_SIZE.xs,
      color: colors.primaryDim,
      fontWeight: '700',
      letterSpacing: 2,
    },
    userName: {
      fontSize: FONT_SIZE.xl,
      fontWeight: 'bold',
      color: colors.text,
    },
    headerActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
    },
    walletBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: SPACING.sm + 2,
      paddingVertical: SPACING.xs + 2,
      borderRadius: BORDER_RADIUS.full,
      backgroundColor: colors.primary + '18',
      borderWidth: 1,
      borderColor: colors.primary + '40',
    },
    walletBadgeText: {
      fontSize: FONT_SIZE.sm,
      fontWeight: '700',
      color: colors.primaryDim,
    },
    iconButton: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: colors.surfaceHighlight,
      borderWidth: 1,
      borderColor: colors.border,
      justifyContent: 'center',
      alignItems: 'center',
    },
    tabsScrollView: { flexGrow: 0 },
    tabsContainer: {
      gap: SPACING.xs,
      paddingVertical: SPACING.xs,
    },
    tabButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.sm,
      borderRadius: BORDER_RADIUS.lg,
      backgroundColor: colors.surfaceHighlight,
      borderWidth: 1,
      borderColor: colors.border,
    },
    tabButtonActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    tabButtonText: {
      fontSize: FONT_SIZE.sm,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    tabButtonTextActive: {
      color: colors.textOnPrimary,
    },
    scrollView: {
      flex: 1,
      backgroundColor: colors.background,
    },
    scrollContent: {
      paddingBottom: SPACING.xxl,
      backgroundColor: colors.background,
    },
    tabContent: {
      padding: SPACING.md,
      backgroundColor: colors.background,
      gap: SPACING.md,
    },
    tabTitle: {
      fontSize: FONT_SIZE.xl,
      fontWeight: 'bold',
      color: colors.text,
      marginBottom: SPACING.xs,
    },
    tabSubtitle: {
      fontSize: FONT_SIZE.md,
      color: colors.textSecondary,
      marginBottom: SPACING.lg,
    },
    locationContainer: {
      backgroundColor: colors.surface,
      borderRadius: BORDER_RADIUS.xl,
      padding: SPACING.md,
      borderWidth: 1,
      borderColor: colors.border,
      zIndex: 200,
    },
    locationDivider: {
      height: 1,
      backgroundColor: colors.border,
      marginLeft: 28,
      marginVertical: SPACING.xs,
    },
    coverageCard: {
      backgroundColor: colors.surface,
      borderRadius: BORDER_RADIUS.xl,
      borderWidth: 1,
      borderColor: colors.success + '40',
      padding: SPACING.md,
      gap: SPACING.xs,
    },
    coverageCardError: {
      borderColor: colors.error + '50',
      backgroundColor: colors.error + '10',
    },
    coverageHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.xs,
    },
    coverageTitle: {
      fontSize: FONT_SIZE.md,
      fontWeight: '700',
      color: colors.success,
    },
    coverageText: {
      fontSize: FONT_SIZE.sm,
      color: colors.textSecondary,
      lineHeight: 18,
    },
    pinCard: {
      backgroundColor: colors.surface,
      borderRadius: BORDER_RADIUS.xl,
      borderWidth: 1,
      borderColor: colors.border,
      padding: SPACING.md,
      gap: SPACING.md,
    },
    cardHeaderRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
    },
    cardTitle: {
      fontSize: FONT_SIZE.lg,
      fontWeight: '700',
      color: colors.text,
    },
    cardSubtitle: {
      marginTop: 4,
      fontSize: FONT_SIZE.sm,
      color: colors.textSecondary,
      lineHeight: 18,
    },
    pinToggleRow: {
      flexDirection: 'row',
      gap: SPACING.sm,
    },
    pinToggle: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: SPACING.sm,
      borderRadius: BORDER_RADIUS.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceHighlight,
    },
    pinToggleActive: {
      borderColor: colors.primary,
      backgroundColor: colors.primary + '12',
    },
    pinToggleText: {
      fontSize: FONT_SIZE.sm,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    pinToggleTextActive: {
      color: colors.primary,
    },
    pinStatusRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: SPACING.sm,
    },
    statusBadge: {
      paddingHorizontal: SPACING.sm + 2,
      paddingVertical: 6,
      borderRadius: BORDER_RADIUS.full,
    },
    statusBadgeSuccess: {
      backgroundColor: colors.success + '18',
    },
    statusBadgeWarning: {
      backgroundColor: colors.warning + '18',
    },
    statusBadgeInfo: {
      backgroundColor: colors.secondary + '18',
    },
    statusBadgeNeutral: {
      backgroundColor: colors.surfaceHighlight,
    },
    statusBadgeText: {
      fontSize: FONT_SIZE.xs,
      fontWeight: '700',
    },
    statusBadgeTextSuccess: {
      color: colors.success,
    },
    statusBadgeTextWarning: {
      color: colors.warning,
    },
    statusBadgeTextInfo: {
      color: colors.secondary,
    },
    statusBadgeTextNeutral: {
      color: colors.textSecondary,
    },
    mapView: {
      height: 240,
      borderRadius: BORDER_RADIUS.xl,
    },
    pinActionsRow: {
      flexDirection: 'row',
      gap: SPACING.sm,
    },
    secondaryButton: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: SPACING.sm + 2,
      borderRadius: BORDER_RADIUS.lg,
      backgroundColor: colors.surfaceHighlight,
      borderWidth: 1,
      borderColor: colors.border,
    },
    secondaryButtonDisabled: {
      opacity: 0.45,
    },
    secondaryButtonText: {
      fontSize: FONT_SIZE.sm,
      fontWeight: '700',
      color: colors.text,
    },
    referenceCard: {
      backgroundColor: colors.surface,
      borderRadius: BORDER_RADIUS.xl,
      borderWidth: 1,
      borderColor: colors.border,
      padding: SPACING.md,
    },
    referenceInput: {
      minHeight: 72,
      borderRadius: BORDER_RADIUS.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceHighlight,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.sm,
      marginTop: SPACING.md,
      color: colors.text,
      textAlignVertical: 'top',
      fontSize: FONT_SIZE.md,
    },
    referenceInputSecondary: {
      minHeight: 58,
    },
    infoCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      backgroundColor: colors.surface,
      borderRadius: BORDER_RADIUS.xl,
      padding: SPACING.md,
      borderWidth: 1,
      borderColor: colors.border,
    },
    infoCardError: {
      borderColor: colors.error + '40',
      backgroundColor: colors.error + '10',
    },
    infoCardText: {
      flex: 1,
      fontSize: FONT_SIZE.sm,
      color: colors.textSecondary,
      lineHeight: 18,
    },
    quoteCard: {
      backgroundColor: colors.surface,
      borderRadius: BORDER_RADIUS.xl,
      borderWidth: 1,
      borderColor: colors.border,
      padding: SPACING.md,
      gap: SPACING.md,
    },
    quoteRow: {
      flexDirection: 'row',
      gap: SPACING.sm,
    },
    quoteMetric: {
      flex: 1,
      borderRadius: BORDER_RADIUS.lg,
      backgroundColor: colors.surfaceHighlight,
      paddingVertical: SPACING.md,
      paddingHorizontal: SPACING.sm,
      alignItems: 'center',
      gap: 4,
    },
    quoteMetricLabel: {
      fontSize: FONT_SIZE.xs,
      fontWeight: '700',
      color: colors.textLight,
      letterSpacing: 0.5,
      textTransform: 'uppercase',
    },
    quoteMetricValue: {
      fontSize: FONT_SIZE.lg,
      fontWeight: '700',
      color: colors.text,
    },
    quoteMetaRow: {
      gap: 4,
    },
    quoteMetaText: {
      fontSize: FONT_SIZE.sm,
      color: colors.textSecondary,
    },
    sectionLabel: {
      fontSize: FONT_SIZE.xs,
      fontWeight: '700',
      color: colors.textLight,
      letterSpacing: 1,
    },
    optionsRow: {
      flexDirection: 'row',
      gap: SPACING.sm,
    },
    optionCard: {
      flex: 1,
      alignItems: 'center',
      paddingVertical: SPACING.md,
      paddingHorizontal: SPACING.sm,
      borderRadius: BORDER_RADIUS.xl,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      gap: SPACING.xs,
    },
    optionCardActive: {
      backgroundColor: colors.primary + '18',
      borderWidth: 2,
      borderColor: colors.primary,
    },
    optionCardCyan: {
      backgroundColor: colors.secondary + '18',
      borderWidth: 2,
      borderColor: colors.secondary,
    },
    optionLabel: {
      fontSize: FONT_SIZE.sm,
      fontWeight: '600',
      color: colors.text,
      textAlign: 'center',
    },
    optionLabelActive: {
      color: colors.primary,
    },
    optionTime: {
      fontSize: FONT_SIZE.xs,
      color: colors.textLight,
    },
    requestButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: SPACING.sm,
      backgroundColor: colors.primary,
      paddingVertical: SPACING.md + 2,
      borderRadius: BORDER_RADIUS.xl,
      ...SHADOWS.amber,
    },
    requestButtonDisabled: {
      opacity: 0.45,
    },
    requestButtonText: {
      fontSize: FONT_SIZE.lg,
      fontWeight: '700',
      color: colors.textOnPrimary,
      letterSpacing: 0.5,
    },
    serviceLink: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: SPACING.md,
      borderRadius: BORDER_RADIUS.xl,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: SPACING.sm,
      gap: SPACING.md,
    },
    serviceLinkIcon: {
      width: 48,
      height: 48,
      borderRadius: 24,
      justifyContent: 'center',
      alignItems: 'center',
    },
    serviceLinkContent: {
      flex: 1,
    },
    serviceLinkTitle: {
      fontSize: FONT_SIZE.lg,
      fontWeight: '600',
      color: colors.text,
    },
    serviceLinkDesc: {
      fontSize: FONT_SIZE.sm,
      color: colors.textSecondary,
      marginTop: 2,
    },
    sosButton: {
      position: 'absolute',
      bottom: 100,
      right: SPACING.md,
      width: 54,
      height: 54,
      borderRadius: 27,
      backgroundColor: '#E02020',
      justifyContent: 'center',
      alignItems: 'center',
      elevation: 10,
      shadowColor: '#E02020',
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.5,
      shadowRadius: 8,
    },
    quickActionsRow: {
      flexDirection: 'row',
      gap: SPACING.sm,
      marginTop: SPACING.xs,
    },
    quickActionLink: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: SPACING.md,
      borderRadius: BORDER_RADIUS.xl,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    quickActionText: {
      fontSize: FONT_SIZE.sm,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    ratingOverlay: {
      flex: 1,
      backgroundColor: colors.overlay,
      justifyContent: 'center',
      alignItems: 'center',
      padding: SPACING.lg,
    },
    ratingCard: {
      width: '100%',
      maxWidth: 400,
      backgroundColor: colors.surface,
      borderRadius: BORDER_RADIUS.xxl,
      padding: SPACING.lg,
      borderWidth: 1,
      borderColor: colors.border,
      gap: SPACING.md,
    },
    ratingHeader: { alignItems: 'center', gap: SPACING.xs },
    ratingTitle: { fontSize: FONT_SIZE.xl, fontWeight: 'bold', color: colors.text, textAlign: 'center' },
    ratingSubtitle: { fontSize: FONT_SIZE.sm, color: colors.textSecondary, textAlign: 'center', lineHeight: 19 },
    ratingRouteBox: {
      backgroundColor: colors.surfaceHighlight,
      borderRadius: BORDER_RADIUS.lg,
      padding: SPACING.sm + 2,
      gap: 4,
    },
    ratingRouteText: { fontSize: FONT_SIZE.xs, color: colors.textSecondary },
    ratingStarsRow: { flexDirection: 'row', justifyContent: 'center', gap: SPACING.sm },
    ratingCommentInput: {
      minHeight: 68,
      borderRadius: BORDER_RADIUS.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceHighlight,
      padding: SPACING.sm + 2,
      color: colors.text,
      fontSize: FONT_SIZE.sm,
      textAlignVertical: 'top',
    },
    ratingActions: { flexDirection: 'row', gap: SPACING.sm },
    ratingLaterBtn: {
      flex: 1,
      paddingVertical: SPACING.md,
      borderRadius: BORDER_RADIUS.xl,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
    },
    ratingLaterText: { fontSize: FONT_SIZE.sm, fontWeight: '600', color: colors.textSecondary },
    ratingSubmitBtn: {
      flex: 1,
      paddingVertical: SPACING.md,
      borderRadius: BORDER_RADIUS.xl,
      backgroundColor: colors.primary,
      alignItems: 'center',
    },
    ratingSubmitText: { fontSize: FONT_SIZE.sm, fontWeight: '700', color: colors.textOnPrimary },
    rideStepperRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.xs,
      marginBottom: SPACING.xs,
    },
    rideStepPill: {
      paddingHorizontal: SPACING.md,
      paddingVertical: 6,
      borderRadius: BORDER_RADIUS.full,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    rideStepPillActive: {
      backgroundColor: colors.primary + '18',
      borderColor: colors.primary,
    },
    rideStepPillText: {
      fontSize: FONT_SIZE.xs,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    rideStepPillTextActive: {
      color: colors.primary,
    },
    locationInputsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
    },
    swapBtn: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: colors.surfaceHighlight,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    mapHintText: {
      fontSize: FONT_SIZE.xs,
      color: colors.textLight,
      textAlign: 'center',
      marginTop: SPACING.xs,
    },
    routeSummaryCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      backgroundColor: colors.surface,
      borderRadius: BORDER_RADIUS.xl,
      padding: SPACING.md,
      borderWidth: 1,
      borderColor: colors.border,
    },
    routeSummaryLine: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
    },
    routeDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
    },
    routeSummaryText: {
      flex: 1,
      fontSize: FONT_SIZE.sm,
      fontWeight: '600',
      color: colors.text,
    },
    editRouteBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: SPACING.sm + 2,
      paddingVertical: 6,
      borderRadius: BORDER_RADIUS.full,
      backgroundColor: colors.primary + '15',
      borderWidth: 1,
      borderColor: colors.primary + '40',
    },
    editRouteBtnText: {
      fontSize: FONT_SIZE.xs,
      fontWeight: '700',
      color: colors.primary,
    },
    quickChipsWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: SPACING.xs + 2,
      marginTop: SPACING.xs,
      marginBottom: SPACING.sm,
    },
    quickChip: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: BORDER_RADIUS.full,
      backgroundColor: colors.surfaceHighlight,
      borderWidth: 1,
      borderColor: colors.border,
    },
    quickChipActive: {
      backgroundColor: colors.primary + '1C',
      borderColor: colors.primary,
    },
    quickChipText: {
      fontSize: FONT_SIZE.xs,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    quickChipTextActive: {
      color: colors.primary,
      fontWeight: '700',
    },
    toggleOptionalRefBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: SPACING.sm,
      alignSelf: 'flex-start',
    },
    toggleOptionalRefText: {
      fontSize: FONT_SIZE.xs,
      fontWeight: '600',
      color: colors.secondary,
    },
    missingHintRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 4,
    },
    missingHintText: {
      fontSize: FONT_SIZE.xs + 1,
      color: colors.primary,
      fontWeight: '600',
    },
  });
}
