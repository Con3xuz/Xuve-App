import { AxiosHeaders, create as createAxiosClient, type InternalAxiosRequestConfig } from 'axios';
import { Alert, Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

import { API_ROUTES } from './api-contract';

const ACCESS_TOKEN_STORAGE_KEY = 'xuve_access_token';
const REFRESH_TOKEN_STORAGE_KEY = 'xuve_refresh_token';
const REQUEST_TIMEOUT_MS = 35000;
const DEFAULT_BACKEND_URL = 'http://localhost:8001';

type UnauthorizedHandler = () => void | Promise<void>;
type SubscriptionRequiredHandler = (detail: string) => void | Promise<void>;
type RetryableRequestConfig = InternalAxiosRequestConfig & {
  _retry?: boolean;
};

let inMemoryAccessToken: string | null = null;
let inMemoryRefreshToken: string | null = null;
let unauthorizedHandler: UnauthorizedHandler | null = null;
let subscriptionRequiredHandler: SubscriptionRequiredHandler | null = null;
let refreshInFlight: Promise<string | null> | null = null;
let last402AlertAt = 0;

function normalizeBaseUrl(rawValue: string): string {
  const trimmed = rawValue.trim().replace(/\/+$/, '');
  return `${trimmed}/api`;
}

function resolveApiBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_BACKEND_URL;
  if (configured && configured.trim().length > 0) {
    return normalizeBaseUrl(configured);
  }
  return normalizeBaseUrl(DEFAULT_BACKEND_URL);
}

function readWebStorage(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeWebStorage(key: string, value: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota/private mode errors
  }
}

function removeWebStorage(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}

async function getStoredItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    return readWebStorage(key);
  }
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

async function setStoredItem(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    writeWebStorage(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function deleteStoredItem(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    removeWebStorage(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

async function withAuthorization(
  config: InternalAxiosRequestConfig
): Promise<InternalAxiosRequestConfig> {
  const accessToken = inMemoryAccessToken ?? (await getStoredItem(ACCESS_TOKEN_STORAGE_KEY));
  if (!accessToken) return config;

  inMemoryAccessToken = accessToken;
  const headers = AxiosHeaders.from(config.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  config.headers = headers;
  return config;
}

const apiBaseUrl = resolveApiBaseUrl();

const api = createAxiosClient({
  baseURL: apiBaseUrl,
  timeout: REQUEST_TIMEOUT_MS,
  withCredentials: true,
});

const refreshClient = createAxiosClient({
  baseURL: apiBaseUrl,
  timeout: REQUEST_TIMEOUT_MS,
  withCredentials: true,
});

async function attemptRefreshTokens(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    try {
      const refreshToken = await getRefreshToken();
      if (!refreshToken && Platform.OS !== 'web') {
        await removeToken();
        return null;
      }

      const headers: Record<string, string> = {};
      if (Platform.OS !== 'web' && refreshToken) {
        // Send X-Refresh-Token header on native; on web, body + cookies avoid CORS preflight rejection
        // because backend CORSMiddleware allow_headers omits X-Refresh-Token.
        headers['X-Refresh-Token'] = refreshToken;
      }

      const body = refreshToken ? { refresh_token: refreshToken } : {};
      const response = await refreshClient.post(API_ROUTES.auth.refresh, body, { headers });
      const nextAccessToken =
        typeof response.data?.token === 'string' ? response.data.token : null;
      const nextRefreshToken =
        typeof response.data?.refresh_token === 'string'
          ? response.data.refresh_token
          : refreshToken;

      if (!nextAccessToken) {
        await removeToken();
        return null;
      }
      await setSessionTokens(nextAccessToken, nextRefreshToken);
      return nextAccessToken;
    } catch {
      await removeToken();
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

api.interceptors.request.use((config) => withAuthorization(config));

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const status = error?.response?.status;
    const originalRequest = error?.config as RetryableRequestConfig | undefined;

    const reqUrl = String(originalRequest?.url || '');
    const isPublicAuthEndpoint =
      reqUrl.includes(API_ROUTES.auth.refresh) ||
      reqUrl.includes(API_ROUTES.auth.login) ||
      reqUrl.includes(API_ROUTES.auth.register) ||
      reqUrl.includes(API_ROUTES.auth.googleSession) ||
      reqUrl.includes(API_ROUTES.auth.forgotPassword) ||
      reqUrl.includes(API_ROUTES.auth.resetPassword) ||
      reqUrl.includes(API_ROUTES.auth.verifyEmail) ||
      reqUrl.includes(API_ROUTES.auth.resendVerification);

    if (status === 402) {
      const rawDetail = error?.response?.data?.detail;
      const detail =
        typeof rawDetail === 'string' && rawDetail.trim()
          ? rawDetail.trim()
          : 'Suscripción de 24h vencida. Activa tu pase para continuar operando.';
      if (subscriptionRequiredHandler) {
        await subscriptionRequiredHandler(detail);
      }
      const now = Date.now();
      if (now - last402AlertAt > 4000) {
        last402AlertAt = now;
        if (Platform.OS !== 'web') {
          Alert.alert('Pase requerido', detail);
        }
      }
      return Promise.reject(error);
    }

    if (
      status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !isPublicAuthEndpoint
    ) {
      originalRequest._retry = true;
      const refreshedAccessToken = await attemptRefreshTokens();
      if (refreshedAccessToken) {
        const headers = AxiosHeaders.from(originalRequest.headers);
        headers.set('Authorization', `Bearer ${refreshedAccessToken}`);
        originalRequest.headers = headers;
        return api(originalRequest);
      }
      if (unauthorizedHandler) {
        await unauthorizedHandler();
      }
    } else if (status === 401 && !isPublicAuthEndpoint) {
      await removeToken();
      if (unauthorizedHandler) {
        await unauthorizedHandler();
      }
    }
    return Promise.reject(error);
  }
);

export async function setSessionTokens(
  accessToken: string,
  refreshToken?: string | null
): Promise<void> {
  inMemoryAccessToken = accessToken;
  await setStoredItem(ACCESS_TOKEN_STORAGE_KEY, accessToken);
  if (typeof refreshToken === 'string' && refreshToken.trim().length > 0) {
    inMemoryRefreshToken = refreshToken;
    await setStoredItem(REFRESH_TOKEN_STORAGE_KEY, refreshToken);
  }
}

export async function setToken(token: string): Promise<void> {
  await setSessionTokens(token);
}

export async function getToken(): Promise<string | null> {
  if (inMemoryAccessToken) return inMemoryAccessToken;
  const token = await getStoredItem(ACCESS_TOKEN_STORAGE_KEY);
  inMemoryAccessToken = token;
  return token;
}

export async function getRefreshToken(): Promise<string | null> {
  if (inMemoryRefreshToken) return inMemoryRefreshToken;
  const refresh = await getStoredItem(REFRESH_TOKEN_STORAGE_KEY);
  inMemoryRefreshToken = refresh;
  return refresh;
}

export async function removeToken(): Promise<void> {
  inMemoryAccessToken = null;
  inMemoryRefreshToken = null;
  await Promise.all([
    deleteStoredItem(ACCESS_TOKEN_STORAGE_KEY),
    deleteStoredItem(REFRESH_TOKEN_STORAGE_KEY),
  ]);
}

export async function refreshSessionToken(): Promise<string | null> {
  return attemptRefreshTokens();
}

export function setUnauthorizedHandler(handler: UnauthorizedHandler): void {
  unauthorizedHandler = handler;
}

export function setSubscriptionRequiredHandler(handler: SubscriptionRequiredHandler): void {
  subscriptionRequiredHandler = handler;
}

export default api;
