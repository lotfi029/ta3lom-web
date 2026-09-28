import { describe, expect, it } from 'vitest';
import { memberTitle, telHref } from './leadership.util';

/**
 * The org chart that used to be derived from the leadership-type tree (`orgCharts`) is gone:
 * CR-01 FE-5 draws the job-title chart instead (shared/util/chart-forest.spec.ts and
 * shared/ui/org-chart). What stays here is pure and cheap to pin directly.
 */
describe('memberTitle', () => {
  const ar = (a: string) => a;
  const en = (a: string, e?: string | null) => e?.trim() || a;

  it('prefers the linked job title', () => {
    const member = { titleAr: 'نص قديم', titleEn: null, jobTitle: { nameAr: 'المدير التنفيذي', nameEn: 'Executive Director' } };
    expect(memberTitle(member, ar)).toBe('المدير التنفيذي');
    expect(memberTitle(member, en)).toBe('Executive Director');
  });

  it('falls back to the legacy title while unlinked, and English to Arabic', () => {
    expect(memberTitle({ titleAr: 'منسقة برامج', titleEn: null, jobTitle: null }, en)).toBe('منسقة برامج');
    expect(memberTitle({ titleAr: 'عضو', titleEn: 'Member' }, en)).toBe('Member');
  });
});

describe('telHref', () => {
  it('strips the display grouping so the URI is valid', () => {
    // `tel:010 083 8383` is not a valid URI — spaces are not permitted in the scheme's payload.
    expect(telHref('010 083 8383')).toBe('tel:0100838383');
  });

  it('leaves an already-compact number alone', () => {
    expect(telHref('0100838383')).toBe('tel:0100838383');
  });
});
