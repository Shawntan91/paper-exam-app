import { getDb } from './db';
import { loadJsonCached } from './dataLoader';
import {
  classifyExamSubject,
  inferExamSource,
  isLegacyIncomplete2012EnglishOne,
  stripResultPrefixAndNamespace,
} from '@/utils/examSubject';
import { isQuestionAnswerMatch } from '@/utils/answerUtils';

const MIGRATION_KV_TO_STRUCTURED = 'kv_to_structured_v1';
const MIGRATION_RESULTS_TO_MISTAKES = 'results_to_mistakes_v1';

const BUILTIN_DATA_FILES = [
  'suda858Exams.json',
  'xiaosiExams.json',
  'xiaobaExams.json',
  'xutaoExams.json',
  'politicsPredictExams.json',
  'englishExams.json',
  'english2MutualExams.json',
  'gmatEnglishExams.json',
  'math2027Exams.json',
];

let builtinQuestionIndexCache: Map<string, any> | null = null;

function getBuiltinQuestionIndex(): Map<string, any> {
  if (builtinQuestionIndexCache) return builtinQuestionIndexCache;
  const map = new Map<string, any>();
  for (const fileName of BUILTIN_DATA_FILES) {
    try {
      const list = loadJsonCached<any[]>(fileName);
      if (!Array.isArray(list)) continue;
      for (const exam of list) {
        if (!exam || !Array.isArray(exam.questions)) continue;
        for (const q of exam.questions) {
          if (q?.id) map.set(String(q.id), q);
        }
      }
    } catch {
      // ignore missing optional data file
    }
  }
  builtinQuestionIndexCache = map;
  return map;
}

function inferMistakeSubject(examTitle?: string | null, examId?: string | null): string {
  const str = `${examTitle || ''} ${examId || ''}`.toLowerCase();
  if (
    str.includes('858') ||
    str.includes('材料学') ||
    str.includes('suda858') ||
    str.includes('苏州大学')
  ) {
    return '858材料学';
  }
  if (
    str.includes('英语') ||
    str.includes('english') ||
    str.includes('gmat') ||
    str.includes('完形') ||
    str.includes('阅读')
  ) {
    return '考研英语';
  }
  if (
    str.includes('政治') ||
    str.includes('xutao') ||
    str.includes('xiaoba') ||
    str.includes('xiaosi') ||
    str.includes('politics2027') ||
    str.includes('徐涛') ||
    str.includes('肖秀荣') ||
    str.includes('肖八') ||
    str.includes('肖四') ||
    str.includes('马原') ||
    str.includes('毛中特')
  ) {
    return '考研政治';
  }
  if (
    str.includes('数学') ||
    str.includes('math') ||
    str.includes('高数') ||
    str.includes('线代')
  ) {
    return '考研数学';
  }
  return '综合与其他';
}

const NON_RECORD_EXAM_KEYS = new Set([
  'paper_exam_recents',
  'paper_exam_draft',
  'paper_exam_current',
  'paper_exam_saved_options',
  'paper_exam_remember_options',
  'paper_exam_vip_status',
  'paper_exam_bg_settings',
  'paper_exam_home_tab',
  'paper_exam_english_subtab',
  'paper_exam_858_cat',
  'paper_exam_politics_subtab',
  'paper_exam_ns_migrated_v2',
  'paper_exam_ns_migrated_v3',
]);

function safeParseJson<T = any>(raw: string | null | undefined): T | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function canonicalizeExamId(id: string, title?: string): string {
  if (!id) return id;
  if (id === 'exam-mw0rratp-4i0a' || isLegacyIncomplete2012EnglishOne(id, { title })) {
    return 'kaoyan-english-2012';
  }
  return id;
}

export interface ServerExamRecordRow {
  user_id: number;
  exam_id: string;
  subject: string | null;
  source: string | null;
  title: string | null;
  status: string;
  score: number | null;
  question_count: number;
  answered_count: number;
  exam_json: string | null;
  result_json: string | null;
  updated_at: number;
  submitted_at: number | null;
  device_id: string | null;
  deleted: number;
}

export interface ServerMistakeRow {
  user_id: number;
  mistake_id: string;
  exam_id: string;
  exam_title: string | null;
  subject: string | null;
  mastered: number;
  consecutive_correct: number;
  user_answer: string | null;
  correct_answer: string | null;
  recorded_at: number;
  last_reviewed_at: number | null;
  item_json: string;
  updated_at: number;
  deleted: number;
}

export interface ServerProgressRow {
  user_id: number;
  question_id: string;
  subject: string | null;
  set_id: string | null;
  attempt_count: number;
  correct_count: number;
  wrong_count: number;
  last_answer: string | null;
  last_result: number;
  last_attempt_at: number;
  status: string;
  consecutive_correct: number;
  updated_at: number;
}

