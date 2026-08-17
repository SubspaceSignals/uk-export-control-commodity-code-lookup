import type {
  JsonApiDocument,
  CommodityAttributes,
  HeadingDocument,
  JsonApiErrorDocument,
} from './types';

const BASE = 'https://www.trade-tariff.service.gov.uk/api/v2';
const TIMEOUT_MS = 15000;

/** A request that failed in a way the UI should explain. */
export class TariffApiError extends Error {
  readonly status: number;
  readonly notFound: boolean;

  constructor(message: string, status: number, notFound = false) {
    super(message);
    this.name = 'TariffApiError';
    this.status = status;
    this.notFound = notFound;
  }
}

/** Pull a readable message out of a JSON:API errors array, if there is one. */
function messageFromErrors(body: unknown, fallback: string): string {
  const doc = body as JsonApiErrorDocument | undefined;
  if (!doc?.errors?.length) return fallback;

  const parts = doc.errors
    .map((e) => e.detail ?? e.title ?? e.code)
    .filter((s): s is string => typeof s === 'string' && s.length > 0);

  return parts.length > 0 ? parts.join('; ') : fallback;
}

const MAX_ATTEMPTS = 3;
const RETRY_STATUSES = new Set([429, 500, 502, 503, 504]);

function delay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(new TariffApiError('Cancelled', 0));
      },
      { once: true }
    );
  });
}

async function attempt<T>(path: string, signal?: AbortSignal): Promise<T> {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  const combined = signal
    ? AbortSignal.any([signal, timeout])
    : timeout;

  let response: Response;
  try {
    response = await fetch(`${BASE}${path}`, {
      headers: { Accept: 'application/json' },
      signal: combined,
    });
  } catch (err) {
    if (signal?.aborted) throw new TariffApiError('Cancelled', 0);
    if (err instanceof DOMException && err.name === 'TimeoutError') {
      throw new TariffApiError('Request timed out', 0);
    }
    throw new TariffApiError('Network request failed', 0);
  }

  let body: unknown = undefined;
  try {
    body = await response.json();
  } catch {
    // Some error responses have no body; fall through to status handling.
  }

  if (response.status === 404) {
    throw new TariffApiError(
      messageFromErrors(body, 'Not found in the tariff'),
      404,
      true
    );
  }

  if (!response.ok) {
    throw new TariffApiError(
      messageFromErrors(body, `Request failed (${response.status})`),
      response.status
    );
  }

  if (body === undefined) {
    throw new TariffApiError('Response was not valid JSON', response.status);
  }

  return body as T;
}

async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  let lastError: unknown;

  for (let i = 0; i < MAX_ATTEMPTS; i++) {
    try {
      return await attempt<T>(path, signal);
    } catch (err) {
      lastError = err;

      if (signal?.aborted) throw err;

      const retryable =
        err instanceof TariffApiError &&
        (err.status === 0 || RETRY_STATUSES.has(err.status)) &&
        !err.notFound;

      if (!retryable || i === MAX_ATTEMPTS - 1) throw err;

      // 500ms, then 1000ms, plus jitter to avoid synchronised retries.
      const wait = 500 * 2 ** i + Math.random() * 250;
      await delay(wait, signal);
    }
  }

  throw lastError;
}

export function fetchCommodity(
  code10: string,
  signal?: AbortSignal
): Promise<JsonApiDocument<CommodityAttributes>> {
  return getJson(`/commodities/${code10}`, signal);
}

export function fetchHeading(
  code4: string,
  signal?: AbortSignal
): Promise<HeadingDocument> {
  return getJson(`/headings/${code4}`, signal);
}