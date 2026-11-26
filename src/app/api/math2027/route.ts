import { NextRequest, NextResponse } from "next/server";
import { loadJsonCached } from "@/lib/server/dataLoader";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const setParam = searchParams.get("set");
    const idParam = searchParams.get("id");
    const listOnly = searchParams.get("list") === "true";
    const allExams = searchParams.get("all") === "true";

    const allSets = loadJsonCached<any[]>("math2027Exams.json");
    if (!allSets) {
      return NextResponse.json({ error: "2027数学特训卷数据文件未找到" }, { status: 404 });
    }

    if (allExams) {
      return NextResponse.json({ exams: allSets });
    }

    if (idParam) {
      const idMatch = idParam.match(/math2027-set-(\d+)/i);
      const targetSet = allSets.find(
        (s: any) =>
          s.id === idParam ||
          (idMatch && s.set === parseInt(idMatch[1], 10))
      );
      if (targetSet) {
        return NextResponse.json({
          ...targetSet,
          hasOfficialAnswers: true,
        });
      }
      return NextResponse.json({ error: `未找到试卷 ${idParam}` }, { status: 404 });
    }

    if (listOnly || !setParam) {
      const summaryList = allSets.map((s: any) => ({
        id: s.id,
        set: s.set,
        title: s.title,
        subject: s.subject,
        questionCount: s.questionCount,
        choiceCount: s.choiceCount,
        blankCount: s.blankCount,
        durationMinutes: s.durationMinutes,
        totalPoints: s.totalPoints,
      }));
      return NextResponse.json({ exams: summaryList });
    }

    const setNum = parseInt(setParam, 10);
    const targetSet = allSets.find((s: any) => s.set === setNum || s.id === setParam);

    if (!targetSet) {
      return NextResponse.json({ error: `未找到第 ${setParam} 套数学特训卷` }, { status: 404 });
    }

    return NextResponse.json({
      ...targetSet,
      hasOfficialAnswers: true,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "获取数学特训卷失败" }, { status: 500 });
  }
}
