"use client";

/**
 * Server-First 记录同步引擎
 * 定位：服务器 SQLite（exam_records / mistake_items / question_progress）为主事实来源，
 * 浏览器 IndexedDB + 瘦身后的 localStorage 为高速本地缓存，断网时写入离线重放队列（outbox）。
 */

import { Exam, ExamResult } from "@/types/exam";
import { Question } from "@/types/question";
import {
  classifyExamSubject,
  getResultStorageKey,
  inferExamSource,
  isBuiltinExamId,
  isLegacyIncomplete2012EnglishOne,
  stripResultPrefixAndNamespace,
} from "./examSubject";
import {
  getIdbCache,
  saveUploadedExamContent,
  setIdbCache,
} from "./examIndexedDb";

const RECORDS_META_KEY = "paper_sync_records_meta_v1";
const OUTBOX_KEY = "paper_sync_outbox_v1";
const DEVICE_KEY = "paper_sync_device_id";
const LEGACY_CLOUD_META_KEY = "paper_sync_meta_v1";

export const FULL_MISTAKES_IDB_KEY = "full_mistake_bank_v1";
export const SERVER_HYDRATED_EVENT = "paper-server-hydrated";

interface RecordsSyncMeta {
  userId: number;
  lastServerTime: number;
  seeded: boolean;
}

type OutboxOp =
  | {
      id: string;
      kind: "exam_upsert";
      exam?: any;
      result?: any;
      forceReset?: boolean;
      updatedAt: number;
    }
  | {
      id: string;
      kind: "exam_delete";
      examId: string; // or "ALL"
      updatedAt: number;
    }
  | {
      id: string;
      kind: "mistake_action";
      action: "upsert" | "delete" | "clear_mastered" | "clear_unanswered" | "clear_all";
      items?: any[];
      ids?: string[];
      updatedAt: number;
    }
  | {
      id: string;
      kind: "progress_upsert";
      items: any[];
      updatedAt: number;
    };

let currentUserId: number | null = null;
let bootstrapInFlight: Promise<boolean> | null = null;
let outboxFlushing: Promise<void> | null = null;
const examDebounceTimers = new Map<string, ReturnType<typeof setTimeout>>();
const pendingDebouncedPayloads = new Map<
  string,
  { exam?: Exam; result?: ExamResult; forceReset?: boolean; updatedAt: number }
>();

// In-memory mistake hydration mirror so /mistakes never loses passageContent even when localStorage is slimmed
let memoryFullMistakesCache: any[] | null = null;

export function getMemoryFullMistakes(): any[] | null {
  return memoryFullMistakesCache;
}

export function setMemoryFullMistakes(items: any[] | null): void {
  memoryFullMistakesCache = items;
}

