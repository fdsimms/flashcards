import { setAudioModeAsync } from 'expo-audio';
import { Directory, File, Paths } from 'expo-file-system';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View, type ViewInstance } from 'react-native';
import { WebView } from 'react-native-webview';
import { failureText } from '../core/failure';
import { pageFonts } from '../core/cardFonts';
import { pageUsesMathJax } from '../core/mathjax';
import { PAGE_HEIGHT_SCRIPT, pageHeight } from '../core/pageFit';
import { PAGE_TOP_SCRIPT, pageWordGone, pageWordScript } from '../core/pinnedWord';
import { PAGE_SCROLLED_SCRIPT, pageScrolled } from '../core/underPill';
import { playSoundScript, replayScript, soundTapped, START_AUTOPLAY } from '../core/template';
import { installCardFont } from '../media/cardFonts';
import { installMathJax } from '../media/mathjax';
import { ErrorNote } from './kit';
import { idleMode } from './listeningAudio';
import { space, useTheme } from './theme';
import { useHeldFrame } from './useHeldFrame';
import { useOutputWake } from './useOutputWake';
import { usePageFit } from './usePageFit';

let pageCount = 0;

/**
 * Puts the app's mixing audio session back (`idleMode`) before a page's sound starts. The page plays through
 * the web view, not a native player, so nothing else sets the session first, and whatever was set last
 * decides whether a sound pauses the music playing in another app.
 */
const mixWithOthers = () => setAudioModeAsync(idleMode()).catch(() => undefined);

// Posts a tap that isn't on something with its own action (a link, the tts play button, a field, media), with
// how far across the page it landed (0 at the left edge, 1 at the right), for the tap areas (src/core/gestures.ts).
const TAP_SCRIPT = `
document.addEventListener('click', function (e) {
  if (e.defaultPrevented || window.getSelection().toString()) return;
  if (e.target.closest('a, button, input, select, textarea, label, audio, video, [onclick], [contenteditable]')) return;
  window.ReactNativeWebView.postMessage(JSON.stringify({ tap: true, x: window.innerWidth ? e.clientX / window.innerWidth : 0.5 }));
});
true;
`;

/** How far across the page a plain tap landed (0 left, 1 right), from the page's message; undefined for any other message. */
function tapAcross(data: string): number | undefined {
  try {
    const m = JSON.parse(data);
    return m?.tap === true ? Math.min(1, Math.max(0, Number(m.x) || 0)) : undefined;
  } catch {
    return undefined;
  }
}

/** What the page says of a word tapped (or held) on it: the word, the text around it, where it was touched, and where it sits (`from` to `to`) in its piece of the page's text. */
type FoundWord = { word: string; context: string; x: number; y: number; text: string; from: number; to: number };

/** A word tapped (or held) on the page, its x and y in the screen's points. `mark` fills it on the page, or the letters given in place of its own; null clears it. */
export type PageWord = FoundWord & { mark: (span: { from: number; to: number } | null) => void };

/** Fills those letters of the text the last word was found in, or clears the fill. */
const markScript = (span: { from: number; to: number } | null) => `window.frankiMark && window.frankiMark(${span ? `${span.from}, ${span.to}` : ''}); true;`;

