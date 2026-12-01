import { apiClient, API_ROUTES } from './client';

export const kycApi = {
  submit: async <T = unknown>(payload: Record<string, unknown>): Promise<T> => {
    const { data } = await apiClient.post<T>(API_ROUTES.kyc.submit, payload);
    return data;
  },

  getMyStatus: async <T = unknown>(): Promise<T> => {
    const { data } = await apiClient.get<T>(API_ROUTES.kyc.myStatus);
    return data;
  },
};
