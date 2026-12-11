export { BACKEND_URL } from '../config/backend';

export {
  default as apiClient,
  getToken,
  setToken,
  setSessionTokens,
  removeToken,
  setUnauthorizedHandler,
  refreshSessionToken,
} from '../lib/api';

export {
  API_ROUTES,
  normalizeServiceStatus,
  normalizeMarketOrderStatus,
  type CanonicalServiceStatus,
  type CanonicalMarketOrderStatus,
} from '../lib/api-contract';
