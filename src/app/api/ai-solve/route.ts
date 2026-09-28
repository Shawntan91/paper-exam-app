import { NextRequest, NextResponse } from "next/server";
import { solveQuestionsWithAi } from "@/services/aiSolver";
import { Question } from "@/types/question";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const questions: Question[] = body.questions || [];

    if (!Array.isArray(questions) || questions.length === 0) {
      return NextResponse.json({ error: "题目列表不能为空" }, { status: 400 });
    }

    const aiResults = await solveQuestionsWithAi(questions);
    return NextResponse.json({ results: aiResults });
  } catch (error: any) {
    console.error("AI Solve error:", error);
    return NextResponse.json(
      { error: error.message || "AI 分析题目失败" },
      { status: 500 }
    );
  }
}
