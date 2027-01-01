import { NextRequest, NextResponse } from "next/server";
import { loadJsonCached } from "@/lib/server/dataLoader";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const idParam = searchParams.get("id");
    const listOnly = searchParams.get("list") === "true";
    const includeAll = searchParams.get("all") === "true";

    const allSets = loadJsonCached<any[]>("ieltsListeningExams.json");
    if (!allSets) {
      return NextResponse.json(
        { error: "雅思听力题库数据文件未找到" },
        { status: 404 }
      );
    }

    if (idParam) {
      const target = allSets.find((s: any) => s.id === idParam);
      if (!target) {
        return NextResponse.json(
          { error: `未找到 ID 为 ${idParam} 的雅思听力试卷` },
          { status: 404 }
        );
      }
      return NextResponse.json(target);
    }

    if (includeAll && !listOnly) {
      return NextResponse.json({ exams: allSets });
    }

    if (listOnly || !idParam) {
      return NextResponse.json({
        exams: allSets.map((s: any) => ({
          id: s.id,
          book: s.book,
          testNumber: s.testNumber,
          title: s.title,
          subtitle: s.subtitle,
          duration: s.duration,
          totalPoints: s.totalPoints,
          questionCount: s.questions?.length || 0,
          partCount: s.parts?.length || 4,
        })),
      });
    }

    return NextResponse.json({ exams: allSets });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "获取雅思听力题库失败" },
      { status: 500 }
    );
  }
}
