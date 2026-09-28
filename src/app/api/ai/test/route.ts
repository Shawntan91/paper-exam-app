import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { apiKey, baseUrl, model } = body;

    const resolvedKey =
      apiKey?.trim() ||
      process.env.ANTIGRAVITY_API_KEY ||
      process.env.GEMINI_API_KEY ||
      process.env.GOOGLE_API_KEY ||
      process.env.AI_API_KEY ||
      process.env.OCR_API_KEY;
    const resolvedBaseUrl =
      baseUrl?.trim() ||
      process.env.AI_BASE_URL ||
      (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || process.env.ANTIGRAVITY_API_KEY
        ? "https://generativelanguage.googleapis.com/v1beta/openai/"
        : "https://generativelanguage.googleapis.com/v1beta/openai/");
    const resolvedModel =
      model?.trim() ||
      process.env.AI_MODEL ||
      (resolvedBaseUrl.includes("generativelanguage") ? "gemini-3.6-flash" : "deepseek-chat");

    if (!resolvedKey && !resolvedBaseUrl.includes("localhost") && !resolvedBaseUrl.includes("127.0.0.1")) {
      return NextResponse.json(
        { ok: false, error: "请提供有效的 API Key 密钥" },
        { status: 400 }
      );
    }

    const formattedUrl = resolvedBaseUrl.endsWith("/chat/completions")
      ? resolvedBaseUrl
      : `${resolvedBaseUrl.replace(/\/+$/, "")}/chat/completions`;

    const startTime = Date.now();
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000); // 15s timeout for connection ping

    const response = await fetch(formattedUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${resolvedKey}`,
      },
      body: JSON.stringify({
        model: resolvedModel,
        messages: [{ role: "user", content: 'Hi! Output JSON: {"status": "ok"}' }],
        response_format: { type: "json_object" },
        max_tokens: 20,
      }),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);
    const latencyMs = Date.now() - startTime;

    if (!response.ok) {
      const errText = await response.text();
      let errorMsg = `HTTP ${response.status}: ${errText.slice(0, 200)}`;
      if (response.status === 403 && (errText.includes("Authorization failed") || formattedUrl.includes("nvidia"))) {
        errorMsg = `HTTP 403 授权失败（NVIDIA NIM 权限不足）：该 API Key 缺少推理权限。请在 build.nvidia.com 重新点击【Generate API Key】生成专属密钥，并确保账户完成邮箱验证或开通 Public API Endpoints 权限。`;
      }
      return NextResponse.json(
        {
          ok: false,
          status: response.status,
          error: errorMsg,
        },
        { status: 200 }
      );
    }

    const data = await response.json();
    return NextResponse.json({
      ok: true,
      latencyMs,
      model: resolvedModel,
      providerMessage: data.choices?.[0]?.message?.content || "Connected",
    });
  } catch (err: any) {
    return NextResponse.json(
      {
        ok: false,
        error: err.name === "AbortError" ? "连接超时（15秒内无响应），请检查 Base URL 是否正确或网络是否畅通" : (err.message || "请求失败"),
      },
      { status: 200 }
    );
  }
}
