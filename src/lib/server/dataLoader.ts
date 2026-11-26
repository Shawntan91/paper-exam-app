import fs from 'fs';
import path from 'path';

interface CacheEntry<T> {
  mtimeMs: number;
  data: T;
}

const jsonCache = new Map<string, CacheEntry<unknown>>();

/**
 * Loads a JSON file from `src/data/<fileName>` with mtime-based in-memory caching
 * so high-traffic API endpoints avoid re-reading and parsing multi-MB JSON on every request.
 */
export function loadJsonCached<T = unknown>(fileName: string): T | null {
  const filePath = path.join(process.cwd(), 'src', 'data', fileName);
  if (!fs.existsSync(filePath)) return null;
  const stat = fs.statSync(filePath);
  const existing = jsonCache.get(filePath);
  if (existing && existing.mtimeMs === stat.mtimeMs) {
    return existing.data as T;
  }
  const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
  jsonCache.set(filePath, { mtimeMs: stat.mtimeMs, data: parsed });
  return parsed;
}
