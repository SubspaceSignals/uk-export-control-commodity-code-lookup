import type { LookupResult } from '../domain/results';

interface Mark {
  glyph: string;
  className: string;
  label: string;
}

function mark(result: LookupResult): Mark {
  if (result.kind === 'error') {
    return { glyph: '×', className: 'failed', label: 'Could not look up' };
  }
  if (result.kind === 'intermediate') {
    return { glyph: '!', className: 'pending', label: 'Not declarable' };
  }
  return { glyph: '✓', className: 'ok', label: 'Declarable' };
}

export function ResultRow({
  result,
  current,
  onSelect,
}: {
  result: LookupResult;
  current: boolean;
  onSelect: () => void;
}) {
  const { glyph, className, label } = mark(result);
  const restricted =
    result.kind === 'commodity' && result.exportMeasures.length > 0;

  return (
    <button type="button" className="row" aria-current={current} onClick={onSelect}>
      <span className={`row-mark ${className}`} aria-hidden="true">
        {glyph}
      </span>
      <span className="row-code">{result.code || result.input}</span>
      <span className="row-state">{label}</span>
      {restricted && (
        <span className="row-restricted" title="Carries export measures">
          ●
        </span>
      )}
    </button>
  );
}