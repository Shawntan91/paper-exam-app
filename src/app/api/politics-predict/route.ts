import { NextRequest, NextResponse } from "next/server";
import path from "path";
import fs from "fs";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const setParam = searchParams.get("set");
    const idParam = searchParams.get("id");
    const listOnly = searchParams.get("list") === "true";
    const allExams = searchParams.get("all") === "true";

    const jsonPath = path.join(process.cwd(), "src", "data", "politicsPredictExams.json");
    if (!fs.existsSync(jsonPath)) {
      return NextResponse.json({ error: "政治预测卷数据文件未找到" }, { status: 404 });
    }

    const allSets = JSON.parse(fs.readFileSync(jsonPath, "utf8"));

    if (allExams) {
      return NextResponse.json({ sets: allSets });
    }

    if (idParam) {
      const idMatch = idParam.match(/politics2027-set-(\d+)/i);
      const targetSet = allSets.find(
        (s: any) =>
          s.id === idParam ||
          (idMatch && s.setNum === parseInt(idMatch[1], 10))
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
        setNum: s.setNum,
        title: s.title,
        questionCount: s.questionCount || 33,
        totalPoints: s.totalPoints || 50,
      }));
      return NextResponse.json({ sets: summaryList });
    }

    const setNum = parseInt(setParam, 10);
    const targetSet = allSets.find((s: any) => s.setNum === setNum);

    if (!targetSet) {
      return NextResponse.json({ error: `未找到第 ${setNum} 套预测卷` }, { status: 404 });
    }

    return NextResponse.json({
      ...targetSet,
      hasOfficialAnswers: true,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "获取政治预测卷失败" }, { status: 500 });
  }
}