// Look it up on a template card (PageLookUp.tsx): a word held for half a second posts
// {"lookUp": word, "context": its block's text, "x", "y", and where it sits: "text", "from", "to"}; with `onClick`, a plain tap on a word does
// too (the answer side, where a tap turns nothing over). The word is cut from the text under the touch
// with Intl.Segmenter, which also splits Thai and Japanese, else letters. A hold suppresses the click
// that follows, so it doesn't turn the card over as well, and the page's own long-press menu is off.
// `frankiMark` fills the word whose meaning is open in `fill`, as a CSS highlight, which changes nothing in the
// card's own HTML; iOS before 17.2 doesn't have those, and shows no fill.
const wordScript = (onClick: boolean, fill: string) => `
(function () {
  var HOLD_MS = 450;
  var style = document.createElement('style');
  style.textContent = '* { -webkit-touch-callout: none; -webkit-user-select: none; user-select: none; } ::highlight(franki-looked-up) { background-color: ${fill}; }';
  document.documentElement.appendChild(style);
  var marked = null;
  window.frankiMark = function (from, to) {
    if (!window.Highlight || !CSS.highlights) return;
    CSS.highlights.delete('franki-looked-up');
    if (from === undefined || !marked || !marked.isConnected) return;
    var range = document.createRange();
    range.setStart(marked, Math.min(from, marked.length));
    range.setEnd(marked, Math.min(to, marked.length));
    CSS.highlights.set('franki-looked-up', new Highlight(range));
  };
  function wordAt(x, y) {
    var r = document.caretRangeFromPoint && document.caretRangeFromPoint(x, y);
    if (!r || !r.startContainer || r.startContainer.nodeType !== 3) return null;
    var node = r.startContainer, text = node.data, i = r.startOffset, word = null, from = 0;
    try {
      var parts = new Intl.Segmenter(document.documentElement.lang || undefined, { granularity: 'word' }).segment(text);
      for (var s of parts) {
        if (i >= s.index && i <= s.index + s.segment.length) { if (s.isWordLike) { word = s.segment; from = s.index; break; } }
      }
    } catch (e) {
      var re = /[\\p{L}\\p{M}'’-]+/gu, m;
      while ((m = re.exec(text))) { if (i >= m.index && i <= m.index + m[0].length) { word = m[0]; from = m.index; break; } }
    }
    if (!word) return null;
    var block = node.parentElement && node.parentElement.closest('p, li, td, th, div, body');
    marked = node;
    return { word: word, context: ((block && block.innerText) || text), text: text, from: from, to: from + word.length };
  }
  function post(x, y) {
    var found = wordAt(x, y);
    if (!found) return false;
    window.ReactNativeWebView.postMessage(JSON.stringify({ lookUp: found.word, context: found.context, x: x, y: y, text: found.text, from: found.from, to: found.to }));
    return true;
  }
  var timer = null, start = null, held = false;
  document.addEventListener('touchstart', function (e) {
    if (e.touches.length !== 1) return;
    start = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    held = false;
    clearTimeout(timer);
    timer = setTimeout(function () { if (post(start.x, start.y)) held = true; }, HOLD_MS);
  }, { passive: true });
  document.addEventListener('touchmove', function (e) {
    var t = e.touches[0];
    if (start && Math.abs(t.clientX - start.x) + Math.abs(t.clientY - start.y) > 10) clearTimeout(timer);
  }, { passive: true });
  document.addEventListener('touchend', function () { clearTimeout(timer); }, { passive: true });
  document.addEventListener('click', function (e) {
    if (held) { held = false; e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (!${onClick} || e.target.closest('a, button, input, select, textarea, label, audio, video, [onclick], [contenteditable]')) return;
    post(e.clientX, e.clientY);
  }, true);
})();
true;
`;

/** The page's look-up message, or null for any other. */
function pageWord(data: string): FoundWord | null {
  if (!data.startsWith('{"lookUp"')) return null;
  try {
    const m = JSON.parse(data) as { lookUp?: unknown; context?: unknown; x?: unknown; y?: unknown; text?: unknown; from?: unknown; to?: unknown };
    if (typeof m.lookUp !== 'string' || typeof m.context !== 'string' || typeof m.x !== 'number' || typeof m.y !== 'number' || typeof m.text !== 'string' || typeof m.from !== 'number' || typeof m.to !== 'number') return null;
    return { word: m.lookUp, context: m.context, x: m.x, y: m.y, text: m.text, from: m.from, to: m.to };
  } catch {
    return null;
  }
}

/**
 * Shows one side of an Anki-template card. The page is written to a file and loaded from it,
 * because iOS's WebView only reads local files (the card's images and sounds in the media folder)
 * for a page that itself came from a file URL, with read access granted to the folder above both.
 * An HTML string with a file:// baseUrl doesn't get that access.
 *
 * A new `html` loads into the same WebView, and the page already shown stays until the new one is
 * written and has loaded (WKWebView keeps the old page up while the next navigates), so showing a
 * card's back doesn't blank the card. Key it to start a new card from an empty view instead.
 *
 * `hidden` loads a page out of sight (Review's next card, ahead of its answer): it fills the same
 * space, takes no taps, is skipped by VoiceOver, and its sounds wait until it's shown.
 */
