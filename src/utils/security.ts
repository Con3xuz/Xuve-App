type StatusMessageMap = Partial<Record<number, string>>;

const CONTROL_CHARS = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/;
const ALLOWED_URL_SCHEMES = new Set(['http:', 'https:']);

function getResponseStatus(error: unknown): number | undefined {
  return (error as { response?: { status?: number } })?.response?.status;
}

function stripValueErrorPrefix(msg: string): string {
  return msg.replace(/^Value error,\s*/i, '').trim();
}

function sanitizeDetailText(raw: string): string {
  const cleaned = stripValueErrorPrefix(raw.replace(CONTROL_CHARS, ' '));
  return cleaned;
}

function extractBackendDetail(error: unknown): string | null {
  const data = (error as { response?: { data?: unknown } })?.response?.data as
    | { detail?: unknown; message?: unknown }
    | undefined;
  if (!data) return null;

  if (typeof data.detail === 'string') {
    const cleaned = sanitizeDetailText(data.detail);
    return cleaned || null;
  }

  if (Array.isArray(data.detail) && data.detail.length > 0) {
    const first = data.detail[0] as { msg?: unknown } | string | undefined;
    if (typeof first === 'string') {
      const cleaned = sanitizeDetailText(first);
      return cleaned || null;
    }
    if (first && typeof first === 'object' && typeof first.msg === 'string') {
      const cleaned = sanitizeDetailText(first.msg);
      return cleaned || null;
    }
  }

  if (typeof data.message === 'string') {
    const cleaned = sanitizeDetailText(data.message);
    return cleaned || null;
  }

  return null;
}

function isNetworkOrTimeoutError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as {
    response?: unknown;
    request?: unknown;
    code?: string;
    message?: string;
  };
  if (err.response) return false;
  if (
    err.code === 'ECONNABORTED' ||
    err.code === 'ERR_NETWORK' ||
    err.code === 'ETIMEDOUT' ||
    err.message === 'Network Error' ||
    Boolean(err.request)
  ) {
    return true;
  }
  return false;
}

export function getSafeErrorMessage(
  error: unknown,
  fallback: string,
  statusMessages: StatusMessageMap = {},
): string {
  if (isNetworkOrTimeoutError(error)) {
    return 'No se pudo conectar con el servidor. Verifica tu conexión';
  }

  const status = getResponseStatus(error);
  if (status === 429) {
    return statusMessages[429] || 'Demasiados intentos, espera un momento';
  }

  const backendDetail = extractBackendDetail(error);
  if (status === 402) {
    return (
      backendDetail ||
      statusMessages[402] ||
      'Suscripción de 24h vencida. Activa tu pase para continuar operando.'
    );
  }

  if (backendDetail) {
    return backendDetail;
  }

  if (status && statusMessages[status]) {
    return statusMessages[status] as string;
  }

  if (error instanceof Error && error.message && error.message.trim()) {
    return error.message.trim();
  }

  return fallback;
}

export function safeRenderableUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (CONTROL_CHARS.test(trimmed) || /[<>\s]/.test(trimmed)) return null;
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//') || trimmed.includes('\\')) return null;
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    return ALLOWED_URL_SCHEMES.has(parsed.protocol) ? trimmed : null;
  } catch {
    return null;
  }
}
