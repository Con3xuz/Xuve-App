import { apiClient, API_ROUTES } from './client';

export const marketApi = {
  listStores: async <T = unknown>(params?: Record<string, unknown>): Promise<T> => {
    const { data } = await apiClient.get<T>(API_ROUTES.market.stores, { params });
    return data;
  },

  listStoreProducts: async <T = unknown>(storeId: string, params?: Record<string, unknown>): Promise<T> => {
    const { data } = await apiClient.get<T>(API_ROUTES.market.storeProducts(storeId), { params });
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

  createOrder: async <T = unknown>(payload: Record<string, unknown>): Promise<T> => {
    const { data } = await apiClient.post<T>(API_ROUTES.market.orders, payload);
    return data;
  },

  getOrderDetail: async <T = unknown>(orderId: string): Promise<T> => {
    const { data } = await apiClient.get<T>(API_ROUTES.market.orderDetail(orderId));
    return data;
  },

  listDeliveryPending: async <T = unknown>(): Promise<T> => {
    const { data } = await apiClient.get<T>(API_ROUTES.market.deliveryPending);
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
};
