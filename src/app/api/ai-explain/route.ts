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
    const detectedSubject = inferSubject(subject, examTitle, question);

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
        let subjectExpertise = "各科目大纲考点与命题规律";
        if (detectedSubject === "考研英语") {
          subjectExpertise = "考研英语完形填空语境搭配、长难句语法解构、阅读理解逻辑架构与干扰项辨析";
        } else if (detectedSubject === "苏州大学858材料学") {
          subjectExpertise = "材料科学基础晶体学、位错缺陷、相图相变与材料物理化学理论本质";
        } else if (detectedSubject === "考研政治") {
          subjectExpertise = "考研政治马原辩证唯物主义、毛中特体系、史纲逻辑与时政命题陷阱";
        } else if (detectedSubject === "考研数学") {
          subjectExpertise = "高等数学微积分定理、线性代数矩阵变换、概率论与数理统计严格推导";
        }

        const systemPrompt = `你是一位教学严谨、造诣深厚的全国考研金牌名师（精通${detectedSubject}，深谙${subjectExpertise}）。
请针对考生在模考中做错的这道试题，进行有深度、直击学科核心本质的错因诊断。
回答准则：
1. 【拒绝假大空套话】：严禁讲毫无营养的假大空套话，必须立足于【${detectedSubject}】的真实学科知识点与出题逻辑！
2. 【错选项深度剖析】：考生选了【${userAnswer}】，请分析该选项的命题陷阱及考生混淆的知识盲区；
3. 【正解逻辑机理】：结合正确答案【${correctAnswer}】，给出令人信服的学科依据与推导/定位过程；
4. 【提分避坑指南】：给出 2~3 条该考点真题常考的解题心法与避坑建议；
5. 【格式规范】：排版清晰，专业规范。`;

        const userMessage = `【考试试卷】：${examTitle || "真题试卷"}
【学科领域】：${detectedSubject}
【题目内容】：${question.content}
${optionsText ? `【选项列表】：\n${optionsText}\n` : ""}
【标准答案】：${correctAnswer || "详见解析"}
【考生的错选】：${userAnswer || "未作答"}
${question.explanation ? `【题库解析】：\n${question.explanation}\n` : ""}
${userPrompt ? `【考生的专项疑问】：${userPrompt}` : "请重点剖析我选择该选项背后的学科知识盲区，讲透核心规律与解题本质。"}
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

function inferSubject(subject: string, examTitle: string, question: any): string {
  const content = question?.content || "";
  const passageTitle = question?.passageTitle || "";
  const pId = question?.passageId || "";
  const qId = question?.id || "";
  const combined = `${subject} ${examTitle} ${content} ${passageTitle} ${pId} ${qId}`.toLowerCase();

  if (
    combined.includes("英语") ||
    combined.includes("english") ||
    combined.includes("cloze") ||
    combined.includes("ielts") ||
    combined.includes("gmat") ||
    combined.includes("reading") ||
    question?.isCloze ||
    /^[A-Za-z0-9\s.,'’“”—\-–?:;!]+$/.test(content.slice(0, 50))
  ) {
    return "考研英语";
  }
  if (
    combined.includes("858") ||
    combined.includes("材料") ||
    combined.includes("晶体") ||
    combined.includes("相图") ||
    combined.includes("玻璃") ||
    combined.includes("苏州大学")
  ) {
    return "苏州大学858材料学";
  }
  if (
    combined.includes("政治") ||
    combined.includes("徐涛") ||
    combined.includes("马原") ||
    combined.includes("毛中特") ||
    combined.includes("思修") ||
    combined.includes("史纲")
  ) {
    return "考研政治";
  }
  if (
    combined.includes("数学") ||
    combined.includes("高数") ||
    combined.includes("线代") ||
    combined.includes("概率")
  ) {
    return "考研数学";
  }
  return "考研专业课";
}

function extractOptionAnalysis(explanation: string, optKey: string): string | null {
  if (!explanation || !optKey) return null;

  const patterns = [
    new RegExp(
      `(?:^|\\n)[-*\\s]*\\*\\*${optKey}\\s*选项(?:\\s*\\([^)]+\\))?\\*\\*[：:]\\s*([\\s\\S]*?)(?=(?:\\n[-*\\s]*\\*\\*[A-H]\\s*选项|\\n【|\\Z))`,
      "i"
    ),
    new RegExp(
      `(?:^|\\n)[-*\\s]*${optKey}\\s*选项(?:\\s*\\([^)]+\\))?[：:]\\s*([\\s\\S]*?)(?=(?:\\n[-*\\s]*[A-H]\\s*选项|\\n【|\\Z))`,
      "i"
    ),
    new RegExp(
      `(?:^|\\n)[-*\\s]*${optKey}[、.][\\s]*([\\s\\S]*?)(?=(?:\\n[-*\\s]*[A-H][、.]|\\n【|\\Z))`,
      "i"
    ),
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
 * 学科专属深度原理剖析引擎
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

  // 1. 考研英语专属解析引擎
  if (subject === "考研英语") {
    parts.push(`### 📖 考研英语 · 核心语境与考点深度诊断\n`);

    if (userAnswer && userAnswer !== "未作答" && userAnswer !== correctAnswer) {
      parts.push(`#### ❌ 干扰项【${userAnswer}】失分原因剖析`);
      const userOpts = userAnswer.split("").filter(Boolean);
      for (const optKey of userOpts) {
        const optVal = options[optKey] || "";
        const optAnalysis = extractOptionAnalysis(explanation, optKey);
        parts.push(`- **选项 ${optKey}（${optVal}）**：`);
        if (optAnalysis) {
          parts.push(`  > ${optAnalysis}`);
        } else {
          parts.push(
            `  > ⚠️ **命题陷阱警示**：该选项属于考研高频干扰项。在文意语境中存在词义过度引申或主宾搭配不当，容易受中文母语思维惯性干扰。`
          );
        }
      }
    }

    parts.push(`\n#### ✅ 标准答案【${correctAnswer}】的核心解题依据`);
    const correctVal = options[correctAnswer] || "";
    const correctAnalysis = extractOptionAnalysis(explanation, correctAnswer);
    parts.push(`- **选项 ${correctAnswer}（${correctVal}）**：`);
    if (correctAnalysis) {
      parts.push(`  > ${correctAnalysis}`);
    } else if (explanation) {
      parts.push(`  > ${explanation}`);
    } else {
      parts.push(
        `  > 📌 **正解关键**：符合真题篇章上下文的逻辑顺承关系与固定词汇搭配，准确表达作者主旨倾向。`
      );
    }

    parts.push(`\n#### 💡 考研命题避坑规律`);
    if (question.isCloze) {
      parts.push(
        `- **完形填空核心法则**：牢记「首句定基调」，关注空格前后的固定介词搭配与动宾呼应；遇到连词辨析时，先研判句子间的转折（However/While）、让步或因果逻辑。`
      );
    } else {
      parts.push(
        `- **阅读理解命题规律**：考研阅读干扰项通常具备「偷换概念、反向干扰、无中生有、张冠李戴」四大特征。做题时必须紧扣段落主题句与转折词后的核心论断，拒绝主观脑补。`
      );
    }

    return parts.join("\n");
  }

  // 2. 考研政治专属解析引擎
  if (subject === "考研政治") {
    parts.push(`### 🚩 考研政治 · 核心考纲理论机理精析\n`);

    if (userAnswer && userAnswer !== "未作答" && userAnswer !== correctAnswer) {
      parts.push(`#### ❌ 干扰项【${userAnswer}】命题陷阱特征`);
      const userOpts = userAnswer.split("").filter(Boolean);
      for (const optKey of userOpts) {
        const optVal = options[optKey] || "";
        const optAnalysis = extractOptionAnalysis(explanation, optKey);
        parts.push(`- **选项 ${optKey}（${optVal}）**：`);
        if (optAnalysis) {
          parts.push(`  > ${optAnalysis}`);
        } else {
          parts.push(
            `  > ⚠️ **干扰特征**：政治选择题常见设错手段包括「偷换概念、绝对化表述（如彻底消除、完全决定）、以偏概全或因果倒置」。`
          );
        }
      }
    }

    parts.push(`\n#### ✅ 正确选项【${correctAnswer}】权威理论依据`);
    const correctVal = options[correctAnswer] || "";
    const correctAnalysis = extractOptionAnalysis(explanation, correctAnswer);
    parts.push(`- **选项 ${correctAnswer}（${correctVal}）**：`);
    if (correctAnalysis) {
      parts.push(`  > ${correctAnalysis}`);
    } else if (explanation) {
      parts.push(`  > ${explanation}`);
    }

    parts.push(`\n#### 💡 政治选择题提分要诀`);
    parts.push(
      `- **审题抓关键**：看清是单选还是多选，圈画限定词（如根本原因、首要任务、基本前提）；凡出现绝对化夸大词汇的选项通常优先排除。`
    );

    return parts.join("\n");
  }

  // 3. 考研数学专属解析引擎
  if (subject === "考研数学") {
    parts.push(`### 📐 考研数学 · 定理判据与计算误区诊断\n`);

    if (userAnswer && userAnswer !== "未作答" && userAnswer !== correctAnswer) {
      parts.push(`#### ❌ 错选【${userAnswer}】知识盲区剖析`);
      const userOpts = userAnswer.split("").filter(Boolean);
      for (const optKey of userOpts) {
        const optVal = options[optKey] || "";
        const optAnalysis = extractOptionAnalysis(explanation, optKey);
        parts.push(`- **选项 ${optKey}（${optVal}）**：`);
        if (optAnalysis) {
          parts.push(`  > ${optAnalysis}`);
        } else {
          parts.push(
            `  > ⚠️ **易错点**：往往因忽略定理适用的前置条件（如可导性、连续性、矩阵对称性或反常积分敛散性边界）而导致误选。`
          );
        }
      }
    }

    parts.push(`\n#### ✅ 标准答案【${correctAnswer}】数学定理判据`);
    const correctVal = options[correctAnswer] || "";
    const correctAnalysis = extractOptionAnalysis(explanation, correctAnswer);
    parts.push(`- **选项 ${correctAnswer}（${correctVal}）**：`);
    if (correctAnalysis) {
      parts.push(`  > ${correctAnalysis}`);
    } else if (explanation) {
      parts.push(`  > ${explanation}`);
    }

    parts.push(`\n#### 💡 考研数学真题避坑要点`);
    parts.push(
      `- **巧用反例法与特殊值法**：选择题若直接推导复杂，可尝试代入满足条件的简明函数（如 $f(x)=x$）或特殊矩阵排除错误项。`
    );

    return parts.join("\n");
  }

  // 4. 苏州大学858材料学专属解析引擎
  parts.push(`### 🧪 858材料科学基础 · 微观机理与热力学诊断\n`);

  if (userAnswer && userAnswer !== "未作答" && userAnswer !== correctAnswer) {
    const userOpts = userAnswer.split("").filter(Boolean);
    parts.push(`#### ❌ 错选【${userAnswer}】微观缺陷与相变机理剖析`);

    for (const optKey of userOpts) {
      const optVal = options[optKey] || "";
      const optAnalysis = extractOptionAnalysis(explanation, optKey);

      parts.push(`- **选项 ${optKey}（${optVal}）考点机理**：`);
      if (optAnalysis) {
        parts.push(`  > ${optAnalysis}`);
      }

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
