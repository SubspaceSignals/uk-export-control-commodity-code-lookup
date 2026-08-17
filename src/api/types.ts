/** A pointer to a resource: type + id together are the unique key. */
export interface ResourceIdentifier {
  type: string;
  id: string;
}

/** A relationship: to-one (or null), or to-many (possibly empty). */
export interface Relationship {
  data?: ResourceIdentifier | ResourceIdentifier[] | null;
}

/** Any resource in the document. Attributes vary by type. */
export interface ResourceObject<A = Record<string, unknown>> {
  type: string;
  id: string;
  attributes: A;
  relationships?: Record<string, Relationship | undefined>;
}

/** A full response: primary data plus the flat `included` array. */
export interface JsonApiDocument<A = Record<string, unknown>> {
  data: ResourceObject<A>;
  included?: ResourceObject[];
}

/** An error entry. Every field is optional per JSON:API. */
export interface JsonApiError {
  status?: string;
  code?: string;
  title?: string;
  detail?: string;
}

export interface JsonApiErrorDocument {
  errors: JsonApiError[];
}

/** Attributes on a commodity node. Not all appear in every context. */
export interface CommodityAttributes {
  goods_nomenclature_item_id: string;
  goods_nomenclature_sid?: number;
  parent_sid?: number | null;
  producline_suffix?: string;
  productline_suffix?: string;
  number_indents?: number;
  description?: string;
  description_plain?: string;
  formatted_description?: string;
  declarable?: boolean;
  leaf?: boolean;
  validity_start_date?: string | null;
  validity_end_date?: string | null;
  basic_duty_rate?: string | null;
}

export interface SectionAttributes {
  title?: string;
  numeral?: string;
  position?: number;
}

export interface ChapterAttributes {
  goods_nomenclature_item_id?: string;
  description?: string;
  formatted_description?: string;
}

export interface HeadingAttributes {
  goods_nomenclature_item_id?: string;
  description?: string;
  formatted_description?: string;
  description_plain?: string;
}

/** Index every included resource by "type:id" — its unique key. */
export function buildIncludedMap(
  doc: { included?: ResourceObject[] }
): Map<string, ResourceObject> {
  const map = new Map<string, ResourceObject>();
  for (const item of doc.included ?? []) {
    map.set(`${item.type}:${item.id}`, item);
  }
  return map;
}

/** Follow a to-one relationship. Returns undefined if absent, null, or unresolvable. */
export function resolveOne<A>(
  map: Map<string, ResourceObject>,
  rel: Relationship | undefined
): ResourceObject<A> | undefined {
  const ref = rel?.data;
  if (!ref || Array.isArray(ref)) return undefined;
  return map.get(`${ref.type}:${ref.id}`) as ResourceObject<A> | undefined;
}

/** Follow a to-many relationship. Drops any reference that isn't in `included`. */
export function resolveMany<A>(
  map: Map<string, ResourceObject>,
  rel: Relationship | undefined
): ResourceObject<A>[] {
  const refs = rel?.data;
  if (!Array.isArray(refs)) return [];
  return refs
    .map((r) => map.get(`${r.type}:${r.id}`))
    .filter((x): x is ResourceObject => x !== undefined) as ResourceObject<A>[];
}

export interface MeasureAttributes {
  id?: number;
  origin?: string;
  import?: boolean;
  export?: boolean;
  vat?: boolean;
  excise?: boolean;
  effective_start_date?: string | null;
  effective_end_date?: string | null;
  universal_waiver_applies?: boolean;
}

export interface MeasureTypeAttributes {
  id?: string;
  description?: string;
  measure_type_series_id?: string;
  measure_type_series_description?: string;
}

export interface GeographicalAreaAttributes {
  id?: string;
  geographical_area_id?: string;
  description?: string;
}

export interface LegalActAttributes {
  regulation_code?: string;
  regulation_url?: string;
  description?: string;
  validity_start_date?: string | null;
}

export interface MeasureConditionAttributes {
  condition?: string;
  condition_code?: string;
  document_code?: string;
  requirement?: string;
  action?: string;
  action_code?: string;
  certificate_description?: string;
  measure_condition_class?: string;
  guidance_cds?: string;
}

export interface FootnoteAttributes {
  code?: string;
  description?: string;
  formatted_description?: string;
}

/** A heading response: the heading itself, with all its commodities in `included`. */
export interface HeadingDocument {
  data: ResourceObject<HeadingAttributes>;
  included?: ResourceObject[];
}
export interface DutyExpressionAttributes {
  base?: string;
  formatted_base?: string;
  verbose_duty?: string;
}