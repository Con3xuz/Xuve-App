export { BACKEND_URL } from '../config/backend';

export {
  default as apiClient,
  getToken,
  getRefreshToken,
  setToken,
  setSessionTokens,
  removeToken,
  setUnauthorizedHandler,
  setSubscriptionRequiredHandler,
  refreshSessionToken,
} from '../lib/api';

export {
  API_ROUTES,
  normalizeServiceStatus,
  normalizeMarketOrderStatus,
  type CanonicalServiceStatus,
  type CanonicalMarketOrderStatus,
} from '../lib/api-contract';
