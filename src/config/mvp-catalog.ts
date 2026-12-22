import type { UserRole } from '../entities/user';

export type MainScreenName =
  | 'home'
  | 'services'
  | 'market'
  | 'wallet'
  | 'profile'
  | 'service-history'
  | 'deliveries'
  | 'store-orders'
  | 'product-manager'
  | 'orders'
  | 'cart'
  | 'chat'
  | 'active-ride'
  | 'driver-register'
  | 'kyc'
  | 'notifications'
  | 'rent'
  | 'request-service';

export interface RoleTabConfig {
  name: MainScreenName;
  title: string;
  icon: string;
}

export const ALL_MAIN_SCREENS: readonly MainScreenName[] = [
  'home',
  'services',
  'market',
  'service-history',
  'deliveries',
  'store-orders',
  'product-manager',
  'wallet',
  'profile',
  'orders',
  'cart',
  'chat',
  'active-ride',
  'driver-register',
  'kyc',
  'notifications',
  'rent',
  'request-service',
] as const;

const CLIENTE_TABS: readonly RoleTabConfig[] = [
  { name: 'home', title: 'Inicio', icon: 'home' },
  { name: 'services', title: 'Viajes', icon: 'car' },
  { name: 'market', title: 'Market', icon: 'storefront' },
  { name: 'wallet', title: 'Billetera', icon: 'wallet' },
  { name: 'profile', title: 'Perfil', icon: 'person' },
];

const CONDUCTOR_TABS: readonly RoleTabConfig[] = [
  { name: 'home', title: 'Inicio', icon: 'home' },
  { name: 'service-history', title: 'Viajes', icon: 'car' },
  { name: 'wallet', title: 'Billetera', icon: 'wallet' },
  { name: 'profile', title: 'Perfil', icon: 'person' },
];

const REPARTIDOR_TABS: readonly RoleTabConfig[] = [
  { name: 'home', title: 'Inicio', icon: 'home' },
  { name: 'deliveries', title: 'Entregas', icon: 'bicycle' },
  { name: 'wallet', title: 'Billetera', icon: 'wallet' },
  { name: 'profile', title: 'Perfil', icon: 'person' },
];

const COMERCIO_TABS: readonly RoleTabConfig[] = [
  { name: 'home', title: 'Inicio', icon: 'home' },
  { name: 'store-orders', title: 'Pedidos', icon: 'receipt' },
  { name: 'product-manager', title: 'Productos', icon: 'cube' },
  { name: 'wallet', title: 'Billetera', icon: 'wallet' },
  { name: 'profile', title: 'Perfil', icon: 'person' },
];

export function getTabsForRole(role?: UserRole | string | null): readonly RoleTabConfig[] {
  switch (role) {
    case 'conductor':
      return CONDUCTOR_TABS;
    case 'repartidor':
      return REPARTIDOR_TABS;
    case 'comercio':
      return COMERCIO_TABS;
    default:
      return CLIENTE_TABS;
  }
}

export const ROADMAP_HOME_ROLES: ReadonlySet<UserRole> = new Set([
  'medico',
  'rent_owner',
]);
