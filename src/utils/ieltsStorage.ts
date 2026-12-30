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

export interface ParsedPassageParagraph {
  sectionLabel: string | null; // Explicit IELTS section letter ("A".."H") ONLY on paragraphs starting a section
  sectionOf: string | null; // Which section this paragraph belongs to ("A".."H"), including continuation paragraphs
  text: string; // Clean paragraph body text (duplicate leading section prefix stripped when sectionLabel is set)
  autoLabel: string | null; // Auto [A]..[Z] fallback ONLY for non-IELTS non-labeled multi-paragraph passages
}

/**
 * Parse a reading passage into paragraphs, accurately recognizing authentic IELTS labeled sections (A–H)
 * vs unlettered IELTS passages vs Kaoyan passages — preventing fake [A]–[L] prefixes from colliding
 * with genuine Section A–G labels (e.g. "[E] C Beyond...").
 */
export function parsePassageParagraphs(
  passageContent: string,
  passageTitle?: string | null,
  passageId?: string | null,
  isClozePassage?: boolean
): { hasExplicitSections: boolean; paragraphs: ParsedPassageParagraph[] } {
  const rawParagraphs = passageContent
    ? passageContent.split(/\n\s*\n/).map((p) => p.trim()).filter((p) => p.length > 0)
    : [];

  const isIeltsReading =
    Boolean(passageId && passageId.startsWith("ielts-r-")) ||
    Boolean(passageTitle && /^Passage\s+[123]:/i.test(passageTitle));
  const isPartAPassage = Boolean(
    passageTitle && /(?:Part\s*A|Text\s*[1-4])/i.test(passageTitle) && !/Part\s*B|IELTS/i.test(passageTitle)
  );

  // Detect authentic IELTS section labels: "**Section A**", "**A** text", "Section A text", or "A Text..."
  const standaloneSecRe = /^(?:\*\*)?(?:Section\s+)?([A-I])(?:\*\*)?$/;
  const inlineSecRe = /^(?:\*\*(?:Section\s+)?([A-I])\*\*\s*|\[([A-I])\]\s*|Section\s+([A-I])(?:[:.\s]+)|([A-I])[\.\)\:]\s+|([A-I])\s+(?=[A-Z'"“‘\d]))(.*)$/s;

  const detectedLetters = new Set<string>();
  for (const p of rawParagraphs) {
    const ms = standaloneSecRe.exec(p);
    if (ms) {
      detectedLetters.add(ms[1]);
      continue;
    }
    const mi = inlineSecRe.exec(p);
    if (mi) {
      const ch = mi[1] || mi[2] || mi[3] || mi[4] || mi[5];
      if (ch) detectedLetters.add(ch);
    }
  }

  // Require A+B, B+C, or >=3 distinct section letters (resilient even if one letter is skipped)
  const hasExplicitSections =
    (detectedLetters.has("A") && detectedLetters.has("B")) ||
    (detectedLetters.has("B") && detectedLetters.has("C")) ||
    (detectedLetters.size >= 3 && detectedLetters.has("C") && detectedLetters.has("D"));

  const paragraphs: ParsedPassageParagraph[] = [];
  if (hasExplicitSections) {
    let activeSection: string | null = null;
    let pendingSectionLabel: string | null = null;

    for (const p of rawParagraphs) {
      const ms = standaloneSecRe.exec(p);
      if (ms) {
        activeSection = ms[1];
        pendingSectionLabel = ms[1];
        continue;
      }
      const mi = inlineSecRe.exec(p);
      if (mi) {
        const ch = mi[1] || mi[2] || mi[3] || mi[4] || mi[5];
        const rest = (mi[6] || "").trim();
        // Only start a new section if letter advances forward (prevents false match on "A new..." inside Section C)
        const prevCode = activeSection ? activeSection.charCodeAt(0) : 64;
        const chCode = ch.charCodeAt(0);
        const isValidSectionStart =
          Boolean(mi[1] || mi[2] || mi[3] || mi[4]) ||
          (chCode > prevCode && chCode <= prevCode + 2) ||
          (!activeSection && ch === "A");

        if (isValidSectionStart && rest.length > 0) {
          activeSection = ch;
          pendingSectionLabel = null;
          paragraphs.push({
            sectionLabel: ch,
            sectionOf: activeSection,
            text: rest,
            autoLabel: null,
          });
          continue;
        }
      }

      paragraphs.push({
        sectionLabel: pendingSectionLabel,
        sectionOf: activeSection,
        text: p,
        autoLabel: null,
      });
      pendingSectionLabel = null;
    }

    return { hasExplicitSections: true, paragraphs };
  }

  // No explicit sections: IELTS Reading passages should stay clean without fake [A]-[L] labels;
  // Kaoyan / custom passages keep auto [A], [B] markers when not cloze / Part A.
  const showAutoMarkers =
    !isIeltsReading && !isClozePassage && !isPartAPassage && rawParagraphs.length > 1;

  for (let i = 0; i < rawParagraphs.length; i++) {
    paragraphs.push({
      sectionLabel: null,
      sectionOf: null,
      text: rawParagraphs[i],
      autoLabel: showAutoMarkers ? String.fromCharCode(65 + i) : null,
    });
  }

  return { hasExplicitSections: false, paragraphs };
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
