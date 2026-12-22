import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const KEY_PREFIX = 'xuve_rated_services_';

export async function getLocalRatedServiceIds(userId: string): Promise<Set<string>> {
  const key = `${KEY_PREFIX}${userId}`;
  try {
    const raw =
      Platform.OS === 'web'
        ? typeof window !== 'undefined'
          ? window.localStorage.getItem(key)
          : null
        : await SecureStore.getItemAsync(key);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

export async function markLocalServiceRated(userId: string, serviceId: string): Promise<void> {
  const key = `${KEY_PREFIX}${userId}`;
  try {
    const current = await getLocalRatedServiceIds(userId);
    current.add(serviceId);
    const serialized = JSON.stringify(Array.from(current).slice(-100));
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(key, serialized);
      }
    } else {
      await SecureStore.setItemAsync(key, serialized);
    }
  } catch {
    // Ignore storage errors
  }
}
