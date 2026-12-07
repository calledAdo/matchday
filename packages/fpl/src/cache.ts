// Tiny in-memory TTL cache (per process). FPL rate-limits, so every fetch goes through this.
interface Entry<T> {
  value: T;
  expiresAt: number;
}

export interface CacheStorage {
  get(key: string): Entry<unknown> | undefined;
  set(key: string, entry: Entry<unknown>): unknown;
  delete(key: string): unknown;
  clear(): void;
}

let store: CacheStorage = new Map<string, Entry<unknown>>();

export function configureCache(storage: CacheStorage) {
  store = storage;
}

export function cacheGet<T>(key: string, now = Date.now()): T | undefined {
  const hit = store.get(key);
  if (!hit) return undefined;
  if (hit.expiresAt <= now) {
    store.delete(key);
    return undefined;
  }
  return hit.value as T;
}

export function cacheSet<T>(key: string, value: T, ttlMs: number, now = Date.now()): void {
  store.set(key, { value, expiresAt: now + ttlMs });
}

export function clearFplCache(): void {
  store.clear();
}
