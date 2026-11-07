import { Exam, ExamResult, QuestionDetailResult } from "../types/exam";

function canonicalAnswer(ans?: string | null): string {
  if (!ans) return "";
  return ans
    .toUpperCase()
    .replace(/[^A-Z]/g, "")
    .split("")
    .sort()
    .join("");
}

export function calculateExamResult(exam: Exam): ExamResult {
  const totalQuestions = exam.questions.length;
  let answeredCount = 0;
  let correctCount = 0;
  let wrongCount = 0;
  let unansweredCount = 0;

  let earnedScore = 0;
  let totalMaxScore = 0;
  let singleChoiceScore = 0;
  let singleChoiceTotal = 0;
  let multipleChoiceScore = 0;
  let multipleChoiceTotal = 0;

  const questionDetails: QuestionDetailResult[] = [];

  for (const q of exam.questions) {
    const userAns = exam.answers[q.id];
    const isAnswered = !!userAns && userAns.trim().length > 0;

    if (isAnswered) answeredCount++;
    else unansweredCount++;

    let effectiveAnswer: string | undefined;

    if (exam.answerMode === "official") {
      effectiveAnswer = (q.verifiedAnswer || q.officialAnswer) || undefined;
    } else if (exam.answerMode === "ai") {
      effectiveAnswer = (q.verifiedAnswer || q.aiAnswer) || undefined;
    }

    let isCorrect = false;
    if (exam.answerMode !== "practice" && effectiveAnswer) {
      const canonUser = canonicalAnswer(userAns);
      const canonTarget = canonicalAnswer(effectiveAnswer);
      isCorrect = isAnswered && canonUser === canonTarget;

      if (isCorrect) {
        correctCount++;
      } else if (isAnswered) {
        wrongCount++;
      }
    }

    // Question points:
    // Cloze defaults to 0.5 point (20 questions = 10 points), single choice defaults to 1 point, multiple choice defaults to 2 points
    const isMulti = q.type === "multiple_choice";
    const isCloze = Boolean(q.isCloze || (exam.title && exam.title.includes("完形")));
    const defaultPoints = isCloze ? 0.5 : isMulti ? 2 : 1;
    const maxPoints = q.points !== undefined ? q.points : defaultPoints;
    const pointsEarned = isCorrect ? maxPoints : 0;

    totalMaxScore += maxPoints;
    earnedScore += pointsEarned;

    if (isMulti) {
      multipleChoiceTotal += maxPoints;
      multipleChoiceScore += pointsEarned;
    } else {
      singleChoiceTotal += maxPoints;
      singleChoiceScore += pointsEarned;
    }

    questionDetails.push({
      question: q,
      userAnswer: userAns ? canonicalAnswer(userAns) : undefined,
      effectiveAnswer: effectiveAnswer ? canonicalAnswer(effectiveAnswer) : undefined,
      isCorrect,
      isUnanswered: !isAnswered,
      pointsEarned,
      maxPoints,
    });
  }

  // 严格区分作答正确率（题数比例）与试卷得分率（分值比例）
  const answeredAccuracyRate =
    answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0;
  const scoreRate = totalMaxScore > 0 ? Math.round((earnedScore / totalMaxScore) * 100) : 0;
  // 考生界面的正确率统一定义为作答正确率（如答10题对5题，正确率为 50%）
  const accuracyRate = answeredAccuracyRate;

  const startTime = exam.startTime || Date.now();
  const submittedAt = exam.submittedAt || Date.now();
  const timeSpentSeconds = Math.max(1, Math.floor((submittedAt - startTime) / 1000));
  const avgSecondsPerQuestion = answeredCount > 0 ? Math.round(timeSpentSeconds / answeredCount) : 0;

  return {
    examId: exam.id,
    title: exam.title,
    score: exam.answerMode === "practice" ? 0 : earnedScore,
    totalScore: totalMaxScore,
    accuracyRate: exam.answerMode === "practice" ? 0 : accuracyRate,
    scoreRate,
    answeredAccuracyRate,
    totalQuestions,
    answeredCount,
    correctCount,
    wrongCount,
    unansweredCount,
    timeSpentSeconds,
    avgSecondsPerQuestion,
    submittedAt,
    answerMode: exam.answerMode,
    singleChoiceScore,
    singleChoiceTotal,
    multipleChoiceScore,
    multipleChoiceTotal,
    questionDetails,
  };
}
