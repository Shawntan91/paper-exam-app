/**
 * 全局自定义网页背景与主题存储管理器
 * 支持 localStorage 保存轻量配置、IndexedDB 存储大体积高清壁纸
 */

export type BackgroundType = "preset" | "custom_image" | "custom_url";

export interface PresetBackground {
  id: string;
  name: string;
  category: "solid" | "gradient" | "dark" | "wallpaper";
  value: string; // CSS color, gradient or image URL
  previewBg: string;
  imageUrl?: string;
  thumbnailUrl?: string;
  isDark?: boolean;
  description: string;
  recommendedFit?: BackgroundFit;
  recommendedPosition?: "center" | "top" | "bottom" | "left" | "right";
  recommendedMaskColor?: "light" | "dark";
  recommendedMask?: number; // 0 ~ 80
  recommendedBlur?: number; // 0 ~ 20
}

export const PRESET_BACKGROUNDS: PresetBackground[] = [
  {
    id: "sweet_collage",
    name: "甜美手帐拼贴",
    category: "wallpaper",
    value: "#f6ede4",
    imageUrl: "/wallpapers/sweet_collage.jpg",
    thumbnailUrl: "/wallpapers/sweet_collage.jpg",
    previewBg: "border-pink-300",
    description: "暖调奶茶粉与甜美立拍得拼贴，高颜值自习壁纸",
    recommendedFit: "contain",
    recommendedPosition: "center",
    recommendedMaskColor: "light",
    recommendedMask: 20,
    recommendedBlur: 0,
  },
  {
    id: "aesthetic_journal",
    name: "元气粉彩手帐",
    category: "wallpaper",
    value: "#faeaed",
    imageUrl: "/wallpapers/aesthetic_journal.jpg",
    thumbnailUrl: "/wallpapers/aesthetic_journal.jpg",
    previewBg: "border-rose-300",
    description: "温润粉白调手帐立拍得风，清新专注",
    recommendedFit: "contain",
    recommendedPosition: "center",
    recommendedMaskColor: "light",
    recommendedMask: 20,
    recommendedBlur: 0,
  },
  {
    id: "default",
    name: "默认浅灰",
    category: "solid",
    value: "#f8fafc",
    previewBg: "bg-slate-100 border-slate-300",
    description: "经典浅灰，极简干净",
  },
  {
    id: "parchment",
    name: "护眼羊皮纸",
    category: "solid",
    value: "#fdf6e3",
    previewBg: "border-amber-300",
    description: "柔和米黄，舒缓双眼防疲劳",
  },
  {
    id: "eyecare_green",
    name: "豆沙绿",
    category: "solid",
    value: "#e8f5e9",
    previewBg: "border-emerald-300",
    description: "经典温和绿，长时间做题不刺眼",
  },
  {
    id: "dark_night",
    name: "深色夜间",
    category: "dark",
    value: "#0f172a",
    previewBg: "border-slate-800",
    isDark: true,
    description: "沉浸深邃暗夜，适合夜间专注刷题",
  },
  {
    id: "sakura_pink",
    name: "樱花粉渐变",
    category: "gradient",
    value: "linear-gradient(135deg, #fff1f2 0%, #fdf2f8 50%, #f5f3ff 100%)",
    previewBg: "border-pink-300",
    description: "清新柔和粉紫，温润通透",
  },
  {
    id: "ocean_breeze",
    name: "清凉海风",
    category: "gradient",
    value: "linear-gradient(135deg, #e0f2fe 0%, #e0e7ff 50%, #ede9fe 100%)",
    previewBg: "border-blue-300",
    description: "天青到薰衣草，清爽宁静",
  },
  {
    id: "sunset_warmth",
    name: "晚霞暮光",
    category: "gradient",
    value: "linear-gradient(135deg, #ffedd5 0%, #fee2e2 50%, #f5d0fe 100%)",
    previewBg: "border-orange-300",
    description: "暖橙与落霞，温和舒适",
  },
];

export interface BackgroundSettings {
  enabled: boolean; // 是否启用自定义背景（默认若选择 preset 也算启用，default 预设为基准）
  type: BackgroundType;
  presetId: string;
  customUrl: string;
  hasCustomUpload: boolean;
  opacityMask: number; // 0 ~ 80 (%)
  blur: number; // 0 ~ 20 (px)
  enableInExam: boolean; // 考场内是否启用壁纸
  fit: BackgroundFit; // 图片适配方式
  position?: "center" | "top" | "bottom" | "left" | "right"; // 对齐焦点
  maskColor: "dark" | "light"; // 遮罩颜色（浅色遮罩更利于深色文字阅读）
}

export type BackgroundFit = "contain" | "cover" | "center" | "repeat";

export const DEFAULT_BG_SETTINGS: BackgroundSettings = {
  enabled: false,
  type: "preset",
  presetId: "default",
  customUrl: "",
  hasCustomUpload: false,
  opacityMask: 15,
  blur: 0,
  enableInExam: false,
  fit: "contain",
  position: "center",
  maskColor: "light",
};

const STORAGE_KEY = "paper_exam_bg_settings";
const DB_NAME = "PaperExamBackgroundDB";
const STORE_NAME = "wallpaper_store";
const WALLPAPER_KEY = "custom_uploaded_wallpaper";

// ======================== IndexedDB 帮助函数 ========================

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !("indexedDB" in window)) {
      return reject(new Error("IndexedDB not supported"));
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveUploadedWallpaper(dataUrl: string): Promise<void> {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(dataUrl, WALLPAPER_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn("Failed to save wallpaper in IndexedDB, fallback to memory", err);
  }
}

export async function getUploadedWallpaper(): Promise<string | null> {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(WALLPAPER_KEY);
      req.onsuccess = () => resolve((req.result as string) || null);
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn("Failed to read wallpaper from IndexedDB", err);
    return null;
  }
}

export async function clearUploadedWallpaper(): Promise<void> {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(WALLPAPER_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn("Failed to clear wallpaper from IndexedDB", err);
  }
}

// ======================== LocalStorage 配置存取 ========================

export function getBackgroundSettings(): BackgroundSettings {
  if (typeof window === "undefined") {
    return DEFAULT_BG_SETTINGS;
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_BG_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_BG_SETTINGS,
      ...parsed,
      opacityMask: typeof parsed.opacityMask === "number" ? Math.min(80, Math.max(0, parsed.opacityMask)) : 15,
      blur: typeof parsed.blur === "number" ? Math.min(20, Math.max(0, parsed.blur)) : 0,
      enableInExam: Boolean(parsed.enableInExam),
      fit: ["contain", "cover", "center", "repeat"].includes(parsed.fit) ? parsed.fit : "contain",
      position: ["center", "top", "bottom", "left", "right"].includes(parsed.position) ? parsed.position : "center",
      maskColor: parsed.maskColor === "dark" ? "dark" : "light",
    };
  } catch (e) {
    console.error("Error reading background settings", e);
    return DEFAULT_BG_SETTINGS;
  }
}

export function saveBackgroundSettings(settings: BackgroundSettings): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    window.dispatchEvent(
      new CustomEvent("paper-exam-bg-changed", {
        detail: settings,
      })
    );
  } catch (e) {
    console.error("Failed to save background settings", e);
  }
}

export async function resetBackgroundSettings(): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(STORAGE_KEY);
    await clearUploadedWallpaper();
    window.dispatchEvent(
      new CustomEvent("paper-exam-bg-changed", {
        detail: DEFAULT_BG_SETTINGS,
      })
    );
  } catch (e) {
    console.error("Failed to reset background settings", e);
  }
}
