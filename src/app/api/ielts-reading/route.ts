import { NextRequest, NextResponse } from "next/server";
import { loadJsonCached } from "@/lib/server/dataLoader";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const idParam = searchParams.get("id");
    const bookParam = searchParams.get("book");
    const listOnly = searchParams.get("list") === "true";
    const allExams = searchParams.get("all") === "true";

    const allSets = loadJsonCached<any[]>("ieltsReadingExams.json");
    if (!allSets) {
      return NextResponse.json(
        { error: "雅思阅读题库数据文件未找到" },
        { status: 404 }
      );
    }

    if (allExams) {
      return NextResponse.json({ exams: allSets });
    }

    if (idParam) {
      const target = allSets.find((s: any) => s.id === idParam);
      if (!target) {
        return NextResponse.json(
          { error: `未找到 ID 为 ${idParam} 的雅思阅读试卷` },
          { status: 404 }
        );
      }
      return NextResponse.json({
        ...target,
        hasOfficialAnswers: true,
      });
    }

    let resultSets = allSets;
    if (bookParam) {
      const bookNum = parseInt(bookParam, 10);
      if (!Number.isNaN(bookNum)) {
        resultSets = resultSets.filter((s: any) => s.book === bookNum);
      }
    }

    if (listOnly || !idParam) {
      const summaryList = resultSets.map((s: any) => ({
        id: s.id,
        book: s.book,
        testNumber: s.testNumber,
        title: s.title,
        subtitle: s.subtitle,
        moduleType: s.moduleType,
        questionCount: s.questionCount,
        totalPoints: s.totalPoints,
        duration: s.duration,
      }));
      return NextResponse.json({ exams: summaryList });
    }

    return NextResponse.json({ exams: resultSets });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "获取雅思阅读题库失败" },
      { status: 500 }
    );
  }
}
