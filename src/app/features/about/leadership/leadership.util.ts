/**
 * Pure helpers behind /about/leadership, extracted so they can be unit-tested directly. The org
 * chart that used to be derived here from the leadership-type tree (`orgCharts`) was replaced in
 * CR-01 FE-5 by the job-title chart (`GET /job-titles/chart`, shared/ui/org-chart).
 */

/**
 * The admin stores and displays Saudi numbers grouped as `05X XXX XXXX` (F-21), but a `tel:` URI
 * takes no spaces — `tel:010 083 8383` is not a valid URI and dialers are free to reject it.
 * Display keeps the grouping; only the href is stripped.
 */
export function telHref(phone: string): string {
  return `tel:${phone.replace(/\s+/g, '')}`;
}

/** A member's title: the linked job title's own name when there is one (CR-01 FE-5), else the
 *  legacy free-text title. English falls back to Arabic inside `pick`. */
export function memberTitle(
  member: { titleAr: string; titleEn: string | null; jobTitle?: { nameAr: string; nameEn: string | null } | null },
  pick: (ar: string, en?: string | null) => string,
): string {
  return member.jobTitle ? pick(member.jobTitle.nameAr, member.jobTitle.nameEn) : pick(member.titleAr, member.titleEn);
}
