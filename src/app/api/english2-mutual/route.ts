import { NextRequest, NextResponse } from "next/server";
import path from "path";
import fs from "fs";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const idParam = searchParams.get("id");
    const yearParam = searchParams.get("year");
    const typeParam = searchParams.get("type"); // "cloze" | "reading" | "full"
    const listOnly = searchParams.get("list") === "true";
    const allExams = searchParams.get("all") === "true";

    const jsonPath = path.join(
      process.cwd(),
      "src",
      "data",
      "english2MutualExams.json"
    );

    if (!fs.existsSync(jsonPath)) {
      return NextResponse.json(
        { error: "英语二互刷题库数据文件未找到" },
        { status: 404 }
      );
    }

    const allSets = JSON.parse(fs.readFileSync(jsonPath, "utf8"));

    if (allExams) {
      return NextResponse.json({ exams: allSets });
    }

    // Specific exam by ID
    if (idParam) {
      const target = allSets.find((s: any) => s.id === idParam);
      if (!target) {
        return NextResponse.json(
          { error: `未找到 ID 为 ${idParam} 的试卷` },
          { status: 404 }
        );
      }
      return NextResponse.json({
        ...target,
        hasOfficialAnswers: true,
      });
    }

    // Specific exam by year & type
    if (yearParam) {
      const yearNum = parseInt(yearParam, 10);
      let matched = allSets.filter((s: any) => s.year === yearNum);
      if (typeParam) {
        matched = matched.filter((s: any) => s.moduleType === typeParam);
      }
      if (matched.length === 1) {
        return NextResponse.json({
          ...matched[0],
          hasOfficialAnswers: true,
        });
      }
      return NextResponse.json({ exams: matched });
    }

    // Filter by type
    let resultSets = allSets;
    if (typeParam) {
      resultSets = resultSets.filter((s: any) => s.moduleType === typeParam);
    }

    if (listOnly || !idParam) {
      const summaryList = resultSets.map((s: any) => ({
        id: s.id,
        year: s.year,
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
      { error: err.message || "获取英语二互刷题库失败" },
      { status: 500 }
    );
  }
}
