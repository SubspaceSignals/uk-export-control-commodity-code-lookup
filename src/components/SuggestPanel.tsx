import { useCallback, useEffect, useRef, useState } from 'react';
import {
  classify,
  ClassifyError,
  MAX_DESCRIPTION_CHARS,
  type ClassifyResponse,
  type ReviewReason,
} from '../api/classify';
import { lookupCode } from '../api/lookup';
import type { LookupResult } from '../domain/results';
import './SuggestPanel.css';

/** Shown at all times, before and after a suggestion. */
export const ADVISORY_NOTICE =
  'Suggestions are advisory only and are not a legal ruling. The legal route for a binding ' +
  'classification is an Advance Tariff Ruling from HMRC.';

const REASON_TEXT: Record<ReviewReason, string> = {
  operating_point: 'confidence is below the level set for accepting a suggestion unreviewed',
  out_of_distribution: 'the description is unlike the rulings the confidence was calibrated on',
};

function percent(x: number): string {
  return `${(x * 100).toFixed(1)}%`;
}

interface Props {
  /** Receives the existing lookup's result for a suggested code (detail panel, duty, controls). */
  onLookup: (result: LookupResult) => void;
}

/** Suggest commodity codes from a product description (local hs-rag-classifier service). */
export function SuggestPanel({ onLookup }: Props) {
  const [description, setDescription] = useState('');
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<ClassifyResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lookingUp, setLookingUp] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const suggest = useCallback(async () => {
    const text = description.trim();
    if (!text || pending) return;

    const controller = new AbortController();
    abortRef.current = controller;
    setPending(true);
    setError(null);
    setResult(null);
    try {
      setResult(await classify(text, controller.signal));
    } catch (err) {
      if (err instanceof ClassifyError && err.kind === 'cancelled') return;
      setError(err instanceof Error ? err.message : 'The suggestion failed');
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setPending(false);
    }
  }, [description, pending]);

  const cancel = useCallback(() => abortRef.current?.abort(), []);

  const pick = useCallback(
    async (cn8: string) => {
      setLookingUp(cn8);
      try {
        onLookup(await lookupCode(cn8));
      } finally {
        setLookingUp(null);
      }
    },
    [onLookup]
  );

  const tooLong = description.length > MAX_DESCRIPTION_CHARS;

  return (
    <section className="query suggest" aria-labelledby="suggest-label">
      <label htmlFor="suggest-description" className="eyebrow" id="suggest-label">
        Suggest codes from a description
      </label>
      <p className="suggest-advisory" role="note">
        {ADVISORY_NOTICE}
      </p>
      <textarea
        id="suggest-description"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder="Stainless steel table knives with fixed blades"
        rows={3}
        maxLength={MAX_DESCRIPTION_CHARS}
        disabled={pending}
        aria-describedby="suggest-count"
      />

      <div className="controls">
        <button
          type="button"
          onClick={suggest}
          disabled={pending || !description.trim() || tooLong}
        >
          {pending ? 'Suggesting' : 'Suggest codes'}
        </button>
        {pending && (
          <button type="button" className="secondary" onClick={cancel}>
            Cancel
          </button>
        )}
        <span id="suggest-count" className="status" aria-live="polite">
          {pending
            ? 'Working out suggestions (this can take a few seconds)'
            : `${description.length.toLocaleString()} / ${MAX_DESCRIPTION_CHARS.toLocaleString()} characters`}
        </span>
      </div>

      {error && (
        <p className="failure suggest-error" role="alert">
          {error}
        </p>
      )}

      {result && (
        <div className="suggest-result" aria-live="polite">
          <p className="suggest-advisory strong">{result.advisory}</p>

          {result.needs_review ? (
            <div className="suggest-review">
              <span className="detail-flag pending">Needs review</span>
              <ul>
                {result.review_reasons.map((r) => (
                  <li key={r}>{REASON_TEXT[r] ?? r}</li>
                ))}
              </ul>
              {result.ood.flagged && result.ood.message && (
                <p className="note">
                  Out of distribution: {result.ood.message} (similarity{' '}
                  {result.ood.similarity.toFixed(3)}, threshold{' '}
                  {result.ood.threshold.toFixed(3)})
                </p>
              )}
            </div>
          ) : (
            <span className="detail-flag clear">No review flag</span>
          )}

          <div className="section">
            <span className="eyebrow">Suggested codes</span>
            <ol className="children suggest-codes">
              {result.top3.map((c, i) => (
                <li key={c.cn8}>
                  <button
                    type="button"
                    className="child"
                    onClick={() => pick(c.cn8)}
                    disabled={lookingUp !== null}
                    aria-label={`Look up ${c.cn8}, suggestion ${i + 1}, confidence ${percent(c.confidence)}`}
                  >
                    <span className="child-code">{c.cn8}</span>
                    <span className="child-desc">
                      {i === 0 ? 'Top suggestion' : `Suggestion ${i + 1}`},{' '}
                      confidence {percent(c.confidence)}
                      {lookingUp === c.cn8 && ' (looking up)'}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </div>

          {result.rationale && (
            <div className="section">
              <span className="eyebrow">Rationale</span>
              <p>{result.rationale}</p>
            </div>
          )}

          {result.citation && (
            <div className="section">
              <span className="eyebrow">Citation from the tariff text</span>
              {result.citation.quote && <blockquote>{result.citation.quote}</blockquote>}
              <p className="note">
                Citation check: {result.citation.pass ? 'passed' : 'failed'}
              </p>
            </div>
          )}

          <div className="section">
            <span className="eyebrow">Nearest precedent ruling</span>
            <p>
              Ruling {result.precedent.ref}: {result.precedent.cn8}, similarity{' '}
              {result.precedent.similarity.toFixed(3)},{' '}
              {result.precedent.agrees_with_prediction
                ? 'agrees with the top suggestion'
                : 'differs from the top suggestion'}
              .
            </p>
          </div>

          <p className="meta">
            Request {result.request_id} · model commit {result.provenance.git_commit.slice(0, 7)} ·
            config {result.provenance.config_hash}
          </p>
        </div>
      )}
    </section>
  );
}
