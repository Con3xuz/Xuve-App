import { apiClient, API_ROUTES } from './client';

export const pushApi = {
  registerToken: async (token: string, platform: string): Promise<void> => {
    await apiClient.post(API_ROUTES.push.registerToken, { token, platform });
  },

  deregisterToken: async (token: string): Promise<void> => {
    await apiClient.delete(API_ROUTES.push.deregisterToken, { data: { token } });
  },
};
