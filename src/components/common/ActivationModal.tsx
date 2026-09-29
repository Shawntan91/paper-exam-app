"use client";

import React, { useState } from "react";
import { KeyRound, Award, CheckCircle2, AlertCircle, X, Sparkles, ShieldCheck } from "lucide-react";
import { activateLicense, getVipStatus } from "@/utils/license";

interface ActivationModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetTitle?: string;
}

export const ActivationModal: React.FC<ActivationModalProps> = ({
  isOpen,
  onClose,
  targetTitle,
}) => {
  const [keyInput, setKeyInput] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isActivating, setIsActivating] = useState(false);

  if (!isOpen) return null;

  const currentStatus = getVipStatus();

  const handleActivate = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!keyInput.trim()) {
      setErrorMsg("请输入卡密兑换码");
      return;
    }

    setIsActivating(true);
    setErrorMsg(null);

    setTimeout(() => {
      const res = activateLicense(keyInput);
      setIsActivating(false);
      if (res.success) {
        setSuccessMsg(res.message);
        setTimeout(() => {
          onClose();
        }, 1500);
      } else {
        setErrorMsg(res.message);
      }
    }, 400);
  };

  const handleQuickPreset = (code: string) => {
    setKeyInput(code);
    setErrorMsg(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-100 p-6 sm:p-7 overflow-hidden">
        {/* Top Gold Ambient Glow */}
        <div className="absolute top-0 left-0 right-0 h-2 bg-gradient-to-r from-amber-400 via-yellow-500 to-amber-600" />

        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-5 right-5 p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header Icon & Title */}
        <div className="text-center pt-2 pb-5">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-gradient-to-tr from-amber-500 to-yellow-400 text-white flex items-center justify-center shadow-lg shadow-amber-500/30 mb-3.5">
            <KeyRound className="w-7 h-7 stroke-[2.2]" />
          </div>
          <h3 className="text-xl font-black text-slate-900 tracking-tight flex items-center justify-center gap-1.5">
            <span>VIP 学员特权激活</span>
            <Sparkles className="w-4 h-4 text-amber-500" />
          </h3>
          <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto leading-relaxed">
            {targetTitle ? (
              <span>
                《<strong className="text-slate-800">{targetTitle}</strong>》为群友/班级专享题库，请输入卡密兑换码一键解锁全部试卷与解析。
              </span>
            ) : (
              "输入班级/社群专属卡密，即可永久解锁 2020~2026 全年英语真题与徐涛政治全套模拟卷！"
            )}
          </p>
        </div>

        {/* Success Alert */}
        {successMsg && (
          <div className="mb-4 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-start gap-3 animate-in zoom-in-95 duration-200">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
            <div className="text-xs text-emerald-900 font-medium leading-relaxed">
              {successMsg}
            </div>
          </div>
        )}

        {/* Error Alert */}
        {errorMsg && (
          <div className="mb-4 p-3.5 rounded-2xl bg-red-50 border border-red-200 flex items-center gap-2.5 animate-in slide-in-from-top-1 duration-150">
            <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0" />
            <div className="text-xs text-red-800 font-medium">{errorMsg}</div>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleActivate} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
              卡密兑换码 / 福利暗号
            </label>
            <input
              type="text"
              value={keyInput}
              onChange={(e) => {
                setKeyInput(e.target.value.toUpperCase());
                setErrorMsg(null);
              }}
              placeholder="例如：KAOYAN2026 或 KY26-XXXX-XXXX-XXXX"
              className="w-full px-4 py-3 rounded-xl border border-slate-300 font-mono text-center text-sm font-bold tracking-widest text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-amber-500 uppercase placeholder:normal-case placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400"
              autoFocus
            />
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="submit"
              disabled={isActivating || !!successMsg}
              className="w-full py-3.5 px-4 bg-gradient-to-r from-amber-500 hover:from-amber-600 to-yellow-500 text-white rounded-xl text-sm font-bold tracking-wide shadow-md shadow-amber-500/25 transition transform active:scale-98 cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {isActivating ? (
                <span className="animate-pulse">正在核对激活中...</span>
              ) : successMsg ? (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>已激活成功</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  <span>立即兑换特权</span>
                </>
              )}
            </button>
          </div>
        </form>

        {/* Quick Demo Code helper for friendly onboarding */}
        <div className="mt-5 pt-4 border-t border-slate-100 flex flex-col items-center gap-2 text-center">
          <span className="text-[11px] text-slate-400">
            社群公测体验暗号（点击即可填入测试）：
          </span>
          <div className="flex items-center gap-2 flex-wrap justify-center">
            {["KAOYAN2026", "XUTAO888", "VIP888"].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => handleQuickPreset(preset)}
                className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 border border-amber-200/80 rounded-lg text-[11px] font-mono font-bold text-amber-800 transition cursor-pointer"
              >
                {preset}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ActivationModal;