function safeGetLocal(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetLocal(key: string, value: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function safeRemoveLocal(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(key);
  } catch {}
}

function getDeviceId(): string {
  let id = safeGetLocal(DEVICE_KEY);
  if (!id) {
    id = `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    safeSetLocal(DEVICE_KEY, id);
  }
  return id;
}

export function setServerRecordsUser(userId: number | null): void {
  currentUserId = userId;
}

export function getServerRecordsUserId(): number | null {
  return currentUserId;
}

function loadRecordsMeta(): RecordsSyncMeta | null {
  const raw = safeGetLocal(RECORDS_META_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as RecordsSyncMeta;
    if (parsed && typeof parsed.userId === "number") return parsed;
  } catch {}
  return null;
}

function saveRecordsMeta(meta: RecordsSyncMeta): void {
  safeSetLocal(RECORDS_META_KEY, JSON.stringify(meta));
}

function loadOutbox(): OutboxOp[] {
  const raw = safeGetLocal(OUTBOX_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveOutbox(ops: OutboxOp[]): void {
  if (ops.length === 0) {
    safeRemoveLocal(OUTBOX_KEY);
  } else {
    safeSetLocal(OUTBOX_KEY, JSON.stringify(ops.slice(-80)));
  }
}

export function getPendingOutboxCount(): number {
  return loadOutbox().length;
}

function enqueueOutbox(op: OutboxOp): void {
  const current = loadOutbox();
  // Coalesce identical exam_upsert to keep outbox compact
  const filtered =
    op.kind === "exam_upsert"
      ? current.filter(
          (item) =>
            !(
              item.kind === "exam_upsert" &&
              (item.exam?.id || item.result?.examId) === (op.exam?.id || op.result?.examId) &&
              !item.result &&
              !op.forceReset
            )
        )
      : current;
  filtered.push(op);
  saveOutbox(filtered);
}

export function slimMistakeItemForLocalStorage(item: any): any {
  if (!item || typeof item !== "object" || !item.question) return item;
  const isBuiltin = isBuiltinExamId(item.examId || item.question?.id);
  if (!isBuiltin || !item.question.passageContent) return item;
  return {
    ...item,
    question: {
      ...item.question,
      passageContent: undefined,
    },
  };
}

export function slimMistakesListForLocalStorage(items: any[]): any[] {
  return items.map(slimMistakeItemForLocalStorage);
}

function slimResultForLocalStorage(res: ExamResult): ExamResult {
  const subject = res.subject || classifyExamSubject(res.examId, res.title);
  const source = inferExamSource(res.examId, res.source);
  if (source !== "builtin" || !Array.isArray(res.questionDetails)) {
    return { ...res, subject, source };
  }
  return {
    ...res,
    subject,
    source,
    questionDetails: res.questionDetails.map((d) => ({
      ...d,
      question: {
        ...d.question,
        passageContent: undefined,
        explanation: undefined,
      },
    })),
  };
}

function slimExamForLocalAndServer(exam: Exam): Exam {
  const subject = exam.subject || classifyExamSubject(exam.id, exam.title);
  const source = inferExamSource(exam.id, exam.source);
  if (source === "uploaded") {
    return { ...exam, subject, source };
  }
  return {
    ...exam,
    subject,
    source,
    questions: [],
    masterQuestions: undefined,
    questionIds:
      exam.questionIds && exam.questionIds.length > 0
        ? exam.questionIds
        : exam.questions?.map((q) => q.id),
    originalTotalQuestions: exam.originalTotalQuestions || exam.questions?.length || 0,
  };
}

async function postJson(
  url: string,
  body: unknown,
  opts?: { timeoutMs?: number; keepalive?: boolean }
): Promise<{ ok: boolean; status: number; data: any }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts?.timeoutMs ?? 8000);
  try {
    const serialized = JSON.stringify(body);
    const canKeepalive =
      Boolean(opts?.keepalive) && new Blob([serialized]).size < 60 * 1024;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: serialized,
      signal: ctrl.signal,
      keepalive: canKeepalive,
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: null };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 冲刷离线队列
 */
export async function flushPendingOutbox(): Promise<void> {
  if (!currentUserId) return;
  if (outboxFlushing) return outboxFlushing;

  outboxFlushing = (async () => {
    const ops = loadOutbox();
    if (ops.length === 0) return;

    const remaining: OutboxOp[] = [];
    for (let i = 0; i < ops.length; i++) {
      const op = ops[i];
      let success = false;
      if (op.kind === "exam_upsert") {
        const res = await postJson("/api/records/exam", {
          exam: op.exam,
          result: op.result,
          forceReset: op.forceReset,
          updatedAt: op.updatedAt,
          deviceId: getDeviceId(),
        });
        success = res.ok;
        if (res.status === 401) {
          remaining.push(...ops.slice(i));
          break;
        }
      } else if (op.kind === "exam_delete") {
        try {
          const url =
            op.examId === "ALL"
              ? "/api/records/exam?all=true"
              : `/api/records/exam?id=${encodeURIComponent(op.examId)}`;
          const r = await fetch(url, { method: "DELETE" });
          success = r.ok;
          if (r.status === 401) {
            remaining.push(...ops.slice(i));
            break;
          }
        } catch {
          success = false;
        }
      } else if (op.kind === "mistake_action") {
        const res = await postJson("/api/records/mistakes", {
          action: op.action,
          items: op.items,
          ids: op.ids,
        });
        success = res.ok;
        if (res.status === 401) {
          remaining.push(...ops.slice(i));
          break;
        }
      } else if (op.kind === "progress_upsert") {
        const res = await postJson("/api/records/progress", { items: op.items });
        success = res.ok;
        if (res.status === 401) {
          remaining.push(...ops.slice(i));
          break;
        }
      }

      if (!success) {
        remaining.push(op);
      }
    }

    saveOutbox(remaining);
  })().finally(() => {
    outboxFlushing = null;
  });

  return outboxFlushing;
}

/**
 * 在页面隐藏/切换前，把尚未发送的防抖试卷更新立即刷出
 */
export function flushDebouncedExamSaves(useKeepalive: boolean = true): void {
  for (const [examId, timer] of examDebounceTimers.entries()) {
    clearTimeout(timer);
    examDebounceTimers.delete(examId);
    const payload = pendingDebouncedPayloads.get(examId);
    pendingDebouncedPayloads.delete(examId);
    if (payload && currentUserId) {
      void sendExamPayloadNow(examId, payload, useKeepalive);
    }
  }
  if (currentUserId && loadOutbox().length > 0) {
    void flushPendingOutbox();
  }
}

async function sendExamPayloadNow(
  examId: string,
  payload: { exam?: Exam; result?: ExamResult; forceReset?: boolean; updatedAt: number },
  keepalive: boolean = false
): Promise<boolean> {
  if (!currentUserId) return false;
  const slimExam = payload.exam ? slimExamForLocalAndServer(payload.exam) : undefined;
  const res = await postJson(
    "/api/records/exam",
    {
      exam: slimExam,
      result: payload.result,
      forceReset: payload.forceReset,
      updatedAt: payload.updatedAt,
      deviceId: getDeviceId(),
    },
    { timeoutMs: payload.result ? 6500 : 8000, keepalive }
  );
  if (!res.ok) {
    enqueueOutbox({
      id: `op-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind: "exam_upsert",
      exam: slimExam,
      result: payload.result,
      forceReset: payload.forceReset,
      updatedAt: payload.updatedAt,
    });
    return false;
  }
  return true;
}

