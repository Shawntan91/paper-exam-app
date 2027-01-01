export type IeltsTheme = "standard" | "inverted" | "yellow-black" | "sepia";
export type IeltsFontSize = "standard" | "large" | "xlarge";

export interface IeltsHighlight {
  id: string;
  passageId: string;
  text: string;
  color: "yellow" | "blue" | "green";
  note?: string;
  createdAt: number;
}

export interface IeltsPassageGroup {
  passageId: string;
  passageTitle: string;
  passageContent: string;
  audioUrl?: string | null;
  questionIndices: number[]; // indices in exam.questions array
  questionNumbers: number[]; // actual question numbers e.g. [21, 22, 23, 24, 25]
}
