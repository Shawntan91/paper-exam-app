import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      question,
      userAnswer,
      messages = [],
      userConfig,
      subject = "考研科目",
      action = "evaluate", // "init" | "evaluate"
    } = body;

    // Check user API configuration
    const apiKey = userConfig?.apiKey || process.env.AI_API_KEY;
    const baseUrl = userConfig?.baseUrl || process.env.AI_BASE_URL || "https://api.openai.com/v1";
    const model = userConfig?.model || process.env.AI_MODEL || "gpt-4o-mini";

    if (!apiKey) {
      return NextResponse.json(
        {
          error: "尚未配置 AI API，请先在设置中配置模型接口。",
          needConfig: true,
        },
        { status: 400 }
      );
    }

    if (!question || !question.content) {
      return NextResponse.json({ error: "缺少题目内容" }, { status: 400 });
    }

    // Format options
    let optionsText = "";
    if (question.options) {
      optionsText = Object.entries(question.options)
        .filter(([k, v]) => Boolean(v))
        .map(([k, v]) => `  ${k}. ${v}`)
        .join("\n");
    }

    const systemPrompt = `你是一个考研题库 AI 深度训练导师（精通${subject}）。
你的教学职责是：【苏格拉底启发式训练】。你的任务不是直接告诉用户答案，而是通过提问、等待回答、判断、纠错、追问帮助用户真正掌握。

【核心教学纪律】：
1. 绝对不要直接替用户回答或泄露最终答案与完整解析！
2. 先让用户尝试回答。根据用户的回答：
   - 若正确：明确肯定并简要提炼破题考点，询问用户是否完全理解或提示已通过。
   - 若错误或不完整：绝不直接告知正确答案，而是精准指出思维卡点或陷阱，给出一句关键启发线索，并追问一个定向问题，让用户继续作答。
3. 如果题目包含数学符号或公式，请严格使用 LaTeX 格式（例如 $x \\to 0$ 或 $\\int f(x)dx$）。
4. 语言亲切、富有启发性，像一对一耐心指导的金牌考研导师。
5. 在你的回复末尾，请附带一个隐藏的 JSON 判定块，格式必须严格为：
\`\`\`evaluation
{"isCorrect": true|false, "isMastered": true|false, "needFollowUp": true|false}
\`\`\`
其中：
- 如果当前用户回答正确，设置 isCorrect 为 true；如果连续回答都透彻理解，isMastered 为 true；
- 如果当前回答错误，设置 isCorrect 为 false，isMastered 为 false，needFollowUp 为 true。`;

    const questionContext = `【当前训练题目】：
- 题干：${question.content}
${optionsText ? `- 选项：\n${optionsText}` : ""}
- 正确答案（仅供你教学参考，严禁直接泄露）：${question.officialAnswer || "见解析"}
- 标准解析（仅供你教学参考，严禁直接照抄给学生）：${question.explanation || "无"}
`;

    // Construct conversation messages for OpenAI-compatible endpoint
    const apiMessages: any[] = [{ role: "system", content: systemPrompt }];

    if (action === "init") {
      apiMessages.push({
        role: "user",
        content: `${questionContext}
【指令】：请向我发起这道题的复习训练提问。请亲切地向我出题，提醒我先独立思考作答，不要看答案，并等待我的回答。不要泄露答案！`,
      });
    } else {
      // Historical messages
      apiMessages.push({
        role: "system",
        content: questionContext,
      });

      for (const m of messages) {
        if (m.role === "user" || m.role === "assistant") {
          apiMessages.push({ role: m.role, content: m.content });
        }
      }

      if (userAnswer) {
        apiMessages.push({
          role: "user",
          content: userAnswer,
        });
      }
    }

    // Call LLM
    const fetchUrl = baseUrl.endsWith("/chat/completions")
      ? baseUrl
      : `${baseUrl.replace(/\/+$/, "")}/chat/completions`;

    const res = await fetch(fetchUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: apiMessages,
        temperature: 0.3,
      }),
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      const errMsg = errData.error?.message || `AI 服务请求失败 (HTTP ${res.status})`;
      return NextResponse.json({ error: errMsg }, { status: 502 });
    }

    const data = await res.json();
    let reply = data.choices?.[0]?.message?.content || "";

    // Parse hidden evaluation block if present
    let isCorrect: boolean | null = null;
    let isMastered: boolean | null = null;
    let needFollowUp = true;

    const evalMatch = reply.match(/```evaluation\s*([\s\S]*?)\s*```/);
    if (evalMatch) {
      try {
        const evalJson = JSON.parse(evalMatch[1]);
        isCorrect = evalJson.isCorrect ?? null;
        isMastered = evalJson.isMastered ?? null;
        needFollowUp = evalJson.needFollowUp ?? true;
      } catch (e) {
        // ignore parse error
      }
      reply = reply.replace(/```evaluation\s*[\s\S]*?\s*```/, "").trim();
    }

    return NextResponse.json({
      reply,
      isCorrect,
      isMastered,
      needFollowUp,
    });
  } catch (err: any) {
    console.error("AI Tutor endpoint error:", err);
    return NextResponse.json({ error: err.message || "AI Tutor 发生错误" }, { status: 500 });
  }
}
