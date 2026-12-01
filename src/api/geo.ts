import { apiClient, API_ROUTES } from './client';

export const geoApi = {
  autocomplete: async <T = unknown>(params: Record<string, unknown>): Promise<T> => {
    const { data } = await apiClient.get<T>(API_ROUTES.geo.autocomplete, { params });
    return data;
  },

  placeDetails: async <T = unknown>(params: Record<string, unknown>): Promise<T> => {
    const { data } = await apiClient.get<T>(API_ROUTES.geo.placeDetails, { params });
    return data;
  },

  quote: async <T = unknown>(payload: Record<string, unknown>): Promise<T> => {
    const { data } = await apiClient.post<T>(API_ROUTES.geo.quote, payload);
    return data;
  },

  validateCoverage: async <T = unknown>(payload: Record<string, unknown>): Promise<T> => {
    const { data } = await apiClient.post<T>(API_ROUTES.geo.validateCoverage, payload);
    return data;
  },
};
