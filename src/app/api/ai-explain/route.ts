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
        const systemPrompt = `你是一位教学严谨、学术造诣深厚的全国考研专业课金牌辅导名师（精通${detectedSubject}、材料科学基础晶体学/相图相变/功能物理等大纲考点）。
请针对考生在模考中做错的这道试题，进行有深度、有理论洞察力、直击物理与化学本质的学术级错因诊断。
回答准则：
1. 【拒绝假大空套话】：严禁讲诸如“圈画否定词”、“注意审题”、“很多同学容易忽视”等毫无营养的应试套话，直接讲硬核学科理论机理！
2. 【错选项深度剖析】：考生选了【${userAnswer}】，请从材料微观结构、热力学与动力学、结合键或缺陷反应本质上，讲透该选项的学术真伪和考生混淆的知识点；
3. 【正解本质机理】：结合正确答案【${correctAnswer}】，给出具有说服力的学术原理解释；
4. 【知识拓展体系】：结合苏大858真题考纲，提炼出 2~3 条该考点最容易被考官拿来设坑的深层规律；
5. 【公式符号】：若涉及化学式、晶体学指数或物化公式，规范使用 LaTeX 格式（如 $SiO_2$, [110], $\\Delta G$）。`;

        const userMessage = `【考试试卷】：${examTitle || "真题试卷"}
【学科领域】：${detectedSubject}
【题目内容】：${question.content}
${optionsText ? `【选项列表】：\n${optionsText}\n` : ""}
【标准答案】：${correctAnswer || "详见解析"}
【考生的错选】：${userAnswer || "未作答"}
${question.explanation ? `【题库解析】：\n${question.explanation}\n` : ""}
${userPrompt ? `【考生的专项疑问】：${userPrompt}` : "请重点剖析我选择该选项背后的学科知识盲区，讲透微观机理与本质规律。"}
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
            return NextResponse.json({ explanation: content, isRealAi: true });
          }
        } else {
          const errText = await res.text();
          console.warn("External AI call non-200:", res.status, errText);
        }
      } catch (e) {
        console.warn("External AI call error, falling back to academic knowledge engine:", e);
      }
    }

    // 3. Academic Knowledge Analysis Engine (When no external API key is active)
    const academicDiagnosis = generateAcademicDiagnosis({
      question,
      examTitle,
      subject: detectedSubject,
      userAnswer,
      correctAnswer,
    });

    return NextResponse.json({
      explanation: academicDiagnosis,
      isRealAi: false,
      needApiKeyNotice: true,
    });
  } catch (err: any) {
    console.error("AI explain endpoint error:", err);
    return NextResponse.json(
      { error: err.message || "AI 解析服务暂时不可用" },
      { status: 500 }
    );
  }
}

function inferSubject(subject: string, examTitle: string, content: string): string {
  const combined = `${subject} ${examTitle} ${content}`.toLowerCase();
  if (combined.includes("858") || combined.includes("材料") || combined.includes("晶体") || combined.includes("相图") || combined.includes("玻璃")) {
    return "苏州大学858材料学";
  }
  if (combined.includes("英语") || combined.includes("cloze") || combined.includes("reading")) {
    return "考研英语";
  }
  if (combined.includes("政治") || combined.includes("徐涛") || combined.includes("马原")) {
    return "考研政治";
  }
  if (combined.includes("数学") || combined.includes("高数")) {
    return "考研数学";
  }
  return "考研专业课";
}

function extractOptionAnalysis(explanation: string, optKey: string): string | null {
  if (!explanation || !optKey) return null;

  const patterns = [
    new RegExp(`(?:^|\\n)[-*\\s]*\\*\\*${optKey}\\s*选项\\*\\*[：:]\\s*([\\s\\S]*?)(?=(?:\\n[-*\\s]*\\*\\*[A-H]\\s*选项\\*\\*|\\n【|\\Z))`, "i"),
    new RegExp(`(?:^|\\n)[-*\\s]*${optKey}\\s*选项[：:]\\s*([\\s\\S]*?)(?=(?:\\n[-*\\s]*[A-H]\\s*选项|\\n【|\\Z))`, "i"),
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
 * 纯硬核学术原理剖析（零废话）
 */
function generateAcademicDiagnosis({
  question,
  examTitle,
  subject,
  userAnswer,
  correctAnswer,
}: {
  question: any;
  examTitle: string;
  subject: string;
  userAnswer: string;
  correctAnswer: string;
}): string {
  const parts: string[] = [];
  const options = question.options || {};
  const explanation = question.explanation || "";

  parts.push(`### 🧪 ${subject} · 核心考点学术机理精讲\n`);

  // 1. 深入剖析错选项
  if (userAnswer && userAnswer !== "未作答" && userAnswer !== correctAnswer) {
    const userOpts = userAnswer.split("").filter(Boolean);
    parts.push(`#### ❌ 错选【${userAnswer}】背后的知识盲区剖析`);

    for (const optKey of userOpts) {
      const optVal = options[optKey] || "";
      const optAnalysis = extractOptionAnalysis(explanation, optKey);

      parts.push(`- **选项 ${optKey}（${optVal}）考点机理**：`);
      if (optAnalysis) {
        parts.push(`  > ${optAnalysis}`);
      }

      // 针对常见典型概念给出材料学专业剖析
      if (/玻璃/i.test(question.content)) {
        if (optVal.includes("P2O5") || optVal.includes("SiO2") || optVal.includes("B2O3")) {
          parts.push(
            `  > 📌 **材料学本质深度拓展**：根据扎卡里阿森（Zachariasen）晶体化学规则与孙氏键强理论，**$SiO_2$、$B_2O_3$、$P_2O_5$ 是无机材料中最经典的三大氧化物玻璃网络形成体**。许多考生因平时仅熟悉石英硅酸盐玻璃，而误以为磷酸盐无法成玻。实际上 $P_2O_5$ 中配位多面体可通过顶角共用形成三维连续无规则网络，是重要的特种光学玻璃基质！`
          );
        }
      } else if (/点阵|晶系|立方/i.test(question.content)) {
        parts.push(
          `  > 📌 **空间点阵对称性本质**：注意区分「点阵（宏观周期性几何点群）」与「晶体结构（点阵 + 结构基元）」。立方晶系仅有 SC、BCC、FCC 三种布拉菲点阵，不存在底心立方。`
        );
      }
    }
  }

  // 2. 深入剖析正解项
  parts.push(`\n#### ✅ 正确选项【${correctAnswer}】的物理化学本质判据`);
  const correctVal = options[correctAnswer] || "";
  const correctAnalysis = extractOptionAnalysis(explanation, correctAnswer);

  parts.push(`- **选项 ${correctAnswer}（${correctVal}）判定依据**：`);
  if (correctAnalysis) {
    parts.push(`  > ${correctAnalysis}`);
  } else if (explanation) {
    parts.push(`  > ${explanation}`);
  }

  if (/玻璃/i.test(question.content) && correctVal.includes("SiC")) {
    parts.push(
      `  > 📌 **为什么 SiC 绝不能形成玻璃？**：玻璃形成的先决条件是熔体在冷却时必须能有效「抑制结晶过程」。$SiC$ 属于高熔点强共价晶体，化学键极具方向性与饱和性，熔体冷却时结晶形核与长大动力学阻力极小、结晶驱动力极大，瞬间就会晶化成闪锌矿或纤锌矿点阵，无法维持三维无规连续网络结构。`
    );
  }

  return parts.join("\n");
}
