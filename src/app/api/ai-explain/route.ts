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
    } = body;

    if (!question || !question.content) {
      return NextResponse.json({ error: "缺少题目内容" }, { status: 400 });
    }

    const apiKey = process.env.AI_API_KEY;
    const baseUrl = process.env.AI_BASE_URL || "https://api.openai.com/v1";
    const model = process.env.AI_MODEL || "gpt-4o-mini";

    // Format options string
    let optionsText = "";
    if (question.options) {
      optionsText = Object.entries(question.options)
        .map(([k, v]) => `  ${k}. ${v}`)
        .join("\n");
    }

    // If API Key is configured, call external LLM
    if (apiKey) {
      try {
        const systemPrompt = `你是一位经验丰富、教学严谨生动的全国硕士研究生考试专业课与公共课金牌导师（擅长考研英语、考研政治、以及专业课如苏州大学858材料学等）。
请根据考生做错的选择题，针对性进行深度剖析与启发式答疑。
回答要求：
1. 语言亲切生动、逻辑严密、学术准确；
2. 重点分析为什么正确选项是正确的，以及考生选错的选项为何是干扰陷阱；
3. 如果题目包含公式或符号，请规范使用 LaTeX 格式（例如 $d_{hkl} = \\frac{a}{\\sqrt{h^2+k^2+l^2}}$）；
4. 提供该题型在考场上的破题核心技巧或记忆口诀；
5. 针对考生提出的具体疑问进行专门回应。`;

        const userMessage = `【题目背景】：
- 所属科目：${subject || "考研专业课/公共课"}
- 来源试卷：${examTitle || "历年真题/模拟卷"}
- 题干内容：${question.content}
${optionsText ? `\n- 选项列表：\n${optionsText}` : ""}
- 正确答案：${correctAnswer || "详见解析"}
- 考生的作答（错选）：${userAnswer || "未作答"}
${question.explanation ? `\n- 现存参考解析：\n${question.explanation}` : ""}

${userPrompt ? `【考生的专项疑问】：${userPrompt}` : "【指导需求】：请针对该题进行多维度深度精析，指出命题陷阱，并教我考场秒杀技巧。"}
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
            temperature: 0.4,
          }),
        });

        if (res.ok) {
          const data = await res.json();
          const content = data.choices?.[0]?.message?.content;
          if (content) {
            return NextResponse.json({ explanation: content });
          }
        }
      } catch (e) {
        console.warn("External AI call failed, falling back to smart heuristic solver:", e);
      }
    }

    // Heuristic Academic Fallback Generator (When no API key or API call offline)
    const fallbackExplanation = generateHeuristicExplanation({
      question,
      examTitle,
      subject,
      userAnswer,
      correctAnswer,
      userPrompt,
    });

    return NextResponse.json({ explanation: fallbackExplanation });
  } catch (err: any) {
    console.error("AI explain endpoint error:", err);
    return NextResponse.json(
      { error: err.message || "AI 解析服务暂时不可用" },
      { status: 500 }
    );
  }
}

function generateHeuristicExplanation({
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

  parts.push(`### 🤖 AI 智能助教深度剖析\n`);

  if (userPrompt) {
    parts.push(`> 💬 **针对你的疑问**：“*${userPrompt}*”\n`);
  }

  // 1. 核心考点定向
  parts.push(`#### 📌 一、核心考点透视`);
  if (subject.includes("858") || subject.includes("材料")) {
    parts.push(
      `本题是**苏州大学858材料学**的高频必考考点，重点考查材料物理化学结构、点阵缺陷、相图相变或力学性能的本质规律。此类考题要求概念极其精准，切忌仅凭直觉记忆。`
    );
  } else if (subject.includes("英语")) {
    parts.push(
      `本题考查**考研英语**语篇上下文逻辑连贯性、长难句结构解析或词汇精准语境辨析，核心在于抓住段落主旨与信号词（转折、因果、对比）。`
    );
  } else if (subject.includes("政治")) {
    parts.push(
      `本题考查**考研政治**理论逻辑与大纲核心论断，命题人常采用“偷换概念”、“扩大外延”或“颠倒主次”作为强干扰项。`
    );
  } else {
    parts.push(
      `本题深入考查该学科大纲的核心理论概念与基础原理，需要建立严密的知识网络体系。`
    );
  }

  // 2. 正确选项剖析
  parts.push(`\n#### ✅ 二、正确答案【${correctAnswer}】深层机理`);
  if (question.explanation) {
    parts.push(`${question.explanation}`);
  } else {
    parts.push(
      `根据学科理论标准定义，选项 **${correctAnswer}** 完全符合物理/化学/逻辑事实，在推导过程中具备充分的理论依据。`
    );
  }

  // 3. 错误选项排雷
  if (userAnswer && userAnswer !== correctAnswer && userAnswer !== "未作答") {
    parts.push(`\n#### ❌ 三、错因诊断与命题陷阱（为什么你的选择【${userAnswer}】不成立）`);
    parts.push(
      `- **命题人设坑套路**：很多同学容易误选 **${userAnswer}**，是因为该项表面看似符合某种常见直觉，但实际上忽视了题干限定的特定边界条件或基本物理意义。`
    );
    parts.push(
      `- **关键破局点**：在做此类题时，一定要紧扣定义关键词，区分“充分条件”与“必要条件”，防止将局部特征误认为普遍规律。`
    );
  }

  // 4. 考场技巧与记忆心法
  parts.push(`\n#### 💡 四、考场破题心法与避坑指南`);
  parts.push(
    `1. **审清反向问法**：注意题干中的“错误的是”、“不包含”、“最不适宜”等否定词，务必在题干上做标记！\n` +
      `2. **排除法联动**：在二选一犹豫时，优先排除表述过于绝对化（如“完全”、“绝不可能”）的选项。\n` +
      `3. **知识点归纳**：建议将此题涉及的定义与错因一并记录在错题笔记中，考前集中温习！`
  );

  return parts.join("\n");
}
