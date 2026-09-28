import { Question, OptionKey } from "../types/question";
import { AiConfig } from "../types/aiConfig";

export interface AiParseResult {
  questions: Question[];
  rawAnswerKey?: Record<number, string>;
  modelUsed: string;
  error?: string;
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  };
}

export interface AiParseOptions {
  clientConfig?: Partial<AiConfig>;
  rawBuffer?: Buffer;
  mimeType?: string;
  fileName?: string;
}

/**
 * Fault-tolerant JSON parser for LLM responses.
 * Recovers from markdown wrapping, truncation due to token limits, and trailing syntax errors.
 */
export function robustParseAiJson(raw: string): any {
  // 1. Direct parse
  try {
    return JSON.parse(raw);
  } catch (e1: any) {
    // 2. Clean markdown code fences if present
    const cleaned = raw
      .replace(/^\s*```(?:json)?\s*/i, "")
      .replace(/\s*```\s*$/i, "")
      .trim();
    try {
      return JSON.parse(cleaned);
    } catch {
      // continue to repair
    }

    // 3. Try truncated JSON repair: find last complete question object
    const lastQuestionEnd = cleaned.lastIndexOf("}");
    if (lastQuestionEnd !== -1) {
      const questionsStart = cleaned.indexOf('"questions"');
      if (questionsStart !== -1) {
        // Try trimming to last complete question and closing array & root object
        const attempt = cleaned.slice(0, lastQuestionEnd + 1) + "]}";
        try {
          return JSON.parse(attempt);
        } catch {
          // continue
        }
      }
    }

    // 4. Regex extraction of individual question objects
    console.warn("[AI-PARSER] JSON.parse failed, falling back to regex question extraction...");
    const questions: any[] = [];
    const qBlockRegex = /\{[^{}]*?"number"\s*:\s*(\d+)[\s\S]*?"options"\s*:\s*\{[\s\S]*?\}[^{}]*?\}/g;
    let match: RegExpExecArray | null;
    while ((match = qBlockRegex.exec(cleaned)) !== null) {
      try {
        const cleanBlock = match[0].replace(/,\s*([\}\]])/g, "$1");
        questions.push(JSON.parse(cleanBlock));
      } catch {
        // Loose property extraction
        const numMatch = match[0].match(/"number"\s*:\s*(\d+)/);
        const contentMatch = match[0].match(/"content"\s*:\s*"([^"]*)"/);
        const optAMatch = match[0].match(/"A"\s*:\s*"([^"]*)"/);
        const optBMatch = match[0].match(/"B"\s*:\s*"([^"]*)"/);
        const optCMatch = match[0].match(/"C"\s*:\s*"([^"]*)"/);
        const optDMatch = match[0].match(/"D"\s*:\s*"([^"]*)"/);
        const ansMatch = match[0].match(/"officialAnswer"\s*:\s*"([^"]*)"/);
        const passageIdMatch = match[0].match(/"passageId"\s*:\s*"([^"]*)"/);

        if (numMatch && (optAMatch || optBMatch)) {
          questions.push({
            number: parseInt(numMatch[1], 10),
            type: "single_choice",
            content: contentMatch ? contentMatch[1] : `第 ${numMatch[1]} 题`,
            options: {
              A: optAMatch ? optAMatch[1] : "",
              B: optBMatch ? optBMatch[1] : "",
              C: optCMatch ? optCMatch[1] : "",
              D: optDMatch ? optDMatch[1] : "",
            },
            officialAnswer: ansMatch ? ansMatch[1] : null,
            passageId: passageIdMatch ? passageIdMatch[1] : undefined,
          });
        }
      }
    }

    // Try extracting passages if present
    const passages: any[] = [];
    const passageBlockRegex = /\{[^{}]*?"id"\s*:\s*"([^"]+)"[\s\S]*?"content"\s*:\s*"([^"]+)"[^{}]*?\}/g;
    let pMatch: RegExpExecArray | null;
    while ((pMatch = passageBlockRegex.exec(cleaned)) !== null) {
      try {
        passages.push(JSON.parse(pMatch[0]));
      } catch {
        const idMatch = pMatch[0].match(/"id"\s*:\s*"([^"]*)"/);
        const titleMatch = pMatch[0].match(/"title"\s*:\s*"([^"]*)"/);
        const contentMatch = pMatch[0].match(/"content"\s*:\s*"([^"]*)"/);
        if (idMatch && contentMatch) {
          passages.push({
            id: idMatch[1],
            title: titleMatch ? titleMatch[1] : idMatch[1],
            content: contentMatch[1],
          });
        }
      }
    }

    if (questions.length > 0) {
      return { paperTitle: "解析试卷", passages, questions };
    }

    throw e1;
  }
}

