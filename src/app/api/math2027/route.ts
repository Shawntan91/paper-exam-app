import { NextRequest, NextResponse } from "next/server";
import path from "path";
import fs from "fs";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const setParam = searchParams.get("set");
    const listOnly = searchParams.get("list") === "true";
    const allExams = searchParams.get("all") === "true";

    const jsonPath = path.join(process.cwd(), "src", "data", "math2027Exams.json");
    if (!fs.existsSync(jsonPath)) {
      return NextResponse.json({ error: "2027数学特训卷数据文件未找到" }, { status: 404 });
    }

    const allSets = JSON.parse(fs.readFileSync(jsonPath, "utf8"));

    if (allExams) {
      return NextResponse.json({ exams: allSets });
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
