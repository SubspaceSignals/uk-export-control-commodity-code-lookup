import type { JsonApiDocument, CommodityAttributes, HeadingDocument } from './types';
import { fetchCommodity, fetchHeading, TariffApiError } from './client';

/** Bump when a parser changes shape, so stale entries are ignored. */
const SCHEMA_VERSION = 1;

const TTL_HIT_MS = 24 * 60 * 60 * 1000;
const TTL_MISS_MS = 60 * 60 * 1000;

interface Entry {
  promise: Promise<unknown>;
  storedAt: number;
  ttl: number;
}

const store = new Map<string, Entry>();

/** Today, as YYYY-MM-DD. Part of the key so results never span a tariff update. */
function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function key(kind: string, id: string): string {
  return `v${SCHEMA_VERSION}:${kind}:${id}:${today()}`;
}

function isFresh(entry: Entry, now: number): boolean {
  return now - entry.storedAt < entry.ttl;
}

/**
 * Look up a cached value, or start a request and cache the promise.
 *
 * The *promise* is cached rather than the result, so concurrent requests for
 * the same code collapse into a single network call.
 */
function through<T>(k: string, run: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const existing = store.get(k);

  if (existing && isFresh(existing, now)) {
    return existing.promise as Promise<T>;
  }

  const promise = run();

  store.set(k, { promise, storedAt: now, ttl: TTL_HIT_MS });

  promise.catch((err: unknown) => {
    const entry = store.get(k);
    if (entry?.promise !== promise) return;

    // A 404 is a real answer worth caching, but briefly.
    if (err instanceof TariffApiError && err.notFound) {
      entry.ttl = TTL_MISS_MS;
      return;
    }

    // Anything else may be transient. Don't remember it.
    store.delete(k);
  });

  return promise;
}

export function getCommodity(
  code10: string,
  signal?: AbortSignal
): Promise<JsonApiDocument<CommodityAttributes>> {
  return through(key('commodity', code10), () => fetchCommodity(code10, signal));
}

export function getHeading(
  code4: string,
  signal?: AbortSignal
): Promise<HeadingDocument> {
  return through(key('heading', code4), () => fetchHeading(code4, signal));
}

/** Testing and manual refresh. */
export function clearCache(): void {
  store.clear();
}

export function cacheSize(): number {
  return store.size;
}