/**
 * 一次性无损迁移：将用户现有 `kv` 表中的零散/整包 JSON 迁入细粒度结构化主表。
 * 不修改、不删除原有 `kv` 行，可安全幂等执行。
 */
export function ensureUserMigrated(userId: number): void {
  const db = getDb();
  const done = db
    .prepare('SELECT 1 FROM user_migrations WHERE user_id = ? AND migration_name = ?')
    .get(userId, MIGRATION_KV_TO_STRUCTURED);
  if (done) {
    ensureResultsToMistakesBackfilled(userId);
    return;
  }

  const migrate = db.transaction(() => {
    const again = db
      .prepare('SELECT 1 FROM user_migrations WHERE user_id = ? AND migration_name = ?')
      .get(userId, MIGRATION_KV_TO_STRUCTURED);
    if (again) return;

    const kvRows = db
      .prepare('SELECT key, value, updated_at, device_id FROM kv WHERE user_id = ? AND deleted = 0')
      .all(userId) as { key: string; value: string; updated_at: number; device_id: string | null }[];

    interface TempExamAgg {
      exam_id: string;
      subject: string;
      source: string;
      title: string;
      status: string;
      score: number | null;
      question_count: number;
      answered_count: number;
      exam_json: string | null;
      result_json: string | null;
      updated_at: number;
      submitted_at: number | null;
      device_id: string | null;
      exam_start_time: number;
    }

    const examMap = new Map<string, TempExamAgg>();

    const getOrInitExam = (rawId: string, title?: string, subjectHint?: string): TempExamAgg => {
      const eid = canonicalizeExamId(rawId, title);
      let existing = examMap.get(eid);
      if (!existing) {
        const subj = subjectHint || classifyExamSubject(eid, title);
        const src = inferExamSource(eid);
        existing = {
          exam_id: eid,
          subject: subj,
          source: src,
          title: title || eid,
          status: 'ready',
          score: null,
          question_count: 0,
          answered_count: 0,
          exam_json: null,
          result_json: null,
          updated_at: 0,
          submitted_at: null,
          device_id: null,
          exam_start_time: 0,
        };
        examMap.set(eid, existing);
      }
      return existing;
    };

    // 1) Parse paper_exam_* rows
    for (const row of kvRows) {
      if (row.key.startsWith('paper_exam_') && !NON_RECORD_EXAM_KEYS.has(row.key)) {
        const obj = safeParseJson<any>(row.value);
        if (!obj || typeof obj !== 'object') continue;
        const rawId = String(obj.id || row.key.slice('paper_exam_'.length));
        if (!rawId || isLegacyIncomplete2012EnglishOne(row.key, obj)) continue;
        const agg = getOrInitExam(rawId, obj.title, obj.subject);
        const ansCount = obj.answers && typeof obj.answers === 'object' ? Object.keys(obj.answers).length : 0;
        const qCount =
          (Array.isArray(obj.questions) && obj.questions.length > 0 ? obj.questions.length : 0) ||
          (Array.isArray(obj.questionIds) && obj.questionIds.length > 0 ? obj.questionIds.length : 0) ||
          Number(obj.originalTotalQuestions || 0);

        agg.title = obj.title || agg.title;
        agg.subject = obj.subject || classifyExamSubject(agg.exam_id, agg.title, row.key);
        agg.source = inferExamSource(agg.exam_id, obj.source);
        agg.question_count = Math.max(agg.question_count, qCount);
        agg.answered_count = Math.max(agg.answered_count, ansCount);
        agg.exam_json = row.value;
        agg.updated_at = Math.max(agg.updated_at, row.updated_at || 0);
        agg.device_id = agg.device_id || row.device_id;
        agg.exam_start_time = Number(obj.startTime || 0);
        if (obj.status === 'submitted' || obj.status === 'in_progress' || obj.status === 'ready' || obj.status === 'draft') {
          agg.status = obj.status;
        }
        if (obj.submittedAt) {
          agg.submitted_at = Number(obj.submittedAt);
        }
      }
    }

    // 2) Parse paper_result_* rows (authoritative for submitted results)
    for (const row of kvRows) {
      if (row.key.startsWith('paper_result_')) {
        const obj = safeParseJson<any>(row.value);
        if (!obj || typeof obj !== 'object') continue;
        const rawId = String(obj.examId || stripResultPrefixAndNamespace(row.key));
        if (!rawId || isLegacyIncomplete2012EnglishOne(row.key, obj)) continue;
        const agg = getOrInitExam(rawId, obj.title, obj.subject);
        const subAt = Number(obj.submittedAt || row.updated_at || 0);

        // Keep newer result if multiple keys exist
        const prevRes = safeParseJson<any>(agg.result_json);
        const prevSubAt = Number(prevRes?.submittedAt || agg.submitted_at || 0);
        if (!prevRes || subAt >= prevSubAt) {
          agg.result_json = row.value;
          agg.submitted_at = subAt;
          agg.score = typeof obj.score === 'number' ? obj.score : agg.score;
          agg.title = obj.title || agg.title;
          agg.subject = obj.subject || classifyExamSubject(agg.exam_id, agg.title, row.key);
          agg.source = inferExamSource(agg.exam_id, obj.source);
          agg.question_count = Math.max(
            agg.question_count,
            Number(obj.totalQuestions || (Array.isArray(obj.questionDetails) ? obj.questionDetails.length : 0))
          );
          agg.answered_count = Math.max(agg.answered_count, Number(obj.answeredCount || 0));
          agg.updated_at = Math.max(agg.updated_at, row.updated_at || 0);
          agg.device_id = row.device_id || agg.device_id;

          // Only stay in_progress if there is a newer active retake with actual answers
          if (!(agg.status === 'in_progress' && agg.answered_count > 0 && agg.exam_start_time > subAt)) {
            agg.status = 'submitted';
          }
        }
      }
    }

    // 3) Backfill any remaining metadata from paper_exam_recents
    const recentsRow = kvRows.find((r) => r.key === 'paper_exam_recents');
    if (recentsRow) {
      const recents = safeParseJson<any[]>(recentsRow.value);
      if (Array.isArray(recents)) {
        for (const item of recents) {
          if (!item || !item.id) continue;
          const agg = getOrInitExam(String(item.id), item.title, item.subject);
          if (agg.title === agg.exam_id && item.title) agg.title = item.title;
          if (!agg.question_count && item.questionCount) agg.question_count = Number(item.questionCount) || 0;
          if (agg.score === null && typeof item.score === 'number') agg.score = item.score;
          if (agg.status === 'ready' && item.status && item.status !== 'submitted') {
            agg.status = item.status;
          }
          agg.updated_at = Math.max(agg.updated_at, Number(item.updatedAt || recentsRow.updated_at || 0));
        }
      }
    }

    const insertExam = db.prepare(`
      INSERT INTO exam_records (
        user_id, exam_id, subject, source, title, status, score,
        question_count, answered_count, exam_json, result_json,
        updated_at, submitted_at, device_id, deleted
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
      ON CONFLICT(user_id, exam_id) DO UPDATE SET
        subject = COALESCE(excluded.subject, exam_records.subject),
        source = COALESCE(excluded.source, exam_records.source),
        title = COALESCE(excluded.title, exam_records.title),
        status = CASE
          WHEN excluded.result_json IS NOT NULL THEN excluded.status
          WHEN exam_records.status = 'submitted' THEN exam_records.status
          ELSE excluded.status
        END,
        score = COALESCE(excluded.score, exam_records.score),
        question_count = MAX(exam_records.question_count, excluded.question_count),
        answered_count = MAX(exam_records.answered_count, excluded.answered_count),
        exam_json = COALESCE(excluded.exam_json, exam_records.exam_json),
        result_json = COALESCE(excluded.result_json, exam_records.result_json),
        updated_at = MAX(exam_records.updated_at, excluded.updated_at),
        submitted_at = COALESCE(excluded.submitted_at, exam_records.submitted_at),
        device_id = COALESCE(excluded.device_id, exam_records.device_id)
    `);

    for (const agg of examMap.values()) {
      insertExam.run(
        userId,
        agg.exam_id,
        agg.subject,
        agg.source,
        agg.title,
        agg.status,
        agg.score,
        agg.question_count,
        agg.answered_count,
        agg.exam_json,
        agg.result_json,
        agg.updated_at || Date.now(),
        agg.submitted_at,
        agg.device_id
      );
    }

    // 4) Migrate paper_mistake_bank
    const mistakeRow = kvRows.find((r) => r.key === 'paper_mistake_bank');
    if (mistakeRow) {
      const mistakes = safeParseJson<any[]>(mistakeRow.value);
      if (Array.isArray(mistakes)) {
        const insertMistake = db.prepare(`
          INSERT INTO mistake_items (
            user_id, mistake_id, exam_id, exam_title, subject,
            mastered, consecutive_correct, user_answer, correct_answer,
            recorded_at, last_reviewed_at, item_json, updated_at, deleted
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
          ON CONFLICT(user_id, mistake_id) DO NOTHING
        `);
        for (let i = 0; i < mistakes.length; i++) {
          const m = mistakes[i];
          if (!m || typeof m !== 'object') continue;
          const examId = String(m.examId || 'unknown');
          const qId = String(m.question?.id || i);
          const mid = String(m.id || `${examId}_${qId}`);
          const recAt = Number(m.recordedAt || mistakeRow.updated_at || Date.now());
          const revAt = m.lastReviewedAt ? Number(m.lastReviewedAt) : recAt;
          insertMistake.run(
            userId,
            mid,
            examId,
            m.examTitle || null,
            m.subject || null,
            m.mastered ? 1 : 0,
            Number(m.consecutiveCorrect || 0),
            m.userAnswer || null,
            m.correctAnswer || null,
            recAt,
            revAt,
            JSON.stringify({ ...m, id: mid }),
            Math.max(recAt, revAt, mistakeRow.updated_at || 0)
          );
        }
      }
    }

    // 5) Migrate paper_user_question_progress
    const progRow =
      kvRows.find((r) => r.key === 'paper_user_question_progress') ||
      kvRows.find((r) => r.key === 'paper_question_progress');
    if (progRow) {
      const progMap = safeParseJson<Record<string, any>>(progRow.value);
      if (progMap && typeof progMap === 'object') {
        const insertProg = db.prepare(`
          INSERT INTO question_progress (
            user_id, question_id, subject, set_id,
            attempt_count, correct_count, wrong_count,
            last_answer, last_result, last_attempt_at,
            status, consecutive_correct, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(user_id, question_id) DO NOTHING
        `);
        for (const [qid, p] of Object.entries(progMap)) {
          if (!p || typeof p !== 'object') continue;
          const questionId = String(p.questionId || qid);
          const lastAt = Number(p.lastAttemptAt || progRow.updated_at || 0);
          insertProg.run(
            userId,
            questionId,
            p.subject || null,
            p.setId || null,
            Number(p.attemptCount || 0),
            Number(p.correctCount || 0),
            Number(p.wrongCount || 0),
            p.lastAnswer || null,
            p.lastResult ? 1 : 0,
            lastAt,
            String(p.status || 'UNATTEMPTED'),
            Number(p.consecutiveCorrect || 0),
            Math.max(lastAt, progRow.updated_at || 0)
          );
        }
      }
    }

    db.prepare(
      'INSERT INTO user_migrations (user_id, migration_name, completed_at) VALUES (?, ?, ?)'
    ).run(userId, MIGRATION_KV_TO_STRUCTURED, Date.now());
  });

  migrate();
  ensureResultsToMistakesBackfilled(userId);
}

