import axios, { AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

import { API_ROUTES } from './api-contract';

const ACCESS_TOKEN_STORAGE_KEY = 'omni_access_token';
const REQUEST_TIMEOUT_MS = 15000;
const DEFAULT_BACKEND_URL = 'http://localhost:8001';

type UnauthorizedHandler = () => void | Promise<void>;
type RetryableRequestConfig = InternalAxiosRequestConfig & {
  _retry?: boolean;
};

let inMemoryAccessToken: string | null = null;
let unauthorizedHandler: UnauthorizedHandler | null = null;
let refreshInFlight: Promise<string | null> | null = null;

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

async function getStoredAccessToken(): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  return SecureStore.getItemAsync(ACCESS_TOKEN_STORAGE_KEY);
}

async function persistSessionTokens(accessToken: string): Promise<void> {
  if (Platform.OS === 'web') return;
  await SecureStore.setItemAsync(ACCESS_TOKEN_STORAGE_KEY, accessToken);
}

async function clearStoredSessionTokens(): Promise<void> {
  if (Platform.OS === 'web') return;
  await SecureStore.deleteItemAsync(ACCESS_TOKEN_STORAGE_KEY);
}

async function withAuthorization(
  config: InternalAxiosRequestConfig
): Promise<InternalAxiosRequestConfig> {
  const accessToken = inMemoryAccessToken ?? (await getStoredAccessToken());
  if (!accessToken) return config;

  inMemoryAccessToken = accessToken;
  const headers = AxiosHeaders.from(config.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  config.headers = headers;
  return config;
}

const apiBaseUrl = resolveApiBaseUrl();

const api = axios.create({
  baseURL: apiBaseUrl,
  timeout: REQUEST_TIMEOUT_MS,
  withCredentials: true,
});

const refreshClient = axios.create({
  baseURL: apiBaseUrl,
  timeout: REQUEST_TIMEOUT_MS,
  withCredentials: true,
});

async function attemptRefreshTokens(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    try {
      const response = await refreshClient.post(API_ROUTES.auth.refresh, {});
      const nextAccessToken =
        typeof response.data?.token === 'string' ? response.data.token : null;
      if (!nextAccessToken) {
        await removeToken();
        return null;
      }
      await setToken(nextAccessToken);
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
      reqUrl.includes(API_ROUTES.auth.resetPassword);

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
    } else if (status === 401) {
      await removeToken();
      if (unauthorizedHandler) {
        await unauthorizedHandler();
      }
    }
    return Promise.reject(error);
  }
);

export async function setSessionTokens(accessToken: string): Promise<void> {
  inMemoryAccessToken = accessToken;
  await persistSessionTokens(accessToken);
}

export async function setToken(token: string): Promise<void> {
  await setSessionTokens(token);
}

export async function getToken(): Promise<string | null> {
  if (inMemoryAccessToken) return inMemoryAccessToken;
  const token = await getStoredAccessToken();
  inMemoryAccessToken = token;
  return token;
}

export async function removeToken(): Promise<void> {
  inMemoryAccessToken = null;
  await clearStoredSessionTokens();
}

export async function refreshSessionToken(): Promise<string | null> {
  return attemptRefreshTokens();
}

export function setUnauthorizedHandler(handler: UnauthorizedHandler): void {
  unauthorizedHandler = handler;
}

export default api;
