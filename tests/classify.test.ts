import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  classify,
  ClassifyError,
  CLASSIFY_PATH,
  CLASSIFY_TIMEOUT_MS,
  type ClassifyResponse,
} from '../src/api/classify';

const BODY: ClassifyResponse = {
  request_id: 'abc123',
  cn8: '82159910',
  confidence: 0.91,
  top3: [
    { cn8: '82159910', confidence: 0.91 },
    { cn8: '82111000', confidence: 0.05 },
    { cn8: '82159990', confidence: 0.02 },
  ],
  needs_review: false,
  review_reasons: [],
  ood: { similarity: 0.82, threshold: 0.638, flagged: false, nearest_ruling_ref: '600000001', message: null },
  rationale: 'Table knives with fixed blades.',
  citation: { quote: 'knives with fixed blades', pass: true },
  precedent: { ref: '600000001', cn8: '82159910', similarity: 0.82, agrees_with_prediction: true },
  provenance: { config_hash: 'cfg', operating_point_rule_sha: 'op', ood_rule_sha: 'ood', git_commit: 'abcdef0123' },
  advisory: 'Advisory only, not a legal ruling',
};

/** A minimal fetch Response stand-in. */
function reply(status: number, body?: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => {
      if (body === undefined) throw new SyntaxError('no body');
      return body;
    },
  };
}

/** A fetch that never answers and rejects when its request is aborted. */
function hangingFetch() {
  return vi.fn(
    (_url: string, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () =>
          reject(new DOMException('Aborted', 'AbortError'))
        );
      })
  );
}

async function errorOf(p: Promise<unknown>): Promise<ClassifyError> {
  try {
    await p;
  } catch (err) {
    expect(err).toBeInstanceOf(ClassifyError);
    return err as ClassifyError;
  }
  throw new Error('expected a ClassifyError');
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('classify', () => {
  it('POSTs the description as JSON to /api/classify and returns the body', async () => {
    const fetchMock = vi.fn(async () => reply(200, BODY));
    vi.stubGlobal('fetch', fetchMock);

    await expect(classify('Stainless steel table knives')).resolves.toEqual(BODY);

    expect(CLASSIFY_PATH).toBe('/api/classify');
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/classify');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({ description: 'Stainless steel table knives' });
    expect((init.headers as Record<string, string>)['Content-Type']).toBe('application/json');
  });

  it('reports a 422 as invalid with the validation message', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        reply(422, { detail: [{ loc: ['body', 'description'], msg: 'String should have at most 10000 characters', type: 'x' }] })
      )
    );
    const err = await errorOf(classify('x'));
    expect(err.kind).toBe('invalid');
    expect(err.status).toBe(422);
    expect(err.message).toContain('at most 10000 characters');
  });

  it('reports a 500 or 503 from the service as a server error with its reason', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => reply(500, { status: 'unavailable', reason: 'internal error' })));
    const err = await errorOf(classify('x'));
    expect(err.kind).toBe('server');
    expect(err.status).toBe(500);
    expect(err.message).toBe('internal error');
  });

  it('reports a 5xx without a JSON body (the proxy cannot reach the service) as unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => reply(502)));
    const err = await errorOf(classify('x'));
    expect(err.kind).toBe('unreachable');
  });

  it('reports a network failure as unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
    expect((await errorOf(classify('x'))).kind).toBe('unreachable');
  });

  it('times out after 60 s', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', hangingFetch());
    const p = errorOf(classify('x'));
    await vi.advanceTimersByTimeAsync(CLASSIFY_TIMEOUT_MS);
    const err = await p;
    expect(CLASSIFY_TIMEOUT_MS).toBe(60_000);
    expect(err.kind).toBe('timeout');
  });

  it('reports an abort by the caller as cancelled', async () => {
    vi.stubGlobal('fetch', hangingFetch());
    const controller = new AbortController();
    const p = errorOf(classify('x', controller.signal));
    controller.abort();
    expect((await p).kind).toBe('cancelled');
  });

  it('allows one request at a time', async () => {
    const fetchMock = hangingFetch();
    vi.stubGlobal('fetch', fetchMock);
    const controller = new AbortController();
    const first = errorOf(classify('first', controller.signal));

    const second = await errorOf(classify('second'));
    expect(second.kind).toBe('busy');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    controller.abort();
    expect((await first).kind).toBe('cancelled');

    vi.stubGlobal('fetch', vi.fn(async () => reply(200, BODY)));
    await expect(classify('third')).resolves.toEqual(BODY); // free again
  });
});