/**
 * 一次性无损补全：将 exam_records.result_json 中真实答错、但历史版本因 localStorage 配额/同步覆盖遗漏的错题
 * 回填到 mistake_items，并从内置题库 JSON 补全被瘦身剥离的解析与原文。
 * 绝不复活已在 mistake_items（含 deleted=1）中存在或被用户手工删除的错题。
 */
export function ensureResultsToMistakesBackfilled(userId: number): void {
  const db = getDb();
  const done = db
    .prepare('SELECT 1 FROM user_migrations WHERE user_id = ? AND migration_name = ?')
    .get(userId, MIGRATION_RESULTS_TO_MISTAKES);
  if (done) return;

  const backfill = db.transaction(() => {
    const again = db
      .prepare('SELECT 1 FROM user_migrations WHERE user_id = ? AND migration_name = ?')
      .get(userId, MIGRATION_RESULTS_TO_MISTAKES);
    if (again) return;

    const now = Date.now();
    const existingRows = db
      .prepare('SELECT mistake_id, exam_id, item_json FROM mistake_items WHERE user_id = ?')
      .all(userId) as { mistake_id: string; exam_id: string; item_json: string }[];

    const existingIds = new Set<string>();
    const existingExamQids = new Set<string>();
    for (const r of existingRows) {
      existingIds.add(r.mistake_id);
      const parsed = safeParseJson<any>(r.item_json);
      const qid = parsed?.question?.id;
      if (qid) existingExamQids.add(`${r.exam_id}::${qid}`);
    }

    const resultRows = db
      .prepare(
        'SELECT exam_id, title, result_json, submitted_at, updated_at FROM exam_records WHERE user_id = ? AND deleted = 0 AND result_json IS NOT NULL'
      )
      .all(userId) as {
      exam_id: string;
      title: string | null;
      result_json: string;
      submitted_at: number | null;
      updated_at: number;
    }[];

    const qIndex = getBuiltinQuestionIndex();

    const insertMistake = db.prepare(`
      INSERT INTO mistake_items (
        user_id, mistake_id, exam_id, exam_title, subject,
        mastered, consecutive_correct, user_answer, correct_answer,
        recorded_at, last_reviewed_at, item_json, updated_at, deleted
      ) VALUES (?, ?, ?, ?, ?, 0, 0, ?, ?, ?, ?, ?, ?, 0)
      ON CONFLICT(user_id, mistake_id) DO NOTHING
    `);

    for (const row of resultRows) {
      const res = safeParseJson<any>(row.result_json);
      if (!res || !Array.isArray(res.questionDetails)) continue;

      const examId = String(res.examId || row.exam_id);
      const examTitle = String(res.title || row.title || examId);
      const subj = inferMistakeSubject(examTitle, examId);
      const recordedAt = Number(res.submittedAt || row.submitted_at || row.updated_at || now);

      for (const detail of res.questionDetails) {
        if (!detail || !detail.question) continue;
        const userAns = typeof detail.userAnswer === 'string' ? detail.userAnswer.trim() : '';
        const isUnanswered =
          Boolean(detail.isUnanswered) || !userAns || userAns === '未作答';
        if (detail.isCorrect || isUnanswered) continue;

        const q = detail.question;
        const qid = String(q.id || '');
        if (!qid) continue;

        const mistakeId = `${examId}_${qid}`;
        if (existingIds.has(mistakeId) || existingExamQids.has(`${examId}::${qid}`)) {
          continue;
        }

        const authQ = !q.optionsShuffled ? qIndex.get(qid) : undefined;
        const effectiveCorrect = String(
          authQ?.officialAnswer ||
            detail.effectiveAnswer ||
            q.verifiedAnswer ||
            q.officialAnswer ||
            q.aiAnswer ||
            '未指定'
        );

        // 若权威题库更新答案后考生作答实际上已正确，则不作为误判错题回填
        if (isQuestionAnswerMatch(userAns, effectiveCorrect, q.type || authQ?.type)) {
          continue;
        }

        const hydratedQuestion = {
          ...q,
          explanation: q.explanation || authQ?.explanation,
          passageContent: q.passageContent || authQ?.passageContent,
          officialAnswer: effectiveCorrect !== '未指定' ? effectiveCorrect : q.officialAnswer,
        };

        const newItem = {
          id: mistakeId,
          examId,
          examTitle,
          subject: subj,
          question: hydratedQuestion,
          userAnswer: userAns,
          correctAnswer: effectiveCorrect,
          recordedAt,
          mastered: false,
          consecutiveCorrect: 0,
          notes: '',
          aiExplanation: '',
          tags: [],
          lastReviewedAt: recordedAt,
        };

        // updated_at 必须使用迁移时刻 now，保证已开启增量同步的客户端能立即拉取到全部找回错题
        insertMistake.run(
          userId,
          mistakeId,
          examId,
          examTitle,
          subj,
          userAns,
          effectiveCorrect,
          recordedAt,
          recordedAt,
          JSON.stringify(newItem),
          now
        );

        existingIds.add(mistakeId);
        existingExamQids.add(`${examId}::${qid}`);
      }
    }

    db.prepare(
      'INSERT INTO user_migrations (user_id, migration_name, completed_at) VALUES (?, ?, ?)'
    ).run(userId, MIGRATION_RESULTS_TO_MISTAKES, now);
  });

  backfill();
}

