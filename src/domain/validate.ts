export type ValidationResult =
  | { ok: true; code: string; original: string }
  | { ok: false; original: string; reason: string };

export function validateCode(input: string): ValidationResult {
  const original = input.trim();
  const cleaned = original.replace(/[.\s]/g, '');

  if (cleaned.length === 0) {
    return { ok: false, original, reason: 'Empty code' };
  }

  if (!/^\d+$/.test(cleaned)) {
    return { ok: false, original, reason: 'Must contain digits only' };
  }

  if (cleaned.length === 10) {
    return { ok: true, code: cleaned, original };
  }

  if (cleaned.length === 8) {
    return { ok: true, code: cleaned + '00', original };
  }

  return {
    ok: false,
    original,
    reason: `Must be 8 or 10 digits (got ${cleaned.length})`,
  };
}