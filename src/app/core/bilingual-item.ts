/**
 * One bilingual row in an editable list stored under a Setting key — volunteering areas
 * (`volunteer.areas`), membership benefits (`membership.benefits`), and anything similar added
 * later.
 *
 * `Setting.value` is a Json column, and the admin write DTO validates it with `@IsObject()`, which
 * class-validator refuses for a bare array — so these are always stored wrapped as
 * `{ items: [...] }`. No table, no migration.
 *
 * In core rather than beside either feature because both a core data service and a shared UI
 * component need it, and shared may not import from features.
 */
export interface BilingualItem {
  ar: string;
  en: string;
}

/** The `{ items: [...] }` envelope as it comes back from GET /settings. */
export interface BilingualItemSetting {
  items?: BilingualItem[];
}

/** Reads one such setting defensively — an unset key, a wrong shape or a blank Arabic label all
 *  collapse to "no items", which every consumer already treats as an empty list. */
export function readBilingualItems(entry: BilingualItemSetting | undefined): BilingualItem[] {
  return Array.isArray(entry?.items) ? entry.items.filter((item) => item?.ar?.trim()) : [];
}
