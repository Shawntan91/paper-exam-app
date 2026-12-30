"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  X,
  Palette,
  Image as ImageIcon,
  Upload,
  Link as LinkIcon,
  RotateCcw,
  Sliders,
  Check,
  ShieldAlert,
  Moon,
  Sparkles,
  Info,
} from "lucide-react";
import {
  BackgroundSettings,
  PRESET_BACKGROUNDS,
  DEFAULT_BG_SETTINGS,
  getBackgroundSettings,
  saveBackgroundSettings,
  saveUploadedWallpaper,
  getUploadedWallpaper,
  clearUploadedWallpaper,
  resetBackgroundSettings,
} from "@/utils/backgroundStorage";

interface BackgroundSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

// 推荐的高清壁纸样例（含内置超清手帐壁纸与精选自习图）
const SAMPLE_WALLPAPERS = [
  {
    name: "甜美手帐拼贴 (推荐)",
    url: "/wallpapers/sweet_collage.jpg",
  },
  {
    name: "樱桃甜点拼贴",
    url: "/wallpapers/cherry_dessert.jpg",
  },
  {
    name: "无牙仔抱枕拼贴",
    url: "/wallpapers/toothless_plush.jpg",
  },
  {
    name: "舞台球衣拼贴",
    url: "/wallpapers/stage_jersey.jpg",
  },
  {
    name: "黑色写真拼贴",
    url: "/wallpapers/black_look.jpg",
  },
  {
    name: "薰衣草小店拼贴",
    url: "/wallpapers/lavender_boutique.jpg",
  },
  {
    name: "静谧图书馆",
    url: "https://images.unsplash.com/photo-1521587760476-6c12a4b040da?auto=format&fit=crop&w=1920&q=80",
  },
  {
    name: "极简自习书桌",
    url: "https://images.unsplash.com/photo-1499750310107-5fef28a66643?auto=format&fit=crop&w=1920&q=80",
  },
  {
    name: "深邃星空",
    url: "https://images.unsplash.com/photo-1506703719100-a0f3a48c0f86?auto=format&fit=crop&w=1920&q=80",
  },
  {
    name: "晨曦雪山",
    url: "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1920&q=80",
  },
];

