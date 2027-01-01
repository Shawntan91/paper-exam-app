import { ExamSource, ExamSubject } from "@/types/exam";

export const BUILTIN_EXAM_PREFIXES = [
  "kaoyan-english-",
  "eng-",
  "eng_",
  "suda858-",
  "xutao-",
  "xiaoba-",
  "xiaosi-",
  "politics2027-",
  "math2027-",
  "english2-",
  "ielts-",
  "gmat-",
  "english-day-",
] as const;

export function isBuiltinExamId(idOrKey?: string): boolean {
  if (!idOrKey) return false;
  const clean = idOrKey
    .replace(/^paper_(?:exam|result)_/, "")
    .replace(/^(?:suda858|english1|english2|ielts|math|xutao|gmat|custom)_/, "")
    .toLowerCase();
  return BUILTIN_EXAM_PREFIXES.some((prefix) => clean.startsWith(prefix));
}

export function classifyExamSubject(
  id?: string,
  title?: string,
  storageKey?: string
): ExamSubject {
  const s = `${id || ""} ${title || ""} ${storageKey || ""}`.toLowerCase();
  const titleClean = (title || "").trim().toLowerCase();

  // Check explicit namespace prefixes first (`paper_result_<subject>_<id>` or `<kind>-<subject>-...`)
  const nsMatch = `${id || ""} ${storageKey || ""}`.match(
    /(?:^|paper_(?:result|exam)_|custom-|retest-)(suda858|english1|english2|ielts|math|xutao|gmat)(?:[_-]|$)/i
  );
  if (nsMatch) {
    return nsMatch[1].toLowerCase() as ExamSubject;
  }

  if (
    s.includes("ielts-reading") ||
    s.includes("ielts-listening") ||
    s.includes("剑桥雅思") ||
    s.includes("雅思阅读") ||
    s.includes("雅思听力") ||
    s.includes("雅思")
  ) {
    return "ielts";
  }

  if (
    s.includes("suda858") ||
    s.includes("858") ||
    s.includes("材料学") ||
    s.includes("材料科学")
  ) {
    return "suda858";
  }

  if (
    s.includes("math2027") ||
    s.includes("math-") ||
    s.includes("考研数学") ||
    s.includes("数学（") ||
    s.includes("数学(") ||
    s.includes("数学一") ||
    s.includes("数学二") ||
    s.includes("数学三")
  ) {
    return "math";
  }

  if (
    s.includes("xutao") ||
    s.includes("xiaoba") ||
    s.includes("xiaosi") ||
    s.includes("politics2027") ||
    s.includes("徐涛") ||
    s.includes("肖秀荣") ||
    s.includes("肖八") ||
    s.includes("肖四") ||
    s.includes("考研政治") ||
    s.includes("政治")
  ) {
    return "xutao";
  }

  if (
    s.includes("gmat") ||
    s.includes("english-day") ||
    s.includes("双轨") ||
    /^day\s*0*\d+\s*[｜|]/i.test(titleClean) ||
    /\bday\s*0*\d+\s*[｜|]/i.test(s)
  ) {
    return "gmat";
  }

  if (
    s.includes("english2") ||
    s.includes("英语二") ||
    s.includes("英二") ||
    s.includes("英语（二）") ||
    s.includes("英语(二)") ||
    /(?:^|[^a-z0-9])english[-_]2(?:[^0-9]|$)/i.test(s)
  ) {
    return "english2";
  }

  if (
    s.includes("kaoyan-english") ||
    s.includes("english1") ||
    s.includes("英语一") ||
    s.includes("英一") ||
    s.includes("英语（一）") ||
    s.includes("英语(一)") ||
    /(?:^|[^a-z0-9])english[-_]1(?:[^0-9]|$)/i.test(s) ||
    /(?:^|[^a-z0-9])eng[-_](?:20\d{2})\b/i.test(s) ||
    s.startsWith("eng-") ||
    s.startsWith("eng_") ||
    s.includes("考研英语")
  ) {
    return "english1";
  }

  return "custom";
}

