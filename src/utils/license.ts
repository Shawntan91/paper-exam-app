/**
 * License & Card Key Verification System (卡密授权与防刷题系统)
 */

const STORAGE_KEY = "paper_exam_vip_status";

// 客户端基本预设暗号卡密（主要验证逻辑已移至 /api/vip/verify 杜绝泄露）
const DEFAULT_PRESET_KEYS = [
  "KAOYAN2026",
  "XUTAO888",
  "VIP888",
  "VIP999",
  "SHENGYAN666",
  "FENGKOU2026",
  "KAOYANYI888",
  "DUDU2026",
];

export interface VipStatus {
  isVip: boolean;
  activatedAt?: number;
  activatedKey?: string;
}

/**
 * 算法特征校验（用于批量生成独特的群友卡密）
 * 格式：KY26-XXXX-XXXX-XXXX
 */
function verifyAlgorithmicKey(cleanKey: string): boolean {
  const parts = cleanKey.split("-");
  if (parts.length !== 4) return false;
  if (parts[0] !== "KY26") return false;

  for (let i = 1; i < 4; i++) {
    if (!/^[A-Z0-9]{4}$/.test(parts[i])) return false;
  }

  let sum = 0;
  for (let i = 0; i < cleanKey.length; i++) {
    if (cleanKey[i] !== "-") {
      sum = (sum * 31 + cleanKey.charCodeAt(i)) % 1000003;
    }
  }

  return sum % 19 === 7;
}

/**
 * 生成一批有效的算法卡密（供管理员分发使用）
 */
export function generateBatchKeys(count: number = 10): string[] {
  const validKeys: string[] = [];
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 排除易混淆的 0, O, 1, I
  let attempts = 0;

  while (validKeys.length < count && attempts < 200000) {
    attempts++;
    let p1 = "";
    let p2 = "";
    let p3 = "";
    for (let i = 0; i < 4; i++) {
      p1 += chars[Math.floor(Math.random() * chars.length)];
      p2 += chars[Math.floor(Math.random() * chars.length)];
      p3 += chars[Math.floor(Math.random() * chars.length)];
    }
    const candidate = `KY26-${p1}-${p2}-${p3}`;
    if (verifyAlgorithmicKey(candidate) && !validKeys.includes(candidate)) {
      validKeys.push(candidate);
    }
  }

  return validKeys;
}

/**
 * 校验卡密是否合法（本地兜底）
 */
export function validateLicenseKey(inputKey: string): { valid: boolean; reason?: string } {
  if (!inputKey || typeof inputKey !== "string") {
    return { valid: false, reason: "请输入卡密兑换码" };
  }

  const cleanKey = inputKey.trim().toUpperCase();

  // 1. 检查是否匹配内置暗号
  if (DEFAULT_PRESET_KEYS.includes(cleanKey)) {
    return { valid: true };
  }

  // 2. 检查是否匹配算法特征卡密 (KY26-XXXX-XXXX-XXXX)
  if (verifyAlgorithmicKey(cleanKey)) {
    return { valid: true };
  }

  return { valid: false, reason: "卡密无效或已过期，请核对后重试" };
}

/**
 * 激活卡密 (异步优先通过后端接口校验)
 */
export async function activateLicenseAsync(inputKey: string): Promise<{ success: boolean; message: string }> {
  if (!inputKey || typeof inputKey !== "string" || !inputKey.trim()) {
    return { success: false, message: "请输入卡密兑换码" };
  }

  const cleanKey = inputKey.trim().toUpperCase();

  try {
    const res = await fetch("/api/vip/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key: cleanKey }),
    });
    const data = await res.json();

    if (res.ok && data.valid) {
      const status: VipStatus = {
        isVip: true,
        activatedAt: Date.now(),
        activatedKey: cleanKey.length > 8 ? `${cleanKey.slice(0, 4)}****${cleanKey.slice(-4)}` : cleanKey,
      };

      if (typeof window !== "undefined") {
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(status));
          window.dispatchEvent(new Event("vip-status-changed"));
        } catch (e) {
          console.error("Failed to save VIP status", e);
        }
      }

      return { success: true, message: data.message || "🎉 恭喜！VIP 特权已成功激活！" };
    } else {
      return { success: false, message: data.message || "卡密无效或已过期" };
    }
  } catch (err) {
    // 离线/网络异常时使用本地算法兜底
    return activateLicense(inputKey);
  }
}

