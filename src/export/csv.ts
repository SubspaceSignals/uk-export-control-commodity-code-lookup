import type { LookupResult } from '../domain/results';
import type { ParsedMeasure } from '../domain/measures';

/** Wrap a value for CSV: quote it, and double any internal quotes. */
function cell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return '""';
  return `"${String(value).replace(/"/g, '""')}"`;
}

function toCsv(
  headers: string[],
  rows: (string | number | boolean | null)[][]
): string {
  const lines = [
    headers.map(cell).join(','),
    ...rows.map((r) => r.map(cell).join(',')),
  ];
  // BOM so Excel reads it as UTF-8; CRLF so Excel splits rows correctly.
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

/** One row per code looked up. */
export function buildSummaryCsv(results: LookupResult[]): string {
  const headers = [
    'Input',
    'Code',
    'Status',
    'Description',
    'Declarable',
    'Third country duty',
    'VAT',
    'Export measures',
    'Import controls',
    'Countries restricted',
    'Hierarchy',
    'Retrieved at',
  ];

  const rows = results.map((r) => {
    if (r.kind === 'commodity') {
      const controls = r.importMeasures.filter((m) => m.group === 'control');
      const restricted = [
        ...new Set(
          [...r.exportMeasures, ...controls]
            .map((m) => m.geography)
            .filter((g) => g && g !== 'ERGA OMNES')
        ),
      ];

      return [
        r.input,
        r.code,
        'Resolved',
        r.description,
        r.declarable,
        r.thirdCountryDuty,
        r.vatRate,
        r.exportMeasures.length,
        controls.length,
        restricted.join('; '),
        r.hierarchy.map((h) => h.description).join(' > '),
        r.retrievedAt,
      ];
    }

    if (r.kind === 'intermediate') {
      return [
        r.input,
        r.code,
        'Not declarable',
        r.description,
        false,
        '',
        '',
        '',
        '',
        '',
        r.ancestors.map((a) => a.description).join(' > '),
        r.retrievedAt,
      ];
    }

    return [r.input, r.code, 'Error', r.reason, '', '', '', '', '', '', '', r.retrievedAt];
  });

  return toCsv(headers, rows);
}

const GROUP_LABEL: Record<string, string> = {
  duty: 'Duty',
  vat: 'VAT',
  control: 'Control',
  other: 'Other',
};

/**
 * One row per measure condition, across both import and export measures.
 * Measures with no conditions still get a row, so duty and VAT rates appear.
 */
export function buildDetailCsv(results: LookupResult[]): string {
  const headers = [
    'Code',
    'Description',
    'Direction',
    'Group',
    'Measure type',
    'Measure type ID',
    'Series',
    'Rate',
    'Country',
    'Excluded countries',
    'Measure start',
    'Measure end',
    'Condition code',
    'Condition',
    'Document code',
    'Requirement',
    'Action',
    'Legal acts',
    'Footnotes',
    'Retrieved at',
  ];

  const rows: (string | number | boolean | null)[][] = [];

  const addMeasure = (
    code: string,
    description: string,
    retrievedAt: string,
    m: ParsedMeasure
  ) => {
    const shared = [
      code,
      description,
      m.direction,
      GROUP_LABEL[m.group] ?? m.group,
      m.measureType,
      m.measureTypeId,
      m.series,
      m.dutyRate,
      m.geography,
      m.excludedCountries.join('; '),
      m.startDate ?? '',
      m.endDate ?? '',
    ];
    const trailing = [
      m.legalActs.map((a) => a.code).join('; '),
      m.footnotes.map((f) => f.code).join('; '),
      retrievedAt,
    ];

    if (m.conditions.length === 0) {
      rows.push([...shared, '', '', '', '', '', ...trailing]);
      return;
    }

    for (const c of m.conditions) {
      rows.push([
        ...shared,
        c.conditionCode,
        c.condition,
        c.documentCode,
        c.requirement,
        c.action,
        ...trailing,
      ]);
    }
  };

  for (const r of results) {
    if (r.kind !== 'commodity') continue;
    for (const m of [...r.exportMeasures, ...r.importMeasures]) {
      addMeasure(r.code, r.description, r.retrievedAt, m);
    }
  }

  return toCsv(headers, rows);
}