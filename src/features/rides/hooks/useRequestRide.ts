// features/rides/hooks/useRequestRide.ts
// Mutación para solicitar un viaje. Encapsula toda la lógica de:
//   - Transformar el modelo de la UI al payload del API (camelCase → snake_case)
//   - Navegar a la pantalla de viaje activo al éxito
//   - Invalidar caché de servicios para reflejar el nuevo servicio

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import api from '../../../lib/api';
import { API_ROUTES } from '../../../lib/api-contract';
import { getSafeErrorMessage } from '../../../utils/security';
import { estimateRideFareUSD, validateRideRequest } from '../types';
import type { RideRequest, RideRequestPayload, Service } from '../types';

// ─── Query keys relacionados ──────────────────────────────────────────────────

export const SERVICES_QUERY_KEY = ['services'] as const;

// ─── Tipos de resultado del hook ─────────────────────────────────────────────

export interface UseRequestRideReturn {
  requestRide: (request: RideRequest) => void;
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
  reset: () => void;
}

// ─── Hook principal ──────────────────────────────────────────────────────────

/**
 * Encapsula la solicitud de un viaje al backend.
 *
 * Uso típico en el componente:
 * ```tsx
 * const { requestRide, isLoading, isError, error } = useRequestRide();
 *
 * const handleSubmit = () => {
 *   const validation = validateRideRequest(origin, destination, vehicle, payment);
 *   if (!validation.valid) {
 *     Alert.alert('Atención', validation.message);
 *     return;
 *   }
 *   requestRide({ origin, destination, vehicleType: vehicle, paymentMethod: payment });
 * };
 * ```
 */
export function useRequestRide(): UseRequestRideReturn {
  const router = useRouter();
  const queryClient = useQueryClient();

  const mutation = useMutation<Service, Error, RideRequest>({
    mutationFn: async (request: RideRequest) => {
      const { latitude: pLat, longitude: pLng } = request.origin;
      const { latitude: dLat, longitude: dLng } = request.destination;
      if (![pLat, pLng, dLat, dLng].every(n => typeof n === 'number' && isFinite(n))) {
        throw new Error('Coordenadas inválidas — verifica los puntos de origen y destino');
      }

      const estimatedFare = estimateRideFareUSD(request.origin, request.destination);
      const payload: RideRequestPayload = {
        service_type:        'ride',
        pickup_lat:          pLat,
        pickup_lng:          pLng,
        dropoff_lat:         dLat,
        dropoff_lng:         dLng,
        pickup_address:      request.origin.address ?? request.origin.name,
        dropoff_address:     request.destination.address ?? request.destination.name,
        pickup_place_id:     request.origin.placeId,
        dropoff_place_id:    request.destination.placeId,
        pickup_reference:    request.pickupReference,
        dropoff_reference:   request.dropoffReference,
        coverage_zone_id:    request.quote?.coverage.zoneId ?? undefined,
        route_distance_meters: request.quote?.distanceMeters,
        route_duration_seconds: request.quote?.durationSeconds,
        route_provider:      request.quote?.provider,
        pickup_pin_confirmed: request.pickupPinConfirmed ?? false,
        dropoff_pin_confirmed: request.dropoffPinConfirmed ?? false,
        vehicle_preference:  request.vehicleType,
        payment_method:      request.paymentMethod,
        estimated_fare:      request.quote?.estimatedFare ?? estimatedFare,
      };


      try {
        const { data } = await api.post<Service>(API_ROUTES.services.request, payload);
        return data;
      } catch (err: any) {
        throw new Error(getSafeErrorMessage(err, 'Error al solicitar el viaje', {
          400: 'Revisa los datos del viaje e inténtalo de nuevo.',
          402: 'Saldo insuficiente para solicitar el viaje.',
          409: 'No se pudo crear el viaje porque cambió su estado.',
          422: 'Revisa las direcciones y datos del viaje.',
        }));
      }
    },
    onSuccess: (data) => {
      // Invalida el caché de servicios activos para que active-ride los recargue
      queryClient.invalidateQueries({ queryKey: SERVICES_QUERY_KEY });
      router.push({
        pathname: '/(main)/active-ride',
        params: {
          serviceId:         data.service_id,
          pickupAddress:     (data as any).pickup_address  ?? '',
          dropoffAddress:    (data as any).dropoff_address ?? '',
          estimatedFare:     String((data as any).estimated_fare ?? data.estimated_fare ?? 0),
          serviceType:       (data as any).service_type        ?? 'ride',
          vehiclePreference: (data as any).vehicle_preference  ?? '',
          paymentMethod:     (data as any).payment_method      ?? '',
        },
      });
    },
  });

  return {
    requestRide: mutation.mutate,
    isLoading:   mutation.isPending,
    isError:     mutation.isError,
    error:       mutation.error,
    reset:       mutation.reset,
  };
}

// ─── Re-exporta la validación para que el componente no importe de types.ts ──
// (El componente solo necesita importar desde hooks/, no desde types.ts directamente)
export { validateRideRequest };
