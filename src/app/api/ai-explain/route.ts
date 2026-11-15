import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";

function hydrateServerExplanation(question: any): string {
  if (question?.explanation && typeof question.explanation === "string" && question.explanation.trim()) {
    return question.explanation;
  }
  const qId = String(question?.id || "");
  try {
    if (qId.startsWith("xutao-")) {
      const jsonPath = path.join(process.cwd(), "src", "data", "xutaoExams.json");
      if (fs.existsSync(jsonPath)) {
        const sets = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
        for (const s of sets) {
          const found = (s.questions || []).find((q: any) => q.id === qId);
          if (found?.explanation) return found.explanation;
        }
      }
    } else if (qId.startsWith("kaoyan-english-")) {
      const jsonPath = path.join(process.cwd(), "src", "data", "englishExams.json");
      if (fs.existsSync(jsonPath)) {
        const exams = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
        for (const ex of exams) {
          const found = (ex.questions || []).find((q: any) => q.id === qId);
          if (found?.explanation) return found.explanation;
        }
      }
    } else if (qId.startsWith("suda858-")) {
      const jsonPath = path.join(process.cwd(), "src", "data", "suda858Exams.json");
      if (fs.existsSync(jsonPath)) {
        const exams = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
        for (const ex of exams) {
          const found = (ex.questions || []).find((q: any) => q.id === qId);
          if (found?.explanation) return found.explanation;
        }
      }
    }
  } catch {
    // ignore file read errors
  }
  return "";
}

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
          return Array.from(new Set(str.toUpperCase().replace(/[^A-G]/g, "").split(""))).sort();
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
  const qId = String(question?.id || "").toLowerCase();
  const titleLower = String(examTitle || "").toLowerCase();
  // 0. Strong examId / examTitle precedence to prevent Politics "材料" false positive
  if (qId.startsWith("xutao-") || titleLower.includes("徐涛") || titleLower.includes("考研政治")) {
    return "考研政治";
  }
  if (qId.startsWith("suda858-") || titleLower.includes("858") || titleLower.includes("材料科学")) {
    return "苏州大学858材料学";
  }

  // 1. Direct explicit match
  const explicit = `${subject || ""} ${question?.subject || ""}`.trim().toLowerCase();
  if (explicit.includes("858") || explicit.includes("材料科学") || explicit.includes("材料学")) return "苏州大学858材料学";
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
      `(?:^|\\n)[-*\\s]*\\*\\*(?:${optKey}\\s*选项|选项\\s*${optKey})(?:\\s*[\\(（][^\\)）]+[\\)）])?\\*\\*[：:]\\s*([\\s\\S]*?)(?=(?:\\n[-*\\s]*\\*\\*(?:[A-H]\\s*选项|选项\\s*[A-H])|\\n【|$))`,
      "i"
    ),
    new RegExp(
      `(?:^|\\n)[-*\\s]*(?:${optKey}\\s*选项|选项\\s*${optKey})(?:\\s*[\\(（][^\\)）]+[\\)）])?[：:]\\s*([\\s\\S]*?)(?=(?:\\n[-*\\s]*(?:[A-H]\\s*选项|选项\\s*[A-H])|\\n【|$))`,
      "i"
    ),
    new RegExp(
      `(?:^|\\n)[-*\\s]*${optKey}[、.][\\s]*([\\s\\S]*?)(?=(?:\\n[-*\\s]*[A-H][、.]|\\n【|$))`,
      "i"
    ),
  ];

  for (const p of patterns) {
    const match = explanation.match(p);
    if (match && match[1]) {
      const clean = match[1].replace(/^[-\s*>]+/, "").trim();
      if (clean && !clean.includes("详见解析说明")) return clean;
    }
  }

  return null;
}

const ENGLISH_CLOZE_WORD_NOTES: Record<string, string> = {
  resorts: "resort to 意为“诉诸、求助于（常指无奈之下采取某种手段）”，与句中常规准则或客观主体语义不合",
  sticks: "stick to 意为“坚持、固守（原则、计划或决定）”，常以人或机构为主语表示主观坚守",
  leads: "lead to 意为“导致、通向（某种结果）”，表示因果推导关系",
  applies: "apply to 意为“适用于、应用于（某一范围、对象或情形）”，契合规则/准则对特定对象的适用关系",
  however: "表示转折对比关系，引出与前文相反或对照的论述",
  therefore: "表示因果推断关系，引出前文论据的必然结论",
  moreover: "表示递进补充关系，在同一逻辑方向上叠加论据",
  meanwhile: "表示同时发生或平行对照的时间/伴随关系",
  although: "引导让步状语从句，强调“尽管存在某种事实，主句依然成立”",
  because: "引导原因状语从句，直接交代主句事件发生的成因",
  unless: "引导反面条件状语从句（“除非；如果不”），表示唯一排除条件",
  while: "既可表时间上的“与此同时”，也可表让步或对比（“而、尽管”）",
};

