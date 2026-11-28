"use client";

import React, { useState, useEffect } from "react";
import {
  AiConfig,
  AiProvider,
  AI_PROVIDER_PRESETS,
  loadStoredAiConfig,
  saveStoredAiConfig,
  getDefaultAiConfig,
  hasEffectiveAiCredentials,
} from "@/types/aiConfig";
import {
  Sparkles,
  X,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  ExternalLink,
  Cpu,
  Zap,
  RotateCcw,
  Check,
} from "lucide-react";

interface AiConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfigUpdated?: (config: AiConfig) => void;
}

export const AiConfigModal: React.FC<AiConfigModalProps> = ({
  isOpen,
  onClose,
  onConfigUpdated,
}) => {
  const [config, setConfig] = useState<AiConfig>(() => getDefaultAiConfig());
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    msg: string;
    latencyMs?: number;
  } | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);

  useEffect(() => {
    if (isOpen) {
      const stored = loadStoredAiConfig();
      setConfig({
        ...stored,
        enabled: hasEffectiveAiCredentials(stored) ? stored.enabled : false,
      });
      setTestResult(null);
      setSaveSuccess(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const activePreset = AI_PROVIDER_PRESETS[config.provider];

  const handleSelectProvider = (provider: AiProvider) => {
    const preset = AI_PROVIDER_PRESETS[provider];
    setConfig((prev) => {
      const nextBaseUrl = preset.defaultBaseUrl;
      const canEnable = hasEffectiveAiCredentials({ apiKey: prev.apiKey, baseUrl: nextBaseUrl });
      return {
        ...prev,
        provider,
        baseUrl: nextBaseUrl,
        model: preset.defaultModel,
        enabled: canEnable ? prev.enabled : false,
      };
    });
    setTestResult(null);
  };

  const handleTestConnection = async () => {
    if (!config.apiKey.trim() && !config.baseUrl.includes("localhost") && !config.baseUrl.includes("127.0.0.1")) {
      setTestResult({
        ok: false,
        msg: "请先输入 API Key 密钥",
      });
      return;
    }

    setTesting(true);
    setTestResult(null);

    try {
      const res = await fetch("/api/ai/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          apiKey: config.apiKey,
          baseUrl: config.baseUrl,
          model: config.model,
        }),
      });

      const data = await res.json();
      if (data.ok) {
        setTestResult({
          ok: true,
          msg: `连接成功！接口延迟: ${data.latencyMs}ms，模型: ${data.model}`,
          latencyMs: data.latencyMs,
        });
      } else {
        setTestResult({
          ok: false,
          msg: data.error || "连接失败，请检查 API Key 或 Base URL",
        });
      }
    } catch (err: any) {
      setTestResult({
        ok: false,
        msg: err.message || "网络请求异常",
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = () => {
    const normalized: AiConfig = {
      ...config,
      enabled: hasEffectiveAiCredentials(config) ? config.enabled : false,
    };
    saveStoredAiConfig(normalized);
    onConfigUpdated?.(normalized);
    setSaveSuccess(true);
    setTimeout(() => {
      onClose();
    }, 600);
  };

  const handleClear = () => {
    const emptyConfig: AiConfig = {
      ...getDefaultAiConfig(),
      apiKey: "",
      enabled: false,
    };
    setConfig(emptyConfig);
    saveStoredAiConfig(emptyConfig);
    onConfigUpdated?.(emptyConfig);
    setTestResult(null);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-config-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-xl w-full p-6 sm:p-7 relative overflow-hidden animate-scale-in"
      >
        {/* Header */}
        <div className="flex items-start justify-between pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-md shadow-blue-500/20">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 id="ai-config-modal-title" className="text-base font-bold text-slate-900 flex items-center gap-2">
                <span>AI 智能高精度题目识别配置</span>
                <span className="px-2 py-0.5 bg-blue-50 text-blue-700 text-[11px] font-semibold rounded-full border border-blue-200">
                  准确率 99%+
                </span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                支持 Google Antigravity (Gemini)、DeepSeek、OpenAI 等主流大模型，自动攻克换行断句与复杂排版
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="关闭弹窗"
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body Content */}
        <div className="py-5 space-y-5 max-h-[75vh] overflow-y-auto pr-1">
          {/* 1. Toggle enable */}
          <div className="flex items-center justify-between p-3.5 bg-slate-50 rounded-2xl border border-slate-200">
            <div className="flex items-center gap-2.5">
              <Cpu className="w-4 h-4 text-blue-600" />
              <div>
                <span className="text-xs font-bold text-slate-800">启用 AI 智能识别试卷</span>
                <p className="text-[11px] text-slate-400">
                  {hasEffectiveAiCredentials(config)
                    ? "开启后优先使用 AI 大模型解析，若异常将自动回退规则引擎"
                    : "请先在下方填写有效 API Key（或配置本地模型地址）后再开启"}
                </p>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={config.enabled}
                onChange={(e) => {
                  const checked = e.target.checked;
                  if (checked && !hasEffectiveAiCredentials(config)) {
                    setTestResult({
                      ok: false,
                      msg: "请先填写有效的 API Key 或本地模型地址后再启用 AI 识别。",
                    });
                    return;
                  }
                  setConfig({ ...config, enabled: checked });
                }}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-200 border border-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600 peer-checked:border-blue-600"></div>
            </label>
          </div>

          {/* 2. Provider Selection Tabs */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-2">选择模型服务商：</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {(Object.keys(AI_PROVIDER_PRESETS) as AiProvider[]).map((prov) => {
                const preset = AI_PROVIDER_PRESETS[prov];
                const isSelected = config.provider === prov;
                return (
                  <button
                    key={prov}
                    type="button"
                    onClick={() => handleSelectProvider(prov)}
                    className={`p-2.5 rounded-xl border text-left transition flex flex-col justify-between relative ${
                      isSelected
                        ? "border-blue-600 bg-blue-50/60 ring-2 ring-blue-500/20 text-blue-950 shadow-xs"
                        : "border-slate-200 hover:border-slate-300 bg-white text-slate-700 hover:bg-slate-50/50"
                    }`}
                  >
                    {preset.recommended && (
                      <span className="absolute top-1 right-1 px-1.5 py-0.2 bg-amber-400 text-slate-900 font-bold text-[9px] rounded-full">
                        荐
                      </span>
                    )}
                    <span className="text-xs font-bold leading-tight line-clamp-1">{preset.name}</span>
                    <span className="text-[10px] text-slate-400 font-mono mt-1 truncate">{preset.defaultModel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. API Key Input */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <span>API Key 密钥：</span>
                {activePreset.docUrl && (
                  <a
                    href={activePreset.docUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[11px] text-blue-600 hover:underline inline-flex items-center gap-0.5 font-normal"
                  >
                    <span>获取密钥</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </label>
              <button
                type="button"
                onClick={() => setShowKey(!showKey)}
                className="text-[11px] text-slate-400 hover:text-slate-600 flex items-center gap-1"
              >
                {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{showKey ? "隐藏" : "显示"}</span>
              </button>
            </div>
            <div className="relative">
              <input
                type={showKey ? "text" : "password"}
                value={config.apiKey}
                onChange={(e) => {
                  const nextKey = e.target.value;
                  setConfig((prev) => {
                    const nextBase = prev.baseUrl;
                    const hadKey = Boolean(prev.apiKey.trim());
                    const hasKey = Boolean(nextKey.trim());
                    const hasLocal = hasEffectiveAiCredentials({ apiKey: nextKey, baseUrl: nextBase });
                    return {
                      ...prev,
                      apiKey: nextKey,
                      enabled: !hadKey && hasKey ? true : !hasLocal ? false : prev.enabled,
                    };
                  });
                }}
                placeholder={activePreset.placeholderKey}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs font-mono text-slate-900 bg-white"
              />
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              密钥仅保存在您本地浏览器（localStorage），不会上传至任何第三方服务器。
            </p>

            {config.provider === "antigravity" && (
              <div className="mt-2 p-2.5 bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200/80 rounded-xl text-xs text-blue-900 flex items-start gap-2">
                <Sparkles className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <div className="leading-relaxed text-[11px]">
                  <strong>Google Gemini 说明：</strong>
                  支持官方 OpenAI 兼容接口（推荐 <strong>Gemini 2.5 Flash / Pro</strong>），具备超长上下文与高精度公式解析能力。点击上方「获取密钥」前往 Google AI Studio 即可获取 API Key（以 AIza 开头）。
                </div>
              </div>
            )}
          </div>

          {/* 4. Base URL & Model Name (Advanced) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">接口 Base URL：</label>
              <input
                type="text"
                value={config.baseUrl}
                onChange={(e) => setConfig({ ...config, baseUrl: e.target.value })}
                placeholder="https://..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs font-mono text-slate-800"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-bold text-slate-700">模型名称 (Model)：</label>
                {config.provider === "antigravity" && (
                  <span className="text-[10px] text-blue-600 font-medium">推荐使用 gemini-2.5-flash</span>
                )}
              </div>
              <input
                type="text"
                value={config.model}
                onChange={(e) => setConfig({ ...config, model: e.target.value })}
                placeholder="gemini-2.5-flash / deepseek-chat"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs font-mono text-slate-800"
              />
              {/* Quick model tags */}
              {config.provider === "antigravity" && (
                <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                  <span className="text-[10px] text-slate-400">快速切换:</span>
                  {[
                    { label: "gemini-2.5-flash (稳定推荐)", value: "gemini-2.5-flash" },
                    { label: "gemini-2.5-pro (高精度)", value: "gemini-2.5-pro" },
                    { label: "gemini-2.0-flash", value: "gemini-2.0-flash" },
                  ].map((m) => (
                    <button
                      key={m.value}
                      type="button"
                      onClick={() => setConfig({ ...config, model: m.value })}
                      className={`text-[10px] px-2 py-0.5 rounded-md border font-mono transition ${
                        config.model === m.value
                          ? "bg-blue-600 text-white border-blue-600 font-semibold shadow-xs"
                          : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              )}
              {config.provider === "deepseek" && (
                <div className="flex flex-col gap-1.5 mt-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] text-slate-400">快速切换:</span>
                    {[
                      { label: "deepseek-chat (试卷解析专属推荐 · 极速/全题量)", value: "deepseek-chat" },
                      { label: "deepseek-reasoner (R1推理模型/易截断)", value: "deepseek-reasoner" },
                    ].map((m) => (
                      <button
                        key={m.value}
                        type="button"
                        onClick={() => setConfig({ ...config, model: m.value })}
                        className={`text-[10px] px-2 py-0.5 rounded-md border font-mono transition cursor-pointer ${
                          config.model === m.value
                            ? "bg-blue-600 text-white border-blue-600 font-semibold shadow-xs"
                            : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                  <p className="text-[10px] text-amber-600 leading-tight">
                    💡 提示：试卷结构化提取请务必使用 <strong>deepseek-chat (V3)</strong>；deepseek-reasoner (R1) 思考过程会严重挤占输出 Token，极易在十几题后被强行截断。
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* 5. Connection Test Feedback */}
          {testResult && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-start gap-2 animate-fade-in ${
                testResult.ok
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                  : "bg-red-50 border-red-200 text-red-800"
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
              )}
              <span className="leading-relaxed">{testResult.msg}</span>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleTestConnection}
              disabled={testing}
              className="px-3.5 py-2 text-xs font-bold rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 transition flex items-center gap-1.5 disabled:opacity-50"
            >
              <Zap className="w-3.5 h-3.5 text-amber-500" />
              <span>{testing ? "测试中..." : "测试连接"}</span>
            </button>

            {config.apiKey && (
              <button
                type="button"
                onClick={handleClear}
                className="px-2.5 py-2 text-xs text-slate-400 hover:text-red-600 rounded-xl hover:bg-red-50 transition"
                title="清空已存密钥"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-xl transition"
            >
              取消
            </button>

            <button
              type="button"
              onClick={handleSave}
              className="px-5 py-2 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-md shadow-blue-500/20 transition flex items-center gap-1.5"
            >
              {saveSuccess ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>已保存</span>
                </>
              ) : (
                <span>保存配置</span>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AiConfigModal;