/**
 * 将试卷进度/成绩推送至服务器主表
 * - 交卷场景传 awaitConfirm: true，确保服务器写盘成功后再跳转结果页
 * - 做题选答案场景传 debounceMs (默认 1000ms)，防抖合并请求不卡 UI
 */
export async function pushExamToServer(params: {
  exam?: Exam;
  result?: ExamResult;
  forceReset?: boolean;
  awaitConfirm?: boolean;
  debounceMs?: number;
}): Promise<boolean> {
  if (typeof window === "undefined" || !currentUserId) return false;
  const examId = params.result?.examId || params.exam?.id;
  if (!examId) return false;

  const updatedAt = Date.now();

  if (params.awaitConfirm || params.result || params.forceReset) {
    const existingTimer = examDebounceTimers.get(examId);
    if (existingTimer) {
      clearTimeout(existingTimer);
      examDebounceTimers.delete(examId);
    }
    pendingDebouncedPayloads.delete(examId);
    return sendExamPayloadNow(
      examId,
      {
        exam: params.exam,
        result: params.result,
        forceReset: params.forceReset,
        updatedAt,
      },
      !params.awaitConfirm
    );
  }

  const delay = params.debounceMs ?? 1000;
  pendingDebouncedPayloads.set(examId, {
    exam: params.exam,
    forceReset: params.forceReset,
    updatedAt,
  });

  const prevTimer = examDebounceTimers.get(examId);
  if (prevTimer) clearTimeout(prevTimer);

  const timer = setTimeout(() => {
    examDebounceTimers.delete(examId);
    const pending = pendingDebouncedPayloads.get(examId);
    pendingDebouncedPayloads.delete(examId);
    if (pending) {
      void sendExamPayloadNow(examId, pending, true);
    }
  }, delay);
  examDebounceTimers.set(examId, timer);
  return true;
}

