// entities/user/types.ts
// Fuente de verdad para todos los tipos relacionados al usuario en la app.

export type SelfServiceRole = 'cliente' | 'conductor';

export type UserRole =
  | SelfServiceRole
  | 'repartidor'
  | 'comercio'
  | 'rent_owner'
  | 'carga_pesada'
  | 'line_admin'
  | 'chofer_linea'
  | 'medico'
  | 'admin'
  | 'admin_ops'
  | 'admin_kyc';

export type UserStatus = 'active' | 'inactive' | 'suspended' | 'banned';

export type KycStatus = 'none' | 'pending' | 'in_review' | 'approved' | 'rejected';

export interface PagoMovilInfo {
  phone?: string | null;
  bank?: string | null;
  cedula?: string | null;
  cedula_last4?: string | null;
}

export type VehicleVerificationStatus = 'unsubmitted' | 'pending' | 'approved' | 'rejected';

export interface DriverVehicleInfo {
  vehicle_type?: string | null;
  plate_number?: string | null;
  vehicle_brand?: string | null;
  vehicle_model?: string | null;
  vehicle_year?: number | null;
  vehicle_color?: string | null;
  license_category?: string | null;
  vehicle_photo_url?: string | null;
  verification_status?: VehicleVerificationStatus | null;
  verification_rejection_reason?: string | null;
  verified_at?: string | null;
  is_verified?: boolean;
}

export interface User {
  user_id: string;
  email: string;
  name: string;
  phone?: string | null;
  picture?: string | null;
  role: UserRole;
  roles?: UserRole[];
  sub_role?: string | null;
  wallet_balance: number;
  wallet_held: number;
  status: UserStatus;
  kyc_status?: KycStatus;
  avg_rating?: number;
  total_ratings?: number;
  strikes?: number;
  total_trips?: number;
  pago_movil?: PagoMovilInfo | null;
  vehicle?: DriverVehicleInfo | null;
  subscription_expires_at?: string | null;
  created_at?: string | null;
}

export interface WalletSummary {
  balance: number;
  held: number;
  available: number;
}

export const SELF_SERVICE_ROLES: readonly SelfServiceRole[] = [
  'cliente',
  'conductor',
] as const;

export const CONDUCTOR_SUB_ROLES = [
  { id: 'carro_particular', label: 'Carro particular', icon: 'car' },
  { id: 'taxi_linea', label: 'Taxi de línea', icon: 'car-sport' },
  { id: 'mototaxi', label: 'Mototaxi', icon: 'bicycle' },
] as const;

export const REPARTIDOR_SUB_ROLES = [
  { id: 'moto_delivery', label: 'Moto delivery', icon: 'bicycle' },
  { id: 'bicicleta', label: 'Bicicleta', icon: 'bicycle' },
  { id: 'monopatin_electrico', label: 'Monopatín eléctrico', icon: 'flash' },
] as const;

export const ROLE_LABELS: Record<UserRole, string> = {
  cliente: 'Cliente',
  conductor: 'Conductor',
  repartidor: 'Repartidor',
  comercio: 'Comercio',
  rent_owner: 'Rent-a-Car',
  carga_pesada: 'Carga',
  line_admin: 'Terminal',
  chofer_linea: 'Chofer Línea',
  medico: 'Médico',
  admin: 'Administrador',
  admin_ops: 'Administrador Ops',
  admin_kyc: 'Administrador KYC',
} as const;

export const SUBSCRIPTION_ROLES: ReadonlySet<UserRole> = new Set([
  'conductor',
  'repartidor',
  'comercio',
  'rent_owner',
  'carga_pesada',
  'chofer_linea',
  'medico',
]);

export function requiresSubscription(role?: UserRole | null): boolean {
  if (!role) return false;
  return SUBSCRIPTION_ROLES.has(role);
}

export function computeWalletSummary(user: Pick<User, 'wallet_balance' | 'wallet_held'>): WalletSummary {
  return {
    balance: user.wallet_balance,
    held: user.wallet_held,
    available: user.wallet_balance - user.wallet_held,
  };
}