export const BackgroundSettingsModal: React.FC<BackgroundSettingsModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [settings, setSettings] = useState<BackgroundSettings>(DEFAULT_BG_SETTINGS);
  const [uploadedPreview, setUploadedPreview] = useState<string | null>(null);
  const [urlInput, setUrlInput] = useState<string>("");
  const [activeTab, setActiveTab] = useState<"preset" | "upload" | "url">("preset");
  const [uploadLoading, setUploadLoading] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2500);
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (isOpen) {
      const s = getBackgroundSettings();
      setSettings(s);
      setUrlInput(s.customUrl || "");
      if (s.type === "custom_image" || s.hasCustomUpload) {
        setActiveTab("upload");
        getUploadedWallpaper().then((img) => {
          setUploadedPreview(img);
        });
      } else if (s.type === "custom_url") {
        setActiveTab("url");
      } else {
        setActiveTab("preset");
      }
    }
  }, [isOpen]);

  if (!isOpen) return null;

  // 1. 选择预设
  const handleSelectPreset = (presetId: string) => {
    const target = PRESET_BACKGROUNDS.find((p) => p.id === presetId);
    const updated: BackgroundSettings = {
      ...settings,
      enabled: presetId !== "default",
      type: "preset",
      presetId,
      // 若选择的是精选手帐壁纸，自动套用专为其调优的适配参数
      ...(target?.category === "wallpaper"
        ? {
            fit: target.recommendedFit || "cover",
            position: target.recommendedPosition || "center",
            maskColor: target.recommendedMaskColor || "light",
            opacityMask:
              target.recommendedMask !== undefined ? target.recommendedMask : 20,
            blur: target.recommendedBlur !== undefined ? target.recommendedBlur : 0,
          }
        : {}),
    };
    setSettings(updated);
    saveBackgroundSettings(updated);
    showToast(`已应用「${target?.name || "主题"}」`);
  };

  // 2. 本地图片上传
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      showToast("请上传有效的图片文件 (JPG / PNG / WebP)");
      return;
    }

    if (file.size > 15 * 1024 * 1024) {
      showToast("图片大小建议在 15MB 以内");
      return;
    }

    setUploadLoading(true);
    const reader = new FileReader();
    reader.onload = async (evt) => {
      const dataUrl = evt.target?.result as string;
      if (!dataUrl) {
        setUploadLoading(false);
        return;
      }
      try {
        await saveUploadedWallpaper(dataUrl);
        setUploadedPreview(dataUrl);

        const updated: BackgroundSettings = {
          ...settings,
          enabled: true,
          type: "custom_image",
          hasCustomUpload: true,
        };
        setSettings(updated);
        saveBackgroundSettings(updated);
        showToast("自定义壁纸已保存并应用！");
      } catch (err) {
        console.error(err);
        showToast("保存图片失败，请重试");
      } finally {
        setUploadLoading(false);
      }
    };
    reader.readAsDataURL(file);
  };

  // 3. 应用网络图片 URL
  const handleApplyUrl = (urlToApply?: string) => {
    const targetUrl = (urlToApply !== undefined ? urlToApply : urlInput).trim();
    if (!targetUrl) {
      showToast("请输入有效的图片 URL 链接");
      return;
    }
    const updated: BackgroundSettings = {
      ...settings,
      enabled: true,
      type: "custom_url",
      customUrl: targetUrl,
    };
    setUrlInput(targetUrl);
    setSettings(updated);
    saveBackgroundSettings(updated);
    showToast("网络壁纸已应用！");
  };

  // 4. 清除上传壁纸
  const handleClearUpload = async () => {
    await clearUploadedWallpaper();
    setUploadedPreview(null);
    const updated: BackgroundSettings = {
      ...settings,
      enabled: false,
      type: "preset",
      presetId: "default",
      hasCustomUpload: false,
    };
    setSettings(updated);
    saveBackgroundSettings(updated);
    showToast("已移除上传的壁纸");
  };

  // 5. 更新滑块值
  const handleUpdateOption = (patch: Partial<BackgroundSettings>) => {
    const updated = { ...settings, ...patch };
    setSettings(updated);
    saveBackgroundSettings(updated);
  };

  const handleUpdateNumber = (key: "opacityMask" | "blur", val: number) => {
    const updated = { ...settings, [key]: val };
    setSettings(updated);
    saveBackgroundSettings(updated);
  };

  // 6. 切换考场开关
  const handleToggleExam = (enable: boolean) => {
    const updated = { ...settings, enableInExam: enable };
    setSettings(updated);
    saveBackgroundSettings(updated);
  };

  // 7. 重置为默认
  const handleReset = async () => {
    await resetBackgroundSettings();
    setSettings(DEFAULT_BG_SETTINGS);
    setUploadedPreview(null);
    setUrlInput("");
    setActiveTab("preset");
    showToast("已恢复默认外观设置");
  };

  return (
    <div role="dialog" aria-modal="true" onClick={onClose} className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div
        className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-slate-50 via-white to-indigo-50/40">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-600 to-purple-600 text-white flex items-center justify-center shadow-md shadow-indigo-500/20">
              <Palette className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 leading-tight">
                网页背景与主题外观
              </h2>
              <p className="text-xs text-slate-500">
                支持纯色护眼、唯美渐变、自定义本地图片与壁纸效果微调
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭外观设置弹窗"
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Toast Notification */}
        {toastMsg && (
          <div className="bg-indigo-600 text-white text-xs py-1.5 px-4 text-center font-medium shadow-inner animate-pulse">
            {toastMsg}
          </div>
        )}

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Tab Selector */}
          <div className="flex p-1 bg-slate-100 rounded-2xl gap-1">
            <button
              type="button"
              onClick={() => setActiveTab("preset")}
              className={`flex-1 py-2 text-xs sm:text-sm font-bold rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === "preset"
                  ? "bg-white text-indigo-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Palette className="w-4 h-4" />
              <span>预设主题 ({PRESET_BACKGROUNDS.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("upload")}
              className={`flex-1 py-2 text-xs sm:text-sm font-bold rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === "upload"
                  ? "bg-white text-indigo-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Upload className="w-4 h-4" />
              <span>本地图片上传</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("url")}
              className={`flex-1 py-2 text-xs sm:text-sm font-bold rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === "url"
                  ? "bg-white text-indigo-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <LinkIcon className="w-4 h-4" />
              <span>网络壁纸 URL</span>
            </button>
          </div>

          {/* TAB 1: 预设主题列表 */}
          {activeTab === "preset" && (
            <div className="space-y-5">
              {/* 1.1 精选高颜值自习壁纸 */}
              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-pink-500" />
                    <span>官方精选手帐壁纸 (内置 2K 超清)</span>
                  </span>
                  <span className="text-[11px] text-pink-600 bg-pink-50 px-2.5 py-0.5 rounded-full font-medium border border-pink-200">
                    自适应氛围光 · 护眼微光已调优
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {PRESET_BACKGROUNDS.filter((p) => p.category === "wallpaper").map(
                    (item) => {
                      const isSelected =
                        settings.type === "preset" && settings.presetId === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelectPreset(item.id)}
                          className={`relative rounded-2xl overflow-hidden border-2 text-left transition-all cursor-pointer group h-32 flex flex-col justify-end p-3 ${
                            isSelected
                              ? "border-pink-500 ring-4 ring-pink-500/20 shadow-lg"
                              : "border-slate-200 hover:border-pink-300 hover:shadow-md"
                          }`}
                        >
                          {/* Background Image Preview */}
                          {item.imageUrl && (
                            <img
                              src={item.imageUrl}
                              alt={item.name}
                              className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition duration-500"
                            />
                          )}
                          {/* Soft overlay gradient */}
                          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-900/30 to-transparent" />

                          {/* Top Badges */}
                          <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between pointer-events-none">
                            <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-white/90 text-pink-700 shadow-xs backdrop-blur-xs">
                              2K 超清自习
                            </span>
                            {isSelected && (
                              <div className="w-5 h-5 rounded-full bg-pink-500 text-white flex items-center justify-center shadow-md">
                                <Check className="w-3.5 h-3.5 stroke-[3]" />
                              </div>
                            )}
                          </div>

                          {/* Bottom Info */}
                          <div className="relative z-10 text-white">
                            <h4 className="text-xs font-bold drop-shadow-sm flex items-center gap-1.5">
                              <span>{item.name}</span>
                              {isSelected && (
                                <span className="text-[9px] bg-pink-500 text-white px-1.5 py-0.2 rounded font-medium">
                                  当前生效
                                </span>
                              )}
                            </h4>
                            <p className="text-[10px] text-slate-200 line-clamp-1 drop-shadow-sm mt-0.5">
                              {item.description}
                            </p>
                          </div>
                        </button>
                      );
                    }
                  )}
                </div>
              </div>

              {/* 1.2 护眼色与唯美渐变 */}
              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    护眼纯色与唯美渐变
                  </span>
                  <span className="text-[11px] text-slate-400">点击即刻全站生效</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {PRESET_BACKGROUNDS.filter((p) => p.category !== "wallpaper").map(
                    (item) => {
                      const isSelected =
                        settings.type === "preset" && settings.presetId === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelectPreset(item.id)}
                          className={`relative p-3 rounded-2xl text-left border-2 transition-all cursor-pointer flex flex-col justify-between h-24 group ${
                            isSelected
                              ? "border-indigo-600 ring-2 ring-indigo-500/20 shadow-md"
                              : "border-slate-200 hover:border-indigo-300 hover:shadow-2xs"
                          }`}
                          style={{
                            background: item.value,
                          }}
                        >
                          <div className="flex items-start justify-between w-full">
                            <span
                              className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                                item.isDark
                                  ? "bg-slate-800/80 text-white"
                                  : "bg-white/80 text-slate-800 shadow-2xs backdrop-blur-xs"
                              }`}
                            >
                              {item.name}
                            </span>
                            {isSelected && (
                              <div className="w-4 h-4 rounded-full bg-indigo-600 text-white flex items-center justify-center shadow-xs">
                                <Check className="w-3 h-3 stroke-[3]" />
                              </div>
                            )}
                          </div>
                          <p
                            className={`text-[10px] leading-snug ${
                              item.isDark ? "text-slate-300" : "text-slate-600"
                            }`}
                          >
                            {item.description}
                          </p>
                        </button>
                      );
                    }
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: 本地图片上传 */}
          {activeTab === "upload" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-slate-800">上传自定义电脑/手机壁纸</h4>
                  <p className="text-[11px] text-slate-500">
                    图片自动保存在浏览器高速 IndexedDB 存储中，安全不上传服务器
                  </p>
                </div>
                {uploadedPreview && (
                  <button
                    type="button"
                    onClick={handleClearUpload}
                    className="text-xs text-rose-600 hover:text-rose-800 font-semibold cursor-pointer"
                  >
                    清除当前壁纸
                  </button>
                )}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileUpload}
                className="hidden"
              />

              {uploadedPreview ? (
                <div className="relative rounded-2xl overflow-hidden border-2 border-indigo-500 shadow-md h-48 bg-slate-900 group">
                  <img
                    src={uploadedPreview}
                    alt="Custom Wallpaper"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition flex items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-4 py-2 bg-white/90 hover:bg-white text-slate-900 text-xs font-bold rounded-xl shadow-lg transition cursor-pointer"
                    >
                      重新上传更换
                    </button>
                  </div>
                  <div className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/60 backdrop-blur-md text-white text-[10px] font-bold">
                    当前生效壁纸
                  </div>
                </div>
              ) : (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-slate-300 hover:border-indigo-500 rounded-2xl p-8 text-center cursor-pointer transition bg-slate-50/50 hover:bg-indigo-50/20"
                >
                  <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto mb-3 shadow-inner">
                    <Upload className="w-6 h-6" />
                  </div>
                  <p className="text-sm font-bold text-slate-700">
                    {uploadLoading ? "正在处理高清图片..." : "点击选择电脑本地图片"}
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    支持 JPG, PNG, WebP 格式（推荐 1920×1080 或更高清横图）
                  </p>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: 网络壁纸 URL */}
          {activeTab === "url" && (
            <div className="space-y-4">
              <div>
                <h4 className="text-xs font-bold text-slate-800 mb-1">输入在线图片链接</h4>
                <div className="flex gap-2">
                  <input
                    type="url"
                    placeholder="https://example.com/wallpaper.jpg"
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    className="flex-1 px-3.5 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={() => handleApplyUrl()}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-sm transition cursor-pointer"
                  >
                    应用
                  </button>
                </div>
              </div>

              {/* 推荐快速一键体验图 */}
              <div className="pt-2">
                <span className="text-[11px] font-bold text-slate-500 block mb-2">
                  一键试用高清自习壁纸：
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {SAMPLE_WALLPAPERS.map((sample) => (
                    <button
                      key={sample.name}
                      type="button"
                      onClick={() => handleApplyUrl(sample.url)}
                      className="group relative h-16 rounded-xl overflow-hidden border border-slate-200 hover:border-indigo-500 transition text-left cursor-pointer"
                    >
                      <img
                        src={sample.url}
                        alt={sample.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent flex items-end p-1.5">
                        <span className="text-[10px] font-bold text-white drop-shadow">
                          {sample.name}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 效果微调控制台 (暗化遮罩 + 模糊度) */}
          <div className="bg-slate-50/80 border border-slate-200/90 rounded-2xl p-4 space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-200/60">
              <Sliders className="w-4 h-4 text-indigo-600" />
              <h4 className="text-xs font-bold text-slate-800">视觉微调与护眼参数</h4>
            </div>

            {/* 0. 图片适配方式 + 对齐焦点 + 遮罩颜色 */}
            <div>
              <span className="text-xs text-slate-700 font-medium block mb-1.5">
                图片适配方式
                <span className="text-[10px] text-slate-400 font-normal ml-1">
                  (照片被放大或裁切时推荐选「完整显示」或「原始大小」)
                </span>
              </span>
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { id: "contain", label: "完整显示" },
                  { id: "cover", label: "铺满全屏" },
                  { id: "center", label: "原始大小" },
                  { id: "repeat", label: "平铺" },
                ].map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => handleUpdateOption({ fit: o.id as BackgroundSettings["fit"] })}
                    className={`py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                      settings.fit === o.id
                        ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                        : "bg-white text-slate-600 border-slate-200 hover:border-indigo-300"
                    }`}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="text-xs text-slate-700 font-medium block mb-1.5">
                画面焦点对齐
                <span className="text-[10px] text-slate-400 font-normal ml-1">
                  (人物/立拍得偏左时可选「靠左」以展示在试卷旁)
                </span>
              </span>
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { id: "center", label: "居中" },
                  { id: "left", label: "靠左" },
                  { id: "top", label: "靠顶" },
                  { id: "right", label: "靠右" },
                ].map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => handleUpdateOption({ position: o.id as BackgroundSettings["position"] })}
                    className={`py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                      (settings.position || "center") === o.id
                        ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                        : "bg-white text-slate-600 border-slate-200 hover:border-indigo-300"
                    }`}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="text-xs text-slate-700 font-medium block mb-1.5">
                遮罩颜色
                <span className="text-[10px] text-slate-400 font-normal ml-1">
                  (人像/复杂照片建议「浅色」，文字更清晰)
                </span>
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { id: "light", label: "浅色遮罩" },
                  { id: "dark", label: "深色遮罩" },
                ].map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => handleUpdateOption({ maskColor: o.id as "light" | "dark" })}
                    className={`py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                      settings.maskColor === o.id
                        ? "bg-indigo-600 text-white border-indigo-600"
                        : "bg-white text-slate-600 border-slate-200 hover:border-indigo-300"
                    }`}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 1. 暗化遮罩透明度 */}
            <div>
              <div className="flex justify-between items-center mb-1 text-xs">
                <span className="text-slate-700 font-medium flex items-center gap-1">
                  <span>背景遮罩浓度</span>
                  <span className="text-[10px] text-slate-400 font-normal">
                    (增加对比度，保护文字阅读)
                  </span>
                </span>
                <span className="font-mono font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md">
                  {settings.opacityMask}%
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="80"
                value={settings.opacityMask}
                onChange={(e) =>
                  handleUpdateNumber("opacityMask", parseInt(e.target.value) || 0)
                }
                className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
              />
              <div className="flex justify-between text-[10px] text-slate-400 mt-0.5">
                <span>0% (明亮原图)</span>
                <span>40% (推荐)</span>
                <span>80% (沉浸暗化)</span>
              </div>
            </div>

            {/* 2. 背景模糊度 */}
            <div>
              <div className="flex justify-between items-center mb-1 text-xs">
                <span className="text-slate-700 font-medium flex items-center gap-1">
                  <span>背景模糊度 (毛玻璃)</span>
                  <span className="text-[10px] text-slate-400 font-normal">
                    (虚化复杂背景，凸显试卷主体)
                  </span>
                </span>
                <span className="font-mono font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md">
                  {settings.blur} px
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="20"
                value={settings.blur}
                onChange={(e) =>
                  handleUpdateNumber("blur", parseInt(e.target.value) || 0)
                }
                className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
              />
              <div className="flex justify-between text-[10px] text-slate-400 mt-0.5">
                <span>0 px (清晰无模糊)</span>
                <span>8 px (柔和磨砂)</span>
                <span>20 px (极致朦胧)</span>
              </div>
            </div>

            {/* 3. 考场内是否启用壁纸 */}
            <div className="pt-2 border-t border-slate-200/60 flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <span>考场答题界面启用壁纸</span>
                  {settings.enableInExam ? (
                    <span className="text-[10px] bg-emerald-100 text-emerald-800 px-1.5 py-0.2 rounded font-medium">
                      已开启
                    </span>
                  ) : (
                    <span className="text-[10px] bg-slate-200 text-slate-600 px-1.5 py-0.2 rounded font-medium">
                      保持纯净考场
                    </span>
                  )}
                </span>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  关闭时，进入正式做题考场（`/exam/...`）将恢复白净极简，避免分心
                </p>
              </div>

              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.enableInExam}
                  onChange={(e) => handleToggleExam(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
              </label>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
          <button
            type="button"
            onClick={handleReset}
            className="text-xs text-slate-500 hover:text-slate-800 font-semibold flex items-center gap-1 cursor-pointer transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>恢复默认外观</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-sm transition cursor-pointer"
          >
            完成并关闭
          </button>
        </div>
      </div>
    </div>
  );
};

export default BackgroundSettingsModal;
