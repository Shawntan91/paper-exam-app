import { NextRequest, NextResponse } from "next/server";
import path from "path";
import fs from "fs";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const dayParam = searchParams.get("day");
    const idParam = searchParams.get("id");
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

    const queryKey = dayParam || idParam;

    if (listOnly || !queryKey) {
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

    // Try finding exact id match, e.g. "english-day-11"
    let targetDay = allDays.find((d: any) => d.id === queryKey);

    // If not found, try parsing day number, e.g. "11" or "gmat-ielts-11-..." or "english-day-11"
    if (!targetDay) {
      const match = queryKey.match(/(\d+)/);
      if (match) {
        const parsedDay = parseInt(match[1], 10);
        targetDay = allDays.find((d: any) => d.day === parsedDay);
      }
    }

    if (!targetDay) {
      return NextResponse.json({ error: `未找到英语集训题库：${queryKey}` }, { status: 404 });
    }

    return NextResponse.json({
      ...targetDay,
      hasOfficialAnswers: true,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "获取英语集训题库失败" }, { status: 500 });
  }
}
