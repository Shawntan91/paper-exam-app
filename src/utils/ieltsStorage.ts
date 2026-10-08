import { IeltsHighlight, IeltsPassageGroup, IeltsTheme, IeltsFontSize } from "@/types/ielts";
import { Question } from "@/types/question";

export function loadIeltsHighlights(examId: string): IeltsHighlight[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(`ielts_highlights_${examId}`);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    console.error("Failed to load IELTS highlights", e);
    return [];
  }
}

export function saveIeltsHighlights(examId: string, highlights: IeltsHighlight[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(`ielts_highlights_${examId}`, JSON.stringify(highlights));
  } catch (e) {
    console.error("Failed to save IELTS highlights", e);
  }
}

export function loadIeltsTheme(): IeltsTheme {
  if (typeof window === "undefined") return "standard";
  try {
    const raw = localStorage.getItem("ielts_pref_theme");
    return (raw as IeltsTheme) || "standard";
  } catch {
    return "standard";
  }
}

export function saveIeltsTheme(theme: IeltsTheme): void {
  if (typeof window === "undefined") return;
  localStorage.setItem("ielts_pref_theme", theme);
}

export function loadIeltsFontSize(): IeltsFontSize {
  if (typeof window === "undefined") return "standard";
  try {
    const raw = localStorage.getItem("ielts_pref_fontsize");
    return (raw as IeltsFontSize) || "standard";
  } catch {
    return "standard";
  }
}

export function saveIeltsFontSize(size: IeltsFontSize): void {
  if (typeof window === "undefined") return;
  localStorage.setItem("ielts_pref_fontsize", size);
}

/**
 * Groups exam questions into IELTS passage groups.
 * Questions with no passage are grouped into a "General Questions" virtual section.
 */
export function groupQuestionsByPassage(questions: Question[]): IeltsPassageGroup[] {
  const groups: IeltsPassageGroup[] = [];
  const map: Record<string, IeltsPassageGroup> = {};

  questions.forEach((q, idx) => {
    let passageKey = q.passageId || (q.passageContent ? `p-${q.passageTitle || "Passage"}` : "");
    let title = q.passageTitle || (q.passageContent ? "Reading Passage" : "");
    let content = q.passageContent || "";

    // If no explicit passage, but has stimulus in content (e.g. GMAT CR logic questions with \n)
    if (!passageKey) {
      if (q.content && q.content.includes("\n")) {
        const parts = q.content.split("\n").filter((p) => p.trim());
        if (parts.length >= 2) {
          passageKey = `cr-stimulus-${q.id}`;
          title = q.questionType ? `GMAT ${q.questionType} · 论证材料` : "GMAT 逻辑单题 · 论证材料";
          content = parts.slice(0, parts.length - 1).join("\n\n");
        }
      }
    }

    if (!passageKey) {
      passageKey = "no-passage";
      title = "Questions";
    }

    if (!map[passageKey]) {
      const group: IeltsPassageGroup = {
        passageId: passageKey,
        passageTitle: title,
        passageContent: content,
        questionIndices: [],
        questionNumbers: [],
      };
      map[passageKey] = group;
      groups.push(group);
    }

    // Update passage content if earlier question didn't have it but this one does
    if (!map[passageKey].passageContent && content) {
      map[passageKey].passageContent = content;
    }

    map[passageKey].questionIndices.push(idx);
    map[passageKey].questionNumbers.push(q.number);
  });

  return groups;
}
