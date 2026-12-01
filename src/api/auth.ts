import { apiClient, API_ROUTES } from './client';
import type { User } from '../entities/user';

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterPayload {
  email: string;
  password: string;
  name: string;
  phone: string;
}

export interface AuthSessionResponse {
  user: User;
  token: string;
}

export interface MessageResponse {
  message: string;
}

export const authApi = {
  login: async (payload: LoginPayload): Promise<AuthSessionResponse> => {
    const { data } = await apiClient.post<AuthSessionResponse>(API_ROUTES.auth.login, payload);
    return data;
  },

  loginWithGoogle: async (sessionId: string): Promise<AuthSessionResponse> => {
    const { data } = await apiClient.post<AuthSessionResponse>(API_ROUTES.auth.googleSession, {
      session_id: sessionId,
    });
    return data;
  },

  register: async (payload: RegisterPayload): Promise<MessageResponse> => {
    const { data } = await apiClient.post<MessageResponse>(API_ROUTES.auth.register, payload);
    return data;
  },

  forgotPassword: async (email: string): Promise<MessageResponse> => {
    const { data } = await apiClient.post<MessageResponse>(API_ROUTES.auth.forgotPassword, { email });
    return data;
  },

  resetPassword: async (token: string, newPassword: string): Promise<MessageResponse> => {
    const { data } = await apiClient.post<MessageResponse>(API_ROUTES.auth.resetPassword, {
      token,
      new_password: newPassword,
    });
    return data;
  },

  me: async (): Promise<User> => {
    const { data } = await apiClient.get<User>(API_ROUTES.auth.me);
    return data;
  },

  logout: async (): Promise<void> => {
    await apiClient.post(API_ROUTES.auth.logout);
  },

  updateProfile: async (payload: Partial<Pick<User, 'name' | 'phone' | 'picture'>>): Promise<User> => {
    const { data } = await apiClient.patch<User>(API_ROUTES.auth.profile, payload);
    return data;
  },

  updatePagoMovil: async (payload: {
    pago_movil_bank: string;
    phone?: string;
    cedula?: string;
  }): Promise<unknown> => {
    const { data } = await apiClient.patch(API_ROUTES.profile.pagoMovil, payload);
    return data;
  },
};
