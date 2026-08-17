import type { HierarchyNode } from './hierarchy';
import type { ParsedMeasure } from './measures';
import type { TreeNode } from './headingTree';

/** A code that resolved to a declarable commodity. */
export interface CommodityResult {
  kind: 'commodity';
  input: string;
  code: string;
  description: string;
  declarable: boolean;
  hierarchy: HierarchyNode[];
  exportMeasures: ParsedMeasure[];
  importMeasures: ParsedMeasure[];
  vatRate: string;
  thirdCountryDuty: string;
  /** Set when this replaced a non-declarable code in the list. */
  replacedFrom?: string;
  retrievedAt: string;
}

/** A code that exists in the tariff but is not declarable. */
export interface IntermediateResult {
  kind: 'intermediate';
  input: string;
  code: string;
  description: string;
  ancestors: TreeNode[];
  declarableChildren: TreeNode[];
  replacedFrom?: string;
  retrievedAt: string;
}

/** A code that could not be resolved. */
export interface ErrorResult {
  kind: 'error';
  input: string;
  code: string;
  reason: string;
  replacedFrom?: string;
  retrievedAt: string;
}

export type LookupResult = CommodityResult | IntermediateResult | ErrorResult;