"use client";

import React, { useState, useEffect } from "react";
import { usePathname } from "next/navigation";
import {
  BackgroundSettings,
  DEFAULT_BG_SETTINGS,
  PRESET_BACKGROUNDS,
  getBackgroundSettings,
  getUploadedWallpaper,
} from "@/utils/backgroundStorage";

export const GlobalBackground: React.FC = () => {
  const pathname = usePathname();
  const [settings, setSettings] = useState<BackgroundSettings>(DEFAULT_BG_SETTINGS);
  const [uploadedImage, setUploadedImage] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const loadSettings = async () => {
      const s = getBackgroundSettings();
      setSettings(s);
      if (s.type === "custom_image" || s.hasCustomUpload) {
        const img = await getUploadedWallpaper();
        setUploadedImage(img);
      }
    };

    loadSettings();

    const handleBgChange = async (e: Event) => {
      const customEvt = e as CustomEvent<BackgroundSettings>;
      if (customEvt.detail) {
        setSettings(customEvt.detail);
        if (customEvt.detail.type === "custom_image" || customEvt.detail.hasCustomUpload) {
          const img = await getUploadedWallpaper();
          setUploadedImage(img);
        }
      }
    };

    window.addEventListener("paper-exam-bg-changed", handleBgChange);
    return () => {
      window.removeEventListener("paper-exam-bg-changed", handleBgChange);
    };
  }, []);

  // 判断考场内是否生效
  const isExamPage = pathname ? pathname.startsWith("/exam/") : false;
  const shouldApplyBg =
    settings.enabled &&
    (settings.type !== "preset" || settings.presetId !== "default") &&
    (!isExamPage || settings.enableInExam);

  const activePreset = PRESET_BACKGROUNDS.find((p) => p.id === settings.presetId);
  const isDark =
    shouldApplyBg &&
    ((settings.type === "preset" && activePreset?.isDark) ||
      (settings.type !== "preset" && settings.maskColor === "dark" && settings.opacityMask >= 50));

  // 动态向 document.body 增删 class，便于全局样式穿透
  useEffect(() => {
    if (!mounted || typeof document === "undefined") return;

    if (shouldApplyBg) {
      document.body.classList.add("has-custom-bg");
    } else {
      document.body.classList.remove("has-custom-bg");
    }

    if (isDark) {
      document.body.classList.add("dark-theme");
    } else {
      document.body.classList.remove("dark-theme");
    }

    return () => {
      document.body.classList.remove("has-custom-bg");
      document.body.classList.remove("dark-theme");
    };
  }, [mounted, shouldApplyBg, isDark]);

  if (!mounted || !shouldApplyBg) {
    return null;
  }

  // 计算图片 URL (包含用户自定义上传、网络URL以及官方精选壁纸)
  let bgImageUrl: string | null = null;
  if (settings.type === "custom_image" && uploadedImage) {
    bgImageUrl = uploadedImage;
  } else if (settings.type === "custom_url" && settings.customUrl) {
    bgImageUrl = settings.customUrl;
  } else if (settings.type === "preset" && activePreset?.imageUrl) {
    bgImageUrl = activePreset.imageUrl;
  }

  // 画面对齐位置
  const bgPosition =
    settings.position === "top"
      ? "center top"
      : settings.position === "bottom"
      ? "center bottom"
      : settings.position === "left"
      ? "left center"
      : settings.position === "right"
      ? "right center"
      : "center center";

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 -z-10 pointer-events-none overflow-hidden transition-all duration-500 ease-in-out"
    >
      {/* 1. 预设背景层 */}
      {settings.type === "preset" && activePreset && (
        <div
          className="absolute inset-0 w-full h-full transition-all duration-500"
          style={{
            background: activePreset.value,
          }}
        />
      )}

      {/* 2. 图片壁纸层 (含适配方式、模糊度与边缘溢出消除) */}
      {bgImageUrl && (
        <>
          {/* contain 模式：自适应柔光氛围底图，弥补宽屏两端留白，营造沉浸手帐自习氛围 */}
          {settings.fit === "contain" && (
            <div
              className="absolute inset-0 w-full h-full bg-cover bg-center transition-all duration-500"
              style={{
                backgroundImage: `url(${bgImageUrl})`,
                filter: "blur(36px) saturate(1.15) brightness(0.97)",
                transform: "scale(1.18)",
              }}
            />
          )}
          <div
            className="absolute inset-0 w-full h-full transition-all duration-300"
            style={{
              backgroundImage: `url(${bgImageUrl})`,
              backgroundSize:
                settings.fit === "cover"
                  ? "cover"
                  : settings.fit === "contain"
                  ? "contain"
                  : "auto",
              backgroundRepeat: settings.fit === "repeat" ? "repeat" : "no-repeat",
              backgroundPosition: bgPosition,
              filter: settings.blur > 0 ? `blur(${settings.blur}px)` : undefined,
              transform: settings.blur > 0 ? "scale(1.06)" : undefined, // 防止高斯模糊导致的白边
            }}
          />
        </>
      )}

      {/* 3. 遮罩暗化层 (调节阅读舒适度与对比度) */}
      {settings.opacityMask > 0 && (
        <div
          className="absolute inset-0 transition-opacity duration-300"
          style={{
            backgroundColor:
              settings.maskColor === "light"
                ? `rgba(255, 255, 255, ${settings.opacityMask / 100})`
                : `rgba(0, 0, 0, ${settings.opacityMask / 100})`,
          }}
        />
      )}
    </div>
  );
};

export default GlobalBackground;
