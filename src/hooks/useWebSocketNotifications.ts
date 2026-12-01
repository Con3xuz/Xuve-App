/**
 * useWebSocketNotifications
 *
 * Conecta al endpoint WS /ws/notifications?token=<JWT> y expone los
 * eventos de servidor como un array reactivo. El hook reconecta
 * automáticamente con back-off exponencial si la conexión se cae.
 *
 * Uso:
 *   const { events, isConnected } = useWebSocketNotifications();
 */

import { useEffect, useRef, useState, useCallback } from 'react';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const DEFAULT_BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL || 'http://localhost:8001';
const ACCESS_TOKEN_KEY = 'omni_access_token';
const MAX_RECONNECT_DELAY_MS = 30_000;
const INITIAL_RECONNECT_DELAY_MS = 1_000;

export interface WsNotificationEvent {
  event: string;
  title?: string;
  body?: string;
  data?: Record<string, unknown>;
  timestamp?: string;
}

interface UseWebSocketNotificationsResult {
  events: WsNotificationEvent[];
  isConnected: boolean;
  clearEvents: () => void;
}

function buildWsUrl(token: string): string {
  const base = DEFAULT_BACKEND_URL.replace(/\/+$/, '').replace(/^http/, 'ws');
  return `${base}/ws/notifications?token=${encodeURIComponent(token)}`;
}

export function useWebSocketNotifications(): UseWebSocketNotificationsResult {
  const [events, setEvents] = useState<WsNotificationEvent[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectDelay = useRef(INITIAL_RECONNECT_DELAY_MS);
  const isMounted = useRef(true);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearEvents = useCallback(() => setEvents([]), []);

  const connect = useCallback(async () => {
    if (!isMounted.current) return;
    if (Platform.OS === 'web') return; // WebSocket on web uses browser WS — skip for now

    let token: string | null = null;
    try {
      token = await SecureStore.getItemAsync(ACCESS_TOKEN_KEY);
    } catch {
      return;
    }
    if (!token) return;

    const url = buildWsUrl(token);
    const ws = new WebSocket(url);
    wsRef.current = ws;

    ws.onopen = () => {
      if (!isMounted.current) { ws.close(); return; }
      setIsConnected(true);
      reconnectDelay.current = INITIAL_RECONNECT_DELAY_MS;
    };

    ws.onmessage = (e) => {
      if (!isMounted.current) return;
      try {
        const payload: WsNotificationEvent = JSON.parse(e.data);
        if (payload.event === 'ping' || payload.event === 'connected') return;
        setEvents((prev) => [payload, ...prev].slice(0, 50)); // keep last 50
      } catch { /* malformed frame — ignore */ }
    };

    ws.onerror = () => {
      setIsConnected(false);
    };

    ws.onclose = (e) => {
      if (!isMounted.current) return;
      setIsConnected(false);
      wsRef.current = null;

      // 4001 = Unauthorized — don't reconnect (token invalid/expired)
      if (e.code === 4001) return;

      // Exponential back-off
      const delay = Math.min(reconnectDelay.current, MAX_RECONNECT_DELAY_MS);
      reconnectDelay.current = Math.min(delay * 2, MAX_RECONNECT_DELAY_MS);
      reconnectTimer.current = setTimeout(() => {
        if (isMounted.current) connect();
      }, delay);
    };
  }, []);

  useEffect(() => {
    isMounted.current = true;
    connect();

    return () => {
      isMounted.current = false;
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
      if (wsRef.current) {
        wsRef.current.onclose = null; // prevent reconnect on deliberate close
        wsRef.current.close();
      }
    };
  }, [connect]);

  return { events, isConnected, clearEvents };
}
