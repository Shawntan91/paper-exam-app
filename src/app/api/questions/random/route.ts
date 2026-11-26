import { NextRequest, NextResponse } from "next/server";
import path from "path";
import fs from "fs";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const subjectParam = searchParams.get("subject"); // e.g. "考研数学" | "考研英语" | "858材料学" | "考研政治"
    const setIdParam = searchParams.get("setId");
    const excludeIdsParam = searchParams.get("excludeIds");
    const excludeIds = excludeIdsParam ? excludeIdsParam.split(",") : [];

    const cwd = process.cwd();
    let candidateQuestions: any[] = [];

    // Load Math
    if (!subjectParam || subjectParam === "考研数学" || subjectParam === "all") {
      const mathPath = path.join(cwd, "src", "data", "math2027Exams.json");
      if (fs.existsSync(mathPath)) {
        const mathSets = JSON.parse(fs.readFileSync(mathPath, "utf8"));
        for (const s of mathSets) {
          if (!setIdParam || s.id === setIdParam) {
            for (const q of s.questions) {
              candidateQuestions.push({
                ...q,
                subject: "考研数学",
                setId: s.id,
                examTitle: s.title,
              });
            }
          }
        }
      }
    }

    // Load English (GMAT 23 days + 2012-2026 if needed)
    if (!subjectParam || subjectParam === "考研英语" || subjectParam === "all") {
      const gmatPath = path.join(cwd, "src", "data", "gmatEnglishExams.json");
      if (fs.existsSync(gmatPath)) {
        const gmatSets = JSON.parse(fs.readFileSync(gmatPath, "utf8"));
        for (const s of gmatSets) {
          if (!setIdParam || s.id === setIdParam) {
            for (const q of s.questions) {
              candidateQuestions.push({
                ...q,
                subject: "考研英语",
                setId: s.id,
                examTitle: s.title,
              });
            }
          }
        }
      }

      // Load English II Mutual Exams (7 cloze + 6 reading sets)
      const eng2Path = path.join(cwd, "src", "data", "english2MutualExams.json");
      if (fs.existsSync(eng2Path)) {
        const eng2Sets = JSON.parse(fs.readFileSync(eng2Path, "utf8"));
        for (const s of eng2Sets) {
          // Avoid duplicate counting from 'full' sets in random pool
          if (s.moduleType === "full") continue;
          if (!setIdParam || s.id === setIdParam) {
            for (const q of s.questions) {
              candidateQuestions.push({
                ...q,
                subject: "考研英语",
                setId: s.id,
                examTitle: s.title,
              });
            }
          }
        }
      }
    }

    // Load Suda858
    if (!subjectParam || subjectParam === "858材料学" || subjectParam === "all") {
      const sudaPath = path.join(cwd, "src", "data", "suda858Exams.json");
      if (fs.existsSync(sudaPath)) {
        const sudaSets = JSON.parse(fs.readFileSync(sudaPath, "utf8"));
        for (const s of sudaSets) {
          if (!setIdParam || s.id === setIdParam) {
            for (const q of s.questions || []) {
              candidateQuestions.push({
                ...q,
                subject: "858材料学",
                setId: s.id,
                examTitle: s.title,
              });
            }
          }
        }
      }
    }

    // Load XuTao
    if (!subjectParam || subjectParam === "考研政治" || subjectParam === "all") {
      const xutaoPath = path.join(cwd, "src", "data", "xutaoExams.json");
      if (fs.existsSync(xutaoPath)) {
        const xutaoSets = JSON.parse(fs.readFileSync(xutaoPath, "utf8"));
        for (const s of xutaoSets) {
          if (!setIdParam || s.id === setIdParam) {
            for (const q of s.questions || []) {
              candidateQuestions.push({
                ...q,
                subject: "考研政治",
                setId: s.id,
                examTitle: s.title,
              });
            }
          }
        }
      }
    }

    if (candidateQuestions.length === 0) {
      return NextResponse.json({ error: "题库中暂无符合条件的题目" }, { status: 404 });
    }

    // Filter out excludeIds if pool is large enough
    const excludeSet = new Set(excludeIds);
    const nonExcluded = candidateQuestions.filter((q) => !excludeSet.has(q.id));
    const targetPool = nonExcluded.length > 0 ? nonExcluded : candidateQuestions;

    const randomIndex = Math.floor(Math.random() * targetPool.length);
    const selected = targetPool[randomIndex];

    return NextResponse.json({
      question: selected,
      totalCandidates: candidateQuestions.length,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "抽题服务异常" }, { status: 500 });
  }
}
