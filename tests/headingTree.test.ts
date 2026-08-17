import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { extractNodes, findInHeadingTree } from '../src/domain/headingTree';

const h8421 = JSON.parse(
  readFileSync('tests/fixtures/heading-8421.json', 'utf-8')
);
const h7318 = JSON.parse(
  readFileSync('tests/fixtures/heading-7318.json', 'utf-8')
);

describe('extractNodes', () => {
  it('reads every commodity in the heading', () => {
    expect(extractNodes(h8421)).toHaveLength(47);
    expect(extractNodes(h7318)).toHaveLength(130);
  });

  it('gives every node a sid', () => {
    for (const n of extractNodes(h8421)) {
      expect(typeof n.sid).toBe('number');
    }
  });
});

describe('findInHeadingTree - the non-declarable 8-digit case', () => {
  const result = findInHeadingTree(h8421, '8421230000');

  it('finds the node', () => {
    expect(result.node).not.toBeNull();
  });

  it('confirms it is not declarable', () => {
    expect(result.node!.declarable).toBe(false);
  });

  it('finds its two declarable children', () => {
    const codes = result.declarableChildren.map((c) => c.code);
    expect(codes).toEqual(['8421230010', '8421230090']);
  });

  it('builds an ancestor chain ending at the immediate parent', () => {
    expect(result.ancestors.length).toBeGreaterThan(0);
    const last = result.ancestors[result.ancestors.length - 1];
    expect(last.sid).toBe(result.node!.parentSid);
  });

  it('orders ancestors outermost first', () => {
    const indents = result.ancestors.map((a) => a.indents);
    expect(indents).toEqual([...indents].sort((a, b) => a - b));
  });
});

describe('findInHeadingTree - duplicate item ids', () => {
  it('picks the suffix-80 node, not the first match', () => {
    const result = findInHeadingTree(h8421, '8421110000');
    expect(result.node!.suffix).toBe('80');
    expect(result.node!.declarable).toBe(true);
    expect(result.node!.description).toBe('Cream separators');
  });

  it('does the same for 8421210000', () => {
    const result = findInHeadingTree(h8421, '8421210000');
    expect(result.node!.suffix).toBe('80');
    expect(result.node!.indents).toBe(2);
  });
});

describe('findInHeadingTree - declarable leaf', () => {
  const result = findInHeadingTree(h8421, '8421120000');

  it('is declarable with no children', () => {
    expect(result.node!.declarable).toBe(true);
    expect(result.declarableChildren).toHaveLength(0);
  });
});

describe('findInHeadingTree - missing code', () => {
  const result = findInHeadingTree(h8421, '8421999999');

  it('returns a null node rather than throwing', () => {
    expect(result.node).toBeNull();
    expect(result.ancestors).toEqual([]);
    expect(result.declarableChildren).toEqual([]);
  });
});

describe('findInHeadingTree - deeper tree', () => {
  it('handles a heading with 130 nodes', () => {
    const result = findInHeadingTree(h7318, '7318121000');
    expect(result.node).not.toBeNull();
    for (const c of result.declarableChildren) {
      expect(c.declarable).toBe(true);
    }
  });
});