export function getUserBootstrapData(userId: number, since: number = 0) {
  ensureUserMigrated(userId);
  const db = getDb();

  const exams = (
    since > 0
      ? db
          .prepare('SELECT * FROM exam_records WHERE user_id = ? AND updated_at > ? ORDER BY updated_at DESC')
          .all(userId, since)
      : db
          .prepare('SELECT * FROM exam_records WHERE user_id = ? AND deleted = 0 ORDER BY updated_at DESC')
          .all(userId)
  ) as ServerExamRecordRow[];

  const mistakes = (
    since > 0
      ? db
          .prepare('SELECT * FROM mistake_items WHERE user_id = ? AND updated_at > ? ORDER BY recorded_at DESC')
          .all(userId, since)
      : db
          .prepare('SELECT * FROM mistake_items WHERE user_id = ? AND deleted = 0 ORDER BY recorded_at DESC')
          .all(userId)
  ) as ServerMistakeRow[];

  const progress = (
    since > 0
      ? db
          .prepare('SELECT * FROM question_progress WHERE user_id = ? AND updated_at > ?')
          .all(userId, since)
      : db
          .prepare('SELECT * FROM question_progress WHERE user_id = ?')
          .all(userId)
  ) as ServerProgressRow[];

  return {
    serverTime: Date.now(),
    incremental: since > 0,
    exams: exams.map((r) => ({
      examId: r.exam_id,
      subject: r.subject,
      source: r.source,
      title: r.title,
      status: r.status,
      score: r.score,
      questionCount: r.question_count,
      answeredCount: r.answered_count,
      exam: r.deleted ? null : safeParseJson(r.exam_json),
      result: r.deleted ? null : safeParseJson(r.result_json),
      updatedAt: r.updated_at,
      submittedAt: r.submitted_at,
      deleted: !!r.deleted,
    })),
    mistakes: mistakes.map((m) => ({
      mistakeId: m.mistake_id,
      item: m.deleted ? null : safeParseJson(m.item_json),
      updatedAt: m.updated_at,
      deleted: !!m.deleted,
    })),
    progress: progress.map((p) => ({
      userId: 'default_user',
      questionId: p.question_id,
      subject: p.subject || '',
      setId: p.set_id || '',
      attemptCount: p.attempt_count,
      correctCount: p.correct_count,
      wrongCount: p.wrong_count,
      lastAnswer: p.last_answer || '',
      lastResult: !!p.last_result,
      lastAttemptAt: p.last_attempt_at,
      status: p.status,
      consecutiveCorrect: p.consecutive_correct,
      updatedAt: p.updated_at,
    })),
  };
}