export function CardWebView({ html, hidden = false, onShown, onMessage, onTap, onLookUp, replay, word, onWordGone, onScrolled, topKey }: {
  html: string;
  /** Replay audio: each new `key` plays the side's sounds again, after `first` (`replayScript`). */
  replay?: { key: number; first: string[] };
  /** Loaded but not shown yet. Shown, the same view keeps its page: nothing reloads. */
  hidden?: boolean;
  /** A page is loaded and shown (each side's, each time). */
  onShown?: () => void;
  /** What the page posts: a tts play button's `{"tts": i}` (cardDocument's speakTts). */
  onMessage?: (data: string) => void;
  /** A tap on the page that wasn't on a link, button or field. Setting it makes the page post `{"tap": true}`. */
  onTap?: (across: number) => void;
  /**
   * A word held on the page, or tapped while there's no `onTap` (the answer side), to look up
   * (PageLookUp.tsx). Its x and y are in the screen's points, for the popover.
   */
  onLookUp?: (word: PageWord) => void;
  /** The card's word, for `onWordGone`. */
  word?: string;
  /** Told whether the word has scrolled out of view, by a page on screen. */
  onWordGone?: (gone: boolean) => void;
  /** Told whether a page on screen has left its top. */
  onScrolled?: (scrolled: boolean) => void;
  /** Each new value scrolls the page on screen to its top. */
  topKey?: number;
}) {
  const c = useTheme();
  const [uri, setUri] = useState<string>();
  const [error, setError] = useState<string>();
  const seq = useRef(0);
  const view = useRef<WebView<{}>>(null);
  const box = useRef<ViewInstance>(null);
  // The card shrinks and grows with the keyboard: the page is resized once afterwards, not every frame of it (useHeldFrame).
  const frame = useHeldFrame(hidden);
  const fit = usePageFit(hidden, box, frame.take);
  // Pages finished loading, counted. Autoplay starts once a page is both loaded and shown, whichever
  // comes last; telling a page that has already started again does nothing (cardDocument).
  const [loads, setLoads] = useState(0);
  // Bluetooth headphones that have been quiet lose the start of the next sound, all of a word (useOutputWake),
  // so the page's sounds start once the link is awake. A page hidden or reloaded meanwhile doesn't start.
  const wake = useOutputWake();
  useEffect(() => {
    if (hidden || loads === 0) return;
    let live = true;
    void wake().then(mixWithOthers).then(() => { if (live) view.current?.injectJavaScript(START_AUTOPLAY); });
    onShown?.();
    return () => { live = false; };
  }, [hidden, loads]); // eslint-disable-line react-hooks/exhaustive-deps
  // A page loaded out of sight has scrolled to its answer already, so what it said is passed on once it's shown.
  const [gone, setGone] = useState(false);
  useEffect(() => setGone(false), [html]);
  useEffect(() => { if (!hidden) onWordGone?.(gone); }, [hidden, gone]); // eslint-disable-line react-hooks/exhaustive-deps
  const [away, setAway] = useState(false);
  useEffect(() => setAway(false), [html]);
  useEffect(() => { if (!hidden) onScrolled?.(away); }, [hidden, away]); // eslint-disable-line react-hooks/exhaustive-deps
  const lastTop = useRef(topKey);
  useEffect(() => {
    if (topKey === lastTop.current) return;
    lastTop.current = topKey;
    if (!hidden) view.current?.injectJavaScript(PAGE_TOP_SCRIPT);
  }, [topKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // Replay audio, once the headphones are awake, as a play button's sound waits.
  useEffect(() => {
    if (!replay?.key || hidden) return;
    let live = true;
    void wake().then(mixWithOthers).then(() => { if (live) view.current?.injectJavaScript(replayScript(replay.first)); });
    return () => { live = false; };
  }, [replay?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  // A play button in the page asks for its sound here, to play it once the headphones are awake. Only the latest tap plays.
  const tapped = useRef(0);
  const playTapped = (file: string) => {
    const mine = ++tapped.current;
    void wake().then(mixWithOthers).then(() => { if (mine === tapped.current) view.current?.injectJavaScript(playSoundScript(file)); });
  };

  useEffect(() => {
    const dir = new Directory(Paths.document, 'card-pages');
    dir.create({ idempotent: true, intermediates: true });
    // A new name per page, so the WebView loads it fresh, and the previous one is removed. The
    // counter is shared by every CardWebView: Review mounts a new one for each card, and a
    // per-instance counter gave them all `page-1.html`, so one page's delayed delete below removed
    // the next one's page before the WebView had loaded it (error -1100).
    const n = ++seq.current;
    const file = new File(dir, `page-${++pageCount}.html`);
    let cancelled = false;
    (async () => {
      // A side with math loads the bundled MathJax from the documents folder; without it the page
      // still shows, with the TeX as written.
      if (pageUsesMathJax(html)) {
        await installMathJax().catch((e) => console.warn('MathJax not installed', e));
        if (cancelled) return; // replaced meanwhile: don't write a page nothing will delete
      }
      // A side set in one of the bundled fonts loads its files from the documents folder; without them it shows in the system font.
      for (const font of pageFonts(html)) {
        await installCardFont(font).catch((e) => console.warn('Card font not installed', e));
        if (cancelled) return;
      }
      file.create({ overwrite: true });
      await file.write(html);
      // After the await: a newer page may have been written meanwhile; only the latest is shown.
      if (!cancelled && n === seq.current) { setUri(file.uri); setError(undefined); }
    })().catch((e) => {
      if (!cancelled && n === seq.current) setError(failureText(e, { what: "Couldn't show this card.", next: 'Close the deck and open it again.' }));
    });
    return () => {
      cancelled = true;
      // Leave the file until the next page replaces it, so the WebView never loses its page.
      setTimeout(() => { try { if (file.exists) file.delete(); } catch { /* already gone */ } }, 2000);
    };
  }, [html]);

  return (
    <View
      ref={box}
      onLayout={frame.onLayout}
      style={[StyleSheet.absoluteFill, { overflow: 'hidden' }, hidden || fit.unfit ? { opacity: 0 } : null]}
      pointerEvents={hidden ? 'none' : 'auto'}
      accessibilityElementsHidden={hidden}
      importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
    >
      {error ? (
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: space.xl }}>
          <ErrorNote centered message={error} />
        </View>
      ) : uri ? (
        <Animated.View style={frame.size ? { position: 'absolute', top: 0, left: 0, width: frame.size.width, height: frame.size.height, transform: [{ translateY: frame.shift }] } : { flex: 1 }}>
        <WebView
          ref={view}
          source={{ uri }}
          originWhitelist={['*']}
          allowingReadAccessToURL={Paths.document.uri}
          allowFileAccess
          allowFileAccessFromFileURLs
          mediaPlaybackRequiresUserAction={false}
          injectedJavaScript={`${PAGE_HEIGHT_SCRIPT}${onTap ? TAP_SCRIPT : ''}${onLookUp ? wordScript(!onTap, c.accentFill) : ''}${word ? pageWordScript(word) : ''}${onScrolled ? PAGE_SCROLLED_SCRIPT : ''}`}
          onMessage={(e) => {
            const data = e.nativeEvent.data;
            const tall = pageHeight(data);
            if (tall !== undefined) { fit.heard(tall); return; }
            const past = pageWordGone(data);
            if (past !== undefined) { setGone(past); return; }
            const left = pageScrolled(data);
            if (left !== undefined) { setAway(left); return; }
            const sound = soundTapped(data);
            const looked = onLookUp ? pageWord(data) : null;
            if (sound !== undefined) playTapped(sound);
            else if (looked && onLookUp) {
              // The page's points are the view's; the popover is placed in the screen's.
              box.current?.measureInWindow((left, top) => onLookUp({
                ...looked, x: looked.x + left, y: looked.y + top, mark: (span) => view.current?.injectJavaScript(markScript(span)),
              }));
            } else if (onTap && tapAcross(data) !== undefined) onTap(tapAcross(data)!);
            else onMessage?.(data);
          }}
          onLoadEnd={() => setLoads((n) => n + 1)}
          style={{ flex: 1, backgroundColor: 'transparent' }}
        />
        </Animated.View>
      ) : null}
    </View>
  );
}
