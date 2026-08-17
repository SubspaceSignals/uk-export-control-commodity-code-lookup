import type { ParsedMeasure } from '../domain/measures';

function formatDate(iso: string | null): string {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function Measure({ measure }: { measure: ParsedMeasure }) {
  const from = formatDate(measure.startDate);
  const to = formatDate(measure.endDate);

  return (
    <div className="measure">
      <div className="measure-head">
        <span className="measure-type">{measure.measureType}</span>
        <span className="measure-geo">{measure.geography}</span>
      </div>

      {from && (
        <p className="measure-dates">
          In force from {from}
          {to ? ` to ${to}` : ''}
        </p>
      )}

      {measure.excludedCountries.length > 0 && (
        <p className="measure-excluded">
          Excluding {measure.excludedCountries.join(', ')}
        </p>
      )}

      {measure.conditions.length > 0 && (
        <table className="conditions">
          <thead>
            <tr>
              <th>Cond</th>
              <th>Document</th>
              <th>Requirement</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {measure.conditions.map((c, i) => (
              <tr key={`${measure.id}-cond-${i}`}>
                <td className="cond-code">{c.conditionCode}</td>
                <td className="doc-code">{c.documentCode || '—'}</td>
                <td>{c.requirement}</td>
                <td>{c.action}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {measure.legalActs.length > 0 && (
        <p className="measure-legal">
          Legal basis:{' '}
          {measure.legalActs.map((act, i) => (
            <span key={`${measure.id}-act-${i}`}>
              {act.url ? (
                <a href={act.url} target="_blank" rel="noopener noreferrer">
                  {act.code}
                </a>
              ) : (
                act.code
              )}
              {i < measure.legalActs.length - 1 && ', '}
            </span>
          ))}
        </p>
      )}

      {measure.footnotes.length > 0 && (
        <ul className="measure-footnotes">
          {measure.footnotes.map((f, i) => (
            <li key={`${measure.id}-fn-${i}`}>
              <strong>{f.code}</strong> {f.description}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function ExportMeasures({ measures }: { measures: ParsedMeasure[] }) {
  if (measures.length === 0) {
    return <p className="no-measures">No export measures recorded for this code.</p>;
  }

  return (
    <div>
      {measures.map((m) => (
        <Measure key={m.id} measure={m} />
      ))}
    </div>
  );
}