import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import api, {
  setSessionTokens,
  removeToken,
  getToken,
  refreshSessionToken,
  setUnauthorizedHandler,
} from '../lib/api';
import { API_ROUTES } from '../lib/api-contract';
import type { User } from '../entities/user';
import { getSafeErrorMessage } from '../utils/security';

const ROLE_CHOSEN_KEY_PREFIX = 'xuve_role_chosen_';

async function resolveRoleChosen(user: User | null | undefined): Promise<boolean> {
  if (!user?.user_id) return false;
  if (user.role && user.role !== 'cliente') {
    return true;
  }
  try {
    const saved = await AsyncStorage.getItem(`${ROLE_CHOSEN_KEY_PREFIX}${user.user_id}`);
    return saved === '1';
  } catch {
    return false;
  }
}

interface AuthState {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  roleChosen: boolean;

  // Actions
  login: (email: string, password: string) => Promise<void>;
  loginWithGoogle: (idToken: string) => Promise<void>;
  register: (data: { email: string; password: string; name: string; phone: string }) => Promise<{ message: string }>;
  switchRole: (role: 'cliente' | 'conductor') => Promise<void>;
  logout: () => Promise<void>;
  checkAuth: () => Promise<void>;
  updateUser: (user: User) => void;
  refreshUser: () => Promise<void>;
  forgotPassword: (email: string) => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  token: null,
  isLoading: true,
  isAuthenticated: false,
  roleChosen: false,

  login: async (email: string, password: string) => {
    try {
      const response = await api.post(API_ROUTES.auth.login, { email, password });
      const { user, token } = response.data;
      await setSessionTokens(token);
      const roleChosen = await resolveRoleChosen(user);
      set({ user, token, isAuthenticated: true, isLoading: false, roleChosen });
    } catch (error: unknown) {
      throw new Error(
        getSafeErrorMessage(error, 'Error al iniciar sesión', {
          401: 'Email o contraseña incorrectos',
          403: 'Cuenta pendiente de verificación. Revisa tu correo.',
          422: 'Revisa el correo y la contraseña e inténtalo de nuevo.',
        })
      );
    }
  },

  loginWithGoogle: async (idToken: string) => {
    try {
      const response = await api.post(API_ROUTES.auth.googleSession, { session_id: idToken });
      const { user, token } = response.data;
      await setSessionTokens(token);
      const roleChosen = await resolveRoleChosen(user);
      set({ user, token, isAuthenticated: true, isLoading: false, roleChosen });
    } catch (error: unknown) {
      throw new Error(
        getSafeErrorMessage(error, 'Error al iniciar sesión con Google', {
          401: 'Token de Google inválido o expirado',
          403: 'Cuenta pendiente de verificación.',
        })
      );
    }
  },

  register: async (data) => {
    try {
      const payload = {
        email: data.email,
        password: data.password,
        name: data.name,
        phone: data.phone,
      };
      const response = await api.post(API_ROUTES.auth.register, payload);
      const maybeUser = response.data?.user;
      const maybeToken = response.data?.token;
      if (maybeUser && maybeToken) {
        await setSessionTokens(maybeToken);
        set({ user: maybeUser, token: maybeToken, isAuthenticated: true, isLoading: false });
      }
      return {
        message:
          response.data?.message ||
          'Si los datos son correctos, recibirás un correo de confirmación.',
      };
    } catch (error: unknown) {
      throw new Error(
        getSafeErrorMessage(error, 'Error al registrarse', {
          409: 'No se pudo completar el registro con esos datos.',
          422: 'Revisa los datos del formulario e inténtalo de nuevo.',
        })
      );
    }
  },

  switchRole: async (role: 'cliente' | 'conductor') => {
    try {
      const response = await api.post(API_ROUTES.auth.switchRole, { role });
      const { user, token } = response.data;
      if (token) {
        await setSessionTokens(token);
      }
      if (user?.user_id) {
        await AsyncStorage.setItem(`${ROLE_CHOSEN_KEY_PREFIX}${user.user_id}`, '1').catch(() => {});
      }
      set({ user, token: token ?? null, roleChosen: true });
    } catch (error: unknown) {
      throw new Error(getSafeErrorMessage(error, 'No se pudo configurar el rol'));
    }
  },

  logout: async () => {
    try {
      await api.post(API_ROUTES.auth.logout);
    } catch {
      // Ignore errors
    }
    await removeToken();
    set({ user: null, token: null, isAuthenticated: false, isLoading: false, roleChosen: false });
  },

  checkAuth: async () => {
    set({ isLoading: true });
    try {
      let token = await getToken();
      if (!token) {
        token = await refreshSessionToken();
      }
      if (!token) {
        set({ user: null, token: null, isLoading: false, isAuthenticated: false });
        return;
      }

      const response = await api.get(API_ROUTES.auth.me);
      const roleChosen = await resolveRoleChosen(response.data);
      set({
        user: response.data,
        token,
        isAuthenticated: true,
        isLoading: false,
        roleChosen,
      });
    } catch {
      await removeToken();
      set({ user: null, token: null, isAuthenticated: false, isLoading: false });
    }
  },

  updateUser: (user: User) => {
    set({ user });
  },

  forgotPassword: async (email: string) => {
    try {
      await api.post(API_ROUTES.auth.forgotPassword, { email });
    } catch (error: unknown) {
      throw new Error(getSafeErrorMessage(error, 'No se pudo enviar el correo de recuperación'));
    }
  },

  refreshUser: async () => {
    try {
      const response = await api.get(API_ROUTES.auth.me);
      set({ user: response.data });
    } catch {
      // noop: refresh silencioso
    }
  },
}));

setUnauthorizedHandler(async () => {
  useAuthStore.setState({
    user: null,
    token: null,
    isAuthenticated: false,
    isLoading: false,
  });
});
