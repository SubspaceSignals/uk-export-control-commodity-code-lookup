import { describe, it, expect } from 'vitest';
import { validateCode } from '../src/domain/validate';

describe('validateCode', () => {
  it('accepts a 10-digit code', () => {
    const r = validateCode('4202929110');
    expect(r).toEqual({ ok: true, code: '4202929110', original: '4202929110' });
  });

  it('pads an 8-digit code to 10', () => {
    const r = validateCode('84212300');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.code).toBe('8421230000');
  });

  it('strips dots and spaces', () => {
    const r = validateCode(' 4202.92.91.10 ');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.code).toBe('4202929110');
  });

  it('rejects a 7-digit code', () => {
    const r = validateCode('3061100');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toContain('8 or 10');
  });

  it('rejects letters', () => {
    const r = validateCode('42029291AB');
    expect(r.ok).toBe(false);
  });

  it('rejects empty input', () => {
    expect(validateCode('   ').ok).toBe(false);
  });
});