export type OptionKey = "A" | "B" | "C" | "D" | "E" | "F" | "G" | "H";
export type QuestionType = "single_choice" | "multiple_choice";

export interface Question {
  id: string;
  number: number;
  type: QuestionType;
  points?: number; // Score value (single_choice default 1, multiple_choice default 2)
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

  // English reading comprehension & passage support
  passageId?: string | null;
  passageTitle?: string | null;
  passageContent?: string | null;

  // Cloze test (完形填空) support
  isCloze?: boolean;
  clozeBlankNumber?: number;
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