export function inferExamSource(
  id?: string,
  explicitSource?: ExamSource
): ExamSource {
  if (explicitSource === "builtin" || explicitSource === "uploaded") {
    return explicitSource;
  }
  return isBuiltinExamId(id) ? "builtin" : "uploaded";
}

export function createNamespacedExamId(
  subject: ExamSubject,
  kind: "custom" | "retest" = "custom"
): string {
  const safeSubject = subject || "custom";
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 6);
  return `${kind}-${safeSubject}-${ts}-${rand}`;
}

export function getResultStorageKey(subject: ExamSubject, examId: string): string {
  return `paper_result_${subject}_${examId}`;
}

export function stripResultPrefixAndNamespace(storageKey: string): string {
  const noPrefix = storageKey.replace(/^paper_result_/, "");
  return noPrefix.replace(/^(suda858|english1|english2|ielts|math|xutao|gmat|custom)_/, "");
}

export function getBuiltinExamApiUrl(examId: string): string | null {
  const clean = examId.toLowerCase();
  if (clean.startsWith("suda858-")) {
    return `/api/suda858?id=${encodeURIComponent(examId)}`;
  }
  if (clean.startsWith("xutao-")) {
    const m = clean.match(/set[-_]?0*(\d+)/);
    return `/api/xutao?set=${m ? m[1] : "1"}`;
  }
  if (clean.startsWith("xiaoba-")) {
    const m = clean.match(/set[-_]?0*(\d+)/);
    return `/api/xiaoba?set=${m ? m[1] : "1"}`;
  }
  if (clean.startsWith("xiaosi-")) {
    const m = clean.match(/set[-_]?0*(\d+)/);
    return `/api/xiaosi?set=${m ? m[1] : "1"}`;
  }
  if (clean.startsWith("politics2027-")) {
    const m = clean.match(/set[-_]?0*(\d+)/);
    return `/api/politics-predict?set=${m ? m[1] : "1"}`;
  }
  if (clean.startsWith("math2027-")) {
    return `/api/math2027?id=${encodeURIComponent(examId)}`;
  }
  if (clean.startsWith("ielts-reading-")) {
    return `/api/ielts-reading?id=${encodeURIComponent(examId)}`;
  }
  if (clean.startsWith("english2-") || clean.startsWith("ielts-english2")) {
    return `/api/english2-mutual?id=${encodeURIComponent(examId.replace(/^ielts-/, ""))}`;
  }
  if (clean.startsWith("gmat-") || clean.startsWith("english-day-") || clean.startsWith("ielts-")) {
    const m = clean.match(/day[-_]?0*(\d+)|gmat[-_](?:ielts[-_])?0*(\d+)/);
    const day = m ? (m[1] || m[2]) : "";
    return day ? `/api/gmat-english?day=${day}` : null;
  }
  if (clean.startsWith("kaoyan-english-") || clean.startsWith("eng-") || clean.startsWith("eng_")) {
    const ym = clean.match(/(20\d{2})/);
    const year = ym ? ym[1] : "2012";
    return `/api/english?year=${year}`;
  }
  return null;
}

export function isLegacyIncomplete2012EnglishOne(
  idOrKey: string,
  parsed?: any
): boolean {
  const clean = idOrKey.replace(/^paper_(?:exam|result)_/, "").toLowerCase();
  if (clean === "exam-mw0rratp-4i0a") return true;
  if (!parsed || typeof parsed !== "object") return false;

  const subject = parsed.subject || classifyExamSubject(idOrKey, parsed.title);
  if (subject !== "english1") return false;
  if (clean.includes("cloze") || clean.includes("reading") || clean.includes("sample")) {
    return false;
  }

  const title = String(parsed.title || "").toLowerCase();
  const is2012 = clean.includes("2012") || title.includes("2012");
  if (!is2012) return false;

  const detailLen = Array.isArray(parsed.questionDetails) ? parsed.questionDetails.length : 0;
  const qsLen = Array.isArray(parsed.questions) ? parsed.questions.length : 0;
  const declaredLen = Number(parsed.totalQuestions || parsed.questionCount || 0);
  const qLen = detailLen > 0 ? detailLen : qsLen > 0 ? qsLen : declaredLen;
  return qLen > 0 && qLen < 45;
}
