import {
  buildIncludedMap,
  resolveOne,
  resolveMany,
  type ResourceObject,
  type JsonApiDocument,
  type CommodityAttributes,
  type MeasureAttributes,
  type MeasureTypeAttributes,
  type GeographicalAreaAttributes,
  type LegalActAttributes,
  type MeasureConditionAttributes,
  type FootnoteAttributes,
  type DutyExpressionAttributes
} from '../api/types';
import { stripHtml } from './text';

export interface ParsedCondition {
  conditionCode: string;
  condition: string;
  documentCode: string;
  requirement: string;
  action: string;
  conditionClass: string;
}

export interface ParsedLegalAct {
  code: string;
  description: string;
  url: string;
}

export interface ParsedFootnote {
  code: string;
  description: string;
}

/**
 * The tariff groups measure types into series. These are the four that
 * appear on commodity records:
 *   C  applicable duty        P  VAT
 *   J  countervailing charge  B  subject to conditions (controls)
 */
export type MeasureGroup = 'duty' | 'vat' | 'control' | 'other';

export interface ParsedMeasure {
  id: string;
  direction: 'import' | 'export';
  group: MeasureGroup;
  measureType: string;
  measureTypeId: string;
  seriesId: string;
  series: string;
  dutyRate: string;
  isVat: boolean;
  isExcise: boolean;
  geography: string;
  geographyId: string;
  excludedCountries: string[];
  startDate: string | null;
  endDate: string | null;
  conditions: ParsedCondition[];
  legalActs: ParsedLegalAct[];
  footnotes: ParsedFootnote[];
}

function groupFor(seriesId: string, isVat: boolean): MeasureGroup {
  if (isVat || seriesId === 'P') return 'vat';
  if (seriesId === 'C' || seriesId === 'J') return 'duty';
  if (seriesId === 'B') return 'control';
  return 'other';
}

export function parseExportMeasures(
  doc: JsonApiDocument<CommodityAttributes>
): ParsedMeasure[] {
  const map = buildIncludedMap(doc);
  return resolveMany<MeasureAttributes>(
    map,
    doc.data.relationships?.export_measures
  ).map((m) => parseMeasure(map, m, 'export'));
}

export function parseImportMeasures(
  doc: JsonApiDocument<CommodityAttributes>
): ParsedMeasure[] {
  const map = buildIncludedMap(doc);
  return resolveMany<MeasureAttributes>(
    map,
    doc.data.relationships?.import_measures
  ).map((m) => parseMeasure(map, m, 'import'));
}

/** The headline VAT rate, if one applies. */
export function findVatRate(measures: ParsedMeasure[]): string {
  return measures.find((m) => m.group === 'vat')?.dutyRate ?? '';
}

/** The third country duty — the rate applied absent any preference. */
export function findThirdCountryDuty(measures: ParsedMeasure[]): string {
  return (
    measures.find((m) => m.measureType === 'Third country duty')?.dutyRate ?? ''
  );
}

function parseMeasure(
  map: Map<string, ResourceObject>,
  m: ResourceObject<MeasureAttributes>,
  direction: 'import' | 'export'
): ParsedMeasure {
  const rels = m.relationships;

  const type = resolveOne<MeasureTypeAttributes>(map, rels?.measure_type);
  const geo = resolveOne<GeographicalAreaAttributes>(map, rels?.geographical_area);
  const duty = resolveOne<DutyExpressionAttributes>(map, rels?.duty_expression);

  const excluded = resolveMany<GeographicalAreaAttributes>(
    map,
    rels?.excluded_countries
  ).map((g) => g.attributes.description ?? g.attributes.geographical_area_id ?? '');

  const conditions = resolveMany<MeasureConditionAttributes>(
    map,
    rels?.measure_conditions
  ).map((c) => ({
    conditionCode: c.attributes.condition_code ?? '',
    condition: stripHtml(c.attributes.condition ?? ''),
    documentCode: c.attributes.document_code ?? '',
    requirement: stripHtml(c.attributes.requirement ?? ''),
    action: stripHtml(c.attributes.action ?? ''),
    conditionClass: c.attributes.measure_condition_class ?? '',
  }));

  const legalActs = resolveMany<LegalActAttributes>(map, rels?.legal_acts).map(
    (a) => ({
      code: a.attributes.regulation_code ?? '',
      description: stripHtml(a.attributes.description ?? ''),
      url: a.attributes.regulation_url ?? '',
    })
  );

  const footnotes = resolveMany<FootnoteAttributes>(map, rels?.footnotes).map(
    (f) => ({
      code: f.attributes.code ?? '',
      description: stripHtml(
        f.attributes.description ?? f.attributes.formatted_description ?? ''
      ),
    })
  );

  const seriesId = type?.attributes.measure_type_series_id ?? '';
  const isVat = m.attributes.vat === true;

  return {
    id: m.id,
    direction,
    group: groupFor(seriesId, isVat),
    measureType: type?.attributes.description ?? 'Unknown measure type',
    measureTypeId: type?.attributes.id ?? '',
    seriesId,
    series: type?.attributes.measure_type_series_description ?? '',
    dutyRate: (duty?.attributes.base ?? '').trim(),
    isVat,
    isExcise: m.attributes.excise === true,
    geography: geo?.attributes.description ?? '',
    geographyId: geo?.attributes.geographical_area_id ?? '',
    excludedCountries: excluded,
    startDate: m.attributes.effective_start_date ?? null,
    endDate: m.attributes.effective_end_date ?? null,
    conditions,
    legalActs,
    footnotes,
  };
}