function extractShortTopic(rawStem: string): string {
  const cleaned = String(rawStem || "")
    .replace(/（\s*）|\(\s*\)|_{2,}/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return "题干核心概念";
  const clauses = cleaned
    .split(/[，。；：、?!？！]/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);
  let chosen = clauses[clauses.length - 1] || cleaned;
  if (/^(下列|以下|其中|该|这)?(说法|表述|选项)?(正确|错误|不准确|不恰当|正确的是|错误的是|的是)?$/.test(chosen) && clauses.length >= 2) {
    chosen = clauses[clauses.length - 2];
  }
  if (chosen.length <= 24) return chosen;
  // Never slice mid-word for Latin/ASCII identifiers
  const slice = chosen.slice(0, 24);
  if (/[A-Za-z0-9]$/.test(slice) && /^[A-Za-z0-9]/.test(chosen.slice(24))) {
    const lastSpace = slice.lastIndexOf(" ");
    if (lastSpace > 8) return `${slice.slice(0, lastSpace)}…`;
  }
  return `${slice}…`;
}

function computePaulingIonicCharacterNote(question: any): string | null {
  const stem = `${question?.content || ""} ${Object.values(question?.options || {}).join(" ")}`;
  if (!/(电负性|Pauling|鲍林|离子键百分|离子性百分|%IC)/i.test(stem)) return null;

  const numMatches = Array.from(stem.matchAll(/\b([0-4]\.\d{1,2})\b/g)).map((m) => parseFloat(m[1]));
  let xA: number | null = null;
  let xB: number | null = null;
  if (numMatches.length >= 2) {
    xA = numMatches[0];
    xB = numMatches[1];
  } else {
    const PAULING: Record<string, number> = {
      Cs: 0.79, K: 0.82, Na: 0.93, Li: 0.98, Ba: 0.89, Ca: 1.00, Mg: 1.31,
      Al: 1.61, Ti: 1.54, Zn: 1.65, Fe: 1.83, Si: 1.90, Cu: 1.90, C: 2.55,
      N: 3.04, Cl: 3.16, O: 3.44, F: 3.98, S: 2.58, Ga: 1.81, As: 2.18,
    };
    const found: number[] = [];
    for (const [el, val] of Object.entries(PAULING)) {
      if (new RegExp(`\\b${el}\\b`).test(stem)) found.push(val);
    }
    if (found.length >= 2) {
      xA = found[0];
      xB = found[1];
    }
  }

  if (xA === null || xB === null) {
    return `🧪 **Pauling 电负性定量公式**：按鲍林（Pauling）经验公式 $\\%IC = \\left[1 - e^{-0.25(\\chi_A - \\chi_B)^2}\\right] \\times 100\\%$ 核算：两原子电负性差值 $\\Delta\\chi = |\\chi_A - \\chi_B|$ 越大，离子键成分越高。`;
  }

  const diff = Math.abs(xA - xB);
  const icPct = (1 - Math.exp(-0.25 * diff * diff)) * 100;
  return `🧪 **Pauling 电负性定量计算**：由已知电负性 $\\chi_1 = ${xA}$、$\\chi_2 = ${xB}$，差值 $\\Delta\\chi = |${xA} - ${xB}| = ${diff.toFixed(2)}$；代入 Pauling 公式 $\\%IC = \\left[1 - e^{-0.25 \\times ${diff.toFixed(2)}^2}\\right] \\times 100\\% \\approx ${icPct.toFixed(1)}\\%$（$\\Delta\\chi \\ge 1.7$ 时通常以离子键为主）。`;
}

function buildSpecificOptionAnalysis(
  optKey: string,
  optVal: string | undefined,
  role: "wrong" | "missed" | "correct",
  question: any,
  subject: string
): string {
  const val = (optVal || optKey).trim();
  const lowerVal = val.toLowerCase();
  const shortStem = extractShortTopic(question?.content || "");

  if (subject === "考研英语") {
    if (ENGLISH_CLOZE_WORD_NOTES[lowerVal]) {
      const note = ENGLISH_CLOZE_WORD_NOTES[lowerVal];
      if (role === "wrong") {
        return `⚠️ **词义与搭配辨析**：「${val}」的核心用法在于——${note}，代入本句空格后与上下文主谓搭配或逻辑衔接冲突，故排除 ${optKey}。`;
      }
      return `📌 **词汇搭配与语境契合**：「${val}」的用法要点是——${note}，精准契合空格前后的介词结构与篇章语境，故 ${optKey} 为正选。`;
    }
    if (role === "wrong") {
      const engWrongAngles: Record<string, string> = {
        A: `⚠️ **语境搭配偏差**：选项「${val}」代入原文后与空格前后的动宾/介词框架不匹配，属于字面义似是而非的干扰，故排除 A。`,
        B: `⚠️ **逻辑方向不符**：选项「${val}」未能呼应上下文句间的因果/转折线索，语义重心偏离段落主旨，故排除 B。`,
        C: `⚠️ **语义范围失当**：选项「${val}」在篇章语境中存在概念外延扩大或与作者态度线索相悖的问题，故排除 C。`,
        D: `⚠️ **细节张冠李戴**：选项「${val}」将原文局部信息作不当延伸，不符合所在段落或长难句的衔接逻辑，故排除 D。`,
      };
      return (
        engWrongAngles[optKey] ||
        `⚠️ **语篇衔接不匹配**：选项「${val}」未能与空前后的指代关系、逻辑连接或段落主题形成有效呼应，故排除 ${optKey}。`
      );
    }
    const engCorrectAngles: Record<string, string> = {
      A: `📌 **语境与搭配依据**：选项「${val}」在词义色彩与上下文呼应上高度契合，准确还原作者核心论点，故 A 正确。`,
      B: `📌 **篇章逻辑复现**：选项「${val}」精准承接上下文的语义递进或转折呼应，符合同义复现原则，故 B 正确。`,
      C: `📌 **主旨与句法契合**：选项「${val}」完全符合所在句或段落间的衔接脉络与中心思想，无过度推断，故 C 正确。`,
      D: `📌 **原文精准对应**：选项「${val}」是对原文关键信息与逻辑链条的准确衔接，语境与语法双重合规，故 D 正确。`,
    };
    return (
      engCorrectAngles[optKey] ||
      `📌 **篇章衔接依据**：选项「${val}」与上下文段落间的语义复现及逻辑脉络高度吻合，故 ${optKey} 正确。`
    );
  }

  if (subject === "考研政治") {
    if (role === "wrong") {
      if (/唯一|全部|所有|总是|彻底|完全|一切|任意|摆脱.*制约/.test(val)) {
        return `⚠️ **绝对化表述陷阱**：选项「${val}」使用了绝对化或夸大化限定词，忽视了客观条件与历史发展阶段性，违背唯物辩证法，故 ${optKey} 项错误。`;
      }
      if (/首要|根本|核心|精髓|基石|关键|中心|最高|源泉|标志|重中之重|主体工程/.test(val)) {
        return `⚠️ **政治定位张冠李戴**：选项「${val}」属于特定政治术语的固定搭配考法，其修饰的专属范畴与题干所问的「${shortStem}」不对应，故 ${optKey} 项不选。`;
      }
      const polWrongAngles: Record<string, string> = {
        A: `⚠️ **概念范畴错位**：选项「${val}」将相近理论范畴与题干设问的「${shortStem}」混同，不符合教材标准界定，故 A 项排除。`,
        B: `⚠️ **主客体或历史阶段不符**：选项「${val}」未能准确对应题干所限定的时代背景或逻辑层次，属于干扰表述，故 B 项排除。`,
        C: `⚠️ **理论定性偏差**：选项「${val}」与马克思主义经典论断或中央现行重要文件的规范提法不一致，故 C 项排除。`,
        D: `⚠️ **因果或条件倒置**：选项「${val}」颠倒了「${shortStem}」中的内在逻辑先后与主次关系，故 D 项排除。`,
      };
      return polWrongAngles[optKey] || polWrongAngles.A;
    }
    if (role === "missed") {
      const polMissedAngles: Record<string, string> = {
        A: `📌 **漏选考点（基础前提维度）**：选项「${val}」从根本前提与理论渊源角度准确阐述了「${shortStem}」，属于必选标准论断。`,
        B: `📌 **漏选考点（核心机制维度）**：选项「${val}」从实践路径与内在规定层面精准契合「${shortStem}」的考纲要求，不应遗漏。`,
        C: `📌 **漏选考点（战略意义维度）**：选项「${val}」深刻揭示了「${shortStem}」的地位作用与辩证关系，表述科学严谨，应予入选。`,
        D: `📌 **漏选考点（价值导向维度）**：选项「${val}」体现了「${shortStem}」的目标方向与时代要求，完全符合权威文献表述，应予入选。`,
      };
      return polMissedAngles[optKey] || polMissedAngles.A;
    }
    const polCorrectAngles: Record<string, string> = {
      A: `📌 **正解理论依据（定位维度）**：选项「${val}」精准对应「${shortStem}」的理论定性与根本立场，符合考纲权威论断，故 A 正确。`,
      B: `📌 **正解理论依据（机制维度）**：选项「${val}」准确揭示了「${shortStem}」的内在规律与实践要求，表述规范严密，故 B 正确。`,
      C: `📌 **正解理论依据（关系维度）**：选项「${val}」科学阐明了「${shortStem}」在理论体系中的辩证关系与重要地位，故 C 正确。`,
      D: `📌 **正解理论依据（价值维度）**：选项「${val}」紧扣「${shortStem}」的核心价值指向与政策落脚点，完全契合标准答案，故 D 正确。`,
    };
    return polCorrectAngles[optKey] || polCorrectAngles.A;
  }

  if (subject === "考研数学") {
    if (role === "wrong") {
      const mathWrong: Record<string, string> = {
        A: `⚠️ **充要条件缺失**：选项「${val}」忽略了定理成立所需的连续、可导或矩阵秩等前置条件，可举边界反例推翻，故 A 错误。`,
        B: `⚠️ **符号或极限阶数误判**：选项「${val}」在等价无穷小替换、积分上下限或正负号推导中存在偏差，故 B 错误。`,
        C: `⚠️ **单向命题逆用误区**：选项「${val}」将必要条件误判为充分条件，在端点或退化情形下不成立，故 C 错误。`,
        D: `⚠️ **量纲或定义域越界**：选项「${val}」超出函数/矩阵的定义条件，推导链条不闭合，故 D 错误。`,
      };
      return mathWrong[optKey] || mathWrong.A;
    }
    return `📌 **定理严格推导**：选项「${val}」满足定义与定理的充要判据，在给定条件下恒成立，故 ${optKey} 正确。`;
  }

  if (subject === "苏州大学858材料学") {
    const stem = question.content || "";
    const isBonding = /杂化|sp|分子|电负性|离子键|共价键|金属键|范德华|氢键|极性|键角|轨道/i.test(stem);
    const isCrystal = /晶体|晶胞|点阵|布拉菲|滑移|密排|配位数|晶向|晶面|致密度/i.test(stem);
    const isDefect = /缺陷|空位|位错|柏氏矢量|晶界|层错|孪晶|固溶|强化/i.test(stem);
    const isDiffusion = /扩散|菲克|Fick|阿伦尼乌斯|激活能/i.test(stem);
    const isPhase = /相图|相律|共晶|包晶|形核|过冷|热力学|吉布斯|自由能|杠杆/i.test(stem);

    if (role === "wrong") {
      if (isBonding) {
        return `⚠️ **原子结构与化学键辨析偏差（${optKey}）**：选项「${val}」在杂化轨道类型、空间构型或化学键本质特征上与题干「${shortStem}」的对应关系不符，故 ${optKey} 错误。`;
      }
      if (isCrystal) {
        return `⚠️ **晶体几何与对称性判据偏差（${optKey}）**：选项「${val}」在晶系点阵特征、密排面/方向或配位数规律上与题干「${shortStem}」的要求不匹配，故 ${optKey} 错误。`;
      }
      if (isDefect) {
        return `⚠️ **晶体缺陷与强化机理偏差（${optKey}）**：选项「${val}」混淆了点缺陷/位错/界面行为或对应强化机制的约束条件，不符合「${shortStem}」的题意，故 ${optKey} 错误。`;
      }
      if (isDiffusion) {
        return `⚠️ **扩散机制与动力学判据偏差（${optKey}）**：选项「${val}」对扩散驱动力、温度依赖性或扩散系数影响因素的判断与题干「${shortStem}」相悖，故 ${optKey} 错误。`;
      }
      if (isPhase) {
        return `⚠️ **相平衡与热力学判据偏差（${optKey}）**：选项「${val}」与吉布斯自由能判据、相律自由度或相图组织演化规律不符，故 ${optKey} 错误。`;
      }
      return `⚠️ **材料物理化学概念辨析偏差（${optKey}）**：选项「${val}」与题干「${shortStem}」的核心限定条件存在错位，属于概念边界混淆干扰项，故 ${optKey} 错误。`;
    }
    if (isBonding) {
      return `📌 **原子结构与化学键依据**：选项「${val}」准确符合轨道杂化理论、空间几何构型及化学键合规律，故 ${optKey} 正确。`;
    }
    return `📌 **材料学核心机理依据**：选项「${val}」严格契合题干「${shortStem}」涉及的微观结构特征与材料物理化学规律，故 ${optKey} 正确。`;
  }

  if (role === "wrong") {
    return `⚠️ **命题干扰辨析（${optKey}）**：选项「${val}」与题干「${shortStem}」的限定条件存在偏差，属于概念偷换或范围错位干扰项。`;
  }
  return `📌 **正选逻辑支撑（${optKey}）**：选项「${val}」准确契合题干「${shortStem}」的考查重点与学科规范结论。`;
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
  const explanation = hydrateServerExplanation(question);

  // Helper to parse letter sets (supporting multi-choice & Part B A-G)
  const parseLetterList = (str: string): string[] => {
    if (!str || str === "未作答") return [];
    return Array.from(new Set(str.toUpperCase().replace(/[^A-G]/g, "").split(""))).sort();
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
        const optAnalysis =
          extractOptionAnalysis(explanation, optKey) ||
          buildSpecificOptionAnalysis(optKey, optVal, "wrong", question, subject);
        const cleanText = optAnalysis.replace(/^[：:\s>]+/, "");
        parts.push(
          optVal
            ? `- **选项 ${optKey}（${optVal}）**：${cleanText}`
            : `- **选项 ${optKey}**：${cleanText}`
        );
      }
      parts.push("");
    }

    // B. 漏选正选项分析
    if (missedOptions.length > 0) {
      parts.push(`#### ⚠️ 遗漏正选项【${missedOptions.join("、")}】考点未识别提示`);
      for (const optKey of missedOptions) {
        const optVal = options[optKey];
        const optAnalysis =
          extractOptionAnalysis(explanation, optKey) ||
          buildSpecificOptionAnalysis(optKey, optVal, "missed", question, subject);
        const cleanText = optAnalysis.replace(/^[：:\s>]+/, "");
        parts.push(
          optVal
            ? `- **选项 ${optKey}（${optVal}）**：${cleanText}`
            : `- **选项 ${optKey}**：${cleanText}`
        );
      }
      parts.push("");
    }

    // C. 若存在部分选对的选项，予以肯定
    if (correctlySelected.length > 0 && (wrongSelected.length > 0 || missedOptions.length > 0)) {
      parts.push(`> 💡 **已正确识别选项【${correctlySelected.join("、")}】**：你已准确判断了该部分选项，基础考点理解到位，重点需加强对干扰项排除与全面审题的训练。\n`);
    }
  }

  // 3. 正确选项逐项权威机理依据
  const correctLabel = correctKeys.length > 0 ? correctKeys.join("") : correctAnswer;
  parts.push(`#### ✅ 正选【${correctLabel}】核心解题机理`);
  const paulingNote = subject === "苏州大学858材料学" ? computePaulingIonicCharacterNote(question) : null;
  if (paulingNote) {
    parts.push(`- ${paulingNote}`);
  }
  if (correctKeys.length > 0) {
    for (const optKey of correctKeys) {
      const optVal = options[optKey];
      const optAnalysis =
        extractOptionAnalysis(explanation, optKey) ||
        buildSpecificOptionAnalysis(optKey, optVal, "correct", question, subject);
      const cleanText = optAnalysis.replace(/^[：:\s>]+/, "");
      parts.push(
        optVal
          ? `- **选项 ${optKey}（${optVal}）**：${cleanText}`
          : `- **选项 ${optKey}**：${cleanText}`
      );
    }
  }

  // 4. 避免与下方“题目官方解析”全文及上方逐项剖析重复截断堆砌；仅在无逐项析出且含额外补充要点时简要提示
  if (explanation && explanation.trim()) {
    const hasExtractedAny =
      wrongSelected.some((k) => Boolean(extractOptionAnalysis(explanation, k))) ||
      correctKeys.some((k) => Boolean(extractOptionAnalysis(explanation, k)));
    const cleanExp = explanation.replace(/[：:]\s*详见解析说明/g, "").trim();
    if (cleanExp && !hasExtractedAny && paulingNote === null) {
      parts.push(`\n> **【解析要点补充】**：${cleanExp}`);
    }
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
    } else if (/杂化|sp|分子|键角|轨道|键合|电负性|离子键|共价键|范德华/i.test(content)) {
      parts.push(
        `- **原子轨道杂化与化学键要诀**：$sp$ 杂化呈直线形（$180^\\circ$，如 $BeCl_2$、$CO_2$、$C_2H_2$），$sp^2$ 呈平面三角形（$120^\\circ$），$sp^3$ 呈正四面体（$109.5^\\circ$，如 $CH_4$、金刚石、$SiO_2$ 四面体）；离子键无方向性与饱和性，共价键具有显著的方向性与饱和性。`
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
