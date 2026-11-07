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

        const parseLetters = (str: string): string[] => {
          if (!str || str === "未作答") return [];
          return Array.from(new Set(str.toUpperCase().replace(/[^A-E]/g, "").split(""))).sort();
        };
        const uKeys = parseLetters(userAnswer);
        const cKeys = parseLetters(correctAnswer);
        const wSelected = uKeys.filter((k) => !cKeys.includes(k));
        const mOptions = cKeys.filter((k) => !uKeys.includes(k));

        const userMessage = `【考试试卷】：${examTitle || "真题试卷"}
【学科领域】：${detectedSubject}
【题目内容】：${question.content}
${optionsText ? `【选项列表】：\n${optionsText}\n` : ""}
【标准答案】：${correctAnswer || "详见解析"}
【考生的实际作答】：${userAnswer || "未作答"}${wSelected.length > 0 ? ` (其中错选/多选了: ${wSelected.join("、")})` : ""}${mOptions.length > 0 ? ` (漏选了: ${mOptions.join("、")})` : ""}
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
  // 1. Direct explicit match
  const explicit = `${subject || ""} ${question?.subject || ""}`.trim().toLowerCase();
  if (explicit.includes("858") || explicit.includes("材料")) return "苏州大学858材料学";
  if (explicit.includes("英语") || explicit.includes("english")) return "考研英语";
  if (
    explicit.includes("政治") ||
    explicit.includes("马原") ||
    explicit.includes("毛中特") ||
    explicit.includes("思修") ||
    explicit.includes("史纲") ||
    explicit.includes("唯物") ||
    explicit.includes("辩证")
  ) {
    return "考研政治";
  }
  if (
    explicit.includes("数学") ||
    explicit.includes("高数") ||
    explicit.includes("线代") ||
    explicit.includes("概率")
  ) {
    return "考研数学";
  }

  // 2. Content & title inference
  const content = question?.content || "";
  const passageTitle = question?.passageTitle || "";
  const pId = question?.passageId || "";
  const qId = question?.id || "";
  const combined = `${subject} ${examTitle} ${content} ${passageTitle} ${pId} ${qId}`.toLowerCase();

  // Politics check (check first to prevent philosophy / dialectics from being misclassified)
  if (
    combined.includes("政治") ||
    combined.includes("徐涛") ||
    combined.includes("马原") ||
    combined.includes("毛中特") ||
    combined.includes("思修") ||
    combined.includes("史纲") ||
    combined.includes("辩证") ||
    combined.includes("唯物") ||
    combined.includes("哲学") ||
    combined.includes("认识论") ||
    combined.includes("矛盾") ||
    combined.includes("生产力") ||
    combined.includes("生产关系") ||
    combined.includes("多选题精练") ||
    combined.includes("真理") ||
    combined.includes("价值") ||
    combined.includes("上层建筑")
  ) {
    return "考研政治";
  }

  // English check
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

  // 858 Materials check
  if (
    combined.includes("858") ||
    combined.includes("材料科学") ||
    combined.includes("晶体") ||
    combined.includes("相图") ||
    combined.includes("玻璃") ||
    combined.includes("位错") ||
    combined.includes("布拉菲") ||
    combined.includes("空间点阵") ||
    (combined.includes("苏州大学") && combined.includes("材料"))
  ) {
    return "苏州大学858材料学";
  }

  // Math check
  if (
    combined.includes("数学") ||
    combined.includes("高数") ||
    combined.includes("线代") ||
    combined.includes("概率") ||
    combined.includes("微积分") ||
    combined.includes("导数") ||
    combined.includes("积分") ||
    combined.includes("极限") ||
    combined.includes("行列式") ||
    combined.includes("特征值")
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

  // Helper to parse letter sets (supporting multi-choice like "ABC" or "A, B, C")
  const parseLetterList = (str: string): string[] => {
    if (!str || str === "未作答") return [];
    return Array.from(new Set(str.toUpperCase().replace(/[^A-E]/g, "").split(""))).sort();
  };

  const userKeys = parseLetterList(userAnswer);
  const correctKeys = parseLetterList(correctAnswer);

  // Set arithmetic:
  // 错选 (wrongSelected) = userKeys - correctKeys (options user erroneously chose)
  const wrongSelected = userKeys.filter((k) => !correctKeys.includes(k));
  // 漏选 (missedOptions) = correctKeys - userKeys (correct options user missed)
  const missedOptions = correctKeys.filter((k) => !userKeys.includes(k));
  // 正选 (correctlySelected) = userKeys ∩ correctKeys (correct options user successfully chose)
  const correctlySelected = userKeys.filter((k) => correctKeys.includes(k));

  const isAllCorrect = userKeys.length > 0 && wrongSelected.length === 0 && missedOptions.length === 0;

  // 1. 科目专属诊断头部
  if (subject === "考研英语") {
    parts.push(`### 📖 考研英语 · 核心语境与考点深度诊断\n`);
  } else if (subject === "考研政治") {
    parts.push(`### 🚩 考研政治 · 核心考纲理论机理精析\n`);
  } else if (subject === "考研数学") {
    parts.push(`### 📐 考研数学 · 定理判据与计算误区诊断\n`);
  } else if (subject === "苏州大学858材料学") {
    parts.push(`### 🧪 858材料科学基础 · 微观机理与热力学诊断\n`);
  } else {
    parts.push(`### 🎓 考研专业课 · 核心考点与解题逻辑深度诊断\n`);
  }

  // 2. 作答对错及错选/漏选分析（依据集合差集精确归因）
  if (isAllCorrect) {
    parts.push(`#### 🎉 作答完全正确！`);
    parts.push(`你精准识别了全部正确选项【${correctKeys.join("")}】，对该题考查的理论内涵与逻辑主线掌握透彻。\n`);
  } else if (userAnswer && userAnswer !== "未作答") {
    // A. 错选干扰项分析 (仅列入真正选错的选项，绝不包含用户选对的正解项)
    if (wrongSelected.length > 0) {
      parts.push(`#### ❌ 错选干扰项【${wrongSelected.join("、")}】失分原因剖析`);
      for (const optKey of wrongSelected) {
        const optVal = options[optKey];
        const optTitle = optVal ? `- **选项 ${optKey}（${optVal}）**` : `- **选项 ${optKey}**`;
        parts.push(optTitle);

        const optAnalysis = extractOptionAnalysis(explanation, optKey);
        if (optAnalysis) {
          parts.push(`  > ${optAnalysis}`);
        } else {
          // 学科专属避坑提示
          if (subject === "考研政治") {
            parts.push(
              `  > ⚠️ **干扰项剖析**：选项「${optVal || optKey}」属于考研政治常见命题陷阱，可能存在偷换主体、夸大历史作用、使用绝对化表述（如彻底、消除），或与题干时事政策背景不符。`
            );
          } else if (subject === "考研英语") {
            parts.push(
              `  > ⚠️ **命题陷阱警示**：选项「${optVal || optKey}」在篇章语境中存在概念过度外延、褒贬色彩倒置或主谓宾语义搭配不当，易受中文直译母语思维惯性误导。`
            );
          } else if (subject === "考研数学") {
            parts.push(
              `  > ⚠️ **易错点警示**：选项「${optVal || optKey}」往往因忽略定理成立的前置充分必要条件（如连续性、可微性，或矩阵正定、对称前提），或代数符号正负判断失误。`
            );
          } else if (subject === "苏州大学858材料学") {
            parts.push(
              `  > ⚠️ **微观机理警示**：选项「${optVal || optKey}」混淆了关键相变机理或晶体结构特征，不符合热力学自由能判据或微观组织构效规律。`
            );
          } else {
            parts.push(
              `  > ⚠️ **命题陷阱警示**：选项「${optVal || optKey}」为命题人设置的典型干扰项，概念边界模糊，与题干限定的特定时空范围或逻辑前提相悖。`
            );
          }
        }
      }
      parts.push("");
    }

    // B. 漏选正选项分析
    if (missedOptions.length > 0) {
      parts.push(`#### ⚠️ 遗漏正选项【${missedOptions.join("、")}】考点未识别提示`);
      for (const optKey of missedOptions) {
        const optVal = options[optKey];
        const optTitle = optVal ? `- **选项 ${optKey}（${optVal}）**` : `- **选项 ${optKey}**`;
        parts.push(optTitle);

        const optAnalysis = extractOptionAnalysis(explanation, optKey);
        if (optAnalysis) {
          parts.push(`  > ${optAnalysis}`);
        } else {
          if (subject === "考研政治") {
            parts.push(
              `  > 📌 **漏选考点**：选项「${optVal || optKey}」准确切中题干设问指向，表述精准符合考纲核心原理与党中央重要战略部署，属于必选的科学论断。`
            );
          } else {
            parts.push(
              `  > 📌 **正解考点**：选项「${optVal || optKey}」切中题干核心逻辑，符合官方考纲与参考答案设定的正向考察意图。`
            );
          }
        }
      }
      parts.push("");
    }

    // C. 若存在部分选对的选项，予以肯定
    if (correctlySelected.length > 0 && (wrongSelected.length > 0 || missedOptions.length > 0)) {
      parts.push(`> 💡 **已正确识别选项【${correctlySelected.join("、")}】**：你已准确判断了该部分选项，基础考点理解到位，重点需加强对干扰项排除与全面审题的训练。\n`);
    }
  }

  // 3. 正确选项逐项权威机理依据
  parts.push(`#### ✅ 标准答案【${correctKeys.length > 0 ? correctKeys.join("") : correctAnswer}】的核心解题依据`);
  if (correctKeys.length > 0) {
    for (const optKey of correctKeys) {
      const optVal = options[optKey];
      const optTitle = optVal ? `- **选项 ${optKey}（${optVal}）**` : `- **选项 ${optKey}**`;
      parts.push(optTitle);

      const optAnalysis = extractOptionAnalysis(explanation, optKey);
      if (optAnalysis) {
        parts.push(`  > ${optAnalysis}`);
      } else {
        if (subject === "考研政治") {
          parts.push(`  > 📌 **正解理论依据**：选项「${optVal || optKey}」完全符合马克思主义哲学原理、毛中特或最新时政考纲既定论断，表述严谨科学。`);
        } else if (subject === "考研英语") {
          parts.push(`  > 📌 **语境与搭配依据**：选项「${optVal || optKey}」符合真题篇章上下文的逻辑顺承关系与地道英文词汇搭配，准确传达作者主旨。`);
        } else if (subject === "考研数学") {
          parts.push(`  > 📌 **定理判据**：选项「${optVal || optKey}」由数学定理严格推导成立，无边界反例，结论严谨完备。`);
        } else if (subject === "苏州大学858材料学") {
          parts.push(`  > 📌 **物理化学机理**：选项「${optVal || optKey}」符合晶体微观结构对称性、缺陷热力学或相图平衡转变法则。`);
        } else {
          parts.push(`  > 📌 **正解关键**：选项「${optVal || optKey}」符合学科大纲核心知识体系与命题立意要求。`);
        }
      }
    }
  }

  // 4. 引用试卷题库标准解析（注明出处，规范引用）
  if (explanation && explanation.trim()) {
    const cleanExp = explanation.slice(0, 320).trim();
    parts.push(`\n> **【参考解析】**：${cleanExp}${explanation.length > 320 ? "..." : ""}`);
  }

  // 5. 专属避坑与提分心法
  parts.push(`\n#### 💡 提分与避坑核心指南`);
  if (subject === "考研英语") {
    if (question.isCloze) {
      parts.push(
        `- **完形填空核心法则**：牢记「首句定基调」，关注空格前后的固定介词搭配与动宾呼应；遇到连词辨析时，先研判句子间的转折（However/While）、让步或因果逻辑。`
      );
    } else {
      parts.push(
        `- **阅读理解命题规律**：考研阅读干扰项通常具备「偷换概念、反向干扰、无中生有、张冠李戴」四大特征。做题时必须紧扣段落主题句与转折词后的核心论断，拒绝主观脑补。`
      );
    }
  } else if (subject === "考研政治") {
    parts.push(
      `- **审题抓关键限定词**：多选题审题时先圈画主体与限定词（如「根本原因」、「本质区别」、「客观条件」）；凡包含「绝对化夸大词汇（彻底、完全消除）」的选项通常优先排除；注意选项本身表述正确但与题干无关的张冠李戴项。`
    );
  } else if (subject === "考研数学") {
    parts.push(
      `- **巧用反例法与特殊值法**：选择题若直接推导复杂，可尝试代入满足条件的简明函数（如 $f(x)=x$）或特殊对称矩阵排除错误项，省时且不易出错。`
    );
  } else if (subject === "苏州大学858材料学") {
    const content = question.content || "";
    if (/固溶|强化|位错|晶界|塑性|变形/i.test(content)) {
      parts.push(
        `- **强化机理与微观缺陷要诀**：固溶强化主要源于溶质原子引起的晶格畸变及其与位错的交互作用（弹性、电学、模量气团锁定），阻碍位错滑移运动，从而提高强度与硬度；细晶强化则是唯一能同时提升强度和韧性的机制。`
      );
    } else if (/键合|电负性|离子键|共价键|范德华/i.test(content)) {
      parts.push(
        `- **化学键与原子结合能要诀**：离子键无饱和性与方向性，依靠库仑静电引力结合；共价键由共用电子对构成，具有显著的方向性与饱和性；两元素电负性差值越大，离子键比例越高。`
      );
    } else if (/配位数|密排|晶胞|点阵|晶体结构|滑移/i.test(content)) {
      parts.push(
        `- **晶体结构与点阵审题要点**：严格区分「空间点阵（几何点抽象）」与「晶体结构（点阵 + 结构基元）」；立方晶系仅有 SC、BCC、FCC 三种布拉菲点阵，不存在底心立方；FCC 与 HCP 配位数均为 12，BCC 为 8。`
      );
    } else if (/相图|相律|共晶|形核|过冷/i.test(content)) {
      parts.push(
        `- **相平衡与相变热力学要诀**：恒压相律 $f = C - P + 1$；结晶热力学驱动力随过冷度增大而增加；二元相图两相区任意合金成分的平衡相相对质量分数严格遵循杠杆定律。`
      );
    } else if (/玻璃/i.test(content)) {
      parts.push(
        `- **氧化物玻璃形成体要诀**：根据扎卡里阿森（Zachariasen）规则，$SiO_2$、$B_2O_3$、$P_2O_5$ 是经典网络形成体；$SiC$ 等强共价高熔点晶体由于形核驱动力极大，冷却时瞬间结晶，绝不可能形成玻璃。`
      );
    } else {
      parts.push(
        `- **858 核心机理心法**：紧扣微观组织结构与宏观力学/物理性能之间的内在构效关系，紧抓热力学平衡判据与动力学扩散机制进行因果推演。`
      );
    }
  } else {
    parts.push(
      `- **解题心法**：紧扣题干设问核心前提，比对各个选项的细微区别，重点剔除概念偷换与范围过宽的干扰项。`
    );
  }

  // 6. 严密模板空槽清洗过滤（确保绝无（）、（……）等空白占位）
  let resultText = parts.join("\n");
  resultText = resultText.replace(/（\s*）/g, "");
  resultText = resultText.replace(/（\s*……\s*）/g, "");
  resultText = resultText.replace(/\(\s*\)/g, "");

  return resultText;
}
