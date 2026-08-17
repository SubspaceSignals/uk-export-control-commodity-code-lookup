import {
  buildIncludedMap,
  resolveOne,
  resolveMany,
  type JsonApiDocument,
  type CommodityAttributes,
  type SectionAttributes,
  type ChapterAttributes,
  type HeadingAttributes,
} from '../api/types';

export interface HierarchyNode {
  level: 'Section' | 'Chapter' | 'Heading' | 'Subheading' | 'Commodity';
  code: string;
  description: string;
  indents?: number;
}

/** Prefer the API's pre-stripped description; fall back to the raw one. */
function describe(attrs: {
  description_plain?: string;
  description?: string;
}): string {
  return attrs.description_plain ?? attrs.description ?? '';
}

export function parseHierarchy(
  doc: JsonApiDocument<CommodityAttributes>
): HierarchyNode[] {
  const map = buildIncludedMap(doc);
  const rels = doc.data.relationships;
  const nodes: HierarchyNode[] = [];

  const section = resolveOne<SectionAttributes>(map, rels?.section);
  if (section) {
    nodes.push({
      level: 'Section',
      code: section.attributes.numeral ?? '',
      description: section.attributes.title ?? '',
    });
  }

  const chapter = resolveOne<ChapterAttributes>(map, rels?.chapter);
  if (chapter) {
    nodes.push({
      level: 'Chapter',
      code: (chapter.attributes.goods_nomenclature_item_id ?? '').slice(0, 2),
      description: describe(chapter.attributes),
    });
  }

  const heading = resolveOne<HeadingAttributes>(map, rels?.heading);
  if (heading) {
    nodes.push({
      level: 'Heading',
      code: (heading.attributes.goods_nomenclature_item_id ?? '').slice(0, 4),
      description: describe(heading.attributes),
    });
  }

  const ancestors = resolveMany<CommodityAttributes>(map, rels?.ancestors);
  const sorted = [...ancestors].sort(
    (a, b) => (a.attributes.number_indents ?? 0) - (b.attributes.number_indents ?? 0)
  );

  for (const a of sorted) {
    nodes.push({
      level: 'Subheading',
      code: a.attributes.goods_nomenclature_item_id,
      description: describe(a.attributes),
      indents: a.attributes.number_indents,
    });
  }

  nodes.push({
    level: 'Commodity',
    code: doc.data.attributes.goods_nomenclature_item_id,
    description: describe(doc.data.attributes),
    indents: doc.data.attributes.number_indents,
  });

  return nodes;
}