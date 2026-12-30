import { NextResponse } from "next/server";
import { loadJsonCached } from "@/lib/server/dataLoader";

export interface CatalogSummary {
  englishTotalSets: number;
  english1: {
    sets: number;
    questions: number;
    minYear: number;
    maxYear: number;
  };
  english2: {
    sets: number;
    questions: number;
    clozeSets: number;
    clozeQuestions: number;
    readingSets: number;
    readingQuestions: number;
    fullSets: number;
    fullQuestions: number;
    minYear: number;
    maxYear: number;
  };
  ielts: {
    books: number;
    sets: number;
    passages: number;
    questions: number;
    listeningSets: number;
    listeningQuestions: number;
    minBook: number;
    maxBook: number;
  };
  gmat: {
    days: number;
    articles: number;
    logicQuestions: number;
    readingQuestions: number;
    questions: number;
  };
  math: {
    sets: number;
    questions: number;
  };
  politics: {
    xutaoSets: number;
    xutaoQuestions: number;
    xiaobaSets: number;
    xiaobaQuestions: number;
    xiaosiSets: number;
    xiaosiQuestions: number;
    predictSets: number;
    predictQuestions: number;
    sets: number;
  };
  suda858: {
    sets: number;
    questions: number;
  };
}

export async function GET() {
  const e1 = loadJsonCached<any[]>("englishExams.json") || [];
  const e2 = loadJsonCached<any[]>("english2MutualExams.json") || [];
  const gmat = loadJsonCached<any[]>("gmatEnglishExams.json") || [];
  const math = loadJsonCached<any[]>("math2027Exams.json") || [];
  const xutao = loadJsonCached<any[]>("xutaoExams.json") || [];
  const xiaoba = loadJsonCached<any[]>("xiaobaExams.json") || [];
  const xiaosi = loadJsonCached<any[]>("xiaosiExams.json") || [];
  const predict = loadJsonCached<any[]>("politicsPredictExams.json") || [];
  const suda858 = loadJsonCached<any[]>("suda858Exams.json") || [];
  const ielts = loadJsonCached<any[]>("ieltsReadingExams.json") || [];
  const ieltsListening = loadJsonCached<any[]>("ieltsListeningExams.json") || [];
  const ieltsBooks = Array.from(new Set(ielts.map((x) => Number(x.book)).filter((b) => b > 0)));

  const e1Years = e1.map((x) => Number(x.year)).filter((y) => y > 0);
  const e1Questions = e1.reduce(
    (sum, x) => sum + (Array.isArray(x.questions) ? x.questions.length : Number(x.questionCount) || 0),
    0
  );

  const e2Cloze = e2.filter((x) => x.moduleType === "cloze");
  const e2Reading = e2.filter((x) => x.moduleType === "reading");
  const e2Full = e2.filter((x) => x.moduleType === "full");
  const countQs = (list: any[]) =>
    list.reduce(
      (sum, x) => sum + (Array.isArray(x.questions) ? x.questions.length : Number(x.questionCount) || 0),
      0
    );
  const e2Years = e2.map((x) => Number(x.year)).filter((y) => y > 0);

  let gmatArticles = 0;
  let gmatLogic = 0;
  let gmatReading = 0;
  for (const d of gmat) {
    gmatArticles += Array.isArray(d.articles) ? d.articles.length : 0;
    for (const q of d.questions || []) {
      if (q.passageId || q.passageContent) gmatReading += 1;
      else gmatLogic += 1;
    }
  }

  const summary: CatalogSummary = {
    englishTotalSets: e1.length + e2.length + gmat.length,
    english1: {
      sets: e1.length,
      questions: e1Questions,
      minYear: e1Years.length > 0 ? Math.min(...e1Years) : 2010,
      maxYear: e1Years.length > 0 ? Math.max(...e1Years) : 2026,
    },
    english2: {
      sets: e2.length,
      questions: countQs(e2),
      clozeSets: e2Cloze.length,
      clozeQuestions: countQs(e2Cloze),
      readingSets: e2Reading.length,
      readingQuestions: countQs(e2Reading),
      fullSets: e2Full.length,
      fullQuestions: countQs(e2Full),
      minYear: e2Years.length > 0 ? Math.min(...e2Years) : 2010,
      maxYear: e2Years.length > 0 ? Math.max(...e2Years) : 2021,
    },
    ielts: {
      books: ieltsBooks.length,
      sets: ielts.length,
      passages: ielts.length * 3,
      questions: countQs(ielts),
      listeningSets: ieltsListening.length,
      listeningQuestions: countQs(ieltsListening),
      minBook: ieltsBooks.length > 0 ? Math.min(...ieltsBooks) : 15,
      maxBook: ieltsBooks.length > 0 ? Math.max(...ieltsBooks) : 21,
    },
    gmat: {
      days: gmat.length,
      articles: gmatArticles,
      logicQuestions: gmatLogic,
      readingQuestions: gmatReading,
      questions: gmatLogic + gmatReading,
    },
    math: {
      sets: math.length,
      questions: countQs(math),
    },
    politics: {
      xutaoSets: xutao.length,
      xutaoQuestions: countQs(xutao),
      xiaobaSets: xiaoba.length,
      xiaobaQuestions: countQs(xiaoba),
      xiaosiSets: xiaosi.length,
      xiaosiQuestions: countQs(xiaosi),
      predictSets: predict.length,
      predictQuestions: countQs(predict),
      sets: xutao.length + xiaoba.length + xiaosi.length + predict.length,
    },
    suda858: {
      sets: suda858.length,
      questions: countQs(suda858),
    },
  };

  return NextResponse.json(summary);
}