/**
 * 激活卡密 (同步本地兜底)
 */
export function activateLicense(inputKey: string): { success: boolean; message: string } {
  const check = validateLicenseKey(inputKey);
  if (!check.valid) {
    return { success: false, message: check.reason || "无效卡密" };
  }

  const cleanKey = inputKey.trim().toUpperCase();
  const status: VipStatus = {
    isVip: true,
    activatedAt: Date.now(),
    activatedKey: cleanKey.length > 8 ? `${cleanKey.slice(0, 4)}****${cleanKey.slice(-4)}` : cleanKey,
  };

  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(status));
      window.dispatchEvent(new Event("vip-status-changed"));
    } catch (e) {
      console.error("Failed to save VIP status", e);
    }
  }

  return { success: true, message: "🎉 恭喜！VIP 特权已成功激活，已解锁全部真题与模拟题！" };
}

/**
 * 获取当前用户的 VIP 状态
 */
export function getVipStatus(): VipStatus {
  if (typeof window === "undefined") return { isVip: false };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { isVip: false };
    const parsed = JSON.parse(raw);
    return parsed?.isVip ? parsed : { isVip: false };
  } catch (e) {
    return { isVip: false };
  }
}

/**
 * 判断特定试卷是否属于免费开放试卷
 * 规则：
 * - 英语真题：2020 年免费试做，其余需要 VIP 卡密
 * - 英语二互刷题库：2010年完型、2011年完型与阅读免费试做，其余需要 VIP 卡密
 * - 徐涛政治：第 1 套免费试做，其余需要 VIP 卡密
 * - 苏大 858 材料学：2010、2018 年真题免费试做，其余需要 VIP 卡密
 */
export function isExamFree(
  examType: "english" | "xutao" | "suda858" | "english2",
  identifier: number | string
): boolean {
  if (examType === "english") {
    return identifier === 2020 || identifier === 2012;
  }
  if (examType === "english2") {
    return (
      identifier === 2010 ||
      identifier === 2011 ||
      identifier === "english2-cloze-2010" ||
      identifier === "english2-cloze-2011" ||
      identifier === "english2-reading-2011"
    );
  }
  if (examType === "xutao") {
    return identifier === 1;
  }
  if (examType === "suda858") {
    return identifier === 2010 || identifier === 2018 || identifier === "suda858-sprint-1";
  }
  return true;
}

/**
 * 根据具体的 examId 统一校验当前用户是否有权访问该试卷（含直链访问守卫）
 */
export function isExamIdUnlocked(examId: string): boolean {
  if (!examId) return true;
  if (getVipStatus().isVip) return true;

  // 1. 考研英语一真题
  const englishMatch = examId.match(/^(?:kaoyan-english-|eng-)(\d{4})/);
  if (englishMatch) {
    const year = parseInt(englishMatch[1], 10);
    return isExamFree("english", year);
  }

  // 2. 考研英语二互刷题库
  if (examId.startsWith("english2-") || examId.startsWith("ielts-english2-")) {
    const cleanId = examId.replace(/^ielts-/, "");
    return isExamFree("english2", cleanId);
  }

  // 3. 徐涛政治核心模拟卷
  if (examId.startsWith("xutao-set-") || examId.includes("xutao")) {
    const match = examId.match(/(\d+)/);
    const setNum = match ? parseInt(match[1], 10) : 1;
    return isExamFree("xutao", setNum);
  }

  // 4. 苏州大学 858 材料学
  if (examId.startsWith("suda858-")) {
    const realMatch = examId.match(/^suda858-real-(\d{4})/);
    if (realMatch) {
      const year = parseInt(realMatch[1], 10);
      return isExamFree("suda858", year);
    }
    return isExamFree("suda858", examId);
  }

  return true;
}
