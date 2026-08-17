import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseHierarchy } from '../src/domain/hierarchy.ts';

const doc = JSON.parse(
  readFileSync('tests/fixtures/commodity-declarable-10digit.json', 'utf-8')
);

describe('parseHierarchy', () => {
  const nodes = parseHierarchy(doc);

  it('starts with a Section and ends with the Commodity', () => {
    expect(nodes[0].level).toBe('Section');
    expect(nodes[nodes.length - 1].level).toBe('Commodity');
  });

  it('ends on the requested code', () => {
    expect(nodes[nodes.length - 1].code).toBe('4202929110');
  });

  it('includes both duplicate-id ancestors as separate rows', () => {
    const dupes = nodes.filter((n) => n.code === '4202929100');
    expect(dupes).toHaveLength(2);
  });

  it('orders ancestors by increasing indent', () => {
    const indents = nodes
      .filter((n) => n.level === 'Subheading')
      .map((n) => n.indents ?? 0);
    const ascending = [...indents].sort((a, b) => a - b);
    expect(indents).toEqual(ascending);
  });

  it('never leaves a description containing HTML tags', () => {
    for (const n of nodes) {
      expect(n.description).not.toMatch(/<[a-z/]/i);
    }
  });
});