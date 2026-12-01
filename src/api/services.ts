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

  setProviderAvailability: async <T = unknown>(isAvailable: boolean): Promise<T> => {
    const { data } = await apiClient.patch<T>(API_ROUTES.services.providerAvailability, {
      is_available: isAvailable,
    });
    return data;
  },

  accept: async <T = unknown>(serviceId: string): Promise<T> => {
    const { data } = await apiClient.post<T>(API_ROUTES.services.accept(serviceId));
    return data;
  },

  start: async <T = unknown>(serviceId: string): Promise<T> => {
    const { data } = await apiClient.post<T>(API_ROUTES.services.start(serviceId));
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

  openPaymentDispute: async <T = unknown>(serviceId: string, payload: Record<string, unknown>): Promise<T> => {
    const { data } = await apiClient.post<T>(API_ROUTES.services.paymentDispute(serviceId), payload);
    return data;
  },

  complete: async <T = unknown>(serviceId: string): Promise<T> => {
    const { data } = await apiClient.post<T>(API_ROUTES.services.complete(serviceId));
    return data;
  },
};
