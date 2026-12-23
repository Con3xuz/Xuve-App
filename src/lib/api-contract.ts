export const API_ROUTES = {
  auth: {
    register: '/auth/register',
    login: '/auth/login',
    googleSession: '/auth/google/session',
    forgotPassword: '/auth/forgot-password',
    resetPassword: '/auth/reset-password',
    verifyEmail: '/auth/verify-email',
    resendVerification: '/auth/resend-verification',
    refresh: '/auth/refresh',
    me: '/auth/me',
    logout: '/auth/logout',
    profile: '/auth/profile',
    switchRole: '/auth/switch-role',
    driverProfile: '/auth/driver-profile',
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
    driverActive: '/services/driver/active',
    driverHistory: '/services/driver/history',
    driverStats: '/services/driver/stats',
    providerAvailability: '/services/provider/availability',
    accept: (serviceId: string) => `/services/${serviceId}/accept`,
    reject: (serviceId: string) => `/services/${serviceId}/reject`,
    start: (serviceId: string) => `/services/${serviceId}/start`,
    notifyCompleted: (serviceId: string) => `/services/${serviceId}/notify-completed`,
    confirmArrival: (serviceId: string) => `/services/${serviceId}/confirm-arrival`,
    confirmPayment: (serviceId: string) => `/services/${serviceId}/confirm-payment`,
    paymentDispute: (serviceId: string) => `/services/${serviceId}/payment-dispute`,
    impugn: (serviceId: string) => `/services/${serviceId}/impugn`,
    cancel: (serviceId: string) => `/services/${serviceId}/cancel`,
    rate: (serviceId: string) => `/services/${serviceId}/rate`,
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
    subscription: '/wallet/subscription',
    subscriptionActivate: '/wallet/subscription/activate',
  },
  market: {
    stores: '/market/stores',
    myStore: '/market/my-store',
    storeDetail: (storeId: string) => `/market/stores/${storeId}`,
    storeProducts: (storeId: string) => `/market/stores/${storeId}/products`,
    storeCatalog: (storeId: string) => `/market/stores/${storeId}/catalog`,
    storePagoMovil: (storeId: string) => `/market/stores/${storeId}/pago-movil`,
    products: '/market/products',
    productDetail: (productId: string) => `/market/products/${productId}`,
    orders: '/market/orders',
    orderDetail: (orderId: string) => `/market/orders/${orderId}`,
    reportOrderPayment: (orderId: string) => `/market/orders/${orderId}/report-payment`,
    confirmOrderReceipt: (orderId: string) => `/market/orders/${orderId}/confirm-receipt`,
    disputeOrder: (orderId: string) => `/market/orders/${orderId}/dispute`,
    deliveryPending: '/market/delivery/pending',
    deliveryActive: '/market/delivery/active',
    deliveryHistory: '/market/delivery/history',
    deliveryStats: '/market/delivery/stats',
    acceptDelivery: (orderId: string) => `/market/delivery/${orderId}/accept`,
    confirmDeliveryFee: (orderId: string) => `/market/delivery/${orderId}/confirm-fee-received`,
    completeOrder: (orderId: string) => `/market/orders/${orderId}/complete`,
    comercialIncoming: '/comercial/orders/incoming',
    comercialActive: '/comercial/orders/active',
    comercialHistory: '/comercial/orders/history',
    comercialStatsToday: '/comercial/orders/stats/today',
    comercialAccept: (orderId: string) => `/comercial/orders/${orderId}/accept`,
    comercialConfirmPayment: (orderId: string) => `/comercial/orders/${orderId}/confirm-payment`,
    comercialPreparing: (orderId: string) => `/comercial/orders/${orderId}/preparing`,
    comercialReject: (orderId: string) => `/comercial/orders/${orderId}/reject`,
  },
  trust: {
    rateOrder: (orderId: string) => `/trust/orders/${orderId}/rate`,
  },
  notifications: {
    list: '/notifications',
    markRead: (notificationId: string) => `/notifications/${notificationId}/read`,
    readAll: '/notifications/read-all',
  },
  push: {
    registerToken: '/push/token',
    deregisterToken: '/push/token',
  },
  profile: {
    pagoMovil: '/auth/profile/pago-movil',
  },
  upload: {
    image: '/upload/image',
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
  | 'completada'
  | 'cancelada'
  | 'en_disputa';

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
  'completada',
  'cancelada',
  'en_disputa',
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