/**
 * Parses questions from raw text using AI Large Language Models.
 * Strictly adheres to schema:
 * - Single choice vs Multiple choice
 * - LaTeX for math formulas
 * - Reading comprehension passage extraction and question binding
 * - Cloze test blanks and option extraction
 * - Official answers extraction if present in text
 */
export async function parseQuestionsWithAi(
  text: string,
  options?: AiParseOptions
): Promise<AiParseResult | null> {
  const clientConfig = options?.clientConfig;

  // Resolve config: client override > server env
  const apiKey =
    clientConfig?.apiKey?.trim() ||
    process.env.ANTIGRAVITY_API_KEY ||
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    process.env.AI_API_KEY ||
    process.env.OCR_API_KEY;

  const baseUrl =
    clientConfig?.baseUrl?.trim() ||
    process.env.AI_BASE_URL ||
    (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || process.env.ANTIGRAVITY_API_KEY
      ? "https://generativelanguage.googleapis.com/v1beta/openai/"
      : "https://generativelanguage.googleapis.com/v1beta/openai/");

  const model =
    clientConfig?.model?.trim() ||
    process.env.AI_MODEL ||
    (baseUrl.includes("generativelanguage") ? "gemini-3.6-flash" : "deepseek-chat");

  if (!apiKey && !baseUrl.includes("localhost") && !baseUrl.includes("127.0.0.1")) {
    console.warn("[AI-PARSER] No API Key provided and not a local endpoint. Skipping AI parse.");
    return null;
  }

  // System instruction specifically engineered for high-accuracy exam parsing
  const systemPrompt = `你是一名资深的考试命题专家和高精度试卷结构化解析器。
你的任务是将输入的试卷文本（可能是PDF/Word导出的杂乱文本，包含换行断句、公式、阅读文章或完形填空）解析为标准的结构化选择题试卷。

【严格解析规则】：
1. 题目类型区分：
   - "single_choice"：单项选择题（四选一或二选一），题干通常无特殊说明或明确标注“单选”。
   - "multiple_choice"：多项选择题，题干包含“多选”、“至少有两个”、“下列说法正确的有”等，或有两个以上选项正确。
2. 完形填空长文提取：
   - 若属于完形填空（Section I Use of English），文章包含 [1]、[2]...[20] 等空格：
   - 将文章全文提取存入顶层 "passages" 列表中：{ "id": "use-of-english", "title": "Section I Use of English", "content": "文章全文..." }。
   - 每道小题标记 "isCloze": true，"clozeBlankNumber": 题号，"passageId": "use-of-english"。
   - 题干统一定为 "选出填入文中第 [X] 处的最佳词汇"（X为题号）。
3. 英语阅读理解长文提取（极重要，严禁冗余重复）：
   - 若题目从属于长文阅读（如 Passage 1 / Text 1 / Reading Comprehension）：
   - 将文章全文存入顶层 "passages" 列表中：{ "id": "text-1", "title": "Text 1", "content": "文章全文..." }。
   - 属于该文章的题目，在题目对象中仅需填写 "passageId": "text-1" 引用该文章，严禁在每道题中重复粘贴整篇文章全文，以防超出输出长度限制导致截断。
4. 题目文本拼接与清洗：
   - 自动修复试卷排版带来的跨行、断行，将散落的题干合并为通顺流畅的完整句子。
   - 剔除页眉、页脚、版权声明（如 "Page 1 of 5"、"绝密★启用前"）。
5. 选项严格提取：
   - 提取 options: { "A": "...", "B": "...", "C": "...", "D": "..." }。
   - 即使原题选项排在同一行（如 A. apple B. banana），也必须准确拆分为独立字段。
6. 数学公式与符号：
   - 将公式中的分数、上下标、积分、根号等标准化转换为 LaTeX 语法，用单个 \$ 包裹（如 \$x^2 + y^2 = 1\$）。
7. 自带答案与解析（如有）：
   - 如果试卷末尾或题目本身附带有答案（如“【答案】B”或文末“1-5 BACDA”），提取到 "officialAnswer"（多选则按字母升序如 "ABC"）。
   - 如果有解题说明，提取到 "explanation"。若无答案，"officialAnswer" 设为 null。

【严格输出格式】：
只输出合法 JSON，不要包含任何 markdown 解释或多余文字，结构如下：
{
  "paperTitle": "试卷标题（若可推断）",
  "passages": [
    {
      "id": "text-1",
      "title": "Text 1",
      "content": "阅读文章全文内容..."
    }
  ],
  "questions": [
    {
      "number": 1,
      "type": "single_choice" | "multiple_choice",
      "points": 1,
      "content": "题干完整内容（公式用 $...$ 包裹）",
      "options": {
        "A": "选项A内容",
        "B": "选项B内容",
        "C": "选项C内容",
        "D": "选项D内容"
      },
      "officialAnswer": "A" | "BC" | null,
      "explanation": "解析内容（若有）" | null,
      "isCloze": false,
      "clozeBlankNumber": null,
      "passageId": "text-1",
      "confidence": 0.98
    }
  ],
  "answerKey": {
    "1": "A",
    "2": "B"
  }
}`;

  const userPrompt = `请深度解析以下试卷文本，精准提取所有单选、多选、完形填空及阅读理解题目：

--- 试卷内容开始 ---
${text.slice(0, 45000)}
--- 试卷内容结束 ---
`;

  console.log(`[AI-PARSER] Invoking AI (${model}) at ${baseUrl}, text length: ${text.length} chars...`);
  const startTime = Date.now();

  // For DeepSeek: deepseek-reasoner is R1 which allocates tokens to thinking and cuts off JSON.
  // deepseek-chat (V3) is specifically designed for high-speed complete JSON structured output.
  let targetModel = model;
  if (baseUrl.includes("deepseek") && model.includes("reasoner")) {
    console.log(`[AI-PARSER] Automatically switching ${model} -> deepseek-chat for full JSON question extraction`);
    targetModel = "deepseek-chat";
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 35000); // 35s timeout to avoid freezing UI

  try {
    const formattedUrl = baseUrl.endsWith("/chat/completions")
      ? baseUrl
      : `${baseUrl.replace(/\/+$/, "")}/chat/completions`;

    // Candidate models to try in order (if 3.8 or 3.6 hits 503 high demand, fallback to 3.5)
    const modelsToTry = [targetModel];
    if (baseUrl.includes("generativelanguage")) {
      if ((targetModel.includes("3.8") || targetModel.includes("3.6")) && !modelsToTry.includes("gemini-3.5-flash")) {
        modelsToTry.push("gemini-3.5-flash");
      }
    }

    let lastError: Error | null = null;
    let data: any = null;
    let actualModelUsed = targetModel;

    for (let mIdx = 0; mIdx < modelsToTry.length; mIdx++) {
      const currentModel = modelsToTry[mIdx];
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          if (attempt > 0) {
            console.log(`[AI-PARSER] Retrying ${currentModel} (attempt ${attempt + 1}) after 1.5s delay...`);
            await new Promise((r) => setTimeout(r, 1500));
          } else if (mIdx > 0) {
            console.log(`[AI-PARSER] Primary model overloaded. Falling back to candidate model: ${currentModel}...`);
          }

          const response = await fetch(formattedUrl, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify({
              model: currentModel,
              messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: userPrompt },
              ],
              response_format: { type: "json_object" },
              temperature: 0.1,
              max_tokens: 8192,
            }),
            signal: controller.signal,
          });

          if (!response.ok) {
            const errText = await response.text();
            lastError = new Error(`AI API returned HTTP ${response.status}: ${errText.slice(0, 300)}`);
            // Retry on 503 (high demand) or 429 (rate limit)
            if ((response.status === 503 || response.status === 429) && attempt === 0) {
              continue;
            }
            break; // Try next model candidate
          }

          data = await response.json();
          actualModelUsed = currentModel;
          break; // Succeeded!
        } catch (fetchErr: any) {
          lastError = fetchErr;
          if (fetchErr.name === "AbortError") {
            throw fetchErr;
          }
          if (attempt === 0) continue;
        }
      }

      if (data) break; // Succeeded with one of the models
    }

    clearTimeout(timeoutId);

    if (!data) {
      throw lastError || new Error("Failed to get response from AI");
    }

    const duration = Date.now() - startTime;
    console.log(`[AI-PARSER] Received response using ${actualModelUsed} in ${duration}ms`);

    const rawContent = data.choices?.[0]?.message?.content;
    if (!rawContent) {
      throw new Error("AI response choices[0].message.content was empty");
    }

    // Parse JSON with robust multi-level repair
    const parsed = robustParseAiJson(rawContent);

    if (!parsed.questions || !Array.isArray(parsed.questions) || parsed.questions.length === 0) {
      console.warn("[AI-PARSER] AI parsed response had no questions array:", parsed);
      return {
        questions: [],
        modelUsed: actualModelUsed,
        error: "AI 识别完成但未提取到结构化选择题数组",
      };
    }

    const passageMap = new Map<string, { id: string; title: string; content: string }>();
    if (Array.isArray(parsed.passages)) {
      for (const p of parsed.passages) {
        if (p && (p.id || p.title)) {
          const key = (p.id || p.title).trim();
          passageMap.set(key, {
            id: key,
            title: p.title || key,
            content: p.content || "",
          });
        }
      }
    }

    const answerKeyMap: Record<number, string> = parsed.answerKey || {};

    const formattedQuestions: Question[] = parsed.questions.map((q: any, idx: number) => {
      const qNum = typeof q.number === "number" ? q.number : idx + 1;
      const opts: Question["options"] = {
        A: q.options?.A || "",
        B: q.options?.B || "",
        C: q.options?.C || "",
        D: q.options?.D || "",
        ...(q.options?.E ? { E: q.options.E } : {}),
        ...(q.options?.F ? { F: q.options.F } : {}),
        ...(q.options?.G ? { G: q.options.G } : {}),
        ...(q.options?.H ? { H: q.options.H } : {}),
      };

      const extractedAns = q.officialAnswer || answerKeyMap[qNum] || null;

      const isMulti = q.type === "multiple_choice";
      const qPoints = typeof q.points === "number" ? q.points : (isMulti ? 2 : 1);

      // Resolve reading comprehension passage
      let pContent = q.passageContent;
      let pTitle = q.passageTitle;
      let pId = q.passageId;

      if (pId && passageMap.has(pId)) {
        const p = passageMap.get(pId)!;
        pContent = pContent || p.content;
        pTitle = pTitle || p.title;
      } else if (pTitle && passageMap.has(pTitle)) {
        const p = passageMap.get(pTitle)!;
        pContent = pContent || p.content;
        pId = pId || p.id;
      } else if (q.isCloze && !pContent && passageMap.has("use-of-english")) {
        const p = passageMap.get("use-of-english")!;
        pContent = p.content;
        pTitle = p.title;
        pId = p.id;
      }

      return {
        id: `ai-q-${qNum}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        number: qNum,
        type: isMulti ? "multiple_choice" : "single_choice",
        points: qPoints,
        content: q.content || `第 ${qNum} 题`,
        options: opts,
        image: null,
        sourcePage: 1,
        ocrConfidence: typeof q.confidence === "number" ? q.confidence : 0.98,
        officialAnswer: extractedAns,
        explanation: q.explanation || null,
        isCloze: Boolean(q.isCloze),
        clozeBlankNumber: q.clozeBlankNumber || (q.isCloze ? qNum : undefined),
        passageId: pContent ? (pId || `passage-${pTitle || "text"}-${idx}`) : undefined,
        passageTitle: pTitle || undefined,
        passageContent: pContent || undefined,
        statusWarning: q.confidence && q.confidence < 0.8 ? "⚠️ 该题置信度较低，建议核对题干与选项" : null,
      };
    });

    return {
      questions: formattedQuestions,
      rawAnswerKey: answerKeyMap,
      modelUsed: actualModelUsed,
      usage: data.usage,
    };
  } catch (err: any) {
    clearTimeout(timeoutId);
    console.error("[AI-PARSER] AI question parsing failed:", err.message);
    return {
      questions: [],
      modelUsed: model,
      error: err.message || "AI 解析请求失败",
    };
  }
}
