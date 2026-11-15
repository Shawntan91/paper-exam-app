import { Question } from "@/types/question";

const DB_NAME = "PaperExamContentDB";
const DB_VERSION = 1;
const STORE_NAME = "exam_questions";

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
