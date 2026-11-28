export type AiProvider = "antigravity" | "deepseek" | "openai" | "nvidia" | "qwen" | "zhipu" | "moonshot" | "custom";

export interface AiConfig {
  enabled: boolean;
  provider: AiProvider;
  apiKey: string;
  baseUrl: string;
  model: string;
}

export interface ProviderPreset {
  name: string;
  provider: AiProvider;
  defaultBaseUrl: string;
  defaultModel: string;
  placeholderKey: string;
  docUrl?: string;
  recommended?: boolean;
}

export const AI_PROVIDER_PRESETS: Record<AiProvider, ProviderPreset> = {
  antigravity: {
    name: "Google Gemini (2.5 Flash / Pro)",
    provider: "antigravity",
    defaultBaseUrl: "https://generativelanguage.googleapis.com/v1beta/openai/",
    defaultModel: "gemini-2.5-flash",
    placeholderKey: "AIzaSy...",
    docUrl: "https://aistudio.google.com/apikey",
    recommended: true,
  },
  deepseek: {
    name: "DeepSeek (深度求索 · 强烈推荐)",
    provider: "deepseek",
    defaultBaseUrl: "https://api.deepseek.com/v1",
    defaultModel: "deepseek-chat",
    placeholderKey: "sk-...",
    docUrl: "https://platform.deepseek.com",
    recommended: true,
  },
  nvidia: {
    name: "NVIDIA NIM (英伟达 API)",
    provider: "nvidia",
    defaultBaseUrl: "https://integrate.api.nvidia.com/v1",
    defaultModel: "z-ai/glm-5.3-flash",
    placeholderKey: "nvapi-...",
    docUrl: "https://build.nvidia.com",
  },
  openai: {
    name: "OpenAI (GPT-4o / 4o-mini)",
    provider: "openai",
    defaultBaseUrl: "https://api.openai.com/v1",
    defaultModel: "gpt-4o-mini",
    placeholderKey: "sk-...",
    docUrl: "https://platform.openai.com",
  },
  qwen: {
    name: "阿里通义千问 (Qwen)",
    provider: "qwen",
    defaultBaseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    defaultModel: "qwen-plus",
    placeholderKey: "sk-...",
    docUrl: "https://bailian.console.aliyun.com",
  },
  zhipu: {
    name: "智谱清言 (GLM-4)",
    provider: "zhipu",
    defaultBaseUrl: "https://open.bigmodel.cn/api/paas/v4",
    defaultModel: "glm-4-flash",
    placeholderKey: "...",
    docUrl: "https://open.bigmodel.cn",
  },
  moonshot: {
    name: "月之暗面 (Kimi)",
    provider: "moonshot",
    defaultBaseUrl: "https://api.moonshot.cn/v1",
    defaultModel: "moonshot-v1-8k",
    placeholderKey: "sk-...",
    docUrl: "https://platform.moonshot.cn",
  },
  custom: {
    name: "自定义 / 本地模型 (Ollama/vLLM/OneAPI)",
    provider: "custom",
    defaultBaseUrl: "http://localhost:11434/v1",
    defaultModel: "qwen2.5",
    placeholderKey: "可选自定义 API Key",
  },
};

const STORAGE_KEY = "paper_exam_ai_config";

export function hasEffectiveAiCredentials(
  cfg?: Partial<Pick<AiConfig, "apiKey" | "baseUrl">> | null
): boolean {
  if (!cfg) return false;
  const key = (cfg.apiKey || "").trim();
  const base = (cfg.baseUrl || "").trim();
  return Boolean(key || base.includes("localhost") || base.includes("127.0.0.1"));
}

export function getDefaultAiConfig(): AiConfig {
  return {
    enabled: false,
    provider: "antigravity",
    apiKey: "",
    baseUrl: AI_PROVIDER_PRESETS.antigravity.defaultBaseUrl,
    model: AI_PROVIDER_PRESETS.antigravity.defaultModel,
  };
}

export function loadStoredAiConfig(): AiConfig {
  if (typeof window === "undefined") {
    return getDefaultAiConfig();
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      // Migrate legacy non-existent gemini-3.x placeholders to valid gemini-2.5-flash
      if (/^gemini-3\.\d+-flash$/i.test(String(parsed.model || ""))) {
        parsed.model = "gemini-2.5-flash";
      }
      const merged: AiConfig = {
        ...getDefaultAiConfig(),
        ...parsed,
      };
      if (!hasEffectiveAiCredentials(merged)) {
        merged.enabled = false;
      }
      return merged;
    }
  } catch (e) {
    console.error("Failed to load AI config from localStorage", e);
  }
  return getDefaultAiConfig();
}

export function saveStoredAiConfig(config: AiConfig): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch (e) {
    console.error("Failed to save AI config to localStorage", e);
  }
}