export function getSingleExamRecord(userId: number, examId: string) {
  ensureUserMigrated(userId);
  const db = getDb();
  const cleanId = examId.replace(/^ielts-/, '');
  const row = (
    db
      .prepare('SELECT * FROM exam_records WHERE user_id = ? AND exam_id = ? AND deleted = 0')
      .get(userId, examId) ||
    db
      .prepare('SELECT * FROM exam_records WHERE user_id = ? AND exam_id = ? AND deleted = 0')
      .get(userId, cleanId)
  ) as ServerExamRecordRow | undefined;

  if (!row) return null;
  return {
    examId: row.exam_id,
    subject: row.subject,
    source: row.source,
    title: row.title,
    status: row.status,
    score: row.score,
    questionCount: row.question_count,
    answeredCount: row.answered_count,
    exam: safeParseJson(row.exam_json),
    result: safeParseJson(row.result_json),
    updatedAt: row.updated_at,
    submittedAt: row.submitted_at,
  };
}

export function upsertExamRecord(
  userId: number,
  payload: {
    exam?: any;
    result?: any;
    deviceId?: string;
    forceReset?: boolean;
    updatedAt?: number;
  }
) {
  ensureUserMigrated(userId);
  const db = getDb();
  const now = Date.now();
  const rawExamId = String(payload.result?.examId || payload.exam?.id || '').trim();
  if (!rawExamId) {
    throw new Error('缺少 examId');
  }
  const examId = canonicalizeExamId(rawExamId, payload.result?.title || payload.exam?.title);

  const tx = db.transaction(() => {
    const existing = db
      .prepare('SELECT * FROM exam_records WHERE user_id = ? AND exam_id = ?')
      .get(userId, examId) as ServerExamRecordRow | undefined;

    const incomingExam = payload.exam && typeof payload.exam === 'object' ? payload.exam : null;
    const incomingResult = payload.result && typeof payload.result === 'object' ? payload.result : null;

    const incomingAnswersCount = incomingExam?.answers
      ? Object.keys(incomingExam.answers).length
      : incomingResult?.answeredCount ?? 0;

    // 服务端防空覆盖护栏：除非明确 forceReset（确认重考），禁止用 0 题作答的空白会话覆盖已交卷或已有作答进度的记录
    if (
      existing &&
      !existing.deleted &&
      !payload.forceReset &&
      !incomingResult &&
      incomingExam &&
      incomingExam.status !== 'submitted' &&
      incomingAnswersCount === 0 &&
      (existing.status === 'submitted' || existing.answered_count > 0)
    ) {
      return {
        ok: true,
        preservedExisting: true,
        record: {
          examId: existing.exam_id,
          status: existing.status,
          score: existing.score,
          questionCount: existing.question_count,
          answeredCount: existing.answered_count,
          exam: safeParseJson(existing.exam_json),
          result: safeParseJson(existing.result_json),
          updatedAt: existing.updated_at,
          submittedAt: existing.submitted_at,
        },
      };
    }

    const title = String(
      incomingResult?.title || incomingExam?.title || existing?.title || examId
    );
    const subject = String(
      incomingResult?.subject ||
        incomingExam?.subject ||
        existing?.subject ||
        classifyExamSubject(examId, title)
    );
    const source = String(
      incomingResult?.source ||
        incomingExam?.source ||
        existing?.source ||
        inferExamSource(examId)
    );

    const questionCount = Math.max(
      Number(incomingResult?.totalQuestions || 0),
      Array.isArray(incomingExam?.questions) ? incomingExam.questions.length : 0,
      Array.isArray(incomingExam?.questionIds) ? incomingExam.questionIds.length : 0,
      Number(incomingExam?.originalTotalQuestions || 0),
      existing?.deleted ? 0 : existing?.question_count || 0
    );

    // 内置试卷在服务端存轻量 exam_json（若为 uploaded 则保留题目正文确保跨设备可恢复）
    let examJsonToStore = existing && !existing.deleted ? existing.exam_json : null;
    if (incomingExam) {
      const slimExam =
        source === 'builtin'
          ? {
              ...incomingExam,
              questions: [],
              masterQuestions: undefined,
              questionIds:
                Array.isArray(incomingExam.questionIds) && incomingExam.questionIds.length > 0
                  ? incomingExam.questionIds
                  : Array.isArray(incomingExam.questions)
                  ? incomingExam.questions.map((q: any) => q.id)
                  : undefined,
              originalTotalQuestions:
                incomingExam.originalTotalQuestions ||
                (Array.isArray(incomingExam.questions) ? incomingExam.questions.length : 0),
            }
          : incomingExam;
      examJsonToStore = JSON.stringify(slimExam);
    }

    let resultJsonToStore =
      payload.forceReset
        ? null
        : existing && !existing.deleted
        ? existing.result_json
        : null;
    if (incomingResult) {
      resultJsonToStore = JSON.stringify(incomingResult);
    }

    const status = incomingResult
      ? 'submitted'
      : incomingExam?.status || (existing && !existing.deleted ? existing.status : 'ready');

    const score =
      typeof incomingResult?.score === 'number'
        ? incomingResult.score
        : payload.forceReset
        ? null
        : existing && !existing.deleted
        ? existing.score
        : null;

    const answeredCount = payload.forceReset
      ? incomingAnswersCount
      : incomingResult
      ? Number(incomingResult.answeredCount ?? incomingAnswersCount)
      : Math.max(incomingAnswersCount, existing && !existing.deleted ? existing.answered_count : 0);

    const submittedAt = incomingResult
      ? Number(incomingResult.submittedAt || now)
      : payload.forceReset
      ? null
      : existing && !existing.deleted
      ? existing.submitted_at
      : null;

    const updatedAt = Math.max(
      now,
      Number(payload.updatedAt || 0),
      existing ? existing.updated_at + 1 : 0
    );

    db.prepare(`
      INSERT INTO exam_records (
        user_id, exam_id, subject, source, title, status, score,
        question_count, answered_count, exam_json, result_json,
        updated_at, submitted_at, device_id, deleted
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
      ON CONFLICT(user_id, exam_id) DO UPDATE SET
        subject = excluded.subject,
        source = excluded.source,
        title = excluded.title,
        status = excluded.status,
        score = excluded.score,
        question_count = excluded.question_count,
        answered_count = excluded.answered_count,
        exam_json = excluded.exam_json,
        result_json = excluded.result_json,
        updated_at = excluded.updated_at,
        submitted_at = excluded.submitted_at,
        device_id = excluded.device_id,
        deleted = 0
    `).run(
      userId,
      examId,
      subject,
      source,
      title,
      status,
      score,
      questionCount,
      answeredCount,
      examJsonToStore,
      resultJsonToStore,
      updatedAt,
      submittedAt,
      payload.deviceId ? payload.deviceId.slice(0, 64) : null
    );

    return {
      ok: true,
      preservedExisting: false,
      updatedAt,
      examId,
    };
  });

  return tx();
}