export async function deleteExamOnServer(examIdOrAll: string): Promise<void> {
  if (typeof window === "undefined" || !currentUserId) return;
  const existingTimer = examDebounceTimers.get(examIdOrAll);
  if (existingTimer) {
    clearTimeout(existingTimer);
    examDebounceTimers.delete(examIdOrAll);
  }
  pendingDebouncedPayloads.delete(examIdOrAll);

  try {
    const url =
      examIdOrAll === "ALL"
        ? "/api/records/exam?all=true"
        : `/api/records/exam?id=${encodeURIComponent(examIdOrAll)}`;
    const r = await fetch(url, { method: "DELETE" });
    if (!r.ok && r.status !== 401) {
      enqueueOutbox({
        id: `del-${Date.now()}`,
        kind: "exam_delete",
        examId: examIdOrAll,
        updatedAt: Date.now(),
      });
    }
  } catch {
    enqueueOutbox({
      id: `del-${Date.now()}`,
      kind: "exam_delete",
      examId: examIdOrAll,
      updatedAt: Date.now(),
    });
  }
}

export async function pushMistakeActionToServer(
  action: "upsert" | "delete" | "clear_mastered" | "clear_unanswered" | "clear_all",
  payload: { items?: any[]; ids?: string[] } = {}
): Promise<void> {
  if (typeof window === "undefined" || !currentUserId) return;
  const res = await postJson(
    "/api/records/mistakes",
    { action, items: payload.items, ids: payload.ids },
    { keepalive: true }
  );
  if (!res.ok && res.status !== 401) {
    enqueueOutbox({
      id: `mk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind: "mistake_action",
      action,
      items: payload.items,
      ids: payload.ids,
      updatedAt: Date.now(),
    });
  }
}

export async function pushProgressToServer(items: any[]): Promise<void> {
  if (typeof window === "undefined" || !currentUserId || !items.length) return;
  const res = await postJson(
    "/api/records/progress",
    { items },
    { keepalive: true }
  );
  if (!res.ok && res.status !== 401) {
    enqueueOutbox({
      id: `pg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind: "progress_upsert",
      items,
      updatedAt: Date.now(),
    });
  }
}

/**
 * 直接从服务器按 ID 拉取单卷记录（用于跨设备直达 /exam/[id] 或 /result/[id] 时兜底恢复）
 */
export async function fetchSingleExamFromServer(examId: string): Promise<{
  exam: Exam | null;
  result: ExamResult | null;
} | null> {
  if (typeof window === "undefined" || !examId) return null;
  try {
    const res = await fetch(`/api/records/exam?id=${encodeURIComponent(examId)}`);
    if (!res.ok) return null;
    const data = await res.json();
    const rec = data?.record;
    if (!rec) return null;

    if (rec.exam) {
      if (
        inferExamSource(rec.examId, rec.source) === "uploaded" &&
        Array.isArray(rec.exam.questions) &&
        rec.exam.questions.length > 0
      ) {
        void saveUploadedExamContent(rec.examId, rec.exam.questions, rec.exam.masterQuestions);
      }
      safeSetLocal(`paper_exam_${rec.examId}`, JSON.stringify(slimExamForLocalAndServer(rec.exam)));
    }
    if (rec.result) {
      const subj = rec.result.subject || classifyExamSubject(rec.examId, rec.result.title);
      const rKey = getResultStorageKey(subj, rec.examId);
      safeSetLocal(rKey, JSON.stringify(slimResultForLocalStorage(rec.result)));
    }

    return {
      exam: rec.exam || null,
      result: rec.result || null,
    };
  } catch {
    return null;
  }
}

