import { NextRequest, NextResponse } from "next/server";
import { parsePdfBuffer } from "@/services/pdfParser";
import { parseDocxBuffer } from "@/services/docxParser";
import { performOcr } from "@/services/ocrService";
import { detectAndExtractAnswers } from "@/services/answerParser";
import { extractMultipleChoiceQuestions, extractSectionPointsFromHeader } from "@/services/questionParser";
import { parseQuestionsWithAi } from "@/services/aiQuestionParser";
import { AiConfig } from "@/types/aiConfig";
import { Question } from "@/types/question";

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const answerFile = formData.get("answerFile") as File | null;
    const aiConfigRaw = (formData.get("aiConfig") as string | null) || req.headers.get("x-ai-config");

    let clientAiConfig: Partial<AiConfig> | undefined;
    if (aiConfigRaw) {
      try {
        clientAiConfig = JSON.parse(aiConfigRaw);
      } catch (e) {
        console.warn("[API/PARSE] Failed to parse aiConfig JSON:", e);
      }
    }

    if (!file) {
      return NextResponse.json({ error: "未上传试卷文件" }, { status: 400 });
    }

    if (file.size === 0) {
      return NextResponse.json(
        { error: "上传的试卷文件为空（0 字节），请确认文件内容完整后重新上传。" },
        { status: 422 }
      );
    }

    const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
    if (file.size > MAX_UPLOAD_BYTES || (answerFile && answerFile.size > MAX_UPLOAD_BYTES)) {
      return NextResponse.json({ error: "单个上传文件大小不能超过 25 MB" }, { status: 413 });
    }

    const fileName = file.name;
    const fileSize = file.size;
    const fileBuffer = Buffer.from(await file.arrayBuffer());
    const lowerName = fileName.toLowerCase();

    console.log(`[API/PARSE] Upload received: ${fileName} (${fileSize} bytes)`);

    let extractedText = "";
    let totalPages = 1;
    let isScanned = false;
    let structuredFromOcr: Question[] | undefined;

    if (lowerName.endsWith(".pdf")) {
      const pdfRes = await parsePdfBuffer(fileBuffer);
      extractedText = pdfRes.text;
      totalPages = pdfRes.totalPages;
      isScanned = pdfRes.isScanned;

      console.log(`[API/PARSE] PDF parsed: ${totalPages} pages, isScanned=${isScanned}, isGarbled=${pdfRes.isGarbled}, textLen=${extractedText.length}`);

      if (pdfRes.isGarbled) {
        console.warn(`[API/PARSE] PDF detected with corrupted/encrypted font CMap (garbled text). Attempting OCR if available.`);
        const ocrRes = await performOcr(fileBuffer, "application/pdf");
        if (ocrRes.structuredQuestions && ocrRes.structuredQuestions.length > 0) {
          structuredFromOcr = ocrRes.structuredQuestions;
        } else if (ocrRes.text && ocrRes.text.trim().length > 50) {
          extractedText = ocrRes.text;
        } else {
          return NextResponse.json(
            {
              error:
                "⚠️ 该 PDF 文件的底层内嵌字体编码被加密或损坏（复制提取出的文字全为乱码符号，如 '½ÀÁÂÃ'），导致程序与大模型读取到的内容完全错乱。\n\n【解决方案】：\n1. 推荐直接上传生成该试卷的原始 Word (.docx) 或 TXT 文本文件（100% 成功且最清晰）；\n2. 或将 PDF 页面截图保存为 JPG/PNG 图片格式上传，系统将自动使用视觉识别引擎重新读取汉字。",
              isGarbled: true,
            },
            { status: 422 }
          );
        }
      } else if (isScanned) {
        const ocrRes = await performOcr(fileBuffer, "application/pdf");
        if (ocrRes.structuredQuestions) {
          structuredFromOcr = ocrRes.structuredQuestions;
        } else if (ocrRes.text) {
          extractedText = ocrRes.text;
        }
      }
    } else if (lowerName.endsWith(".docx")) {
      const docxRes = await parseDocxBuffer(fileBuffer);
      extractedText = docxRes.text;
      totalPages = 1;
      console.log(`[API/PARSE] DOCX parsed: textLen=${extractedText.length}`);
    } else if (lowerName.endsWith(".jpg") || lowerName.endsWith(".jpeg") || lowerName.endsWith(".png")) {
      isScanned = true;
      const mimeType = lowerName.endsWith(".png") ? "image/png" : "image/jpeg";
      const ocrRes = await performOcr(fileBuffer, mimeType);
      if (ocrRes.structuredQuestions) {
        structuredFromOcr = ocrRes.structuredQuestions;
      } else {
        extractedText = ocrRes.text;
      }
      console.log(`[API/PARSE] Image OCR parsed: textLen=${extractedText.length}`);
    } else if (
      lowerName.endsWith(".txt") ||
      lowerName.endsWith(".md") ||
      (file.type || "").toLowerCase().startsWith("text/")
    ) {
      extractedText = fileBuffer.toString("utf8");
      totalPages = 1;
      console.log(`[API/PARSE] TXT/MD parsed: textLen=${extractedText.length}`);
    } else {
      return NextResponse.json(
        { error: "试卷仅支持 PDF / DOCX / JPG / JPEG / PNG / TXT / MD 格式" },
        { status: 400 }
      );
    }

    if (!extractedText.trim() && (!structuredFromOcr || structuredFromOcr.length === 0)) {
      const isTextFile =
        lowerName.endsWith(".txt") ||
        lowerName.endsWith(".md") ||
        (file.type || "").toLowerCase().startsWith("text/");
      const isImageFile =
        lowerName.endsWith(".jpg") ||
        lowerName.endsWith(".jpeg") ||
        lowerName.endsWith(".png");

      if (isTextFile) {
        return NextResponse.json(
          {
            error: "文本文件内容为空（未包含有效文字），请补充试卷内容后重新上传。",
            isScanned: false,
          },
          { status: 422 }
        );
      }

      if (lowerName.endsWith(".docx")) {
        return NextResponse.json(
          {
            error: "未能从 Word (.docx) 文档中提取到有效文字（可能为空白文档或仅含嵌入图片），请检查文件内容或转为文字版后重新上传。",
            isScanned: false,
          },
          { status: 422 }
        );
      }

      if (isImageFile) {
        return NextResponse.json(
          {
            error: "未能从图片中识别出有效文字。请在上传页「AI 配置」中配置并启用支持视觉识别的大模型，或改为上传清晰的文字版 PDF / DOCX / TXT 试卷。",
            isScanned: true,
          },
          { status: 422 }
        );
      }

      return NextResponse.json(
        {
          error: "未能从该 PDF 中提取到有效文字。若该 PDF 为纯图片扫描件，请在上传页「AI 配置」中配置支持视觉识别的大模型，或建议上传 Word (.docx) / 可复制文字的电子版试卷。",
          isScanned: true,
        },
        { status: 422 }
      );
    }

    let questions: Question[] = [];
    let hasOfficialAnswers = false;
    let answersFromPaper: Record<number, string> = {};
    let parserMode: "ai" | "rule" | "ocr" = "rule";
    let modelUsed: string | undefined;
    let parserWarning: string | null = null;

    if (structuredFromOcr && structuredFromOcr.length > 0) {
      questions = structuredFromOcr;
      parserMode = "ocr";
    } else {
      // 1. Check if AI recognition is enabled and configured
      const isAiEnabled = clientAiConfig ? clientAiConfig.enabled !== false : true;
      const hasAiKey = Boolean(
        clientAiConfig?.apiKey?.trim() ||
        process.env.AI_API_KEY ||
        process.env.OCR_API_KEY ||
        (clientAiConfig?.baseUrl && (clientAiConfig.baseUrl.includes("localhost") || clientAiConfig.baseUrl.includes("127.0.0.1")))
      );

      let aiSuccess = false;

      if (isAiEnabled && hasAiKey && extractedText.trim().length > 0) {
        console.log(`[API/PARSE] Invoking AI question parser (model: ${clientAiConfig?.model || process.env.AI_MODEL || "deepseek-chat"})...`);
        try {
          const aiResult = await parseQuestionsWithAi(extractedText, {
            clientConfig: clientAiConfig,
            fileName,
          });

          if (aiResult && aiResult.questions && aiResult.questions.length > 0) {
            questions = aiResult.questions;
            parserMode = "ai";
            modelUsed = aiResult.modelUsed;
            aiSuccess = true;
            console.log(`[API/PARSE] AI successfully parsed ${questions.length} questions!`);

            if (aiResult.rawAnswerKey && Object.keys(aiResult.rawAnswerKey).length > 0) {
              hasOfficialAnswers = true;
              answersFromPaper = aiResult.rawAnswerKey;
            } else if (questions.some((q) => q.officialAnswer)) {
              hasOfficialAnswers = true;
            }
          } else {
            console.warn(`[API/PARSE] AI parser returned null or 0 questions. Falling back to local rule engine.`);
            const rawErr = aiResult?.error || "";
            if (rawErr.includes("503") || rawErr.includes("high demand") || rawErr.includes("UNAVAILABLE")) {
              parserWarning = `Google AI 官方服务器当前瞬时高负荷繁忙 (HTTP 503: High Demand)，系统已为您自动无缝切换为本地规则引擎成功解析。您可直接核对试题开始答题，或在 AI 配置中切换备选模型（如 gemini-2.5-flash / DeepSeek）重新尝试。`;
            } else if (rawErr.includes("429")) {
              parserWarning = `AI 接口触发请求速率限制 (HTTP 429 Too Many Requests)，已自动切换为本地规则引擎解析。`;
            } else if (rawErr.includes("404")) {
              parserWarning = `AI 模型不可用或已退役 (HTTP 404)，已切换为本地规则引擎解析。请在 AI 配置中检查模型名称。`;
            } else if (rawErr) {
              parserWarning = `AI 解析接口暂不可用（${rawErr.slice(0, 100)}），已自动切换为本地规则引擎解析。`;
            } else {
              parserWarning = "AI 识别未提取到有效选择题，已自动切换为本地规则引擎解析。";
            }
          }
        } catch (err: any) {
          console.error(`[API/PARSE] AI parser exception:`, err);
          parserWarning = `AI 解析接口调用异常（${err.message}），已自动切换为本地规则引擎解析。`;
        }
      }

      // 2. Fallback to local rule engine if AI was not used or failed
      if (!aiSuccess) {
        const answerDetection = detectAndExtractAnswers(extractedText, false);
        hasOfficialAnswers = answerDetection.hasOfficialAnswers;
        answersFromPaper = answerDetection.answers;

        questions = extractMultipleChoiceQuestions(
          answerDetection.cleanedText,
          answersFromPaper
        );

        if (questions.length === 0 && answerDetection.cleanedText.length !== extractedText.length) {
          console.warn(`[API/PARSE] Cleaned text returned 0 questions, falling back to full extracted text...`);
          questions = extractMultipleChoiceQuestions(
            extractedText,
            answersFromPaper
          );
        }

        parserMode = "rule";
      }
    }

    console.log(`[API/PARSE] Extracted ${questions.length} questions from ${fileName} (mode: ${parserMode})`);

    // Process separate answer file if provided
    let answerFileName: string | undefined;
    let answerCountFromAnswerFile = 0;

    if (answerFile) {
      answerFileName = answerFile.name;
      const ansLower = answerFile.name.toLowerCase();
      const ansBuffer = Buffer.from(await answerFile.arrayBuffer());
      let ansText = "";

      if (ansLower.endsWith(".pdf")) {
        const pRes = await parsePdfBuffer(ansBuffer);
        ansText = pRes.text;
        if (pRes.isScanned) {
          const ocr = await performOcr(ansBuffer, "application/pdf");
          ansText = ocr.text;
        }
      } else if (ansLower.endsWith(".docx")) {
        const dRes = await parseDocxBuffer(ansBuffer);
        ansText = dRes.text;
      } else if (ansLower.endsWith(".txt") || ansLower.endsWith(".md")) {
        ansText = ansBuffer.toString("utf8");
      } else if (ansLower.endsWith(".jpg") || ansLower.endsWith(".jpeg") || ansLower.endsWith(".png")) {
        const mime = ansLower.endsWith(".png") ? "image/png" : "image/jpeg";
        const ocr = await performOcr(ansBuffer, mime);
        ansText = ocr.text;
      }

      const separateAnswers = detectAndExtractAnswers(ansText, true);
      const ansMap = separateAnswers.answers;
      answerCountFromAnswerFile = Object.keys(ansMap).length;
      const pointRules = extractSectionPointsFromHeader(extractedText);

      if (answerCountFromAnswerFile > 0) {
        hasOfficialAnswers = true;
        for (const q of questions) {
          const official = ansMap[q.number];
          if (official) {
            q.officialAnswer = official;
            const hasExplicitMulti = /(?:（多选(?:题)?）|\(多选\)|\【多选题\】|至少有两个选项正确)/.test(q.content || "");
            if (official.length > 1) {
              q.type = "multiple_choice";
              q.points = pointRules.multiPoints;
            } else if (/^[A-H]$/.test(official) && !hasExplicitMulti) {
              q.type = "single_choice";
              q.points = pointRules.singlePoints;
            }
          }
        }
      }
    } else if (hasOfficialAnswers) {
      const pointRules = extractSectionPointsFromHeader(extractedText);
      for (const q of questions) {
        const official = answersFromPaper[q.number];
        if (official) {
          q.officialAnswer = official;
          const hasExplicitMulti = /(?:（多选(?:题)?）|\(多选\)|\【多选题\】|至少有两个选项正确)/.test(q.content || "");
          if (official.length > 1) {
            q.type = "multiple_choice";
            q.points = pointRules.multiPoints;
          } else if (/^[A-H]$/.test(official) && !hasExplicitMulti) {
            q.type = "single_choice";
            q.points = pointRules.singlePoints;
          }
        }
      }
    }

    return NextResponse.json({
      fileName,
      fileSize,
      totalPages,
      isScanned,
      hasOfficialAnswers,
      questions,
      parserMode,
      modelUsed,
      parserWarning,
      answerFileName,
      answerCountFromAnswerFile: answerCountFromAnswerFile || undefined,
    });
  } catch (error: any) {
    console.error("File parse error:", error);
    return NextResponse.json(
      { error: error.message || "解析文件失败，请检查文件完整性" },
      { status: 500 }
    );
  }
}
