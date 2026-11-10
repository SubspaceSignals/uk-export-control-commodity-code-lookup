import { useState, useRef, useCallback, useEffect } from 'react';
import { lookupCode } from './api/lookup';
import type { LookupResult } from './domain/results';
import { ResultRow } from './components/ResultRow';
import { Detail } from './components/Detail';
import { SuggestPanel } from './components/SuggestPanel';
import { buildSummaryCsv, buildDetailCsv } from './export/csv';
import logo from './assets/Tariff.png';

const CONCURRENCY = 4;

/** Split pasted input on newlines, commas, semicolons or tabs. */
function splitInput(raw: string): string[] {
  return raw
    .split(/[\n,;\t]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function download(filename: string, contents: string) {
  const blob = new Blob([contents], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function App() {
  const [input, setInput] = useState('');
  const [results, setResults] = useState<LookupResult[]>([]);
  const [selected, setSelected] = useState(0);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(0);
  const [total, setTotal] = useState(0);
  const abortRef = useRef<AbortController | null>(null);

  const run = useCallback(async () => {
    const codes = splitInput(input);
    if (codes.length === 0) return;

    const controller = new AbortController();
    abortRef.current = controller;

    setRunning(true);
    setResults([]);
    setSelected(0);
    setDone(0);
    setTotal(codes.length);

    // Slots preserve input order even though workers finish out of order.
    const slots: (LookupResult | null)[] = codes.map(() => null);
    let next = 0;

    const worker = async () => {
      while (true) {
        if (controller.signal.aborted) return;
        const index = next++;
        if (index >= codes.length) return;

        const result = await lookupCode(codes[index], controller.signal);
        if (controller.signal.aborted) return;

        slots[index] = result;
        setResults(slots.filter((r): r is LookupResult => r !== null));
        setDone((n) => n + 1);
      }
    };

    await Promise.all(
      Array.from({ length: Math.min(CONCURRENCY, codes.length) }, worker)
    );

    setRunning(false);
    abortRef.current = null;
  }, [input]);

  const cancel = useCallback(() => {
    abortRef.current?.abort();
    setRunning(false);
  }, []);

  /** Replace a non-declarable result in place with the child the user picked. */
  const chooseChild = useCallback(
    async (index: number, code: string) => {
      const origin = results[index];
      const replacement = await lookupCode(code, undefined, origin.code);
      setResults((prev) => prev.map((r, i) => (i === index ? replacement : r)));
    },
    [results]
  );

  /** Go back to the non-declarable code this result replaced. */
  const goBack = useCallback(
    async (index: number, code: string) => {
      const replacement = await lookupCode(code);
      setResults((prev) => prev.map((r, i) => (i === index ? replacement : r)));
    },
    []
  );

  /** Show the existing lookup for a code picked from the suggest panel. */
  const showSuggested = useCallback((result: LookupResult) => {
    abortRef.current?.abort();
    setRunning(false);
    setResults([result]);
    setSelected(0);
  }, []);

  const move = useCallback(
    (delta: number) => {
      setSelected((current) => {
        const next = current + delta;
        if (next < 0 || next >= results.length) return current;
        return next;
      });
    },
    [results.length]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'TEXTAREA' || tag === 'INPUT') return;
      if (results.length === 0) return;

      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        move(1);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        move(-1);
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [move, results.length]);

  const stamp = new Date().toISOString().slice(0, 10);
  const controlled = results.filter(
    (r) => r.kind === 'commodity' && r.exportMeasures.length > 0
  ).length;

  return (
    <>
      <header className="masthead">
        <div className="masthead-inner">
          <div className="brand">
            <img src={logo} alt="" />
            <div>
              <h1>UK Commodity Code Lookup</h1>
              <p>Commodity details, measures, tariffs and controls</p>
            </div>
          </div>
          <div className="provenance">
            Source <strong>HMRC Trade Tariff API v2</strong>
            <br />
            Retrieved <strong>{stamp}</strong>
          </div>
        </div>
      </header>

      <main className="shell">
        {/* Off unless the build sets VITE_ENABLE_SUGGEST=true (local use only). Kept inline so
            a build without the flag folds it to false and drops the panel's code. */}
        {import.meta.env.VITE_ENABLE_SUGGEST === 'true' && (
          <SuggestPanel onLookup={showSuggested} />
        )}

        <div className="query">
          <label htmlFor="codes" className="eyebrow">
            Commodity codes
          </label>
          <textarea
            id="codes"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={'4202929110\n84212300\n7318121000'}
            rows={5}
            disabled={running}
          />

          <div className="controls">
            <button type="button" onClick={run} disabled={running || !input.trim()}>
              {running ? 'Looking up' : 'Look up'}
            </button>

            {running && (
              <button type="button" className="secondary" onClick={cancel}>
                Cancel
              </button>
            )}

            <span aria-live="polite" className="status">
              {running && `Checked ${done} of ${total}`}
              {!running && results.length > 0 && (
                <>
                  {results.length} {results.length === 1 ? 'code' : 'codes'} checked
                  {controlled > 0 && `, ${controlled} carrying export measures`}
                </>
              )}
            </span>
          </div>
        </div>

        {results.length === 0 ? (
          <div className="detail">
            <p className="empty">
              Paste commodity codes above to see classification, duty, VAT and
              controls.
            </p>
          </div>
        ) : (
          <>
            <div className="results-bar">
              <div className="pager">
                <button
                  type="button"
                  className="pager-button"
                  onClick={() => move(-1)}
                  disabled={selected === 0}
                  aria-label="Previous code"
                >
                  ←
                </button>
                <span className="pager-count">
                  {selected + 1} of {results.length}
                </span>
                <button
                  type="button"
                  className="pager-button"
                  onClick={() => move(1)}
                  disabled={selected >= results.length - 1}
                  aria-label="Next code"
                >
                  →
                </button>
              </div>

              <div className="downloads">
                <button
                  type="button"
                  className="secondary"
                  onClick={() =>
                    download(`tariff-summary-${stamp}.csv`, buildSummaryCsv(results))
                  }
                >
                  Download summary
                </button>
                <button
                  type="button"
                  className="secondary"
                  onClick={() =>
                    download(`tariff-detail-${stamp}.csv`, buildDetailCsv(results))
                  }
                >
                  Download full detail
                </button>
              </div>
            </div>

            <div className="workspace">
              <nav className="result-list" aria-label="Results">
                <ul>
                  {results.map((r, i) => (
                    <li key={`${r.input}-${i}`}>
                      <ResultRow
                        result={r}
                        current={i === selected}
                        onSelect={() => setSelected(i)}
                      />
                    </li>
                  ))}
                </ul>
              </nav>

              <Detail
                result={results[selected]}
                onChooseChild={(code) => chooseChild(selected, code)}
                onGoBack={(code) => goBack(selected, code)}
              />
            </div>
          </>
        )}
      </main>
    </>
  );
}

export default App;