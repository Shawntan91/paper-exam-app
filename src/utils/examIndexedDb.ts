import { Question } from "@/types/question";

const DB_NAME = "PaperExamContentDB";
const DB_VERSION = 2;
const STORE_NAME = "exam_questions";
const KV_CACHE_STORE = "kv_cache";

export interface StoredUploadedExamContent {
  id: string;
  questions: Question[];
  masterQuestions?: Question[];
  updatedAt: number;
}

function openContentDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !("indexedDB" in window)) {
      return reject(new Error("IndexedDB not supported"));
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(KV_CACHE_STORE)) {
        db.createObjectStore(KV_CACHE_STORE, { keyPath: "key" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveUploadedExamContent(
  examId: string,
  questions: Question[],
  masterQuestions?: Question[]
): Promise<boolean> {
  if (!examId || !Array.isArray(questions) || questions.length === 0) return false;
  try {
    const db = await openContentDB();
    return await new Promise<boolean>((resolve) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const record: StoredUploadedExamContent = {
        id: examId,
        questions,
        masterQuestions: masterQuestions && masterQuestions.length > 0 ? masterQuestions : undefined,
        updatedAt: Date.now(),
      };
      const req = store.put(record);
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
    });
  } catch {
    return false;
  }
}

export async function getUploadedExamContent(
  examId: string
): Promise<StoredUploadedExamContent | null> {
  if (!examId) return null;
  try {
    const db = await openContentDB();
    return await new Promise<StoredUploadedExamContent | null>((resolve) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(examId);
      req.onsuccess = () => resolve((req.result as StoredUploadedExamContent) || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function deleteUploadedExamContent(examId: string): Promise<void> {
  if (!examId) return;
  try {
    const db = await openContentDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(examId);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
    });
  } catch {}
}

export async function setIdbCache<T = unknown>(key: string, value: T): Promise<boolean> {
  if (!key) return false;
  try {
    const db = await openContentDB();
    return await new Promise<boolean>((resolve) => {
      const tx = db.transaction(KV_CACHE_STORE, "readwrite");
      const store = tx.objectStore(KV_CACHE_STORE);
      const req = store.put({ key, value, updatedAt: Date.now() });
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
    });
  } catch {
    return false;
  }
}

export async function getIdbCache<T = unknown>(key: string): Promise<T | null> {
  if (!key) return null;
  try {
    const db = await openContentDB();
    return await new Promise<T | null>((resolve) => {
      const tx = db.transaction(KV_CACHE_STORE, "readonly");
      const store = tx.objectStore(KV_CACHE_STORE);
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result?.value as T) ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function deleteIdbCache(key: string): Promise<void> {
  if (!key) return;
  try {
    const db = await openContentDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(KV_CACHE_STORE, "readwrite");
      const store = tx.objectStore(KV_CACHE_STORE);
      const req = store.delete(key);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
    });
  } catch {}
}
