import { apiClient, API_ROUTES } from './client';

export const servicesApi = {
  request: async <T = unknown>(payload: Record<string, unknown>): Promise<T> => {
    const { data } = await apiClient.post<T>(API_ROUTES.services.request, payload);
    return data;
  },

  getActive: async <T = unknown>(): Promise<T> => {
    const { data } = await apiClient.get<T>(API_ROUTES.services.active);
    return data;
  },

  getHistory: async <T = unknown>(params?: Record<string, unknown>): Promise<T> => {
    const { data } = await apiClient.get<T>(API_ROUTES.services.history, { params });
    return data;
  },

  getDriverPending: async <T = unknown>(): Promise<T> => {
    const { data } = await apiClient.get<T>(API_ROUTES.services.driverPending);
    return data;
  },

  getDriverActive: async <T = unknown>(): Promise<T> => {
    const { data } = await apiClient.get<T>(API_ROUTES.services.driverActive);
    return data;
  },

  getDriverHistory: async <T = unknown>(): Promise<T> => {
    const { data } = await apiClient.get<T>(API_ROUTES.services.driverHistory);
    return data;
  },

  getDriverStats: async <T = unknown>(): Promise<T> => {
    const { data } = await apiClient.get<T>(API_ROUTES.services.driverStats);
    return data;
  },

  getProviderAvailability: async <T = unknown>(): Promise<T> => {
    const { data } = await apiClient.get<T>(API_ROUTES.services.providerAvailability);
    return data;
  },

  setProviderAvailability: async <T = unknown>(
    isAvailable: boolean,
    location?: { latitude: number; longitude: number }
  ): Promise<T> => {
    const { data } = await apiClient.post<T>(API_ROUTES.services.providerAvailability, {
      is_available: isAvailable,
      ...(location ? { location } : {}),
    });
    return data;
  },

  accept: async <T = unknown>(serviceId: string): Promise<T> => {
    const { data } = await apiClient.post<T>(API_ROUTES.services.accept(serviceId));
    return data;
  },

  reject: async <T = unknown>(serviceId: string): Promise<T> => {
    const { data } = await apiClient.post<T>(API_ROUTES.services.reject(serviceId));
    return data;
  },

  start: async <T = unknown>(serviceId: string): Promise<T> => {
    const { data } = await apiClient.post<T>(API_ROUTES.services.start(serviceId));
    return data;
  },

  notifyCompleted: async <T = unknown>(serviceId: string, fare?: number): Promise<T> => {
    const { data } = await apiClient.post<T>(
      API_ROUTES.services.notifyCompleted(serviceId),
      fare !== undefined ? { fare } : {}
    );
    return data;
  },

  confirmArrival: async <T = unknown>(serviceId: string): Promise<T> => {
    const { data } = await apiClient.post<T>(API_ROUTES.services.confirmArrival(serviceId));
    return data;
  },

  confirmPayment: async <T = unknown>(serviceId: string, payload?: Record<string, unknown>): Promise<T> => {
    const { data } = await apiClient.post<T>(API_ROUTES.services.confirmPayment(serviceId), payload);
    return data;
  },

  openPaymentDispute: async <T = unknown>(serviceId: string, payload: { reason: string }): Promise<T> => {
    const { data } = await apiClient.post<T>(API_ROUTES.services.paymentDispute(serviceId), payload);
    return data;
  },

  impugn: async <T = unknown>(serviceId: string, payload: { reason: string }): Promise<T> => {
    const { data } = await apiClient.post<T>(API_ROUTES.services.impugn(serviceId), payload);
    return data;
  },

  cancel: async <T = unknown>(serviceId: string, reason?: string): Promise<T> => {
    const { data } = await apiClient.post<T>(
      API_ROUTES.services.cancel(serviceId),
      reason ? { reason } : {}
    );
    return data;
  },

  rate: async <T = unknown>(serviceId: string, payload: { score: number; comment?: string }): Promise<T> => {
    const { data } = await apiClient.post<T>(API_ROUTES.services.rate(serviceId), payload);
    return data;
  },

  complete: async <T = unknown>(serviceId: string): Promise<T> => {
    const { data } = await apiClient.post<T>(API_ROUTES.services.complete(serviceId));
    return data;
  },
};
