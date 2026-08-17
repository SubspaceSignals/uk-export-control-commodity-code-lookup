import {
  buildIncludedMap,
  type CommodityAttributes,
  type HeadingDocument,
} from '../api/types';

export interface TreeNode {
  sid: number;
  parentSid: number | null;
  code: string;
  suffix: string;
  indents: number;
  description: string;
  declarable: boolean;
  leaf: boolean;
}

export interface HeadingLookup {
  /** The node matching the requested code, if found. */
  node: TreeNode | null;
  /** Its ancestors, outermost first. */
  ancestors: TreeNode[];
  /** Declarable descendants, in tariff order. */
  declarableChildren: TreeNode[];
}

/** Read every commodity in a heading response into a flat list of nodes. */
export function extractNodes(doc: HeadingDocument): TreeNode[] {
  const map = buildIncludedMap(doc);
  const nodes: TreeNode[] = [];

  for (const item of map.values()) {
    if (item.type !== 'commodity') continue;
    const a = item.attributes as unknown as CommodityAttributes;
    if (a.goods_nomenclature_sid === undefined) continue;

    nodes.push({
      sid: a.goods_nomenclature_sid,
      parentSid: a.parent_sid ?? null,
      code: a.goods_nomenclature_item_id,
      suffix: a.producline_suffix ?? a.productline_suffix ?? '',
      indents: a.number_indents ?? 0,
      description: a.description_plain ?? a.description ?? '',
      declarable: a.declarable === true,
      leaf: a.leaf === true,
    });
  }

  return nodes;
}

/**
 * Find a code within a heading tree and describe its position.
 *
 * Codes are not unique: the same goods_nomenclature_item_id can appear as an
 * intermediate line (suffix 10/20) and as a real classification line
 * (suffix 80). We always take the suffix-80 node, since that is the one the
 * tariff treats as the commodity.
 */
export function findInHeadingTree(
  doc: HeadingDocument,
  code10: string
): HeadingLookup {
  const nodes = extractNodes(doc);

  const matches = nodes.filter((n) => n.code === code10);
  const node =
    matches.find((n) => n.suffix === '80') ?? matches[0] ?? null;

  if (!node) {
    return { node: null, ancestors: [], declarableChildren: [] };
  }

  return {
    node,
    ancestors: collectAncestors(nodes, node),
    declarableChildren: collectDeclarableDescendants(nodes, node),
  };
}

/** Walk parent_sid links upward. Outermost ancestor first. */
function collectAncestors(nodes: TreeNode[], node: TreeNode): TreeNode[] {
  const bySid = new Map(nodes.map((n) => [n.sid, n]));
  const chain: TreeNode[] = [];
  const seen = new Set<number>([node.sid]);

  let current = node.parentSid;
  while (current !== null && !seen.has(current)) {
    const parent = bySid.get(current);
    if (!parent) break;
    chain.push(parent);
    seen.add(parent.sid);
    current = parent.parentSid;
  }

  return chain.reverse();
}

/** Every declarable node beneath this one, in tariff order. */
function collectDeclarableDescendants(
  nodes: TreeNode[],
  node: TreeNode
): TreeNode[] {
  const byParent = new Map<number, TreeNode[]>();
  for (const n of nodes) {
    if (n.parentSid === null) continue;
    const siblings = byParent.get(n.parentSid) ?? [];
    siblings.push(n);
    byParent.set(n.parentSid, siblings);
  }

  const found: TreeNode[] = [];
  const stack = [node];
  const seen = new Set<number>();

  while (stack.length > 0) {
    const current = stack.pop()!;
    if (seen.has(current.sid)) continue;
    seen.add(current.sid);

    if (current.sid !== node.sid && current.declarable) {
      found.push(current);
    }

    const children = byParent.get(current.sid) ?? [];
    stack.push(...children);
  }

  return found.sort((a, b) => a.code.localeCompare(b.code));
}