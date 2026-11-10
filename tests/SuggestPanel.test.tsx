import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { ClassifyResponse } from '../src/api/classify';
import type { LookupResult } from '../src/domain/results';

const classifyMock = vi.fn();
const lookupMock = vi.fn();

vi.mock('../src/api/classify', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/api/classify')>()),
  classify: (...args: unknown[]) => classifyMock(...args),
}));
vi.mock('../src/api/lookup', () => ({
  lookupCode: (...args: unknown[]) => lookupMock(...args),
}));

const { SuggestPanel, ADVISORY_NOTICE } = await import('../src/components/SuggestPanel');
const { default: App } = await import('../src/App');

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const FLAGGED: ClassifyResponse = {
  request_id: 'req1',
  cn8: '88073000',
  confidence: 0.643,
  top3: [
    { cn8: '88073000', confidence: 0.643 },
    { cn8: '84833080', confidence: 0.267 },
    { cn8: '84833038', confidence: 0.01 },
  ],
  needs_review: true,
  review_reasons: ['out_of_distribution'],
  ood: {
    similarity: 0.6066,
    threshold: 0.6382,
    flagged: true,
    nearest_ruling_ref: '600009756',
    message: 'input is unlike the rulings the confidence was fitted on',
  },
  rationale: 'Other parts of aeroplanes or helicopters.',
  citation: { quote: 'other parts of aeroplanes', pass: true },
  precedent: { ref: '600009756', cn8: '88073000', similarity: 0.6066, agrees_with_prediction: true },
  provenance: { config_hash: '5da7ac1452b3', operating_point_rule_sha: 'a', ood_rule_sha: 'b', git_commit: 'e65b69627eb0' },
  advisory: 'Advisory only, not a legal ruling; an Advance Tariff Ruling is the legal route',
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  classifyMock.mockReset();
  lookupMock.mockReset();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllEnvs();
});

function typeInto(el: HTMLTextAreaElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
  setter.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

function button(label: RegExp): HTMLButtonElement {
  const b = [...container.querySelectorAll('button')].find((x) =>
    label.test(x.getAttribute('aria-label') ?? x.textContent ?? '')
  );
  if (!b) throw new Error(`no button ${label}`);
  return b as HTMLButtonElement;
}

async function suggest(description: string) {
  const box = container.querySelector<HTMLTextAreaElement>('#suggest-description')!;
  await act(async () => typeInto(box, description));
  await act(async () => button(/^Suggest codes$/).click());
}

describe('SuggestPanel', () => {
  it('always shows the advisory notice, before any suggestion', async () => {
    await act(async () => root.render(<SuggestPanel onLookup={() => {}} />));
    expect(container.textContent).toContain(ADVISORY_NOTICE);
    expect(button(/^Suggest codes$/).disabled).toBe(true); // empty description
    const box = container.querySelector<HTMLTextAreaElement>('#suggest-description')!;
    expect(box.maxLength).toBe(10_000);
  });

  it('shows the needs_review badge, reasons, OOD message, rationale, citation and precedent', async () => {
    classifyMock.mockResolvedValue(FLAGGED);
    await act(async () => root.render(<SuggestPanel onLookup={() => {}} />));
    await suggest('Drone propeller assembly');

    expect(classifyMock).toHaveBeenCalledWith('Drone propeller assembly', expect.any(AbortSignal));
    const text = container.textContent ?? '';
    expect(text).toContain(ADVISORY_NOTICE);
    expect(text).toContain(FLAGGED.advisory);
    expect(text).toContain('Needs review');
    expect(text).toContain('unlike the rulings the confidence was calibrated on');
    expect(text).toContain('Out of distribution: input is unlike the rulings the confidence was fitted on');
    expect(text).toContain('Other parts of aeroplanes or helicopters.');
    expect(text).toContain('other parts of aeroplanes');
    expect(text).toContain('Citation check: passed');
    expect(text).toContain('Ruling 600009756: 88073000');
    expect(text).toContain('agrees with the top suggestion');
    expect(text).toContain('64.3%');
    expect(container.querySelectorAll('.suggest-codes button')).toHaveLength(3);
  });

  it('feeds a clicked code to the existing lookupCode and passes the result on', async () => {
    classifyMock.mockResolvedValue(FLAGGED);
    const looked: LookupResult = {
      kind: 'error', input: '84833080', code: '', reason: 'stub', retrievedAt: '2026-11-10T00:00:00Z',
    } as LookupResult;
    lookupMock.mockResolvedValue(looked);
    const onLookup = vi.fn();
    await act(async () => root.render(<SuggestPanel onLookup={onLookup} />));
    await suggest('Drone propeller assembly');

    await act(async () => button(/^Look up 84833080/).click());
    expect(lookupMock).toHaveBeenCalledWith('84833080');
    expect(onLookup).toHaveBeenCalledWith(looked);
  });

  it('shows the error message when the service refuses or cannot be reached', async () => {
    const { ClassifyError } = await import('../src/api/classify');
    classifyMock.mockRejectedValue(new ClassifyError('unreachable', 'The suggestion service could not be reached'));
    await act(async () => root.render(<SuggestPanel onLookup={() => {}} />));
    await suggest('anything');
    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      'The suggestion service could not be reached'
    );
  });
});

describe('App and the VITE_ENABLE_SUGGEST flag', () => {
  it('hides the suggest panel when the flag is unset', async () => {
    vi.stubEnv('VITE_ENABLE_SUGGEST', undefined);
    await act(async () => root.render(<App />));
    expect(container.querySelector('#suggest-description')).toBeNull();
    expect(container.querySelector('#codes')).not.toBeNull(); // the existing lookup is unchanged
  });

  it('hides it for any value other than "true"', async () => {
    vi.stubEnv('VITE_ENABLE_SUGGEST', '1');
    await act(async () => root.render(<App />));
    expect(container.querySelector('#suggest-description')).toBeNull();
  });

  it('shows it when the flag is "true"', async () => {
    vi.stubEnv('VITE_ENABLE_SUGGEST', 'true');
    await act(async () => root.render(<App />));
    expect(container.querySelector('#suggest-description')).not.toBeNull();
  });
});
