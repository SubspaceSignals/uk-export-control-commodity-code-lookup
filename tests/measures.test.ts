import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseExportMeasures } from '../src/domain/measures';

const doc = JSON.parse(
  readFileSync('tests/fixtures/commodity-declarable-10digit.json', 'utf-8')
);

describe('parseExportMeasures', () => {
  const measures = parseExportMeasures(doc);

  it('marks them as export direction', () => {
    for (const m of measures) {
      expect(m.direction).toBe('export');
    }
  });

  it('finds all four export measures', () => {
    expect(measures).toHaveLength(4);
  });

  it('resolves measure type descriptions', () => {
    const types = measures.map((m) => m.measureType);
    expect(types).toContain('Export control - CITES');
    expect(types).toContain('Restriction on export');
  });

  it('resolves geography', () => {
    const geos = measures.map((m) => m.geography);
    expect(geos).toContain('ERGA OMNES');
    expect(geos).toContain('Russia');
  });

  it('captures document codes on conditions', () => {
    const cites = measures.find((m) => m.measureType === 'Export control - CITES');
    expect(cites).toBeDefined();
    const docCodes = cites!.conditions.map((c) => c.documentCode);
    expect(docCodes).toContain('C400');
  });

  it('captures legal acts with URLs', () => {
    const withActs = measures.filter((m) => m.legalActs.length > 0);
    expect(withActs.length).toBeGreaterThan(0);
    expect(withActs[0].legalActs[0].url).toMatch(/^https:\/\//);
  });

  it('strips HTML from condition text', () => {
    for (const m of measures) {
      for (const c of m.conditions) {
        expect(c.requirement).not.toMatch(/<[a-z/]/i);
        expect(c.condition).not.toMatch(/<[a-z/]/i);
      }
    }
  });

  it('handles measures with no footnotes', () => {
    const cites = measures.find((m) => m.measureType === 'Export control - CITES');
    expect(cites!.footnotes).toHaveLength(0);
  });

  it('returns empty excluded countries rather than undefined', () => {
    for (const m of measures) {
      expect(Array.isArray(m.excludedCountries)).toBe(true);
    }
  });
});
import {
  parseImportMeasures,
  findVatRate,
  findThirdCountryDuty,
} from '../src/domain/measures';

describe('parseImportMeasures', () => {
  const measures = parseImportMeasures(doc);

  it('finds all sixty-five import measures', () => {
    expect(measures).toHaveLength(65);
  });

  it('marks them as import direction', () => {
    for (const m of measures) {
      expect(m.direction).toBe('import');
    }
  });

  it('groups by measure type series', () => {
    const groups = new Set(measures.map((m) => m.group));
    expect(groups.has('duty')).toBe(true);
    expect(groups.has('vat')).toBe(true);
    expect(groups.has('control')).toBe(true);
  });

  it('reads the VAT measure with its rate', () => {
    const vat = measures.filter((m) => m.group === 'vat');
    expect(vat).toHaveLength(1);
    expect(vat[0].isVat).toBe(true);
    expect(vat[0].dutyRate).toBe('20.00 %');
  });

  it('reads the third country duty rate', () => {
    const tcd = measures.filter((m) => m.measureType === 'Third country duty');
    expect(tcd.length).toBeGreaterThan(0);
    expect(tcd.some((m) => m.dutyRate === '2.00 %')).toBe(true);
  });

  it('reads countervailing charges against sanctioned countries', () => {
    const additional = measures.filter(
      (m) => m.measureType === 'Additional duties'
    );
    expect(additional).toHaveLength(2);
    const geos = additional.map((m) => m.geography);
    expect(geos).toContain('Russia');
    expect(geos).toContain('Belarus');
    for (const m of additional) {
      expect(m.dutyRate).toBe('35.00 %');
    }
  });

  it('picks up import controls as the control group', () => {
    const controls = measures.filter((m) => m.group === 'control');
    const types = controls.map((m) => m.measureType);
    expect(types).toContain('Import control - CITES');
    expect(types).toContain('Import control on luxury goods');
  });

  it('finds tariff preferences', () => {
    const prefs = measures.filter((m) => m.measureType === 'Tariff preference');
    expect(prefs.length).toBeGreaterThan(50);
  });
});

describe('rate helpers', () => {
  const importMeasures = parseImportMeasures(doc);

  it('extracts the headline VAT rate', () => {
    expect(findVatRate(importMeasures)).toBe('20.00 %');
  });

  it('extracts the third country duty', () => {
    expect(findThirdCountryDuty(importMeasures)).toBe('2.00 %');
  });

  it('returns empty rather than throwing when a rate is absent', () => {
    expect(findVatRate([])).toBe('');
    expect(findThirdCountryDuty([])).toBe('');
  });
});