function collectLocalUnsyncedItemsForSeed(serverExamIds: Set<string>, serverMistakeIds: Set<string>) {
  const examsToPush: Array<{ exam?: any; result?: any; updatedAt: number }> = [];
  const mistakesToPush: any[] = [];
  const progressToPush: any[] = [];

  if (typeof window === "undefined") {
    return { examsToPush, mistakesToPush, progressToPush };
  }

  const NON_EXAM = new Set([
    "paper_exam_recents",
    "paper_exam_draft",
    "paper_exam_current",
    "paper_exam_saved_options",
    "paper_exam_remember_options",
    "paper_exam_vip_status",
    "paper_exam_bg_settings",
    "paper_exam_home_tab",
    "paper_exam_english_subtab",
    "paper_exam_858_cat",
    "paper_exam_politics_subtab",
    "paper_exam_ns_migrated_v2",
    "paper_exam_ns_migrated_v3",
  ]);

  const byExamId = new Map<string, { exam?: any; result?: any; updatedAt: number }>();

  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k) continue;
      if (k.startsWith("paper_exam_") && !NON_EXAM.has(k)) {
        const raw = safeGetLocal(k);
        if (!raw) continue;
        try {
          const ex = JSON.parse(raw);
          const eid = ex?.id || k.slice("paper_exam_".length);
          if (!eid || isLegacyIncomplete2012EnglishOne(k, ex)) continue;
          const ansCnt = ex?.answers ? Object.keys(ex.answers).length : 0;
          if (!serverExamIds.has(eid) && (ansCnt > 0 || ex.status === "submitted")) {
            const entry = byExamId.get(eid) || { updatedAt: Date.now() };
            entry.exam = ex;
            byExamId.set(eid, entry);
          }
        } catch {}
      } else if (k.startsWith("paper_result_")) {
        const raw = safeGetLocal(k);
        if (!raw) continue;
        try {
          const r = JSON.parse(raw);
          const eid = r?.examId || stripResultPrefixAndNamespace(k);
          if (!eid || isLegacyIncomplete2012EnglishOne(k, r)) continue;
          if (!serverExamIds.has(eid)) {
            const entry: { exam?: any; result?: any; updatedAt: number } =
              byExamId.get(eid) || { updatedAt: r?.submittedAt || Date.now() };
            entry.result = r;
            byExamId.set(eid, entry);
          }
        } catch {}
      }
    }
  } catch {}

  for (const v of byExamId.values()) {
    examsToPush.push(v);
  }

  try {
    const mRaw = safeGetLocal("paper_mistake_bank");
    if (mRaw) {
      const arr = JSON.parse(mRaw);
      if (Array.isArray(arr)) {
        for (const m of arr) {
          if (m?.id && !serverMistakeIds.has(m.id)) {
            mistakesToPush.push(m);
          }
        }
      }
    }
  } catch {}

  try {
    const pRaw = safeGetLocal("paper_user_question_progress");
    if (pRaw) {
      const obj = JSON.parse(pRaw);
      if (obj && typeof obj === "object") {
        for (const p of Object.values(obj)) {
          if (p && typeof p === "object" && (p as any).questionId) {
            progressToPush.push(p);
          }
        }
      }
    }
  } catch {}

  return { examsToPush, mistakesToPush, progressToPush };
}

function clearLocalStructuredKeysForAccountSwitch(): void {
  if (typeof window === "undefined") return;
  const NON_EXAM = new Set([
    "paper_exam_saved_options",
    "paper_exam_remember_options",
    "paper_exam_bg_settings",
    "paper_exam_home_tab",
    "paper_exam_english_subtab",
    "paper_exam_858_cat",
    "paper_exam_politics_subtab",
    "paper_exam_vip_status",
  ]);
  const toRemove: string[] = [];
  for (let i = 0; i < window.localStorage.length; i++) {
    const k = window.localStorage.key(i);
    if (!k) continue;
    if (
      k === "paper_exam_recents" ||
      k === "paper_mistake_bank" ||
      k === "paper_user_question_progress" ||
      k === "paper_question_progress" ||
      k === "paper_study_daily_records_v1" ||
      k.startsWith("paper_result_") ||
      (k.startsWith("paper_exam_") && !NON_EXAM.has(k))
    ) {
      toRemove.push(k);
    }
  }
  toRemove.forEach((k) => safeRemoveLocal(k));
  memoryFullMistakesCache = null;
}

/**
 * 从服务器主表引导/增量拉取所有做题记录并回写本地缓存，随后通知所有前端组件即时刷新
 */
