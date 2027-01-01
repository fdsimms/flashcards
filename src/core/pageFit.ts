// A template card's page loads out of sight, in whatever box the card on screen then has (Review's card ahead, and a card's back).
// Shown in a box of another height, its centered text is drawn where the old height put it, then moves once the page has laid out
// again. So a page just shown stays unseen until it says it has the height it's shown at. Pure, so it's tested.

/** How long a page is held back for at the most, so a card never stays blank over a height that isn't reported. */
export const PAGE_FIT_TIMEOUT_MS = 300;

/** Whether the page has laid out for the box it's in. Its CSS pixels are the screen's points, give or take rounding. */
export const pageFits = (page: number | undefined, box: number): boolean => page !== undefined && Math.abs(page - box) < 2;

/** Run in every card page: posts `{"pageHeight": number}` on loading and, once drawn, after each change of height. */
export const PAGE_HEIGHT_SCRIPT = `
(function () {
  function say() { window.ReactNativeWebView.postMessage(JSON.stringify({ pageHeight: window.innerHeight })); }
  window.addEventListener('resize', function () { requestAnimationFrame(function () { requestAnimationFrame(say); }); });
  say();
})();
true;
`;

/** The page script's message, or undefined for any other. */
export function pageHeight(data: string): number | undefined {
  if (!data.startsWith('{"pageHeight"')) return undefined;
  try {
    const m = JSON.parse(data) as { pageHeight?: unknown };
    return typeof m.pageHeight === 'number' ? m.pageHeight : undefined;
  } catch {
    return undefined;
  }
}
