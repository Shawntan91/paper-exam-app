import { NextRequest, NextResponse } from "next/server";
import path from "path";
import fs from "fs";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const yearParam = searchParams.get("year");
    const idParam = searchParams.get("id");
    const listOnly = searchParams.get("list") === "true";
    const allExams = searchParams.get("all") === "true";

    const jsonPath = path.join(process.cwd(), "src", "data", "englishExams.json");
    if (!fs.existsSync(jsonPath)) {
      return NextResponse.json({ error: "英语真题数据文件未找到" }, { status: 404 });
    }

    const allSets = JSON.parse(fs.readFileSync(jsonPath, "utf8"));

    if (allExams) {
      return NextResponse.json({ exams: allSets });
    }

    if (idParam) {
      const yearMatch = idParam.match(/(20\d{2})/);
      const year = yearMatch ? parseInt(yearMatch[1], 10) : null;
      const targetExam = allSets.find(
        (s: any) =>
          s.id === idParam ||
          (year && s.year === year) ||
          (s.id && idParam.includes(s.id))
      );
      if (targetExam) {
        return NextResponse.json({
          ...targetExam,
          hasOfficialAnswers: true,
        });
      }
      return NextResponse.json({ error: `未找到试卷 ${idParam}` }, { status: 404 });
    }

    if (listOnly || !yearParam) {
      const summaryList = allSets.map((s: any) => ({
        id: s.id,
        year: s.year,
        title: s.title,
        subtitle: s.subtitle,
        questionCount: s.questionCount || (s.questions ? s.questions.length : 45),
        clozeCount: s.clozeCount,
        readingCount: s.readingCount,
        totalPoints: s.totalPoints,
      }));
      return NextResponse.json({ exams: summaryList });
    }

    const yearNum = parseInt(yearParam, 10);
    const targetExam = allSets.find((s: any) => s.year === yearNum);

    if (!targetExam) {
      return NextResponse.json({ error: `未找到 ${yearNum} 年考研英语真题` }, { status: 404 });
    }

    return NextResponse.json({
      ...targetExam,
      hasOfficialAnswers: true,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "获取英语真题失败" }, { status: 500 });
  }
}
