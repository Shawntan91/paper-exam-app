import { NextRequest, NextResponse } from "next/server";
import { loadJsonCached } from "@/lib/server/dataLoader";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const subjectParam = searchParams.get("subject"); // e.g. "考研数学" | "考研英语" | "858材料学" | "考研政治"
    const setIdParam = searchParams.get("setId");
    const excludeIdsParam = searchParams.get("excludeIds");
    const excludeIds = excludeIdsParam ? excludeIdsParam.split(",") : [];

    const candidateQuestions: any[] = [];

    const appendBank = (
      fileName: string,
      subjectLabel: string,
      filterSet?: (s: any) => boolean
    ) => {
      const sets = loadJsonCached<any[]>(fileName);
      if (!sets) return;
      for (const s of sets) {
        if (filterSet && !filterSet(s)) continue;
        if (setIdParam && setIdParam !== "math2027" && s.id !== setIdParam) continue;
        for (const q of s.questions || []) {
          candidateQuestions.push({
            ...q,
            subject: subjectLabel,
            setId: s.id,
            examTitle: s.title,
          });
        }
      }
    };

    if (!subjectParam || subjectParam === "考研数学" || subjectParam === "all") {
      appendBank("math2027Exams.json", "考研数学");
    }

    if (!subjectParam || subjectParam === "考研英语" || subjectParam === "all") {
      appendBank("gmatEnglishExams.json", "考研英语");
      appendBank("english2MutualExams.json", "考研英语", (s) => s.moduleType !== "full");
      appendBank("englishExams.json", "考研英语");
    }

    if (!subjectParam || subjectParam === "858材料学" || subjectParam === "all") {
      appendBank("suda858Exams.json", "858材料学");
    }

    if (!subjectParam || subjectParam === "考研政治" || subjectParam === "all") {
      appendBank("xutaoExams.json", "考研政治");
      appendBank("xiaobaExams.json", "考研政治");
      appendBank("xiaosiExams.json", "考研政治");
      appendBank("politicsPredictExams.json", "考研政治");
    }

    if (candidateQuestions.length === 0) {
      return NextResponse.json({ error: "题库中暂无符合条件的题目" }, { status: 404 });
    }

    const excludeSet = new Set(excludeIds);
    const nonExcluded = candidateQuestions.filter((q) => !excludeSet.has(q.id));
    const targetPool = nonExcluded.length > 0 ? nonExcluded : candidateQuestions;

    const randomIndex = Math.floor(Math.random() * targetPool.length);
    const selected = targetPool[randomIndex];

    return NextResponse.json({
      question: selected,
      totalCandidates: candidateQuestions.length,
      remainingCount: nonExcluded.length,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "随机抽取题目失败" }, { status: 500 });
  }
}
