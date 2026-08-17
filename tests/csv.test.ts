import { describe, it, expect } from 'vitest';
import { buildSummaryCsv, buildDetailCsv } from '../src/export/csv';
import type { LookupResult, CommodityResult } from '../src/domain/results';

const AT = '2026-08-17T10:00:00.000Z';

const commodity: CommodityResult = {
  kind: 'commodity',
  input: '4202.92.91.10',
  code: '4202929110',
  description: 'Hand-made',
  declarable: true,
  hierarchy: [
    { level: 'Section', code: 'VIII', description: 'Raw hides' },
    { level: 'Commodity', code: '4202929110', description: 'Hand-made' },
  ],
  exportMeasures: [
{
      id: '20222970',
      direction: 'export',
      group: 'control',
      measureType: 'Export control - CITES',
      measureTypeId: '715',
      seriesId: 'B',
      series: 'Subject to conditions',
      dutyRate: '',
      isVat: false,
      isExcise: false,
      geography: 'ERGA OMNES',
      geographyId: '1011',
      excludedCountries: [],
      startDate: '2025-02-01T00:00:00.000Z',
      endDate: null,
      conditions: [
        {
          conditionCode: 'B',
          condition: 'B: Presentation of a certificate',
          documentCode: 'C400',
          requirement: 'Other certificates',
          action: 'Export allowed',
          conditionClass: 'document',
        },
        {
          conditionCode: 'B',
          condition: 'B: Presentation of a certificate',
          documentCode: 'Y900',
          requirement: 'Goods not covered',
          action: 'Export allowed',
          conditionClass: 'document',
        },
      ],
      legalActs: [
        { code: '2021 No. 54', description: 'CITES Regs', url: 'https://x' },
      ],
      footnotes: [],
    },
  ],
    importMeasures: [],
    vatRate: '20.00 %',
    thirdCountryDuty: '2.00 %',
  retrievedAt: AT,
};

const intermediate: LookupResult = {
  kind: 'intermediate',
  input: '84212300',
  code: '8421230000',
  description: 'Oil or petrol filters',
  ancestors: [],
  declarableChildren: [],
  retrievedAt: AT,
};

const failed: LookupResult = {
  kind: 'error',
  input: 'abc',
  code: '',
  reason: 'Must contain digits only',
  retrievedAt: AT,
};

describe('buildSummaryCsv', () => {
  const csv = buildSummaryCsv([commodity, intermediate, failed]);
  const lines = csv.split('\r\n').filter(Boolean);

  it('starts with a UTF-8 BOM', () => {
    expect(csv.charCodeAt(0)).toBe(0xfeff);
  });

  it('uses CRLF line endings', () => {
    expect(csv).toContain('\r\n');
  });

  it('writes one row per result plus a header', () => {
    expect(lines).toHaveLength(4);
  });

  it('labels each status', () => {
    expect(lines[1]).toContain('"Resolved"');
    expect(lines[2]).toContain('"Not declarable"');
    expect(lines[3]).toContain('"Error"');
  });

  it('records the retrieval timestamp on every row', () => {
    for (const line of lines.slice(1)) {
      expect(line).toContain(AT);
    }
  });
});

describe('buildDetailCsv', () => {
  const csv = buildDetailCsv([commodity, intermediate, failed]);
  const lines = csv.split('\r\n').filter(Boolean);

  it('writes one row per condition', () => {
    expect(lines).toHaveLength(3);
  });

  it('includes document codes', () => {
    expect(csv).toContain('"C400"');
    expect(csv).toContain('"Y900"');
  });

  it('repeats commodity details across rows', () => {
    expect(lines[1]).toContain('"4202929110"');
    expect(lines[2]).toContain('"4202929110"');
  });

  it('skips non-commodity results', () => {
    expect(csv).not.toContain('8421230000');
  });
});

describe('CSV escaping', () => {
it('doubles internal quotes', () => {
    const tricky: CommodityResult = {
      ...commodity,
      description: 'He said "hello"',
    };
    expect(buildSummaryCsv([tricky])).toContain('"He said ""hello"""');
  });

  it('keeps commas inside quoted cells', () => {
    const tricky: CommodityResult = {
      ...commodity,
      description: 'Bags, cases and holders',
    };
    const csv = buildSummaryCsv([tricky]);
    expect(csv).toContain('"Bags, cases and holders"');
  });

  it('renders a measure with no conditions as a single row', () => {
    const noConditions: CommodityResult = {
      ...commodity,
      exportMeasures: [{ ...commodity.exportMeasures[0], conditions: [] }],
    };
    const lines = buildDetailCsv([noConditions]).split('\r\n').filter(Boolean);
    expect(lines).toHaveLength(2);
  });
});