import { apiClient, API_ROUTES } from './client';
import type { SelfServiceRole, User, UserRole } from '../entities/user';

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterPayload {
  email: string;
  password: string;
  name: string;
  phone?: string;
  role?: SelfServiceRole;
  sub_role?: string;
}

export interface AuthSessionResponse {
  user: User;
  token: string;
  refresh_token?: string;
}

export interface MessageResponse {
  message: string;
}

export interface DriverProfilePayload {
  vehicle_type?: string | null;
  plate_number?: string | null;
  vehicle_brand?: string | null;
  vehicle_model?: string | null;
  vehicle_year?: number | null;
  vehicle_color?: string | null;
  license_category?: string | null;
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

  switchRole: async (role: SelfServiceRole | UserRole, subRole?: string): Promise<AuthSessionResponse> => {
    const { data } = await apiClient.post<AuthSessionResponse>(API_ROUTES.auth.switchRole, {
      role,
      ...(subRole ? { sub_role: subRole } : {}),
    });
    return data;
  },

  updateDriverProfile: async (payload: DriverProfilePayload): Promise<{ message: string; user: User }> => {
    const { data } = await apiClient.patch<{ message: string; user: User }>(
      API_ROUTES.auth.driverProfile,
      payload
    );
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
    pago_movil_bank?: string | null;
    phone?: string | null;
    cedula?: string | null;
  }): Promise<unknown> => {
    const { data } = await apiClient.patch(API_ROUTES.profile.pagoMovil, payload);
    return data;
  },
};
