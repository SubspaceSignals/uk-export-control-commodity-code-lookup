import { useState } from 'react';
import type { LookupResult } from '../domain/results';
import type { ParsedMeasure } from '../domain/measures';
import { HierarchyList } from './HierarchyList';
import { ExportMeasures } from './ExportMeasures';

type Section = 'classification' | 'duty' | 'controls';

function formatTimestamp(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function DutyTable({ measures }: { measures: ParsedMeasure[] }) {
  const rated = measures.filter((m) => m.dutyRate);

  if (rated.length === 0) {
    return <p className="no-measures">No duty or tax rates recorded for this code.</p>;
  }

  return (
    <table className="rates">
      <thead>
        <tr>
          <th>Measure</th>
          <th>Country or area</th>
          <th className="rate-col">Rate</th>
        </tr>
      </thead>
      <tbody>
        {rated.map((m) => (
          <tr key={m.id}>
            <td>{m.measureType}</td>
            <td className="rate-geo">{m.geography}</td>
            <td className="rate-col rate-value">{m.dutyRate}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Detail({
  result,
  onChooseChild,
  onGoBack,
}: {
  result: LookupResult;
  onChooseChild: (code: string) => void;
  onGoBack: (code: string) => void;
}) {
  const [section, setSection] = useState<Section>('classification');

  const back = result.replacedFrom ? (
    <button
      type="button"
      className="backlink"
      onClick={() => onGoBack(result.replacedFrom!)}
    >
      ← Back to {result.replacedFrom}
    </button>
  ) : null;

  if (result.kind === 'error') {
    return (
      <div className="detail">
        {back}
        <div className="detail-code">{result.input}</div>
        <span className="detail-flag clear">Could not look up</span>
        <div className="panel">
          <p className="failure">{result.reason}</p>
        </div>
        <p className="meta">Checked {formatTimestamp(result.retrievedAt)}</p>
      </div>
    );
  }

  if (result.kind === 'intermediate') {
    return (
      <div className="detail">
        {back}
        <div className="detail-code">{result.code}</div>
        <p className="detail-desc">{result.description}</p>
        <span className="detail-flag pending">Not declarable</span>

        <div className="panel">
          <span className="eyebrow">Declarable codes beneath this one</span>
          <p className="note">
            This code cannot be used on a declaration. Pick one below to replace
            it.
          </p>

          {result.declarableChildren.length > 0 ? (
            <ul className="children">
              {result.declarableChildren.map((child) => (
                <li key={child.sid}>
                  <button
                    type="button"
                    className="child"
                    onClick={() => onChooseChild(child.code)}
                  >
                    <span className="child-code">{child.code}</span>
                    <span className="child-desc">{child.description}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="note">No declarable codes found beneath this one.</p>
          )}
        </div>

        <p className="meta">Checked {formatTimestamp(result.retrievedAt)}</p>
      </div>
    );
  }

  const controls = result.importMeasures.filter((m) => m.group === 'control');
  const rates = result.importMeasures.filter(
    (m) => m.group === 'duty' || m.group === 'vat'
  );
  const controlCount = result.exportMeasures.length + controls.length;

  const tabs: { id: Section; label: string; count?: number }[] = [
    { id: 'classification', label: 'Classification' },
    { id: 'duty', label: 'Duty and tax', count: rates.length },
    { id: 'controls', label: 'Controls', count: controlCount },
  ];

  return (
    <div className="detail">
      {back}
      <div className="detail-code">{result.code}</div>
      <p className="detail-desc">{result.description}</p>

      <div className="headline">
        {result.thirdCountryDuty && (
          <div className="headline-item">
            <span className="headline-label">Third country duty</span>
            <span className="headline-value">{result.thirdCountryDuty}</span>
          </div>
        )}
        {result.vatRate && (
          <div className="headline-item">
            <span className="headline-label">VAT</span>
            <span className="headline-value">{result.vatRate}</span>
          </div>
        )}
        <div className="headline-item">
          <span className="headline-label">Controls</span>
          <span
            className={`headline-value ${controlCount > 0 ? 'restricted' : ''}`}
          >
            {controlCount > 0 ? controlCount : 'None'}
          </span>
        </div>
      </div>

      <div className="tabs" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={section === t.id}
            className="tab"
            onClick={() => setSection(t.id)}
          >
            {t.label}
            {t.count !== undefined && <span className="tab-count">{t.count}</span>}
          </button>
        ))}
      </div>

      <div className="panel">
        {section === 'classification' && (
          <HierarchyList nodes={result.hierarchy} />
        )}

        {section === 'duty' && <DutyTable measures={rates} />}

        {section === 'controls' && (
          <>
            <span className="eyebrow">Export measures</span>
            <ExportMeasures measures={result.exportMeasures} />
            <span className="eyebrow spaced">Import controls</span>
            <ExportMeasures measures={controls} />
          </>
        )}
      </div>

      <p className="meta">Checked {formatTimestamp(result.retrievedAt)}</p>
    </div>
  );
}