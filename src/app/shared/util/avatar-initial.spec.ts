import { describe, expect, it } from 'vitest';
import { avatarInitial } from './avatar-initial';

/**
 * Shown wherever a photo or logo is missing — a leadership member without a portrait, a partner
 * without a logo in the home marquee. Two features depend on it, so it is tested once here.
 */
describe('avatarInitial', () => {
  it('takes the first letter of a plain Arabic name', () => {
    expect(avatarInitial('سارة العتيبي')).toBe('س');
  });

  it('takes the first letter of a plain English name', () => {
    expect(avatarInitial('Sara Al-Otaibi')).toBe('S');
  });

  it.each(['د. سارة', 'أ. سارة', 'م. سارة'])('strips the Arabic honorific in %s', (name) => {
    expect(avatarInitial(name)).toBe('س');
  });

  it.each(['Dr. Sara', 'Eng. Sara'])('strips the English honorific in %s', (name) => {
    expect(avatarInitial(name)).toBe('S');
  });

  it('does not collapse every doctor onto the same initial', () => {
    // The whole point of stripping: without it both of these return 'د'.
    expect(avatarInitial('د. سارة')).not.toBe(avatarInitial('د. محمد'));
  });

  it('returns an empty string rather than throwing on an empty name', () => {
    expect(avatarInitial('')).toBe('');
    expect(avatarInitial('   ')).toBe('');
  });
});
