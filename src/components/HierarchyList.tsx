import type { HierarchyNode } from '../domain/hierarchy';

/**
 * The printed tariff marks subheading depth with leading em dashes.
 * Reproducing that convention makes depth readable without indentation.
 */
function dashes(node: HierarchyNode): string {
  if (node.level === 'Section') return '';
  if (node.level === 'Chapter') return '—';
  if (node.level === 'Heading') return '——';
  return '—'.repeat((node.indents ?? 0) + 2);
}

export function HierarchyList({ nodes }: { nodes: HierarchyNode[] }) {
  return (
    <ul className="ladder">
      {nodes.map((node, i) => (
        <li key={`${node.level}-${node.code}-${i}`}>
          <span className="rung-dash">{dashes(node)}</span>
          <span className="rung-code">{node.code}</span>
          <span className="rung-desc">{node.description}</span>
        </li>
      ))}
    </ul>
  );
}