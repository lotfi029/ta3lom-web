/**
 * Brings the hoisted `.edbox` editor card into view after an Add/Edit button opens it.
 *
 * Needed because four admin screens (categories, partners, about, contact-channels) group their
 * rows into panels, each with its own Add button, while the editor itself is one card at the top
 * of the page — the same place posts and programs put it. Pressing Add on the third panel down
 * would otherwise look like it did nothing at all.
 *
 * `smooth` only when the viewer has not asked for less motion (non-negotiable #8); under
 * `prefers-reduced-motion` the card still comes into view, it just arrives instantly.
 */
export function scrollToEditor(): void {
  // The card is rendered by the same change that called this, so it does not exist yet —
  // requestAnimationFrame waits for the frame Angular writes it in.
  requestAnimationFrame(() => {
    const card = document.querySelector('.edbox');
    if (!card) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    card.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  });
}
