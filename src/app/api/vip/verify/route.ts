import { NextRequest, NextResponse } from "next/server";

// 服务端保密暗号卡密库（杜绝客户端代码反编译泄露）
const SERVER_PRESET_KEYS = [
  "KAOYAN2026",
  "XUTAO888",
  "VIP888",
  "VIP999",
  "SHENGYAN666",
  "FENGKOU2026",
  "KAOYANYI888",
  "DUDU2026",
  "MATERIALS858",
  "GMAT2026",
];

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

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { key } = body || {};

    if (!key || typeof key !== "string" || !key.trim()) {
      return NextResponse.json(
        { valid: false, message: "请输入卡密兑换码" },
        { status: 400 }
      );
    }

    const cleanKey = key.trim().toUpperCase();

    // 1. 预设暗号匹配
    if (SERVER_PRESET_KEYS.includes(cleanKey)) {
      return NextResponse.json({
        valid: true,
        message: "🎉 恭喜！VIP 学员专属卡密兑换成功，已解锁全站真题与模拟题库！",
        activatedKey: cleanKey,
      });
    }

    // 2. 算法生成的 KY26-XXXX-XXXX-XXXX 动态卡密
    if (cleanKey.startsWith("KY26-") && verifyAlgorithmicKey(cleanKey)) {
      return NextResponse.json({
        valid: true,
        message: "🎉 恭喜！专属动态卡密验证成功，已为您开通全套题库特权！",
        activatedKey: cleanKey,
      });
    }

    return NextResponse.json(
      {
        valid: false,
        message: "无效的卡密兑换码，请检查是否输入有误或向管理员咨询获取最新卡密。",
      },
      { status: 400 }
    );
  } catch (error: any) {
    return NextResponse.json(
      { valid: false, message: error?.message || "服务器验证异常" },
      { status: 500 }
    );
  }
}
