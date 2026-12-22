import { apiClient, API_ROUTES } from './client';

export interface SubscriptionStatus {
  is_active: boolean;
  plan_code: string | null;
  expires_at: string | null;
  remaining_hours: number;
  price_usd: number;
  can_claim_trial: boolean;
}

export const walletApi = {
  getBalance: async <T = unknown>(): Promise<T> => {
    const { data } = await apiClient.get<T>(API_ROUTES.wallet.balance);
    return data;
  },

  getTransactions: async <T = unknown>(params?: Record<string, unknown>): Promise<T> => {
    const { data } = await apiClient.get<T>(API_ROUTES.wallet.transactions, { params });
    return data;
  },

  requestRecharge: async <T = unknown>(payload: Record<string, unknown>): Promise<T> => {
    const { data } = await apiClient.post<T>(API_ROUTES.wallet.recharge, payload);
    return data;
  },

  requestWithdraw: async <T = unknown>(
    payload: Record<string, unknown>,
    mfaToken?: string,
  ): Promise<T> => {
    const headers = mfaToken ? { 'X-MFA-Token': mfaToken } : undefined;
    const { data } = await apiClient.post<T>(API_ROUTES.wallet.withdraw, payload, { headers });
    return data;
  },

  getExchangeRate: async <T = unknown>(): Promise<T> => {
    const { data } = await apiClient.get<T>(API_ROUTES.wallet.exchangeRate);
    return data;
  },

  getSubscription: async (): Promise<SubscriptionStatus> => {
    const { data } = await apiClient.get<SubscriptionStatus>(API_ROUTES.wallet.subscription);
    return data;
  },

  activateSubscription: async <T = unknown>(): Promise<T> => {
    const { data } = await apiClient.post<T>(API_ROUTES.wallet.subscriptionActivate);
    return data;
  },
};