export function deleteExamRecord(userId: number, examId: string | 'ALL') {
  ensureUserMigrated(userId);
  const db = getDb();
  const now = Date.now();
  if (examId === 'ALL') {
    db.prepare(
      'UPDATE exam_records SET deleted = 1, exam_json = NULL, result_json = NULL, updated_at = ? WHERE user_id = ?'
    ).run(now, userId);
    return;
  }
  const cleanId = examId.replace(/^ielts-/, '');
  db.prepare(
    'UPDATE exam_records SET deleted = 1, exam_json = NULL, result_json = NULL, updated_at = ? WHERE user_id = ? AND (exam_id = ? OR exam_id = ?)'
  ).run(now, userId, examId, cleanId);
}

export function applyMistakeAction(
  userId: number,
  action: 'upsert' | 'delete' | 'clear_mastered' | 'clear_unanswered' | 'clear_all',
  payload: { items?: any[]; ids?: string[] }
) {
  ensureUserMigrated(userId);
  const db = getDb();
  const now = Date.now();

  const tx = db.transaction(() => {
    if (action === 'upsert' && Array.isArray(payload.items)) {
      const upsert = db.prepare(`
        INSERT INTO mistake_items (
          user_id, mistake_id, exam_id, exam_title, subject,
          mastered, consecutive_correct, user_answer, correct_answer,
          recorded_at, last_reviewed_at, item_json, updated_at, deleted
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
        ON CONFLICT(user_id, mistake_id) DO UPDATE SET
          exam_title = COALESCE(excluded.exam_title, mistake_items.exam_title),
          subject = COALESCE(excluded.subject, mistake_items.subject),
          mastered = excluded.mastered,
          consecutive_correct = excluded.consecutive_correct,
          user_answer = excluded.user_answer,
          correct_answer = excluded.correct_answer,
          last_reviewed_at = excluded.last_reviewed_at,
          item_json = excluded.item_json,
          updated_at = excluded.updated_at,
          deleted = 0
        WHERE excluded.updated_at >= mistake_items.updated_at OR mistake_items.deleted = 1
      `);
      for (const m of payload.items) {
        if (!m || typeof m !== 'object') continue;
        const examId = String(m.examId || 'unknown');
        const qId = String(m.question?.id || 'q');
        const mid = String(m.id || `${examId}_${qId}`);
        const recAt = Number(m.recordedAt || now);
        const revAt = Number(m.lastReviewedAt || recAt);
        const updatedAt = Math.max(now, recAt, revAt);
        upsert.run(
          userId,
          mid,
          examId,
          m.examTitle || null,
          m.subject || null,
          m.mastered ? 1 : 0,
          Number(m.consecutiveCorrect || 0),
          m.userAnswer || null,
          m.correctAnswer || null,
          recAt,
          revAt,
          JSON.stringify({ ...m, id: mid }),
          updatedAt
        );
      }
    } else if (action === 'delete' && Array.isArray(payload.ids)) {
      const del = db.prepare(
        'UPDATE mistake_items SET deleted = 1, updated_at = ? WHERE user_id = ? AND mistake_id = ?'
      );
      for (const id of payload.ids) {
        if (typeof id === 'string' && id) del.run(now, userId, id);
      }
    } else if (action === 'clear_mastered') {
      db.prepare(
        'UPDATE mistake_items SET deleted = 1, updated_at = ? WHERE user_id = ? AND mastered = 1 AND deleted = 0'
      ).run(now, userId);
    } else if (action === 'clear_unanswered') {
      db.prepare(
        "UPDATE mistake_items SET deleted = 1, updated_at = ? WHERE user_id = ? AND deleted = 0 AND (user_answer IS NULL OR trim(user_answer) = '' OR user_answer = '未作答')"
      ).run(now, userId);
    } else if (action === 'clear_all') {
      db.prepare(
        'UPDATE mistake_items SET deleted = 1, updated_at = ? WHERE user_id = ? AND deleted = 0'
      ).run(now, userId);
    }
  });

  tx();
  return { ok: true, serverTime: now };
}

