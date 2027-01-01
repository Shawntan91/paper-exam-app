import { Question } from "./question";

export type AnswerMode = "official" | "ai" | "practice";

export type ExamSubject =
  | "suda858"
  | "english1"
  | "english2"
  | "ielts"
  | "math"
  | "xutao"
  | "xiaoba"
  | "xiaosi"
  | "gmat"
  | "custom";

export type ExamSource = "builtin" | "uploaded";

export interface ExamSettings {
  title: string;
  questionCount: number;
  durationMinutes: number;
  allowPrev: boolean;
  allowMark: boolean;
  autoSubmit: boolean;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  answerMode: AnswerMode;
}

export interface Exam {
  id: string;
  subject?: ExamSubject;
  source?: ExamSource;
  title: string;
  originalFileName?: string;
  questions: Question[];
  questionIds?: string[];
  questionsInIndexedDb?: boolean;
  duration: number; // in seconds
  startTime?: number; // timestamp in ms
  submittedAt?: number;
  answers: Record<string, string>; // questionId -> "A" or "ACD"
  markedQuestions: string[];
  currentQuestion: number;
  status: "draft" | "ready" | "in_progress" | "submitted";
  answerMode: AnswerMode;
  settings?: ExamSettings;
  masterQuestions?: Question[];
  originalTotalQuestions?: number;
  isPartialSelection?: boolean;
  parserMode?: "ai" | "rule" | "ocr";
  modelUsed?: string;
  parserWarning?: string | null;
}

export interface QuestionDetailResult {
  question: Question;
  userAnswer?: string;
  effectiveAnswer?: string;
  isCorrect: boolean;
  isPartial?: boolean;
  isUnanswered: boolean;
  pointsEarned?: number;
  maxPoints?: number;
}

export interface ExamResult {
  examId: string;
  subject?: ExamSubject;
  source?: ExamSource;
  title: string;
  score: number;
  totalScore: number;
  accuracyRate: number; // 作答正确率（答对题数 / 实际作答题数）
  scoreRate?: number; // 试卷得分率（实际得分 / 试卷满分）
  answeredAccuracyRate?: number; // 显式作答正确率
  totalQuestions: number;
  answeredCount: number;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  timeSpentSeconds: number;
  avgSecondsPerQuestion: number;
  submittedAt?: number;
  answerMode: AnswerMode;
  optionsShuffled?: boolean;
  isPartialSelection?: boolean;
  singleChoiceScore?: number;
  singleChoiceTotal?: number;
  multipleChoiceScore?: number;
  multipleChoiceTotal?: number;
  fillBlankScore?: number;
  fillBlankTotal?: number;
  questionDetails: QuestionDetailResult[];
}
