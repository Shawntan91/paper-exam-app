export interface ResolvedAiCredentials {
  apiKey?: string;
  baseUrl: string;
  model: string;
  ssrfError?: string;
}

const DEFAULT_GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/openai/';
export const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';

const OFFICIAL_AI_HOSTS = new Set([
  'generativelanguage.googleapis.com',
  'api.deepseek.com',
  'api.openai.com',
  'integrate.api.nvidia.com',
  'dashscope.aliyuncs.com',
  'open.bigmodel.cn',
  'api.moonshot.cn',
]);

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    h === 'localhost' ||
    h === '0.0.0.0' ||
    h === '::1' ||
    h === 'metadata.google.internal' ||
    h.endsWith('.local') ||
    h.endsWith('.internal')
  ) {
    return true;
  }
  // IPv4 private / loopback / link-local ranges
  const ipv4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  // IPv6 ULA / link-local
  if (h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80:')) {
    return true;
  }
  return false;
}

/**
 * Validates client-supplied AI Base URL against SSRF and restricts sending
 * server-side environment API keys only to trusted server/official endpoints.
 */
export function resolveAiCredentials(userConfig?: {
  apiKey?: string;
  baseUrl?: string;
  model?: string;
}): ResolvedAiCredentials {
  const serverKey =
    process.env.AI_API_KEY?.trim() ||
    process.env.ANTIGRAVITY_API_KEY?.trim() ||
    process.env.GEMINI_API_KEY?.trim() ||
    process.env.GOOGLE_API_KEY?.trim() ||
    process.env.OCR_API_KEY?.trim();

  const serverBaseUrl = process.env.AI_BASE_URL?.trim() || DEFAULT_GEMINI_BASE_URL;

  const clientKey = userConfig?.apiKey?.trim() || '';
  const rawClientBase = userConfig?.baseUrl?.trim() || '';
  const rawModel = userConfig?.model?.trim() || '';

  let baseUrl = serverBaseUrl;
  let allowServerKeyFallback = true;

  if (rawClientBase) {
    let parsed: URL;
    try {
      parsed = new URL(rawClientBase);
    } catch {
      return { baseUrl: serverBaseUrl, model: DEFAULT_GEMINI_MODEL, ssrfError: '接口 Base URL 格式无效' };
    }

    const isHttp = parsed.protocol === 'https:' || parsed.protocol === 'http:';
    if (!isHttp) {
      return { baseUrl: serverBaseUrl, model: DEFAULT_GEMINI_MODEL, ssrfError: '仅支持 http/https 接口地址' };
    }

    const host = parsed.hostname.toLowerCase();
    const isDevLocal =
      process.env.NODE_ENV !== 'production' && (host === 'localhost' || host === '127.0.0.1');

    if (isPrivateOrLoopbackHost(host) && !isDevLocal) {
      return {
        baseUrl: serverBaseUrl,
        model: DEFAULT_GEMINI_MODEL,
        ssrfError: '禁止访问内网、回环或云元数据地址',
      };
    }

    if (parsed.protocol === 'http:' && !isDevLocal) {
      return {
        baseUrl: serverBaseUrl,
        model: DEFAULT_GEMINI_MODEL,
        ssrfError: '公网 AI 接口必须使用 HTTPS 协议',
      };
    }

    baseUrl = rawClientBase;
    const normalizedServerHost = (() => {
      try {
        return new URL(serverBaseUrl).hostname.toLowerCase();
      } catch {
        return '';
      }
    })();

    // Never forward server API keys to an arbitrary third-party client baseUrl
    const isTrustedHost = OFFICIAL_AI_HOSTS.has(host) || (normalizedServerHost !== '' && host === normalizedServerHost);
    if (!isTrustedHost || (!clientKey && !OFFICIAL_AI_HOSTS.has(host))) {
      allowServerKeyFallback = false;
    }
    // Even for official hosts, if user explicitly typed a different host than server's configured baseUrl without supplying their own key, don't leak e.g. Gemini key to OpenAI/DeepSeek
    if (normalizedServerHost && host !== normalizedServerHost && !clientKey) {
      allowServerKeyFallback = false;
    }
  }

  const apiKey = clientKey || (allowServerKeyFallback ? serverKey : undefined);

  let model = rawModel || process.env.AI_MODEL?.trim() || '';
  if (!model) {
    model = baseUrl.includes('generativelanguage') ? DEFAULT_GEMINI_MODEL : 'deepseek-chat';
  }
  // Auto-heal legacy non-existent gemini-3.x placeholders to valid gemini-2.5-flash
  if (/^gemini-3\.\d+-flash$/i.test(model)) {
    model = DEFAULT_GEMINI_MODEL;
  }

  return { apiKey, baseUrl, model };
}
