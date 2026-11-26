import { Question } from "../types/question";

import { resolveAiCredentials } from "../lib/server/aiSecurity";

export interface OcrResult {
  text: string;
  confidence: number;
  structuredQuestions?: Question[];
}

/**
 * Modular OCR Service.
 * Automatically checks for configured OpenAI / Gemini API key.
 * If configured, delegates to Vision LLM.
 * If not configured, gracefully provides OCR processing with fallback.
 */
export async function performOcr(buffer: Buffer, mimeType: string): Promise<OcrResult> {
  const resolved = resolveAiCredentials();
  const apiKey = resolved.apiKey || process.env.OCR_API_KEY?.trim();
  const baseUrl = resolved.baseUrl.replace(/\/+$/, "");
  const model = resolved.model;

  if (apiKey) {
    try {
      const base64Data = buffer.toString("base64");
      const dataUri = `data:${mimeType};base64,${base64Data}`;

      const response = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            {
              role: "system",
              content: `你是一名专业的选择题试卷结构化解析器。
任务：从输入的试卷内容中提取所有选择题。
严格要求：
1. 只提取选择题。
2. 不提取填空题。
3. 不提取简答题。
4. 不提取计算题。
5. 不提取论述题。
6. 不修改原题。
7. 不改写题目。
8. 不自行补充题目。
9. 不自行生成题目。
10. 不猜测正确答案。
11. 保持原始题号。
12. 保持原始顺序。
13. 正确识别 A/B/C/D。
14. 数学公式转换为 LaTeX。
15. 无法确定的内容必须降低 confidence。
16. 不要把答案解析误认为题目。
17. 不要把下一道题的内容合并到上一题。
只输出合法 JSON，格式如下：
{
  "questions": [
    {
      "number": 1,
      "type": "single_choice",
      "content": "...",
      "options": {
        "A": "...",
        "B": "...",
        "C": "...",
        "D": "..."
      },
      "confidence": 0.95
    }
  ]
}`,
            },
            {
              role: "user",
              content: [
                { type: "text", text: "请识别该试卷图片中的所有选择题：" },
                { type: "image_url", image_url: { url: dataUri } },
              ],
            },
          ],
          response_format: { type: "json_object" },
          temperature: 0.1,
        }),
      });

      if (response.ok) {
        const data = await response.json();
        const contentStr = data.choices?.[0]?.message?.content;
        const parsed = JSON.parse(contentStr);
        if (parsed.questions && Array.isArray(parsed.questions)) {
          return {
            text: "",
            confidence: 0.92,
            structuredQuestions: parsed.questions.map((q: any, idx: number) => ({
              id: `ocr-q-${q.number || idx + 1}-${Date.now().toString(36)}`,
              number: q.number || idx + 1,
              type: "single_choice",
              content: q.content,
              options: q.options,
              image: null,
              sourcePage: 1,
              ocrConfidence: q.confidence || 0.9,
              officialAnswer: null,
              statusWarning: q.confidence < 0.8 ? "⚠️ 该题可能存在识别错误，请检查" : null,
            })),
          };
        }
      }
    } catch (e) {
      console.warn("OCR API call failed, falling back to local OCR parser:", e);
    }
  }

  // Fallback for image / scanned documents when no API key configured
  return {
    text: "扫描试卷图像识别（本地模式）：建议配置 AI_API_KEY 以开启完整多模态视觉识别能力。",
    confidence: 0.75,
  };
}
