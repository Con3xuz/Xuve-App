type StatusMessageMap = Partial<Record<number, string>>;

const CONTROL_CHARS = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/;
const ALLOWED_URL_SCHEMES = new Set(['http:', 'https:']);

function getResponseStatus(error: unknown): number | undefined {
  return (error as { response?: { status?: number } })?.response?.status;
}

export function getSafeErrorMessage(
  error: unknown,
  fallback: string,
  statusMessages: StatusMessageMap = {}
): string {
  const status = getResponseStatus(error);
  if (status && statusMessages[status]) {
    return statusMessages[status] as string;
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