export function upsertQuestionProgressItems(userId: number, items: any[]) {
  ensureUserMigrated(userId);
  const db = getDb();
  const now = Date.now();
  const upsert = db.prepare(`
    INSERT INTO question_progress (
      user_id, question_id, subject, set_id,
      attempt_count, correct_count, wrong_count,
      last_answer, last_result, last_attempt_at,
      status, consecutive_correct, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, question_id) DO UPDATE SET
      subject = COALESCE(excluded.subject, question_progress.subject),
      set_id = COALESCE(excluded.set_id, question_progress.set_id),
      attempt_count = MAX(question_progress.attempt_count, excluded.attempt_count),
      correct_count = MAX(question_progress.correct_count, excluded.correct_count),
      wrong_count = MAX(question_progress.wrong_count, excluded.wrong_count),
      last_answer = CASE
        WHEN excluded.last_attempt_at >= question_progress.last_attempt_at THEN excluded.last_answer
        ELSE question_progress.last_answer
      END,
      last_result = CASE
        WHEN excluded.last_attempt_at >= question_progress.last_attempt_at THEN excluded.last_result
        ELSE question_progress.last_result
      END,
      last_attempt_at = MAX(question_progress.last_attempt_at, excluded.last_attempt_at),
      status = CASE
        WHEN excluded.consecutive_correct >= 3 OR question_progress.status = 'MASTERED' THEN 'MASTERED'
        WHEN excluded.last_attempt_at >= question_progress.last_attempt_at THEN excluded.status
        ELSE question_progress.status
      END,
      consecutive_correct = MAX(question_progress.consecutive_correct, excluded.consecutive_correct),
      updated_at = MAX(question_progress.updated_at, excluded.updated_at)
  `);

  const tx = db.transaction(() => {
    for (const p of items) {
      if (!p || typeof p !== 'object' || !p.questionId) continue;
      const lastAt = Number(p.lastAttemptAt || now);
      upsert.run(
        userId,
        String(p.questionId),
        p.subject || null,
        p.setId || null,
        Number(p.attemptCount || 0),
        Number(p.correctCount || 0),
        Number(p.wrongCount || 0),
        p.lastAnswer || null,
        p.lastResult ? 1 : 0,
        lastAt,
        String(p.status || 'UNATTEMPTED'),
        Number(p.consecutiveCorrect || 0),
        Math.max(now, lastAt)
      );
    }
  });
  tx();
  return { ok: true, serverTime: now };
}
