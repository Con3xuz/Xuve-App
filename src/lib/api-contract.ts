export const API_ROUTES = {
  auth: {
    register: '/auth/register',
    login: '/auth/login',
    googleSession: '/auth/google/session',
    forgotPassword: '/auth/forgot-password',
    resetPassword: '/auth/reset-password',
    refresh: '/auth/refresh',
    me: '/auth/me',
    logout: '/auth/logout',
    profile: '/auth/profile',
    switchRole: '/auth/role',
  },
  kyc: {
    submit: '/kyc/submit',
    myStatus: '/kyc/my-status',
  },
  services: {
    request: '/services/request',
    active: '/services/active',
    history: '/services/history',
    driverPending: '/services/driver/pending',
    providerAvailability: '/services/provider/availability',
    accept: (serviceId: string) => `/services/${serviceId}/accept`,
    start: (serviceId: string) => `/services/${serviceId}/start`,
    confirmArrival: (serviceId: string) => `/services/${serviceId}/confirm-arrival`,
    confirmPayment: (serviceId: string) => `/services/${serviceId}/confirm-payment`,
    paymentDispute: (serviceId: string) => `/services/${serviceId}/payment-dispute`,
    complete: (serviceId: string) => `/services/${serviceId}/complete`,
  },
  geo: {
    autocomplete: '/geo/autocomplete',
    placeDetails: '/geo/place-details',
    quote: '/geo/quote',
    validateCoverage: '/geo/coverage/validate',
  },
  wallet: {
    balance: '/wallet/balance',
    transactions: '/wallet/transactions',
    recharge: '/wallet/recharge',
    withdraw: '/wallet/withdraw',
    hold: '/wallet/hold',
    exchangeRate: '/exchange-rate',
  },
  market: {
    stores: '/market/stores',
    storeProducts: (storeId: string) => `/market/stores/${storeId}/products`,
    storePagoMovil: (storeId: string) => `/market/stores/${storeId}/pago-movil`,
    products: '/market/products',
    orders: '/market/orders',
    orderDetail: (orderId: string) => `/market/orders/${orderId}`,
    deliveryPending: '/market/delivery/pending',
    acceptDelivery: (orderId: string) => `/market/delivery/${orderId}/accept`,
    confirmDeliveryFee: (orderId: string) => `/market/delivery/${orderId}/confirm-fee-received`,
    completeOrder: (orderId: string) => `/market/orders/${orderId}/complete`,
    comercialIncoming: '/comercial/orders/incoming',
    comercialActive: '/comercial/orders/active',
    comercialStatsToday: '/comercial/orders/stats/today',
    comercialAccept: (orderId: string) => `/comercial/orders/${orderId}/accept`,
    comercialConfirmPayment: (orderId: string) => `/comercial/orders/${orderId}/confirm-payment`,
  },
  push: {
    registerToken: '/push/token',
    deregisterToken: '/push/token',
  },
  profile: {
    pagoMovil: '/auth/profile/pago-movil',
  },
  chat: {
    conversations: '/chat/conversations',
    createServiceConversation: '/chat/service',
    serviceConversation: (serviceType: string, serviceId: string) =>
      `/chat/service/${serviceType}/${serviceId}`,
    conversationMessages: (conversationId: string) =>
      `/chat/conversations/${conversationId}/messages`,
    markConversationRead: (conversationId: string) =>
      `/chat/conversations/${conversationId}/read`,
  },
} as const;

export type CanonicalServiceStatus =
  | 'solicitado'
  | 'asignado'
  | 'conductor_llego'
  | 'en_curso'
  | 'pending_release'
  | 'en_disputa_cobro'
  | 'finalizado'
  | 'cancelado';

export type CanonicalMarketOrderStatus =
  | 'creada'
  | 'aceptada'
  | 'pagado_comercio'
  | 'preparando'
  | 'recogida'
  | 'entregada'
  | 'cancelada';


const CANONICAL_SERVICE_STATUSES = new Set<CanonicalServiceStatus>([
  'solicitado',
  'asignado',
  'conductor_llego',
  'en_curso',
  'pending_release',
  'en_disputa_cobro',
  'finalizado',
  'cancelado',
]);

const CANONICAL_MARKET_ORDER_STATUSES = new Set<CanonicalMarketOrderStatus>([
  'creada',
  'aceptada',
  'pagado_comercio',
  'preparando',
  'recogida',
  'entregada',
  'cancelada',
]);

export function normalizeServiceStatus(status: string | null | undefined): CanonicalServiceStatus {
  if (!status) return 'solicitado';
  if (CANONICAL_SERVICE_STATUSES.has(status as CanonicalServiceStatus)) {
    return status as CanonicalServiceStatus;
  }
  return 'solicitado';
}

export function normalizeMarketOrderStatus(
  status: string | null | undefined,
): CanonicalMarketOrderStatus {
  if (!status) return 'creada';
  if (CANONICAL_MARKET_ORDER_STATUSES.has(status as CanonicalMarketOrderStatus)) {
    return status as CanonicalMarketOrderStatus;
  }
  return 'creada';
}
