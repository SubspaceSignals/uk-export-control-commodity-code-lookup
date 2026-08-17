import { getCommodity, getHeading } from './cache';
import { TariffApiError } from './client';
import { validateCode } from '../domain/validate';
import { parseHierarchy } from '../domain/hierarchy';
import {
  parseExportMeasures,
  parseImportMeasures,
  findVatRate,
  findThirdCountryDuty,
} from '../domain/measures';
import { findInHeadingTree } from '../domain/headingTree';
import type { LookupResult } from '../domain/results';

/** Resolve one user-entered code to a result, never throwing. */
export async function lookupCode(
  input: string,
  signal?: AbortSignal,
  replacedFrom?: string
): Promise<LookupResult> {
  const retrievedAt = new Date().toISOString();
  const validated = validateCode(input);

  if (!validated.ok) {
    return {
      kind: 'error',
      input: validated.original,
      code: '',
      reason: validated.reason,
      replacedFrom,
      retrievedAt,
    };
  }

  const code = validated.code;

  try {
    const doc = await getCommodity(code, signal);
    const importMeasures = parseImportMeasures(doc);

    return {
      kind: 'commodity',
      input: validated.original,
      code,
      description:
        doc.data.attributes.description_plain ??
        doc.data.attributes.description ??
        '',
      declarable: doc.data.attributes.declarable === true,
      hierarchy: parseHierarchy(doc),
      exportMeasures: parseExportMeasures(doc),
      importMeasures,
      vatRate: findVatRate(importMeasures),
      thirdCountryDuty: findThirdCountryDuty(importMeasures),
      replacedFrom,
      retrievedAt,
    };
  } catch (err) {
    if (err instanceof TariffApiError && err.notFound) {
      return await fallbackToHeading(
        validated.original,
        code,
        retrievedAt,
        signal,
        replacedFrom
      );
    }

    return {
      kind: 'error',
      input: validated.original,
      code,
      reason: err instanceof Error ? err.message : 'Unexpected error',
      replacedFrom,
      retrievedAt,
    };
  }
}

/**
 * A commodity 404 does not mean the code is unknown. It often means the code
 * exists as a classification line but is not declarable, so it has no
 * commodity record. The heading tree tells us which it is.
 */
async function fallbackToHeading(
  input: string,
  code: string,
  retrievedAt: string,
  signal?: AbortSignal,
  replacedFrom?: string
): Promise<LookupResult> {
  try {
    const heading = await getHeading(code.slice(0, 4), signal);
    const found = findInHeadingTree(heading, code);

    if (!found.node) {
      return {
        kind: 'error',
        input,
        code,
        reason: 'Not found in the tariff',
        replacedFrom,
        retrievedAt,
      };
    }

    return {
      kind: 'intermediate',
      input,
      code,
      description: found.node.description,
      ancestors: found.ancestors,
      declarableChildren: found.declarableChildren,
      replacedFrom,
      retrievedAt,
    };
  } catch (err) {
    return {
      kind: 'error',
      input,
      code,
      reason: err instanceof Error ? err.message : 'Unexpected error',
      replacedFrom,
      retrievedAt,
    };
  }
}