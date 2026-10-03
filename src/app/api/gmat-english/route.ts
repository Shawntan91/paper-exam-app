import { NextRequest, NextResponse } from "next/server";
import path from "path";
import fs from "fs";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const dayParam = searchParams.get("day");
    const listOnly = searchParams.get("list") === "true";
    const allExams = searchParams.get("all") === "true";

    const jsonPath = path.join(process.cwd(), "src", "data", "gmatEnglishExams.json");
    if (!fs.existsSync(jsonPath)) {
      return NextResponse.json({ error: "GMAT考研英语23天题库数据文件未找到" }, { status: 404 });
    }

    const allDays = JSON.parse(fs.readFileSync(jsonPath, "utf8"));

    if (allExams) {
      return NextResponse.json({ exams: allDays });
    }

    if (listOnly || !dayParam) {
      const summaryList = allDays.map((d: any) => ({
        id: d.id,
        day: d.day,
        title: d.title,
        subject: d.subject,
        questionCount: d.questionCount,
        articleCount: (d.articles || []).length,
      }));
      return NextResponse.json({ exams: summaryList });
    }

    const dayNum = parseInt(dayParam, 10);
    const targetDay = allDays.find((d: any) => d.day === dayNum || d.id === dayParam);

    if (!targetDay) {
      return NextResponse.json({ error: `未找到第 ${dayParam} 天英语集训题库` }, { status: 404 });
    }

    return NextResponse.json({
      ...targetDay,
      hasOfficialAnswers: true,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "获取英语集训题库失败" }, { status: 500 });
  }
}
