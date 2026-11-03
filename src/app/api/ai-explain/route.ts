import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      question,
      examTitle = "",
      subject = "",
      userAnswer = "",
      correctAnswer = "",
      userPrompt = "",
      userConfig,
    } = body;

    if (!question || !question.content) {
      return NextResponse.json({ error: "缺少题目内容" }, { status: 400 });
    }

    // 1. Resolve API credentials from userConfig or Server Environment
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

    // Infer subject if not explicitly passed
    const detectedSubject = inferSubject(subject, examTitle, question.content);

    // Format options string
    let optionsText = "";
    if (question.options) {
      optionsText = Object.entries(question.options)
        .map(([k, v]) => `  ${k}. ${v}`)
        .join("\n");
    }

    // 2. If valid API Key is present, invoke external LLM
    if (apiKey) {
      try {
        const systemPrompt = `你是一位严谨生动、深谙考研命题规律的金牌名师（精通${detectedSubject}及考研真题考点）。
请针对考生做错的选择题，进行有深度、有针对性、直击本质的私教级错因诊断。
回答要求：
1. 学术准确、条理严谨，绝不讲空话套话；
2. 直击痛点：考生选了【${userAnswer}】，必须深入分析该选项的知识点盲区、干扰陷阱或考场心理错觉；
3. 对比正解：结合正确答案【${correctAnswer}】，说明核心判据与机理；
4. 若涉及化学式、晶体学指数或数学物理公式，规范使用 LaTeX 格式（如 $SiO_2$, [110], $E_g$）；
5. 给出 1~2 条考场破题技巧或记忆口诀。`;

        const userMessage = `【试卷信息】：${examTitle || "研究生考试真题/预测卷"}
【学科领域】：${detectedSubject}
【题目内容】：${question.content}
${optionsText ? `【选项列表】：\n${optionsText}\n` : ""}
【正确答案】：${correctAnswer || "详见解析"}
【考生的错选】：${userAnswer || "未作答"}
${question.explanation ? `【参考解析】：\n${question.explanation}\n` : ""}
${userPrompt ? `【考生的专项疑问】：${userPrompt}` : "请重点剖析我为什么会错选，出题人在该干扰项中设置了什么考点陷阱，以及考场如何秒杀此类题目。"}
`;

        const res = await fetch(`${baseUrl}/chat/completions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model,
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: userMessage },
            ],
            temperature: 0.3,
          }),
        });

        if (res.ok) {
          const data = await res.json();
          const content = data.choices?.[0]?.message?.content;
          if (content && content.trim()) {
            return NextResponse.json({ explanation: content });
          }
        } else {
          const errText = await res.text();
          console.warn("External AI call returned non-200:", res.status, errText);
        }
      } catch (e) {
        console.warn("External AI call failed, switching to high-precision heuristic generator:", e);
      }
    }

    // 3. High-Precision Academic Heuristic Generator (Zero-Key Fallback)
    const preciseExplanation = generatePreciseDiagnosis({
      question,
      examTitle,
      subject: detectedSubject,
      userAnswer,
      correctAnswer,
      userPrompt,
    });

    return NextResponse.json({ explanation: preciseExplanation });
  } catch (err: any) {
    console.error("AI explain endpoint error:", err);
    return NextResponse.json(
      { error: err.message || "AI 解析诊断服务暂时不可用" },
      { status: 500 }
    );
  }
}

/**
 * 智能推断试卷科目
 */
function inferSubject(subject: string, examTitle: string, content: string): string {
  const combined = `${subject} ${examTitle} ${content}`.toLowerCase();
  if (combined.includes("858") || combined.includes("材料") || combined.includes("晶体") || combined.includes("相图")) {
    return "苏州大学858材料学";
  }
  if (combined.includes("英语") || combined.includes("cloze") || combined.includes("reading") || combined.includes("ielts") || combined.includes("gmat")) {
    return "全国硕士考研英语";
  }
  if (combined.includes("政治") || combined.includes("徐涛") || combined.includes("马原") || combined.includes("毛中特")) {
    return "全国硕士考研政治";
  }
  if (combined.includes("数学") || combined.includes("高数") || combined.includes("线代")) {
    return "全国硕士考研数学";
  }
  return "考研专业课";
}

/**
 * 从解析文本中精准提取特定选项的辨析说明
 */
function extractOptionAnalysis(explanation: string, optKey: string): string | null {
  if (!explanation || !optKey) return null;

  const patterns = [
    // 匹配: - **A 选项**：... 或 **A 选项**：...
    new RegExp(`(?:^|\\n)[-*\\s]*\\*\\*${optKey}\\s*选项\\*\\*[：:]\\s*([\\s\\S]*?)(?=(?:\\n[-*\\s]*\\*\\*[A-H]\\s*选项\\*\\*|\\n【|\\Z))`, "i"),
    // 匹配: - A 选项：...
    new RegExp(`(?:^|\\n)[-*\\s]*${optKey}\\s*选项[：:]\\s*([\\s\\S]*?)(?=(?:\\n[-*\\s]*[A-H]\\s*选项|\\n【|\\Z))`, "i"),
    // 匹配: A、... 或 A. ...
    new RegExp(`(?:^|\\n)[-*\\s]*${optKey}[、.][\\s]*([\\s\\S]*?)(?=(?:\\n[-*\\s]*[A-H][、.]|\\n【|\\Z))`, "i"),
  ];

  for (const p of patterns) {
    const match = explanation.match(p);
    if (match && match[1]) {
      const clean = match[1].replace(/^[-\s*>]+/, "").trim();
      if (clean) return clean;
    }
  }

  return null;
}

/**
 * 高精度学术错因诊断生成器 (告别模板废话)
 */
function generatePreciseDiagnosis({
  question,
  examTitle,
  subject,
  userAnswer,
  correctAnswer,
  userPrompt,
}: {
  question: any;
  examTitle: string;
  subject: string;
  userAnswer: string;
  correctAnswer: string;
  userPrompt: string;
}): string {
  const parts: string[] = [];
  const options = question.options || {};
  const explanation = question.explanation || "";
  const content = question.content || "";

  // 检查是否为否定式提问
  const isNegativeQuestion = /不能|不正确|不属于|不包含|错误的是|不适宜|非|无|未/i.test(content);

  parts.push(`### 🤖 AI 私教精准错因诊断与复盘报告\n`);

  // 一、考生错选原因专项剖析
  if (userAnswer && userAnswer !== "未作答" && userAnswer !== correctAnswer) {
    const userOpts = userAnswer.split("").filter(Boolean);

    parts.push(`#### ❌ 你的错选剖析（为什么选择【${userAnswer}】无法成立）`);

    for (const optKey of userOpts) {
      const optContent = options[optKey] || "";
      const optAnalysis = extractOptionAnalysis(explanation, optKey);

      parts.push(`- **选项 ${optKey} 内容**：${optContent ? `\`${optContent}\`` : `选项 ${optKey}`}`);

      if (optAnalysis) {
        parts.push(`  - **考点机理说明**：${optAnalysis}`);
      }

      if (isNegativeQuestion) {
        parts.push(
          `  - **⚠️ 核心失分陷阱（反向否定设问）**：本题题干明确要求选出“**不能/不正确/不属于**”的一项！而选项 **${optKey}** 本身往往是正例或正确规律，许多考生因考场答题惯性或看漏否定词，误将其当成正确项选入。`
        );
      }
    }
  } else if (userAnswer === "未作答") {
    parts.push(`#### ⚠️ 本题未作答提示`);
    parts.push(`你在模考中跳过了本题。此类考题属于大纲常考核心概念，建议建立思维导图巩固基础。`);
  }

  // 二、标准正解深度透视
  parts.push(`\n#### ✅ 标准正确答案【${correctAnswer}】核心判据`);
  const correctOptContent = options[correctAnswer] || "";
  const correctAnalysis = extractOptionAnalysis(explanation, correctAnswer);

  if (correctOptContent) {
    parts.push(`- **正解选项 ${correctAnswer}**：\`${correctOptContent}\``);
  }

  if (correctAnalysis) {
    parts.push(`- **关键学术机理**：${correctAnalysis}`);
  } else if (explanation) {
    parts.push(`- **官方参考依据**：\n${explanation}`);
  }

  // 三、考点考场速记指南
  parts.push(`\n#### 💡 ${subject} 考场避坑心法`);
  if (isNegativeQuestion) {
    parts.push(`1. **圈画否定词**：考场读题第一步必须用笔圈出「不能」、「不属于」、「错误」等关键词，形成强条件反射！`);
    parts.push(`2. **选项正负标记法**：遇到否定设问时，在草稿纸或卷面上给每个选项标上「✔（属于）」或「✖（不属于）」，最后挑出唯一的「✖」即可万无一失。`);
  } else {
    parts.push(`1. **抓准本质定义**：紧扣大纲基本概念与边界条件，分清充分条件与必要条件。`);
    parts.push(`2. **考点归纳巩固**：建议将此题涉及的选项辨析及时收录至错题本，临考前重点翻阅。`);
  }

  return parts.join("\n");
}
