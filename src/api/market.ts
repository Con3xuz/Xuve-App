import { apiClient, API_ROUTES } from './client';

export const marketApi = {
  listStores: async <T = unknown>(params?: Record<string, unknown>): Promise<T> => {
    const { data } = await apiClient.get<T>(API_ROUTES.market.stores, { params });
    return data;
  },

  getMyStore: async <T = unknown>(): Promise<T> => {
    const { data } = await apiClient.get<T>(API_ROUTES.market.myStore);
    return data;
  },

  createStore: async <T = unknown>(payload: Record<string, unknown>): Promise<T> => {
    const { data } = await apiClient.post<T>(API_ROUTES.market.stores, payload);
    return data;
  },

  updateStore: async <T = unknown>(storeId: string, payload: Record<string, unknown>): Promise<T> => {
    const { data } = await apiClient.patch<T>(API_ROUTES.market.storeDetail(storeId), payload);
    return data;
  },

  listStoreProducts: async <T = unknown>(storeId: string, params?: Record<string, unknown>): Promise<T> => {
    const { data } = await apiClient.get<T>(API_ROUTES.market.storeProducts(storeId), { params });
    return data;
  },

  listStoreCatalog: async <T = unknown>(storeId: string): Promise<T> => {
    const { data } = await apiClient.get<T>(API_ROUTES.market.storeCatalog(storeId));
    return data;
  },

  getStorePagoMovil: async <T = unknown>(storeId: string): Promise<T> => {
    const { data } = await apiClient.get<T>(API_ROUTES.market.storePagoMovil(storeId));
    return data;
  },

  createProduct: async <T = unknown>(payload: Record<string, unknown>): Promise<T> => {
    const { data } = await apiClient.post<T>(API_ROUTES.market.products, payload);
    return data;
  },

  updateProduct: async <T = unknown>(productId: string, payload: Record<string, unknown>): Promise<T> => {
    const { data } = await apiClient.patch<T>(API_ROUTES.market.productDetail(productId), payload);
    return data;
  },

  createOrder: async <T = unknown>(payload: Record<string, unknown>): Promise<T> => {
    const { data } = await apiClient.post<T>(API_ROUTES.market.orders, payload);
    return data;
  },

  listOrders: async <T = unknown>(): Promise<T> => {
    const { data } = await apiClient.get<T>(API_ROUTES.market.orders);
    return data;
  },

  getOrderDetail: async <T = unknown>(orderId: string): Promise<T> => {
    const { data } = await apiClient.get<T>(API_ROUTES.market.orderDetail(orderId));
    return data;
  },

  reportOrderPayment: async <T = unknown>(orderId: string, paymentReference: string): Promise<T> => {
    const { data } = await apiClient.post<T>(API_ROUTES.market.reportOrderPayment(orderId), {
      payment_reference: paymentReference,
    });
    return data;
  },

  confirmOrderReceipt: async <T = unknown>(orderId: string): Promise<T> => {
    const { data } = await apiClient.post<T>(API_ROUTES.market.confirmOrderReceipt(orderId));
    return data;
  },

  disputeOrder: async <T = unknown>(orderId: string, reason: string): Promise<T> => {
    const { data } = await apiClient.post<T>(API_ROUTES.market.disputeOrder(orderId), { reason });
    return data;
  },

  rateOrder: async <T = unknown>(orderId: string, payload: { score: number; comment?: string }): Promise<T> => {
    const { data } = await apiClient.post<T>(API_ROUTES.trust.rateOrder(orderId), payload);
    return data;
  },

  listDeliveryPending: async <T = unknown>(): Promise<T> => {
    const { data } = await apiClient.get<T>(API_ROUTES.market.deliveryPending);
    return data;
  },

  listDeliveryActive: async <T = unknown>(): Promise<T> => {
    const { data } = await apiClient.get<T>(API_ROUTES.market.deliveryActive);
    return data;
  },

  listDeliveryHistory: async <T = unknown>(): Promise<T> => {
    const { data } = await apiClient.get<T>(API_ROUTES.market.deliveryHistory);
    return data;
  },

  getDeliveryStats: async <T = unknown>(): Promise<T> => {
    const { data } = await apiClient.get<T>(API_ROUTES.market.deliveryStats);
    return data;
  },

  acceptDelivery: async <T = unknown>(orderId: string): Promise<T> => {
    const { data } = await apiClient.post<T>(API_ROUTES.market.acceptDelivery(orderId));
    return data;
  },

  confirmDeliveryFee: async <T = unknown>(orderId: string): Promise<T> => {
    const { data } = await apiClient.post<T>(API_ROUTES.market.confirmDeliveryFee(orderId));
    return data;
  },

  completeOrder: async <T = unknown>(orderId: string): Promise<T> => {
    const { data } = await apiClient.post<T>(API_ROUTES.market.completeOrder(orderId));
    return data;
  },

  comercialIncoming: async <T = unknown>(): Promise<T> => {
    const { data } = await apiClient.get<T>(API_ROUTES.market.comercialIncoming);
    return data;
  },

  comercialActive: async <T = unknown>(): Promise<T> => {
    const { data } = await apiClient.get<T>(API_ROUTES.market.comercialActive);
    return data;
  },

  comercialHistory: async <T = unknown>(): Promise<T> => {
    const { data } = await apiClient.get<T>(API_ROUTES.market.comercialHistory);
    return data;
  },

  comercialStatsToday: async <T = unknown>(): Promise<T> => {
    const { data } = await apiClient.get<T>(API_ROUTES.market.comercialStatsToday);
    return data;
  },

  comercialAccept: async <T = unknown>(orderId: string): Promise<T> => {
    const { data } = await apiClient.post<T>(API_ROUTES.market.comercialAccept(orderId));
    return data;
  },

  comercialConfirmPayment: async <T = unknown>(orderId: string): Promise<T> => {
    const { data } = await apiClient.post<T>(API_ROUTES.market.comercialConfirmPayment(orderId));
    return data;
  },

  comercialPreparing: async <T = unknown>(orderId: string): Promise<T> => {
    const { data } = await apiClient.post<T>(API_ROUTES.market.comercialPreparing(orderId));
    return data;
  },

  comercialReject: async <T = unknown>(orderId: string, reason?: string): Promise<T> => {
    const { data } = await apiClient.post<T>(
      API_ROUTES.market.comercialReject(orderId),
      null,
      { params: reason ? { reason } : undefined }
    );
    return data;
  },
};
