/**
 * Client for the local hs-rag-classifier service: POST /classify suggests commodity codes for one
 * product description. Called through the Vite dev server's /api proxy (vite.config.ts), so the
 * browser stays same-origin and the service needs no CORS. Advisory output only.
 *
 * The types mirror the service's response schema exactly (field names as served).
 */

export const CLASSIFY_PATH = '/api/classify';
export const CLASSIFY_TIMEOUT_MS = 60_000;
/** The service refuses longer descriptions (422). */
export const MAX_DESCRIPTION_CHARS = 10_000;

export type ReviewReason = 'operating_point' | 'out_of_distribution';

export interface ClassifyCandidate {
  cn8: string;
  confidence: number;
}

export interface ClassifyOod {
  similarity: number;
  threshold: number;
  flagged: boolean;
  nearest_ruling_ref: string;
  message?: string | null;
}

export interface ClassifyCitation {
  quote?: string | null;
  pass: boolean;
}

export interface ClassifyPrecedent {
  ref: string;
  cn8: string;
  similarity: number;
  agrees_with_prediction: boolean;
}

export interface ClassifyProvenance {
  config_hash: string;
  operating_point_rule_sha: string;
  ood_rule_sha: string;
  git_commit: string;
}

export interface ClassifyResponse {
  request_id: string;
  cn8: string | null;
  confidence: number;
  top3: ClassifyCandidate[];
  needs_review: boolean;
  review_reasons: ReviewReason[];
  ood: ClassifyOod;
  rationale: string | null;
  citation: ClassifyCitation | null;
  precedent: ClassifyPrecedent;
  provenance: ClassifyProvenance;
  advisory: string;
}

/**
 * unreachable: the service (or the dev proxy's target) could not be reached;
 * invalid: the service refused the request (4xx, e.g. 422 validation);
 * server: the service answered with an error (5xx, e.g. 503 while it starts);
 * timeout: no answer within CLASSIFY_TIMEOUT_MS; cancelled: the caller aborted;
 * busy: a request is already in flight (the service serves one at a time).
 */
export type ClassifyErrorKind =
  | 'unreachable'
  | 'invalid'
  | 'server'
  | 'timeout'
  | 'cancelled'
  | 'busy';

export class ClassifyError extends Error {
  readonly kind: ClassifyErrorKind;
  readonly status: number;

  constructor(kind: ClassifyErrorKind, message: string, status = 0) {
    super(message);
    this.name = 'ClassifyError';
    this.kind = kind;
    this.status = status;
  }
}

interface ValidationDetail {
  loc?: (string | number)[];
  msg?: string;
}

/** A readable message from a 422 body ({detail: [{loc, msg}]}) or a 503/500 body ({reason}). */
function messageFrom(body: unknown, fallback: string): string {
  const b = body as { detail?: unknown; reason?: unknown } | undefined;
  if (Array.isArray(b?.detail)) {
    const parts = (b.detail as ValidationDetail[])
      .map((d) => d.msg)
      .filter((m): m is string => typeof m === 'string' && m.length > 0);
    if (parts.length > 0) return parts.join('; ');
  }
  if (typeof b?.detail === 'string' && b.detail) return b.detail;
  if (typeof b?.reason === 'string' && b.reason) return b.reason;
  return fallback;
}

let inFlight = false;

/** Suggest commodity codes for one description. One request at a time; 60 s timeout. */
export async function classify(
  description: string,
  signal?: AbortSignal
): Promise<ClassifyResponse> {
  if (inFlight) {
    throw new ClassifyError('busy', 'A suggestion is already being worked out; wait for it to finish.');
  }
  if (signal?.aborted) throw new ClassifyError('cancelled', 'Cancelled');

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, CLASSIFY_TIMEOUT_MS);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });

  inFlight = true;
  try {
    let response: Response;
    try {
      response = await fetch(CLASSIFY_PATH, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ description }),
        signal: controller.signal,
      });
    } catch {
      if (timedOut) {
        throw new ClassifyError('timeout', `No answer within ${CLASSIFY_TIMEOUT_MS / 1000} s`);
      }
      if (signal?.aborted) throw new ClassifyError('cancelled', 'Cancelled');
      throw new ClassifyError('unreachable', 'The suggestion service could not be reached');
    }

    let body: unknown = undefined;
    let isJson = false;
    try {
      body = await response.json();
      isJson = true;
    } catch {
      // No JSON body: the dev proxy answers this way when the service is not running.
    }

    if (response.ok && isJson) return body as ClassifyResponse;

    if (response.status >= 500) {
      if (!isJson) {
        throw new ClassifyError(
          'unreachable',
          'The suggestion service could not be reached (is the local stack running?)',
          response.status
        );
      }
      throw new ClassifyError(
        'server',
        messageFrom(body, `The suggestion service failed (${response.status})`),
        response.status
      );
    }
    if (response.status >= 400) {
      throw new ClassifyError(
        'invalid',
        messageFrom(body, `The description was refused (${response.status})`),
        response.status
      );
    }
    throw new ClassifyError('server', `Unexpected response (${response.status})`, response.status);
  } catch (err) {
    if (err instanceof ClassifyError) throw err;
    if (timedOut) {
      throw new ClassifyError('timeout', `No answer within ${CLASSIFY_TIMEOUT_MS / 1000} s`);
    }
    if (signal?.aborted) throw new ClassifyError('cancelled', 'Cancelled');
    throw new ClassifyError('unreachable', 'The suggestion service could not be reached');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
    inFlight = false;
  }
}
