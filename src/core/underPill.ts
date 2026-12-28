// A scrolled card hides its language pill (src/ui/LanguagePill.tsx), so what scrolls past doesn't run into it. Pure, so it's tested.
// The owner's choice, 28 December 2026: hidden until the card is back at its top, over a fade, a solid strip or an outlined pill.

/** How far a card scrolls before the pill hides: more than a resting page is ever off by. */
const SLACK = 4;

export const scrolledUnderPill = (y: number): boolean => y > SLACK;

/** Run in a template card's page: posts `{"pageScrolled": boolean}` as the page leaves its top or comes back. */
export const PAGE_SCROLLED_SCRIPT = `
(function () {
  var was = false;
  function check() {
    var scrolled = window.pageYOffset > ${SLACK};
    if (scrolled === was) return;
    was = scrolled;
    window.ReactNativeWebView.postMessage(JSON.stringify({ pageScrolled: scrolled }));
  }
  window.addEventListener('scroll', check, { passive: true });
  window.addEventListener('resize', check);
  window.addEventListener('load', check);
  check();
})();
true;
`;

/** The page script's message, or undefined for any other. */
export function pageScrolled(data: string): boolean | undefined {
  if (!data.startsWith('{"pageScrolled"')) return undefined;
  try {
    const m = JSON.parse(data) as { pageScrolled?: unknown };
    return typeof m.pageScrolled === 'boolean' ? m.pageScrolled : undefined;
  } catch {
    return undefined;
  }
}
