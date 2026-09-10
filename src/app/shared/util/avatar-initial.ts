/** Honorifics carry no identifying letter — "د. سارة" initialled as "د" would give every doctor
 *  the same monogram. Stripped before taking the first character. */
const HONORIFIC = /^(?:د\.|أ\.|م\.|Dr\.|Eng\.)\s*/;

/**
 * First letter of a name, for the coloured circle shown where a photo or logo is missing.
 *
 * Lives in `shared/util` rather than beside its first caller because two features need it now —
 * `about/leadership` (a member with no photo) and `home` (a partner with no logo in the marquee).
 * A feature may not import from another feature (the boundaries rule in CLAUDE.md), so the choice
 * was to move it here or copy it; one tested implementation beats two.
 */
export function avatarInitial(name: string): string {
  return name.trim().replace(HONORIFIC, '').trim().slice(0, 1);
}
