export type OptionKey = "A" | "B" | "C" | "D" | "E" | "F" | "G" | "H" | "I" | "J" | "K";
export type QuestionType = "single_choice" | "multiple_choice" | "fill_in_blank";

export interface Question {
  id: string;
  number: number;
  originalNumber?: number;
  globalNumber?: number;
  type: QuestionType;
  points?: number; // Score value (single_choice default 1, multiple_choice default 2)
  maxSelections?: number; // e.g. 2 for IELTS "Choose TWO letters"
  pairGroupId?: string; // shared group ID for linked unordered multi-letter pairs (e.g. Q23 & Q24)
  pairNumbers?: number[]; // e.g. [23, 24]
  pairOfficialAnswers?: string; // e.g. "CD" (either order accepted)
  subject?: string;
  source?: string;
  questionType?: string; // e.g. "逻辑削弱题" | "阅读理解 (RC)" | "填空题"
  content: string;
  options: {
    A?: string;
    B?: string;
    C?: string;
    D?: string;
    E?: string;
    F?: string;
    G?: string;
    H?: string;
    I?: string;
    J?: string;
    K?: string;
    [key: string]: string | undefined;
  };
  image?: string | null;
  sourcePage?: number;
  ocrConfidence?: number;
  officialAnswer?: string | null; // e.g. "A" or "ACD"
  aiAnswer?: string | null;
  aiConfidence?: number;
  aiSecondAnswer?: string | null;
  isDisputed?: boolean;
  verifiedAnswer?: string | null;
  explanation?: string;
  statusWarning?: string | null;

  // English reading comprehension, passage & IELTS listening audio support
  passageId?: string | null;
  passageTitle?: string | null;
  passageContent?: string | null;
  audioUrl?: string | null;

  // Cloze test (完形填空) support
  isCloze?: boolean;
  clozeBlankNumber?: number;
  // Option shuffle tracking (prevents result hydration from overwriting shuffled options/answers)
  optionsShuffled?: boolean;
}

export interface ParseResult {
  fileName: string;
  fileSize: number;
  totalPages: number;
  isScanned: boolean;
  hasOfficialAnswers: boolean;
  questions: Question[];
  answerFileName?: string;
  answerCountFromAnswerFile?: number;
  rawAnswerText?: string;
}
