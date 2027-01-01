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
  autoLabel: string | null; // Auto [A]..[Z], [AA].. fallback ONLY for non-IELTS non-labeled multi-paragraph passages
}

/**
 * Convert 0-based paragraph index into alphabetical label (A..Z, AA..AZ, BA..)
 * so >26 paragraphs never overflow ASCII 'Z' into '[' / '\\' / ']' / 'a'.
 */
export function indexToAlphaLabel(index: number): string {
  let n = Math.max(0, Math.floor(index));
  let label = "";
  while (n >= 0) {
    label = String.fromCharCode(65 + (n % 26)) + label;
    n = Math.floor(n / 26) - 1;
  }
  return label;
}

export function isIeltsListeningPassage(
  passageId?: string | null,
  passageTitle?: string | null,
  audioUrl?: string | null
): boolean {
  if (audioUrl && audioUrl.trim().length > 0) return true;
  const pid = (passageId || "").toLowerCase();
  if (pid.startsWith("ielts-listening-") || pid.startsWith("ielts-l-")) return true;
  const pt = passageTitle || "";
  return /(?:剑桥雅思|雅思).*听力|听力.*第\s*[1-4]\s*部分/i.test(pt);
}

/**
 * Resolve or deterministically derive the MP3 audio URL for an IELTS Listening question/passage,
 * ensuring even pre-existing mistake bank items without an explicit `audioUrl` field play audio.
 */
export function inferIeltsListeningAudioUrl(params: {
  audioUrl?: string | null;
  passageId?: string | null;
  passageTitle?: string | null;
  questionId?: string | null;
  examId?: string | null;
  explanation?: string | null;
}): string | null {
  if (params.audioUrl && params.audioUrl.trim().length > 0) {
    return params.audioUrl.trim();
  }
  const pid = (params.passageId || "").trim();
  const pidMatch = pid.match(/ielts-listening-(\d+)-test-(\d+)-part-([1-4])/i);
  if (pidMatch) {
    return `/audio/ielts${pidMatch[1]}/t${pidMatch[2]}_p${pidMatch[3]}.mp3`;
  }

  const qid = (params.questionId || "").trim();
  const eid = (params.examId || "").trim();
  let book = "";
  let test = "";
  const qMatch = qid.match(/ielts-l-(\d+)-(\d+)-/i);
  const eMatch = eid.match(/ielts-listening-(\d+)-test-(\d+)/i);
  if (qMatch) {
    book = qMatch[1];
    test = qMatch[2];
  } else if (eMatch) {
    book = eMatch[1];
    test = eMatch[2];
  } else {
    const titleMatch = (params.passageTitle || "").match(/剑桥雅思\s*(\d+)\s*·\s*第\s*(\d+)\s*套(?:（听力）|\(听力\)|.*听力)/);
    if (titleMatch) {
      book = titleMatch[1];
      test = titleMatch[2];
    }
  }

  if (book && test) {
    const partText = `${params.passageTitle || ""} ${params.explanation || ""}`;
    const pMatch = partText.match(/第\s*([1-4])\s*部分|Part\s*([1-4])\b/i);
    const part = pMatch ? pMatch[1] || pMatch[2] : "";
    if (part) {
      return `/audio/ielts${book}/t${test}_p${part}.mp3`;
    }
  }

  return null;
}

/**
 * Format a sorted/unsorted list of question numbers into compact non-overlapping spans.
 * Contiguous `[1,2,3]` -> `"1-3"` (or `"第 1 – 3 题"`),
 * Non-contiguous `[1,6]` -> `"1, 6"` (or `"第 1、6 题"`).
 */
export function formatQuestionNumberSpan(nums: number[], chineseStyle = false): string {
  const sorted = Array.from(new Set(nums.filter((n) => Number.isFinite(n)))).sort((a, b) => a - b);
  if (sorted.length === 0) return chineseStyle ? "第 1 题" : "1";
  if (sorted.length === 1) return chineseStyle ? `第 ${sorted[0]} 题` : `${sorted[0]}`;

  const runs: Array<[number, number]> = [];
  let runStart = sorted[0];
  let prev = sorted[0];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === prev + 1) {
      prev = sorted[i];
    } else {
      runs.push([runStart, prev]);
      runStart = sorted[i];
      prev = sorted[i];
    }
  }
  runs.push([runStart, prev]);

  if (runs.length === 1) {
    const [s, e] = runs[0];
    return chineseStyle ? `第 ${s} – ${e} 题` : `${s}-${e}`;
  }

  if (runs.length > 4) {
    return chineseStyle ? `共 ${sorted.length} 题` : `${sorted.length}题`;
  }

  const parts = runs.map(([s, e]) => (s === e ? `${s}` : chineseStyle ? `${s}–${e}` : `${s}-${e}`));
  return chineseStyle ? `第 ${parts.join("、")} 题` : parts.join(", ");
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
  const isIeltsListening = isIeltsListeningPassage(passageId, passageTitle);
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

  // No explicit sections: IELTS Reading & Listening transcripts stay clean without fake [A]-[Z] labels;
  // Kaoyan / custom passages keep auto [A], [B] markers when not cloze / Part A.
  const showAutoMarkers =
    !isIeltsReading && !isIeltsListening && !isClozePassage && !isPartAPassage && rawParagraphs.length > 1;

  for (let i = 0; i < rawParagraphs.length; i++) {
    paragraphs.push({
      sectionLabel: null,
      sectionOf: null,
      text: rawParagraphs[i],
      autoLabel: showAutoMarkers ? indexToAlphaLabel(i) : null,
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
    const resolvedAudioUrl = inferIeltsListeningAudioUrl({
      audioUrl: q.audioUrl,
      passageId: q.passageId,
      passageTitle: q.passageTitle,
      questionId: q.id,
      explanation: q.explanation,
    });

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
        audioUrl: resolvedAudioUrl,
        questionIndices: [],
        questionNumbers: [],
      };
      map[passageKey] = group;
      groups.push(group);
    }

    // Update passage content / audioUrl if earlier question didn't have it but this one does
    if (!map[passageKey].passageContent && content) {
      map[passageKey].passageContent = content;
    }
    if (!map[passageKey].audioUrl && resolvedAudioUrl) {
      map[passageKey].audioUrl = resolvedAudioUrl;
    }

    map[passageKey].questionIndices.push(idx);
    map[passageKey].questionNumbers.push(q.number);
  });

  return groups;
}
