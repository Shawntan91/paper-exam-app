import { NextRequest, NextResponse } from "next/server";
import path from "path";
import fs from "fs";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const idParam = searchParams.get("id");
    const yearParam = searchParams.get("year");
    const mockParam = searchParams.get("mock");
    const listOnly = searchParams.get("list") === "true";
    const allExams = searchParams.get("all") === "true";

    const jsonPath = path.join(process.cwd(), "src", "data", "suda858Exams.json");
    if (!fs.existsSync(jsonPath)) {
      return NextResponse.json({ error: "苏州大学858材料学题库数据文件未找到" }, { status: 404 });
    }

    const allSets = JSON.parse(fs.readFileSync(jsonPath, "utf8"));

    if (allExams) {
      return NextResponse.json({ exams: allSets });
    }

    if (idParam) {
      const targetExam = allSets.find((s: any) => s.id === idParam);
      if (!targetExam) {
        return NextResponse.json({ error: `未找到指定 858 试卷: ${idParam}` }, { status: 404 });
      }
      return NextResponse.json({ ...targetExam, hasOfficialAnswers: true });
    }

    if (yearParam) {
      const yearNum = parseInt(yearParam, 10);
      const targetExam = allSets.find((s: any) => s.year === yearNum);
      if (!targetExam) {
        return NextResponse.json({ error: `未找到 ${yearNum} 年苏大858真题` }, { status: 404 });
      }
      return NextResponse.json({ ...targetExam, hasOfficialAnswers: true });
    }

    if (mockParam) {
      const mockNum = parseInt(mockParam, 10);
      const targetExam = allSets.find((s: any) => s.mockNum === mockNum);
      if (!targetExam) {
        return NextResponse.json({ error: `未找到第 ${mockNum} 套苏大858模拟卷` }, { status: 404 });
      }
      return NextResponse.json({ ...targetExam, hasOfficialAnswers: true });
    }

    // Summary list
    const summaryList = allSets.map((s: any) => ({
      id: s.id,
      year: s.year,
      mockNum: s.mockNum,
      examType: s.examType,
      title: s.title,
      subtitle: s.subtitle,
      category: s.category,
      subject: s.subject,
      questionCount: s.questionCount,
      totalPoints: s.totalPoints,
    }));

    return NextResponse.json({ exams: summaryList });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "获取苏大858试卷失败" }, { status: 500 });
  }
}
