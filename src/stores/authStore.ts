import { Platform } from 'react-native';
import { create } from 'zustand';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import api, {
  setSessionTokens,
  removeToken,
  getToken,
  getRefreshToken,
  refreshSessionToken,
  setUnauthorizedHandler,
  setSubscriptionRequiredHandler,
} from '../lib/api';
import { API_ROUTES } from '../lib/api-contract';
import { queryClient } from '../lib/queryClient';
import type { SelfServiceRole, User, UserRole } from '../entities/user';
import { getSafeErrorMessage } from '../utils/security';
import { useSubscriptionStore } from './subscriptionStore';

export interface RegisterInput {
  email: string;
  password: string;
  name: string;
  phone?: string;
  role?: SelfServiceRole;
  sub_role?: string;
}

export interface RegisterResult {
  message: string;
  autoLoggedIn: boolean;
  requiresEmailVerification?: boolean;
}

interface AuthState {
  user: User | null;
  roles: UserRole[];
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  pendingOnboarding: boolean;

  // Actions
  login: (email: string, password: string) => Promise<void>;
  loginWithGoogle: (
    idToken: string,
    options?: { role?: SelfServiceRole; sub_role?: string }
  ) => Promise<{ isNewUser: boolean; user: User }>;
  completeOnboarding: () => void;
  register: (data: RegisterInput) => Promise<RegisterResult>;
  verifyEmail: (email: string, code: string) => Promise<{ message: string; verified: boolean }>;
  resendVerification: (email: string) => Promise<{ message: string }>;
  switchRole: (role: SelfServiceRole | UserRole, subRole?: string) => Promise<User>;
  logout: () => Promise<void>;
  checkAuth: () => Promise<void>;
  updateUser: (user: User) => void;
  refreshUser: () => Promise<void>;
  forgotPassword: (email: string) => Promise<void>;
  resetPassword: (token: string, newPassword: string) => Promise<{ message: string }>;
}

