// features/rides/types.ts
// Tipos para el módulo de viajes (taxi, mototaxi, carro particular).
// Solo este módulo importa desde aquí — no exponer hacia entities/.

// ─── Enums de dominio ────────────────────────────────────────────────────────

export type VehicleType = 'carro_particular' | 'taxi_linea' | 'mototaxi';

export type PaymentMethod = 'efectivo' | 'pago_movil' | 'wallet';

export type ServiceStatus =
  | 'solicitado'
  | 'asignado'
  | 'conductor_llego'
  | 'en_curso'
  | 'pending_release'
  | 'en_disputa_cobro'
  | 'finalizado'
  | 'cancelado';

export type GeoLocationSource = 'google' | 'preset' | 'device' | 'pin';

// ─── Modelos de dominio ──────────────────────────────────────────────────────

export interface GeoLocation {
  latitude: number;
  longitude: number;
  name: string;       // nombre legible (ej. "Av. Libertador, Caracas")
  address?: string;   // dirección completa opcional
  shortAddress?: string;
  placeId?: string;
  source?: GeoLocationSource;
}

export interface CoverageInfo {
  isCovered: boolean;
  zoneId?: string | null;
  zoneName?: string | null;
  nearestZoneName?: string | null;
  distanceToNearestZoneMeters?: number | null;
}

export interface RideQuote {
  provider: string;
  distanceMeters: number;
  durationSeconds: number;
  estimatedFare: number;
  routeCoordinates: { latitude: number; longitude: number }[];
  polyline?: string | null;
  coverage: CoverageInfo;
}

export interface ExchangeRate {
  usd_to_bs: number;
  updated_at?: string;
}

/** Servicio retornado por el backend */
export interface Service {
  service_id: string;
  service_type: string;
  status: ServiceStatus;
  pickup_address?: string;
  dropoff_address?: string;
  pickup_place_id?: string;
  dropoff_place_id?: string;
  pickup_reference?: string;
  dropoff_reference?: string;
  coverage_zone_id?: string;
  route_distance_meters?: number;
  route_duration_seconds?: number;
  route_provider?: string;
  pickup_pin_confirmed?: boolean;
  dropoff_pin_confirmed?: boolean;
  pickup_lat: number;
  pickup_lng: number;
  dropoff_lat: number;
  dropoff_lng: number;
  payment_method?: PaymentMethod | string;
  vehicle_preference?: VehicleType | string;
  estimated_fare?: number;      // USD (pre-cobro)
  fare?: number;                // USD (monto final)
  driver_id?: string;
  client_id?: string;
  created_at: string;           // ISO 8601
  started_at?: string;
  completed_at?: string;
}

// ─── Tipos de la capa de aplicación (UI ↔ Hook) ──────────────────────────────

/** Lo que el formulario del usuario entrega al hook */
export interface RideRequest {
  origin: GeoLocation;
  destination: GeoLocation;
  vehicleType: VehicleType;
  paymentMethod: PaymentMethod;
  pickupReference: string;
  dropoffReference?: string;
  pickupPinConfirmed?: boolean;
  dropoffPinConfirmed?: boolean;
  quote?: RideQuote | null;
}

/** Lo que se envía al backend (snake_case según convención del API) */
export interface RideRequestPayload {
  service_type: 'ride';
  pickup_lat: number;
  pickup_lng: number;
  dropoff_lat: number;
  dropoff_lng: number;
  pickup_address: string;
  dropoff_address: string;
  pickup_place_id?: string;
  dropoff_place_id?: string;
  pickup_reference: string;
  dropoff_reference?: string;
  coverage_zone_id?: string;
  route_distance_meters?: number;
  route_duration_seconds?: number;
  route_provider?: string;
  pickup_pin_confirmed?: boolean;
  dropoff_pin_confirmed?: boolean;
  vehicle_preference: VehicleType;
  payment_method: PaymentMethod;
  estimated_fare: number;
}

// ─── Opciones estáticas de la UI (antes vivían en el componente) ─────────────

export interface VehicleOption {
  id: VehicleType;
  label: string;
  icon: string;           // nombre de ícono Ionicons
  estimatedTime: string;  // ej. "3-5 min"
}

export interface PaymentOption {
  id: PaymentMethod;
  label: string;
  icon: string;           // nombre de ícono Ionicons
}

export const VEHICLE_OPTIONS: readonly VehicleOption[] = [
  { id: 'carro_particular', label: 'Carro',    icon: 'car',         estimatedTime: '3-5 min' },
  { id: 'taxi_linea',       label: 'Taxi',     icon: 'car-sport',   estimatedTime: '5-8 min' },
  { id: 'mototaxi',         label: 'Mototaxi', icon: 'bicycle',     estimatedTime: '2-4 min' },
] as const;

export const PAYMENT_OPTIONS: readonly PaymentOption[] = [
  { id: 'efectivo',   label: 'Efectivo',     icon: 'cash'            },
  { id: 'pago_movil', label: 'Pago Móvil',   icon: 'phone-portrait'  },
  { id: 'wallet',     label: 'Wallet Xuve', icon: 'wallet'          },
] as const;

// ─── Validación del formulario ────────────────────────────────────────────────

export type RideValidationError =
  | 'MISSING_ORIGIN'
  | 'MISSING_DESTINATION'
  | 'MISSING_VEHICLE'
  | 'MISSING_PAYMENT';

export interface RideValidationResult {
  valid: boolean;
  error?: RideValidationError;
  message?: string;
}

export function validateRideRequest(
  origin: GeoLocation | null,
  destination: GeoLocation | null,
  vehicleType: VehicleType | null,
  paymentMethod: PaymentMethod | null,
): RideValidationResult {
  if (!origin)       return { valid: false, error: 'MISSING_ORIGIN',      message: 'Selecciona el punto de origen' };
  if (!destination)  return { valid: false, error: 'MISSING_DESTINATION', message: 'Selecciona el destino' };
  if (!vehicleType)  return { valid: false, error: 'MISSING_VEHICLE',     message: 'Selecciona un tipo de vehículo' };
  if (!paymentMethod)return { valid: false, error: 'MISSING_PAYMENT',     message: 'Selecciona un método de pago' };
  return { valid: true };
}

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export const MINIMUM_FARE_USD = 2.0;

export function estimateRideFareUSD(origin: GeoLocation, destination: GeoLocation): number {
  const allValid = [
    origin.latitude, origin.longitude,
    destination.latitude, destination.longitude,
  ].every(n => typeof n === 'number' && isFinite(n));

  if (!allValid) return MINIMUM_FARE_USD;

  const earthKm = 6371;
  const dLat = toRadians(destination.latitude - origin.latitude);
  const dLon = toRadians(destination.longitude - origin.longitude);
  const lat1 = toRadians(origin.latitude);
  const lat2 = toRadians(destination.latitude);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distanceKm = earthKm * c;

  const baseFare = 1.5;
  const perKm    = 0.85;
  const estimated = baseFare + distanceKm * perKm;

  // Protect against NaN (would be serialized as null by JSON.stringify → 400)
  const safe = isFinite(estimated) ? estimated : MINIMUM_FARE_USD;
  return Number(Math.max(safe, MINIMUM_FARE_USD).toFixed(2));
}
