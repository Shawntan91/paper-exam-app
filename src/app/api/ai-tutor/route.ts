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
    const apiKey =
      userConfig?.apiKey?.trim() ||
      process.env.AI_API_KEY ||
      process.env.ANTIGRAVITY_API_KEY ||
      process.env.GEMINI_API_KEY ||
      process.env.GOOGLE_API_KEY;

    const baseUrl =
      userConfig?.baseUrl?.trim() ||
      process.env.AI_BASE_URL ||
      (apiKey && apiKey.startsWith("AIzaSy")
        ? "https://generativelanguage.googleapis.com/v1beta/openai/"
        : "https://api.openai.com/v1");

    const model =
      userConfig?.model?.trim() ||
      process.env.AI_MODEL ||
      (baseUrl.includes("generativelanguage") ? "gemini-3.6-flash" : "gpt-4o-mini");

    if (!question || !question.content) {
      return NextResponse.json({ error: "缺少题目内容" }, { status: 400 });
    }

    // Heuristic offline fallback when no API key configured
    if (!apiKey) {
      const fallbackResult = generateHeuristicTutorReply({
        question,
        userAnswer,
        messages,
        subject,
        action,
      });

      return NextResponse.json({
        ...fallbackResult,
        isSimulated: true,
        needConfig: true,
      });
    }

    // Format options
    let optionsText = "";
    if (question.options) {
      optionsText = Object.entries(question.options)
        .filter(([_, v]) => Boolean(v))
        .map(([k, v]) => `  ${k}. ${v}`)
        .join("\n");
    }

    const passageText = question.passageContent || question.article?.content || "";
    const passageTitle = question.passageTitle || question.article?.title || "";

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
${passageText ? `\n- 文章背景/材料全文（${passageTitle || "阅读材料"}）：\n${passageText}\n` : ""}
- 题干：${question.content}
${optionsText ? `- 选项：\n${optionsText}` : ""}
- 正确答案（仅供你教学参考，严禁直接泄露）：${question.officialAnswer || "见解析"}
- 标准解析（仅供你教学参考，严禁直接照抄给学生）：${question.explanation || "无"}
`;

    // Merge system prompt & question context into a single clean system instruction (Gemini & Anthropic require single system turn)
    const combinedSystemInstruction = `${systemPrompt}\n\n${questionContext}`;
    const apiMessages: any[] = [{ role: "system", content: combinedSystemInstruction }];

    if (action === "init") {
      apiMessages.push({
        role: "user",
        content: `老师您好！请向我发起这道题的复习训练提问。请亲切地出题，提醒我先独立思考作答，不要看答案，并等待我的回答。不要泄露答案！`,
      });
    } else {
      // Clean and sanitize messages: ensure alternating roles and avoid consecutive identical roles
      const sanitizedHistory: { role: "user" | "assistant"; content: string }[] = [];
      for (const m of messages) {
        if (!m || (m.role !== "user" && m.role !== "assistant")) continue;
        const last = sanitizedHistory[sanitizedHistory.length - 1];
        if (last && last.role === m.role) {
          last.content += `\n${m.content}`;
        } else {
          sanitizedHistory.push({ role: m.role, content: m.content });
        }
      }

      // If userAnswer is provided and not already the last message, append it
      if (userAnswer) {
        const last = sanitizedHistory[sanitizedHistory.length - 1];
        if (!last || last.role !== "user" || last.content !== userAnswer) {
          if (last && last.role === "user") {
            last.content = userAnswer;
          } else {
            sanitizedHistory.push({ role: "user", content: userAnswer });
          }
        }
      }

      // If sanitized history has no user turn, provide user prompt
      if (sanitizedHistory.length === 0 && userAnswer) {
        sanitizedHistory.push({ role: "user", content: userAnswer });
      }

      apiMessages.push(...sanitizedHistory);
    }

    // Call LLM
    const normalizedBase = baseUrl.trim().replace(/\/+$/, "");
    const fetchUrl = normalizedBase.endsWith("/chat/completions")
      ? normalizedBase
      : `${normalizedBase}/chat/completions`;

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
      console.warn(`[AI-TUTOR] External API error (HTTP ${res.status}): ${errMsg}`);
      
      // Fallback to heuristic tutor so user experience does not fail
      const fallbackResult = generateHeuristicTutorReply({
        question,
        userAnswer,
        messages,
        subject,
        action,
      });

      return NextResponse.json({
        ...fallbackResult,
        warning: `大模型接口暂时响应异常（${errMsg}），已为您自动切换为智能离线私教模式。`,
      });
    }

    const data = await res.json();
    let reply = data.choices?.[0]?.message?.content || "";

    // Robust parsing of evaluation block
    const { cleanReply, isCorrect, isMastered, needFollowUp } = parseEvaluationBlock(reply);

    return NextResponse.json({
      reply: cleanReply,
      isCorrect,
      isMastered,
      needFollowUp,
    });
  } catch (err: any) {
    console.error("AI Tutor endpoint error:", err);
    return NextResponse.json({ error: err.message || "AI Tutor 发生错误" }, { status: 500 });
  }
}

/**
 * Resilient evaluation parser that recovers from irregular formatting,
 * loose JSON blocks, or model phrasing.
 */
function parseEvaluationBlock(rawReply: string): {
  cleanReply: string;
  isCorrect: boolean | null;
  isMastered: boolean | null;
  needFollowUp: boolean;
} {
  let cleanReply = rawReply;
  let isCorrect: boolean | null = null;
  let isMastered: boolean | null = null;
  let needFollowUp = true;

  // 1. Try ```evaluation ... ``` or ```json ... ``` blocks
  const blockRegex = /```(?:evaluation|json)?\s*([\s\S]*?)\s*```/gi;
  let bMatch: RegExpExecArray | null;
  while ((bMatch = blockRegex.exec(rawReply)) !== null) {
    try {
      const parsed = JSON.parse(bMatch[1]);
      if (parsed && ("isCorrect" in parsed || "isMastered" in parsed)) {
        isCorrect = parsed.isCorrect === true || parsed.isCorrect === "true";
        isMastered = parsed.isMastered === true || parsed.isMastered === "true";
        needFollowUp = parsed.needFollowUp !== false;
        cleanReply = cleanReply.replace(bMatch[0], "").trim();
        break;
      }
    } catch {
      // continue
    }
  }

  // 2. Loose regex for {"isCorrect": true/false}
  if (isCorrect === null) {
    const looseMatch = /\{[^{}]*?"isCorrect"\s*:\s*(true|false)[\s\S]*?\}/i.exec(cleanReply);
    if (looseMatch) {
      try {
        const parsed = JSON.parse(looseMatch[0]);
        isCorrect = Boolean(parsed.isCorrect);
        isMastered = Boolean(parsed.isMastered);
        cleanReply = cleanReply.replace(looseMatch[0], "").trim();
      } catch {
        isCorrect = looseMatch[1].toLowerCase() === "true";
        cleanReply = cleanReply.replace(looseMatch[0], "").trim();
      }
    }
  }

  // 3. Semantic heuristic fallback from tutor response text
  if (isCorrect === null) {
    const firstLines = cleanReply.slice(0, 300);
    if (/(?:回答正确|完全正确|选择正确|你的答案是正确的|判断非常准确|答对了|毫无疑问是正确的|思路非常清晰)/.test(firstLines)) {
      isCorrect = true;
      needFollowUp = false;
    } else if (/(?:回答错误|不太正确|并不正确|选错了|不是这个选项|再仔细想一下|存在偏差|答案并不是|很遗憾)/.test(firstLines)) {
      isCorrect = false;
      needFollowUp = true;
    }
  }

  // Final cleanup of any trailing code blocks
  cleanReply = cleanReply.replace(/```(?:evaluation)?\s*[\s\S]*?```/gi, "").trim();

  return { cleanReply, isCorrect, isMastered, needFollowUp };
}

/**
 * Intelligent Heuristic Socratic Tutor fallback
 * Ensures instant, smooth tutoring without crashing when offline or without API key.
 */
function generateHeuristicTutorReply(params: {
  question: any;
  userAnswer?: string;
  messages: any[];
  subject: string;
  action: string;
}): {
  reply: string;
  isCorrect: boolean | null;
  isMastered: boolean | null;
  needFollowUp: boolean;
} {
  const { question, userAnswer, subject, action } = params;
  const official = (question.officialAnswer || "").trim().toUpperCase();

  // Helper to parse letter sets (supporting "ABC", "A, B, C", "选ABC", "A、B、C", etc.)
  const parseLetters = (str: string): string[] => {
    if (!str) return [];
    return Array.from(new Set(str.toUpperCase().replace(/[^A-E]/g, "").split(""))).sort();
  };

  const officialLetters = parseLetters(official);
  const isMulti = officialLetters.length > 1 || question.type === "multiple_choice";

  if (action === "init") {
    let optPreview = "";
    if (question.options) {
      optPreview = Object.entries(question.options)
        .filter(([_, v]) => Boolean(v))
        .map(([k, v]) => `\n- **${k}**: ${v}`)
        .join("");
    }

    const formatHint = isMulti
      ? "（💡 提示：本题为多选题，直接输入选项字母即可，如 ABC，顺序与分隔符不限）"
      : "（💡 提示：直接输入选项字母即可，如 B 或 选B）";

    const questionTypeLabel = question.questionType || (isMulti ? "多选题" : question.type === "fill_in_blank" ? "填空题" : "单选题");

    return {
      reply: `你好！我是你的考研【${subject}】AI 强化私教 🎓\n\n我们现在来重点突破这道高频核心题。请不要看解析，独立思考并给出你的判断：\n\n📌 **题目【${questionTypeLabel}】**：\n${question.content}${optPreview ? `\n\n${optPreview}` : ""}\n\n请直接回复你的答案选项或解题思路，我会为你逐步拆解点拨！\n${formatHint}`,
      isCorrect: null,
      isMastered: null,
      needFollowUp: true,
    };
  }

  // Evaluate userAnswer
  const ans = (userAnswer || "").trim();
  const userLetters = parseLetters(ans);

  let isMatch = false;
  if (officialLetters.length > 0) {
    if (isMulti) {
      isMatch =
        userLetters.length === officialLetters.length &&
        userLetters.every((l, idx) => l === officialLetters[idx]);
    } else {
      isMatch = userLetters.length === 1 && userLetters[0] === officialLetters[0];
    }
  } else {
    isMatch = ans.toLowerCase() === official.toLowerCase();
  }

  if (isMatch) {
    const displayAnswer = officialLetters.length > 0 ? officialLetters.join("") : official;
    return {
      reply: `🎉 **回答完全正确！选择 [${displayAnswer}] 非常准确！**\n\n💡 **核心破题要点**：\n${question.explanation ? question.explanation.slice(0, 280) : "本题紧扣核心考点，抓住了题干核心逻辑与约束条件，成功排除了干扰项。"}\n\n你对此题的解题逻辑非常清晰！如果是错题复习，在错题库中连续答对 3 次即可彻底攻克并移出。准备好挑战下一题了吗？`,
      isCorrect: true,
      isMastered: false,
      needFollowUp: false,
    };
  } else {
    // Answer was incorrect - give specific feedback on wrong / missed options
    const extraLetters = userLetters.filter((l) => !officialLetters.includes(l));
    const missedLetters = officialLetters.filter((l) => !userLetters.includes(l));
    let specificDetail = "";

    if (isMulti) {
      if (extraLetters.length > 0 && missedLetters.length > 0) {
        specificDetail = `⚠️ **错因诊断**：你多选了干扰项 **[${extraLetters.join("、")}]**，且少选了正确项 **[${missedLetters.join("、")}]**。`;
      } else if (extraLetters.length > 0) {
        specificDetail = `⚠️ **错因诊断**：你多选了干扰项 **[${extraLetters.join("、")}]**；正确选项你已经全部圈出，请再仔细审视该干扰项是否有绝对化或概念偷换。`;
      } else if (missedLetters.length > 0) {
        specificDetail = `⚠️ **错因诊断**：你挑选的选项都是正确的，但还少选了 **[${missedLetters.join("、")}]**，请重新比对题干的全面限定条件。`;
      } else {
        specificDetail = `⚠️ **作答提示**：未能识别到有效选项字母，直接输入选项即可（如 ${officialLetters.join("")}，顺序不限）。`;
      }
    } else {
      if (userLetters.length > 0) {
        specificDetail = `⚠️ **错因诊断**：你选错了 **[${userLetters.join("")}]**，该选项属于命题高频干扰项，请重新比对题干约束。`;
      } else {
        specificDetail = `⚠️ **作答提示**：未能识别到有效选项字母，请输入如 A/B/C/D。`;
      }
    }

    return {
      reply: `🤔 **再仔细斟酌一下，你的答案还有偏差哦。**\n\n${specificDetail}\n\n💡 **老师给你的思考线索**：\n1. 注意关注题干中的核心关键词与逻辑主线，避免落入出题人的偷换概念或过度推断陷阱；\n2. ${question.explanation ? `提示：${question.explanation.slice(0, 160)}...` : "仔细比对各个选项之间的细微差别，思考哪个选项与题干前提关联最紧密。"}\n\n请再审视一遍题目，重新告诉我你的新判断或疑问吧！`,
      isCorrect: false,
      isMastered: false,
      needFollowUp: true,
    };
  }
}