function extractRoles(user: User | null | undefined): UserRole[] {
  if (!user) return [];
  if (Array.isArray(user.roles) && user.roles.length > 0) {
    return user.roles;
  }
  return user.role ? [user.role] : [];
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  roles: [],
  token: null,
  isLoading: true,
  isAuthenticated: false,
  pendingOnboarding: false,

  completeOnboarding: () => {
    set({ pendingOnboarding: false });
  },

  login: async (email: string, password: string) => {
    try {
      const response = await api.post(API_ROUTES.auth.login, { email, password });
      const { user, token, refresh_token } = response.data;
      await setSessionTokens(token, refresh_token);
      useSubscriptionStore.getState().setExpiredAlert(null);
      set({
        user,
        roles: extractRoles(user),
        token,
        isAuthenticated: true,
        isLoading: false,
      });
    } catch (error: unknown) {
      throw new Error(
        getSafeErrorMessage(error, 'Error al iniciar sesión', {
          401: 'Email o contraseña incorrectos',
          403: 'Cuenta pendiente de verificación o suspendida.',
          422: 'Revisa el correo y la contraseña e inténtalo de nuevo.',
        })
      );
    }
  },

  loginWithGoogle: async (
    idToken: string,
    options?: { role?: SelfServiceRole; sub_role?: string }
  ) => {
    try {
      const payload: Record<string, string> = { session_id: idToken };
      if (options?.role) payload.role = options.role;
      if (options?.sub_role) payload.sub_role = options.sub_role;
      const response = await api.post(API_ROUTES.auth.googleSession, payload);
      const { user, token, refresh_token, is_new_user } = response.data;
      await setSessionTokens(token, refresh_token);
      useSubscriptionStore.getState().setExpiredAlert(null);
      const isNewUser = Boolean(is_new_user);
      const needsDriverVehicle =
        options?.role === 'conductor' &&
        !user?.vehicle?.is_verified &&
        !user?.vehicle?.vehicle_photo_url;
      const shouldOnboard =
        (isNewUser && !options?.role) || needsDriverVehicle;
      set({
        user,
        roles: extractRoles(user),
        token,
        isAuthenticated: true,
        isLoading: false,
        pendingOnboarding: shouldOnboard,
      });
      return { isNewUser, user: user as User };
    } catch (error: unknown) {
      throw new Error(
        getSafeErrorMessage(error, 'Error al iniciar sesión con Google', {
          401: 'Token de Google inválido o expirado',
          403: 'Cuenta pendiente de verificación o suspendida.',
        })
      );
    }
  },

  register: async (data: RegisterInput) => {
    try {
      const payload: Record<string, string> = {
        email: data.email,
        password: data.password,
        name: data.name,
      };
      if (data.phone && data.phone.trim()) {
        payload.phone = data.phone.trim();
      }
      if (data.role) {
        payload.role = data.role;
      }
      if (data.sub_role) {
        payload.sub_role = data.sub_role;
      }

      const response = await api.post(API_ROUTES.auth.register, payload);
      const maybeUser = response.data?.user as User | undefined;
      const maybeToken = response.data?.token as string | undefined;
      const maybeRefresh = response.data?.refresh_token as string | undefined;

      if (maybeUser && maybeToken) {
        await setSessionTokens(maybeToken, maybeRefresh);
        set({
          user: maybeUser,
          roles: extractRoles(maybeUser),
          token: maybeToken,
          isAuthenticated: true,
          isLoading: false,
        });
        return {
          message: response.data?.message || 'Cuenta creada correctamente.',
          autoLoggedIn: true,
        };
      }

      const registerMsg =
        response.data?.message ||
        'Si los datos son correctos, recibirás un correo de confirmación.';

      // Backend returns 202 without token; automatically log in with same credentials
      try {
        const loginRes = await api.post(API_ROUTES.auth.login, {
          email: data.email,
          password: data.password,
        });
        const { user, token, refresh_token } = loginRes.data;
        await setSessionTokens(token, refresh_token);
        useSubscriptionStore.getState().setExpiredAlert(null);
        set({
          user,
          roles: extractRoles(user),
          token,
          isAuthenticated: true,
          isLoading: false,
        });
        return {
          message: 'Cuenta creada e iniciada correctamente.',
          autoLoggedIn: true,
        };
      } catch (loginErr: unknown) {
        const loginStatus = (loginErr as { response?: { status?: number } })?.response?.status;
        if (loginStatus === 403) {
          return {
            message: getSafeErrorMessage(
              loginErr,
              'Te enviamos un código de 6 dígitos a tu correo para activar tu cuenta.'
            ),
            autoLoggedIn: false,
            requiresEmailVerification: true,
          };
        }
        return {
          message: registerMsg,
          autoLoggedIn: false,
          requiresEmailVerification: true,
        };
      }
    } catch (error: unknown) {
      throw new Error(
        getSafeErrorMessage(error, 'Error al registrarse', {
          409: 'No se pudo completar el registro con esos datos.',
          422: 'Revisa los datos del formulario e inténtalo de nuevo.',
        })
      );
    }
  },

  verifyEmail: async (email: string, code: string) => {
    try {
      const response = await api.post(API_ROUTES.auth.verifyEmail, {
        email: email.trim().toLowerCase(),
        code: code.trim(),
      });
      return {
        verified: Boolean(response.data?.verified ?? true),
        message: response.data?.message || 'Correo verificado correctamente.',
      };
    } catch (error: unknown) {
      throw new Error(
        getSafeErrorMessage(error, 'Código de verificación inválido o expirado', {
          400: 'El código es incorrecto o ya expiró. Solicita uno nuevo.',
          422: 'Ingresa un código válido de 6 dígitos.',
        })
      );
    }
  },

  resendVerification: async (email: string) => {
    try {
      const response = await api.post(API_ROUTES.auth.resendVerification, {
        email: email.trim().toLowerCase(),
      });
      return {
        message:
          response.data?.message ||
          'Te enviamos un nuevo código de verificación a tu correo.',
      };
    } catch (error: unknown) {
      throw new Error(
        getSafeErrorMessage(error, 'No se pudo reenviar el código de verificación')
      );
    }
  },

  switchRole: async (role: SelfServiceRole | UserRole, subRole?: string) => {
    try {
      const payload: Record<string, string> = { role };
      if (subRole) {
        payload.sub_role = subRole;
      }
      const response = await api.post(API_ROUTES.auth.switchRole, payload);
      const { user, token, refresh_token } = response.data;
      await setSessionTokens(token, refresh_token);
      queryClient.clear();
      useSubscriptionStore.getState().notifyChanged();
      set({
        user,
        roles: extractRoles(user),
        token,
        isAuthenticated: true,
        isLoading: false,
      });
      return user as User;
    } catch (error: unknown) {
      throw new Error(
        getSafeErrorMessage(error, 'No se pudo cambiar de rol', {
          400: 'No puedes activar este rol en este momento.',
          403: 'Tu cuenta no tiene permisos para este rol.',
        })
      );
    }
  },

  logout: async () => {
    try {
      const refreshToken = await getRefreshToken();
      const headers =
        Platform.OS !== 'web' && refreshToken
          ? { 'X-Refresh-Token': refreshToken }
          : undefined;
      await api.post(API_ROUTES.auth.logout, {}, { headers });
    } catch {
      // Ignore network/revocation errors during logout
    }
    if (Platform.OS !== 'web') {
      try {
        if (GoogleSignin.hasPreviousSignIn()) {
          await GoogleSignin.signOut();
        }
      } catch {
        // Ignore if Google Sign-In wasn't configured or had no active session
      }
    }
    await removeToken();
    queryClient.clear();
    useSubscriptionStore.getState().setExpiredAlert(null);
    set({
      user: null,
      roles: [],
      token: null,
      isAuthenticated: false,
      isLoading: false,
      pendingOnboarding: false,
    });
  },

  checkAuth: async () => {
    set({ isLoading: true });
    try {
      let token = await getToken();
      if (!token) {
        const storedRefresh = await getRefreshToken();
        if (storedRefresh) {
          token = await refreshSessionToken();
        }
      }
      if (!token) {
        set({
          user: null,
          roles: [],
          token: null,
          isLoading: false,
          isAuthenticated: false,
        });
        return;
      }

      const response = await api.get<User>(API_ROUTES.auth.me);
      const latestToken = (await getToken()) || token;
      set({
        user: response.data,
        roles: extractRoles(response.data),
        token: latestToken,
        isAuthenticated: true,
        isLoading: false,
      });
    } catch {
      await removeToken();
      set({
        user: null,
        roles: [],
        token: null,
        isAuthenticated: false,
        isLoading: false,
      });
    }
  },

  updateUser: (user: User) => {
    set({ user, roles: extractRoles(user) });
  },

  forgotPassword: async (email: string) => {
    try {
      await api.post(API_ROUTES.auth.forgotPassword, { email });
    } catch (error: unknown) {
      throw new Error(getSafeErrorMessage(error, 'No se pudo enviar el correo de recuperación'));
    }
  },

  resetPassword: async (token: string, newPassword: string) => {
    try {
      const response = await api.post(API_ROUTES.auth.resetPassword, {
        token,
        new_password: newPassword,
      });
      return {
        message: response.data?.message || 'Contraseña actualizada correctamente',
      };
    } catch (error: unknown) {
      throw new Error(
        getSafeErrorMessage(error, 'No se pudo restablecer la contraseña', {
          400: 'El enlace o token de recuperación es inválido o expiró.',
          422: 'La contraseña no cumple con los requisitos de seguridad.',
        })
      );
    }
  },

  refreshUser: async () => {
    try {
      const response = await api.get<User>(API_ROUTES.auth.me);
      set({ user: response.data, roles: extractRoles(response.data) });
    } catch {
      // noop: refresh silencioso
    }
  },
}));

setUnauthorizedHandler(async () => {
  queryClient.clear();
  useSubscriptionStore.getState().setExpiredAlert(null);
  useAuthStore.setState({
    user: null,
    roles: [],
    token: null,
    isAuthenticated: false,
    isLoading: false,
  });
});

setSubscriptionRequiredHandler((detail: string) => {
  useSubscriptionStore.getState().setExpiredAlert(detail);
});
