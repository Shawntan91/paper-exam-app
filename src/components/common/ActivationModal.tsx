"use client";

import React, { useEffect, useState } from "react";
import { KeyRound, Award, CheckCircle2, AlertCircle, X, Sparkles, ShieldCheck } from "lucide-react";
import { activateLicenseAsync, getVipStatus } from "@/utils/license";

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

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const currentStatus = getVipStatus();

  const handleActivate = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!keyInput.trim()) {
      setErrorMsg("请输入卡密兑换码");
      return;
    }

    setIsActivating(true);
    setErrorMsg(null);

    try {
      const res = await activateLicenseAsync(keyInput);
      setIsActivating(false);
      if (res.success) {
        setSuccessMsg(res.message);
        setTimeout(() => {
          onClose();
        }, 1500);
      } else {
        setErrorMsg(res.message);
      }
    } catch (err: any) {
      setIsActivating(false);
      setErrorMsg(err?.message || "激活失败，请检查网络后重试");
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="vip-activation-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-100 p-6 sm:p-7 overflow-hidden"
      >
        {/* Top Gold Ambient Glow */}
        <div className="absolute top-0 left-0 right-0 h-2 bg-gradient-to-r from-amber-400 via-yellow-500 to-amber-600" />

        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭 VIP 激活弹窗"
          className="absolute top-5 right-5 p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header Icon & Title */}
        <div className="text-center pt-2 pb-5">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-gradient-to-tr from-amber-500 to-yellow-400 text-white flex items-center justify-center shadow-lg shadow-amber-500/30 mb-3.5">
            <KeyRound className="w-7 h-7 stroke-[2.2]" />
          </div>
          <h3 id="vip-activation-modal-title" className="text-xl font-black text-slate-900 tracking-tight flex items-center justify-center gap-1.5">
            <span>VIP 学员特权激活</span>
            <Sparkles className="w-4 h-4 text-amber-500" />
          </h3>
          <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto leading-relaxed">
            {targetTitle ? (
              <span>
                《<strong className="text-slate-800">{targetTitle}</strong>》为群友/班级专享题库，请输入卡密兑换码一键解锁全部试卷与解析。
              </span>
            ) : (
              "输入班级/社群专属卡密，即可解锁考研英语真题题库、徐涛政治核心模拟卷与专业课题库的完整特权！"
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
          <div
            role="alert"
            aria-live="assertive"
            className="mb-4 p-3.5 rounded-2xl bg-red-50 border border-red-200 flex items-center gap-2.5 animate-in slide-in-from-top-1 duration-150"
          >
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
              placeholder="请输入卡密兑换码"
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

        <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-center text-center">
          <span className="text-[11px] text-slate-400">
            卡密由班级或课程管理员发放，一人一码，永久有效
          </span>
        </div>
      </div>
    </div>
  );
};

export default ActivationModal;
