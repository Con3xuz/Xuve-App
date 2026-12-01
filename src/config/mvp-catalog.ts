import type { UserRole } from '../entities/user';

type MainTabScreenName = 'home' | 'services' | 'wallet' | 'profile';

export const MVP_MAIN_TAB_SCREENS: readonly {
  name: MainTabScreenName;
  title: string;
  icon: string;
}[] = [
  { name: 'home', title: 'Inicio', icon: 'home' },
  { name: 'services', title: 'Servicios', icon: 'add-circle' },
  { name: 'wallet', title: 'Billetera', icon: 'wallet' },
  { name: 'profile', title: 'Perfil', icon: 'person' },
] as const;

export const MVP_MAIN_HIDDEN_ACTIVE_SCREENS = [
  'market',
  'cart',
  'chat',
  'active-ride',
  'driver-register',
  'service-history',
  'kyc',
  'request-service',
] as const;

export const ROADMAP_MAIN_SCREENS = [
  'notifications',
  'rent',
  'product-manager',
] as const;

export const ROADMAP_HOME_ROLES: ReadonlySet<UserRole> = new Set([
  'medico',
  'rent_owner',
]);