export async function bootstrapServerRecords(opts?: {
  forceFull?: boolean;
}): Promise<boolean> {
  if (typeof window === "undefined" || !currentUserId) return false;
  if (bootstrapInFlight) return bootstrapInFlight;

  bootstrapInFlight = (async () => {
    try {
      const uid = currentUserId;
      if (!uid) return false;

      // 1) 先冲刷本机离线待发送队列
      await flushPendingOutbox();

      const meta = loadRecordsMeta();
      let switchedAccount = Boolean(meta && meta.userId !== uid);
      if (!meta) {
        try {
          const legacyRaw = safeGetLocal(LEGACY_CLOUD_META_KEY);
          if (legacyRaw) {
            const legacy = JSON.parse(legacyRaw);
            if (legacy && typeof legacy.userId === "number" && legacy.userId !== uid && legacy.migrated) {
              switchedAccount = true;
            }
          }
        } catch {}
      }

      if (switchedAccount) {
        clearLocalStructuredKeysForAccountSwitch();
      }

      const useIncremental =
        !opts?.forceFull &&
        !switchedAccount &&
        meta &&
        meta.userId === uid &&
        meta.seeded &&
        meta.lastServerTime > 0 &&
        safeGetLocal("paper_exam_recents") !== null;

      const since = useIncremental ? meta!.lastServerTime : 0;
      const res = await fetch(`/api/records/bootstrap?since=${since}`);
      if (!res.ok) return false;
      const data = await res.json();
      if (!data?.ok) return false;

      const serverExams: any[] = Array.isArray(data.exams) ? data.exams : [];
      const serverMistakes: any[] = Array.isArray(data.mistakes) ? data.mistakes : [];
      const serverProgress: any[] = Array.isArray(data.progress) ? data.progress : [];

      // 2) 若这是该账号在本设备首次走结构化同步（且非切换账号），把本地尚不在服务端的记录补传一次
      if (!switchedAccount && (!meta || !meta.seeded || meta.userId !== uid)) {
        const srvExamIds = new Set(serverExams.map((e) => e.examId));
        const srvMistakeIds = new Set(serverMistakes.map((m) => m.mistakeId));
        const localOnly = collectLocalUnsyncedItemsForSeed(srvExamIds, srvMistakeIds);

        for (const exItem of localOnly.examsToPush) {
          await sendExamPayloadNow(
            exItem.result?.examId || exItem.exam?.id,
            {
              exam: exItem.exam,
              result: exItem.result,
              updatedAt: exItem.updatedAt,
            },
            false
          );
        }
        if (localOnly.mistakesToPush.length > 0) {
          await postJson("/api/records/mistakes", {
            action: "upsert",
            items: localOnly.mistakesToPush,
          });
        }
        if (localOnly.progressToPush.length > 0) {
          await postJson("/api/records/progress", {
            items: localOnly.progressToPush,
          });
        }
      }

      let changed = false;

      // 3) 将服务端试卷 & 成绩单写入 localStorage + IndexedDB + recents
      if (serverExams.length > 0 || since === 0) {
        const existingRecentsRaw = safeGetLocal("paper_exam_recents");
        const recentsList: any[] = existingRecentsRaw
          ? (() => {
              try {
                return JSON.parse(existingRecentsRaw);
              } catch {
                return [];
              }
            })()
          : [];
        const recentsMap = new Map<string, any>();
        if (Array.isArray(recentsList)) {
          for (const r of recentsList) {
            if (r?.id) recentsMap.set(r.id, r);
          }
        }

        for (const item of serverExams) {
          changed = true;
          const eid = item.examId;
          if (!eid) continue;

          if (item.deleted) {
            recentsMap.delete(eid);
            safeRemoveLocal(`paper_exam_${eid}`);
            const subj = item.subject || classifyExamSubject(eid, item.title);
            safeRemoveLocal(getResultStorageKey(subj, eid));
            safeRemoveLocal(`paper_result_${eid}`);
            continue;
          }

          if (item.exam) {
            if (
              inferExamSource(eid, item.source) === "uploaded" &&
              Array.isArray(item.exam.questions) &&
              item.exam.questions.length > 0
            ) {
              void saveUploadedExamContent(eid, item.exam.questions, item.exam.masterQuestions);
            }
            safeSetLocal(`paper_exam_${eid}`, JSON.stringify(slimExamForLocalAndServer(item.exam)));
          }

          if (item.result) {
            const subj = item.result.subject || item.subject || classifyExamSubject(eid, item.title);
            const rKey = getResultStorageKey(subj, eid);
            safeSetLocal(rKey, JSON.stringify(slimResultForLocalStorage(item.result)));
            const legacyKey = `paper_result_${eid}`;
            if (legacyKey !== rKey && safeGetLocal(legacyKey)) {
              safeRemoveLocal(legacyKey);
            }
          }

          recentsMap.set(eid, {
            id: eid,
            subject: item.subject || classifyExamSubject(eid, item.title),
            source: item.source || inferExamSource(eid),
            title: item.title || eid,
            questionCount: item.questionCount || 0,
            updatedAt: item.updatedAt || Date.now(),
            status: item.status || "ready",
            score: typeof item.score === "number" ? item.score : undefined,
          });
        }

        if (serverExams.length > 0) {
          const mergedRecents = Array.from(recentsMap.values())
            .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
            .slice(0, 500);
          safeSetLocal("paper_exam_recents", JSON.stringify(mergedRecents));
        }
      }

      // 4) 合并错题库：全量存 IndexedDB，瘦身版存 localStorage（去重 builtin 长文章）
      if (serverMistakes.length > 0) {
        changed = true;
        let baseList: any[] = [];
        if (since > 0) {
          baseList =
            memoryFullMistakesCache ||
            (await getIdbCache<any[]>(FULL_MISTAKES_IDB_KEY)) ||
            (() => {
              try {
                return JSON.parse(safeGetLocal("paper_mistake_bank") || "[]");
              } catch {
                return [];
              }
            })();
        }

        const map = new Map<string, any>();
        if (Array.isArray(baseList)) {
          for (const m of baseList) {
            if (m?.id) map.set(m.id, m);
          }
        }
        for (const entry of serverMistakes) {
          if (entry.deleted) {
            map.delete(entry.mistakeId);
          } else if (entry.item) {
            map.set(entry.mistakeId, entry.item);
          }
        }

        const fullList = Array.from(map.values()).sort(
          (a, b) => (b.recordedAt || 0) - (a.recordedAt || 0)
        );
        memoryFullMistakesCache = fullList;
        void setIdbCache(FULL_MISTAKES_IDB_KEY, fullList);
        safeSetLocal("paper_mistake_bank", JSON.stringify(slimMistakesListForLocalStorage(fullList)));
      }

      // 5) 合并单题进度
      if (serverProgress.length > 0) {
        changed = true;
        const localMap: Record<string, any> = (() => {
          try {
            return JSON.parse(safeGetLocal("paper_user_question_progress") || "{}");
          } catch {
            return {};
          }
        })();

        for (const p of serverProgress) {
          if (!p?.questionId) continue;
          const prev = localMap[p.questionId];
          if (!prev || (p.attemptCount || 0) >= (prev.attemptCount || 0)) {
            localMap[p.questionId] = {
              userId: p.userId || "default_user",
              questionId: p.questionId,
              subject: p.subject,
              setId: p.setId,
              attemptCount: p.attemptCount,
              correctCount: p.correctCount,
              wrongCount: p.wrongCount,
              lastAnswer: p.lastAnswer,
              lastResult: p.lastResult,
              lastAttemptAt: p.lastAttemptAt,
              status: p.status,
              consecutiveCorrect: p.consecutiveCorrect,
            };
          }
        }
        safeSetLocal("paper_user_question_progress", JSON.stringify(localMap));
      }

      saveRecordsMeta({
        userId: uid,
        lastServerTime: Number(data.serverTime || Date.now()),
        seeded: true,
      });

      if (changed || since === 0) {
        // 清理学习周报旧快照，让其依据最新成绩单重算
        safeRemoveLocal("paper_study_daily_records_v1");
        window.dispatchEvent(new Event("paper-recent-exams-changed"));
        window.dispatchEvent(new Event("mistake-bank-changed"));
        window.dispatchEvent(new Event("user-progress-changed"));
        window.dispatchEvent(new Event("paper-study-records-changed"));
        window.dispatchEvent(new Event(SERVER_HYDRATED_EVENT));
      }

      return true;
    } catch (e) {
      console.warn("bootstrapServerRecords failed", e);
      return false;
    } finally {
      bootstrapInFlight = null;
    }
  })();

  return bootstrapInFlight;
}
