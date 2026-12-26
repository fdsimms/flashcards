import { SKILL_ASK_CLASS } from './skillTag';
import { ttsFilter, ttsTags, withoutTts, TTS_NO_LANGUAGE, type TtsTag } from './tts';
import { clozeForTyping, clozeNumbers, clozeOnly, renderCloze } from './cloze';
import { occlusionPlan, occlusionScript } from './imageOcclusion';
import { mathjaxScripts, needsMathJax } from './mathjax';
import { cardFontCss } from './cardFonts';
import { htmlToText } from './html';
import { keyboardLanguageForText } from './keyboardLanguage';
import { JAPANESE_FONT } from './script';
import type { AppFont } from './fonts';
import { compareAnswer } from './typeAnswer';
import type { Note, NoteType } from './types';
import { PINNED_HEIGHT } from './pinnedWord';

/**
 * Anki card templates, rendered the way Anki does, for every note type except Omnilanguage (which
 * has its own native renderer with TTS, `renderCard` in cards.ts). The output is HTML for a
 * WebView; `cardDocument` wraps it with the note type's CSS.
 *
 * Covered: {{Field}}, {{#Field}}...{{/Field}}, {{^Field}}...{{/Field}}, the special fields
 * (FrontSide, Tags, Type, Deck, Subdeck, Card), a cloze card's own {{#c1}} and {{^c1}}, and the filters text, hint, cloze, cloze-only,
 * furigana, kana, kanji and tts (read aloud, src/core/tts.ts). An unknown filter passes the value through, as
 * Anki does for add-on filters it can't run. {{type:Field}} (and type:cloze:, type:nc:) asks for
 * the answer to be typed, as Anki's reviewer does it: see `renderTemplateCard`.
 */

export interface RenderContext {
  note: Note;
  noteType: NoteType;
  /** The card's template ordinal (for a cloze note type, cloze number - 1). */
  ord: number;
  side: 'front' | 'back';
  /** The rendered front, for {{FrontSide}} on the back. */
  frontSide?: string;
  /** The card being shown, for {{CardFlag}} and {{CardID}}; both render empty without one. */
  card?: CardFields;
}

/** What a template reads from the card itself, rather than its note. */
export interface CardFields {
  /** Franki's id, used for {{CardID}} when the card has no Anki id yet. */
  id: string;
  ankiId?: string;
  flag?: number;
}

/**
 * Anki's rule for an empty field (rslib template.rs field_is_empty): only ASCII whitespace and
 * empty <br>/<div> tags. A no-break space (&nbsp; or U+00A0) is content, and so is an image.
 */
export function fieldIsEmpty(value: string | undefined): boolean {
  return !value || /^(?:[ \t\n\v\f\r]|<\/?(?:br|div) ?\/?>)*$/i.test(value);
}

function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ');
}

/**
 * "漢字[かんじ]" -> ruby; Anki's furigana filter. A leading space separates readings, a no-break one
 * (&nbsp;, which Anki's editor often writes) included, and a [sound:...] after a word isn't its reading.
 */
function furigana(text: string, mode: 'furigana' | 'kana' | 'kanji'): string {
  return text.replace(/&nbsp;/g, ' ').replace(/ ?([^ >]+?)\[(.+?)\]/g, (whole, base: string, reading: string) => {
    if (reading.startsWith('sound:')) return whole;
    if (mode === 'kana') return reading;
    if (mode === 'kanji') return base;
    return `<ruby><rb>${base}</rb><rt>${reading}</rt></ruby>`;
  });
}

function applyFilter(filter: string, value: string, fieldName: string, ctx: RenderContext): string {
  const name = filter.trim();
  if (name.startsWith('tts ')) return ttsFilter(name.slice(4), value);
  switch (name) {
    case 'text': return stripHtml(value);
    case 'cloze': return renderCloze(value, ctx.ord + 1, ctx.side);
    case 'cloze-only': return clozeOnly(value, ctx.ord + 1, ctx.side);
    case 'hint':
      if (fieldIsEmpty(value)) return '';
      return `<a class="hint" href="#" onclick="this.style.display='none';this.nextElementSibling.style.display='block';return false;">${fieldName}</a><div class="hint" style="display:none">${value}</div>`;
    case 'furigana':
    case 'kana':
    case 'kanji':
      return furigana(value, name);
    default:
      return value;
  }
}

function specialField(name: string, ctx: RenderContext): string | undefined {
  switch (name) {
    case 'FrontSide': return ctx.frontSide ?? '';
    case 'Tags': return ctx.note.tags.join(' ');
    case 'Type': return ctx.noteType.name;
    case 'Deck': return ctx.note.deck;
    case 'Subdeck': return ctx.note.deck.split('::').pop() ?? '';
    case 'Card': return ctx.noteType.templates.find((t) => t.ord === templateOrd(ctx))?.name ?? '';
    // As rslib's notetype/render.rs: "flag1" to "flag7", empty with no flag, for a template's CSS class.
    case 'CardFlag': return ctx.card?.flag ? `flag${ctx.card.flag}` : '';
    case 'CardID': return ctx.card ? ctx.card.ankiId ?? ctx.card.id : '';
    // On a cloze note's card N, "cN" counts as filled, so {{#c1}} shows its content on card 1 alone.
    default: return ctx.noteType.kind === 'cloze' && name === `c${ctx.ord + 1}` ? '1' : undefined;
  }
}

/** A cloze note type has one template; its cards differ by cloze number, not template. */
function templateOrd(ctx: RenderContext): number {
  return ctx.noteType.kind === 'cloze' ? 0 : ctx.ord;
}

function fieldValue(name: string, ctx: RenderContext): string {
  return specialField(name, ctx) ?? ctx.note.fields[name] ?? '';
}

/**
 * Renders one template string. Sections are matched by name with nesting, so
 * {{#A}}{{#B}}..{{/B}}{{/A}} works; a section on an unknown field is treated as empty.
 */
export function renderTemplate(template: string, ctx: RenderContext): string {
  let out = '';
  let i = 0;
  while (i < template.length) {
    const open = template.indexOf('{{', i);
    if (open < 0) { out += template.slice(i); break; }
    out += template.slice(i, open);
    const close = template.indexOf('}}', open + 2);
    if (close < 0) { out += template.slice(open); break; }
    // As rslib: {{{Field}}} is {{Field}} and a "}" left as text.
    const tag = template.slice(open + 2, close).replace(/^\{+/, '').trim();
    i = close + 2;

    const section = /^([#^])(.+)$/.exec(tag);
    if (section) {
      const field = section[2].trim();
      const end = findSectionEnd(template, i, field);
      const inner = template.slice(i, end.start);
      i = end.after;
      const empty = fieldIsEmpty(fieldValue(field, ctx));
      if ((section[1] === '#') !== empty) out += renderTemplate(inner, ctx);
      continue;
    }
    if (tag.startsWith('/')) continue; // stray close tag

    const parts = tag.split(':');
    const field = parts.pop()!.trim();
    // As rslib: {{type:...}} becomes [[type:...]] for the reviewer's pass, whatever filters are inside it.
    if (parts[0]?.trim() === 'type') {
      const inner = parts.slice(1).map((p) => p.trim());
      out += `[[type:${inner.length === 1 && (inner[0] === 'cloze' || inner[0] === 'nc') ? `${inner[0]}:` : ''}${field}]]`;
      continue;
    }
    let value = fieldValue(field, ctx);
    // Filters apply right to left: {{text:hint:F}} is text(hint(F)).
    for (const f of parts.reverse()) value = applyFilter(f, value, field, ctx);
    out += value;
  }
  return out;
}

function findSectionEnd(template: string, from: number, field: string): { start: number; after: number } {
  const tagRe = /\{\{+\s*([#^/])\s*([^}]+?)\s*\}\}/g;
  tagRe.lastIndex = from;
  let depth = 1;
  for (let m = tagRe.exec(template); m; m = tagRe.exec(template)) {
    if (m[2] !== field) continue;
    depth += m[1] === '/' ? -1 : 1;
    if (depth === 0) return { start: m.index, after: m.index + m[0].length };
  }
  return { start: template.length, after: template.length };
}

/** What a {{type:}} card asks for: the text to compare against, and whether accents count. */
export interface TypeAnswer {
  expected: string;
  /** False for {{type:nc:Field}}, which ignores combining marks (accents). */
  combining: boolean;
}

const TYPE_PATTERN = /\[\[type:(.+?)\]\]/;
const TYPE_PATTERN_ALL = /\[\[type:(.+?)\]\]/g;

/**
 * The question side of a {{type:}} card, as aqt's reviewer has it (typeAnsQuestionFilter): the
 * first [[type:]] names the field. Where it sits, Franki shows nothing, as the text box is under
 * the card; an empty field asks for nothing, and a field the note type doesn't have says so.
 */
function typeAnswerQuestion(html: string, note: Note, noteType: NoteType, ord: number): { html: string; ask?: TypeAnswer } {
  const m = TYPE_PATTERN.exec(html);
  if (!m) return { html };
  let field = m[1];
  let clozeNumber: number | undefined;
  let combining = true;
  if (field.startsWith('cloze:')) { clozeNumber = ord + 1; field = field.split(':')[1]; }
  if (field.startsWith('nc:')) { combining = false; field = field.split(':')[1]; }
  let expected: string | undefined;
  if (noteType.fields.includes(field)) {
    expected = note.fields[field] ?? '';
    if (clozeNumber !== undefined) expected = clozeForTyping(expected, clozeNumber) || undefined;
  }
  if (expected === undefined) {
    const warning = clozeNumber !== undefined ? `Type answer: cloze ${clozeNumber} isn't on this note.` : `Type answer: unknown field ${field}`;
    return { html: html.replace(TYPE_PATTERN_ALL, warning) };
  }
  if (!expected) return { html: html.replace(TYPE_PATTERN_ALL, '') };
  return { html: html.replace(TYPE_PATTERN_ALL, ''), ask: { expected, combining } };
}

/**
 * The answer side (typeAnsAnswerFilter): each [[type:]] becomes the comparison of what was typed
 * with the field. When the back has `<hr id=answer>` (the usual {{FrontSide}} card), the line
 * moves to just above the comparison, as in Anki, so the question's [[type:]] in FrontSide is
 * where the comparison shows.
 */
function typeAnswerAnswer(html: string, ask: TypeAnswer | undefined, typed: string): string {
  if (!ask) return html.replace(TYPE_PATTERN_ALL, '');
  const hr = '<hr id=answer>';
  const buf = html.split(hr).join('');
  const hadHr = buf.length !== html.length;
  if (hadHr && !TYPE_PATTERN.test(buf)) return html;
  const shown = `${hadHr ? hr : ''}<div>${compareAnswer(ask.expected, typed, ask.combining)}</div>`;
  return buf.replace(TYPE_PATTERN_ALL, () => shown);
}

/**
 * Both sides of a card, as Anki would render them. A {{type:}} card also says what it asks for
 * (`typeAnswer`), and its back compares `typed` with it.
 */
export function renderTemplateCard(note: Note, noteType: NoteType, ord: number, typed = '', card?: CardFields): { front: string; back: string; typeAnswer?: TypeAnswer } {
  const t = noteType.templates.find((x) => x.ord === (noteType.kind === 'cloze' ? 0 : ord)) ?? noteType.templates[0];
  if (!t) return { front: '', back: '' };
  const base = { note, noteType, ord, card };
  const front = renderTemplate(t.front, { ...base, side: 'front' });
  // {{FrontSide}} on the back shows the question without its sounds or speech playing again (and
  // keeps its [[type:]], where Anki shows the comparison).
  const back = renderTemplate(t.back, { ...base, side: 'back', frontSide: withoutTts(front.replace(/\[sound:[^\]]*\]/g, '')) });
  const question = typeAnswerQuestion(front, note, noteType, ord);
  return { front: question.html, back: typeAnswerAnswer(back, question.ask, typed), typeAnswer: question.ask };
}

// ==== Card generation ====

type ParsedNode =
  | { kind: 'text' }
  | { kind: 'replacement'; key: string }
  | { kind: 'conditional' | 'negated'; key: string; children: ParsedNode[] };

/**
 * A template parsed as rslib's ParsedTemplate does, for deciding which cards a note makes:
 * `{{...}}` up to the first `}}` (or `<%...%>` after Anki's legacy `{{=<% %>=}}`), comments
 * skipped, a replacement's key the part after its last ":" (filters before it). Undefined when
 * Anki couldn't parse it (a section left open, or closed without being opened), which makes no card.
 */
function parseTemplate(template: string): ParsedNode[] | undefined {
  let start = '{{', end = '}}';
  let rest = template;
  if (template.trimStart().startsWith('{{=<% %>=}}')) {
    rest = template.trimStart();
    while (rest.startsWith('{{=<% %>=}}')) rest = rest.slice('{{=<% %>=}}'.length);
    start = '<%'; end = '%>';
  }
  type Tok = { t: 'text' } | { t: 'repl' | 'open' | 'neg' | 'close'; key: string };
  const toks: Tok[] = [];
  let i = 0;
  while (i < rest.length) {
    let j = i;
    let tok: Tok | undefined;
    let after = 0;
    for (; j < rest.length; j++) {
      if (rest.startsWith(start, j)) {
        const close = rest.indexOf(end, j + start.length);
        if (close >= 0) {
          // classify_handle
          const s = rest.slice(j + start.length, close).replace(/^\{+/, '').trim();
          const lead = s.length < 2 ? '' : s[0];
          tok = lead === '#' ? { t: 'open', key: s.slice(1).trimStart() }
            : lead === '/' ? { t: 'close', key: s.slice(1).trimStart() }
            : lead === '^' ? { t: 'neg', key: s.slice(1).trimStart() }
            : { t: 'repl', key: s };
          after = close + end.length;
          break;
        }
      }
      if (rest.startsWith('<!--', j)) {
        const close = rest.indexOf('-->', j + 4);
        if (close >= 0) { tok = { t: 'text' }; after = close + 3; break; }
      }
    }
    if (j > i) toks.push({ t: 'text' });
    if (!tok) break;
    toks.push(tok);
    i = after;
  }

  let k = 0;
  const parse = (openKey?: string): ParsedNode[] | undefined => {
    const nodes: ParsedNode[] = [];
    while (k < toks.length) {
      const tok = toks[k++];
      if (tok.t === 'text') nodes.push({ kind: 'text' });
      else if (tok.t === 'repl') nodes.push({ kind: 'replacement', key: tok.key.split(':').pop()! });
      else if (tok.t === 'close') return openKey === tok.key ? nodes : undefined;
      else {
        const children = parse(tok.key);
        if (!children) return undefined;
        nodes.push({ kind: tok.t === 'open' ? 'conditional' : 'negated', key: tok.key, children });
      }
    }
    return openKey === undefined ? nodes : undefined;
  };
  return parse();
}

/** template_is_empty with check_negated: true unless a non-empty field would be filled in. */
function templateIsEmpty(nodes: ParsedNode[], nonempty: Set<string>): boolean {
  for (const node of nodes) {
    if (node.kind === 'replacement') {
      if (nonempty.has(node.key)) return false;
    } else if (node.kind === 'conditional' || node.kind === 'negated') {
      if ((node.kind === 'conditional') !== nonempty.has(node.key)) continue;
      if (!templateIsEmpty(node.children, nonempty)) return false;
    }
  }
  return true;
}

/**
 * Every field a template names, in replacements and in {{#Field}} / {{^Field}} sections, special
 * fields included (a replacement's name is the part after its filters). Undefined when Anki
 * couldn't parse the template (a section left open, or closed without being opened).
 */
export function templateFieldNames(template: string): string[] | undefined {
  const parsed = parseTemplate(template);
  if (!parsed) return undefined;
  const out = new Set<string>();
  const walk = (nodes: ParsedNode[]) => {
    for (const n of nodes) {
      if (n.kind === 'replacement') out.add(n.key);
      else if (n.kind === 'conditional' || n.kind === 'negated') { out.add(n.key); walk(n.children); }
    }
  };
  walk(parsed);
  return [...out];
}

const VIDEO_REF = /\[sound:[^\]]*\.(mp4|m4v|mov|webm|mkv|avi|ogv)\]/i;

/**
 * Whether a front can only be answered by ear: every field it fills in is a sound (or is read out by
 * {{tts}}) and none is something to see. The template's own words don't count, since they're the
 * instruction ("What is the meaning of this morse code?"). Quiet mode sets such a card aside.
 */
export function frontIsOnlyHeard(front: string, fields: Readonly<Record<string, string>>): boolean {
  const spoken = new Set([...front.matchAll(/\{\{\s*tts[\s-][^}]*:\s*([^:}]+?)\s*\}\}/g)].map((m) => m[1]));
  if (!spoken.size && !Object.values(fields).some((v) => v.includes('[sound:'))) return false;
  const parsed = parseTemplate(front);
  if (!parsed) return false;
  const nonempty = new Set(Object.keys(fields).filter((f) => !fieldIsEmpty(fields[f]!)));
  let heard = false;
  let seen = false;
  const walk = (nodes: ParsedNode[]) => {
    for (const n of nodes) {
      if (n.kind === 'conditional' || n.kind === 'negated') {
        if ((n.kind === 'conditional') === nonempty.has(n.key)) walk(n.children);
      } else if (n.kind === 'replacement' && nonempty.has(n.key)) {
        const value = fields[n.key]!;
        const words = value.replace(/\[sound:[^\]]*\]/g, '').replace(/<(?!img|svg)[^>]*>|&nbsp;/gi, '').trim();
        if (spoken.has(n.key)) heard = true;
        else if (words || VIDEO_REF.test(value)) seen = true;
        else if (value.includes('[sound:')) heard = true;
      }
    }
  };
  walk(parsed);
  return heard && !seen;
}

/** Whether a template's front would fill in at least one of `nonempty` (rslib `renders_with_fields`); false when it can't be parsed. */
export function rendersWithFields(template: string, nonempty: Set<string>): boolean {
  const parsed = parseTemplate(template);
  return parsed !== undefined && !templateIsEmpty(parsed, nonempty);
}

/** Fields that count as filled for card generation: the note's own, and the special fields Anki fills (Tags only when there are tags). */
function nonemptyFields(note: Note, noteType: NoteType): Set<string> {
  const set = new Set(Object.entries(note.fields).filter(([, v]) => !fieldIsEmpty(v)).map(([k]) => k));
  for (const special of ['Card', 'CardFlag', 'Deck', 'Subdeck', 'Type', 'CardID', 'Tags']) {
    if (noteType.fields.includes(special) || (special === 'Tags' && !note.tags.length)) continue;
    set.add(special);
  }
  return set;
}

/**
 * The template ordinals a note generates cards for, for an import that has no Anki cards to
 * follow (a TSV) and a note added here, as Anki decides it (rslib notetype/cardgen.rs). A cloze
 * note gets one per cloze number in any of its fields; a normal note one per template whose front
 * would fill in at least one non-empty field (`renders_with_fields`), whatever text it shows around it.
 */
export function templateOrdinals(note: Note, noteType: NoteType): number[] {
  if (noteType.kind === 'cloze') {
    const ords = new Set(Object.values(note.fields).flatMap((f) => clozeNumbers(f)).map((n) => Math.min(n - 1, 499)));
    return [...ords].sort((a, b) => a - b);
  }
  const nonempty = nonemptyFields(note, noteType);
  return noteType.templates
    .filter((t) => {
      const parsed = parseTemplate(t.front);
      return parsed !== undefined && !templateIsEmpty(parsed, nonempty);
    })
    .map((t) => t.ord);
}

const escapeAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** [sound:x.mp3] -> a play button. With autoplay, a side's sounds play on their own in turn when it's shown. */
function soundButtons(html: string): string {
  return html.replace(/\[sound:([^\]]+)\]/g, (_, file: string) =>
    `<a class="replay-button" href="#" data-sound="${escapeAttr(file)}" onclick="tapSound(this.dataset.sound);return false;">▶</a>`);
}

/**
 * The file a page's play button asked the app for, from its message, or undefined for any other
 * message. A tap stops the sound playing at once, then waits in the app for Bluetooth headphones
 * to wake (CardWebView, useOutputWake) before the app plays it with `playSoundScript`.
 */
export function soundTapped(data: string): string | undefined {
  try {
    const sound = JSON.parse(data)?.sound;
    return typeof sound === 'string' ? sound : undefined;
  } catch {
    return undefined;
  }
}

/** Every sound a side's template plays, in order (`[sound:...]`), for Replay audio to play a question's again on its answer. */
export function soundFiles(html: string): string[] {
  return [...html.matchAll(/\[sound:([^\]]+)\]/g)].map((m) => m[1]);
}

/**
 * What the app runs in a page for Replay audio: `first` (the question's sounds, on the answer side,
 * unless the preset skips them), then each of the side's own sounds in turn, as autoplay plays them.
 */
export function replayScript(first: string[]): string {
  return `window.replay && window.replay(${JSON.stringify(first)}); true;`;
}

/** A page's message that one of its sounds started or ended (cardDocument's playSound), or undefined for any other. */
export function pageAudioMessage(data: string): 'start' | 'end' | undefined {
  try {
    const a = JSON.parse(data)?.audio;
    return a === 'start' || a === 'end' ? a : undefined;
  } catch {
    return undefined;
  }
}

/** What the app runs in a page to play the sound a play button asked for (`soundTapped`). */
export function playSoundScript(file: string): string {
  return `window.playSound && window.playSound(${JSON.stringify(file)}); true;`;
}

/**
 * Plays each of a side's sounds in turn, as Anki's autoplay does. Tapping a play button pauses the
 * one playing, and a paused sound never ends, so the rest don't follow it.
 */
const AUTOPLAY_SCRIPT = `var queued = Array.prototype.map.call(document.querySelectorAll('[data-sound]'), function (a) { return a.dataset.sound; });
function playFrom(i) { if (i >= queued.length) return; playSound(queued[i]); player.onended = function () { playFrom(i + 1); }; }`;

/**
 * What the app runs in a side's page once it's on screen (CardWebView): the next card's page is
 * loaded out of sight ahead of time, so its sounds wait for this rather than playing on load.
 */
export const START_AUTOPLAY = 'window.startAutoplay && window.startAutoplay(); true;';

/**
 * A deck's own `<audio autoplay>` or `<video autoplay>` would start the moment the page loads, and
 * the next card's page loads out of sight. Marked instead, and started with the side's other sounds
 * (`startAutoplay`). One that makes a sound waits for the page's autoplay, like a [sound:] does, so
 * "Play audio on its own", Quiet mode and the volume warning hold it too (the owner's choice, 1 December
 * 2026, where Anki plays it whatever its setting says); a muted video plays regardless.
 */
export function holdMediaAutoplay(html: string): string {
  return html.replace(/<(audio|video)\b[^>]*>/gi, (tag) =>
    tag.replace(/\sautoplay(\s*=\s*("[^"]*"|'[^']*'|[^\s>]+))?(?=[\s/>])/i, ' data-autoplay'));
}

/** [anki:tts] -> a play button that asks the app to read it (`sideAudio` lists them in the same order). */
function ttsButtons(html: string): string {
  return ttsTags(html, (tag, i) => (tag
    ? `<a class="replay-button" href="#" onclick="speakTts(${i});return false;">▶</a>`
    : escapeAttr(TTS_NO_LANGUAGE))).html;
}

/**
 * What a rendered side has to play: its text-to-speech tags, in the order of their play buttons,
 * and whether it has a recording. A recording wins: a side with one plays it on its own when shown
 * and reads nothing aloud until a play button is tapped, the rule Omnilanguage follows.
 */
export function sideAudio(html: string): { tts: TtsTag[]; hasSound: boolean; mediaSound: boolean } {
  return { tts: ttsTags(html, () => '').tags, hasSound: /\[sound:[^\]]+\]/.test(html), mediaSound: autoplaysMediaSound(html) };
}

/** Whether a side has its own `<audio autoplay>`, or an unmuted `<video autoplay>`, to play when shown (`holdMediaAutoplay`). */
function autoplaysMediaSound(html: string): boolean {
  return [...html.matchAll(/<(audio|video)\b[^>]*>/gi)].some(([tag, kind]) =>
    /\sautoplay(\s*=\s*("[^"]*"|'[^']*'|[^\s>]+))?(?=[\s/>])/i.test(tag) && (kind.toLowerCase() === 'audio' || !/\smuted\b/i.test(tag)));
}

/** How far down a page starts under the language pill: the pill's top offset and height, with room to breathe. */
const PILL_CLEARANCE_PX = 52;

/**
 * A complete page for the WebView: the note type's CSS, Anki's body classes (`card cardN`, and
 * `nightMode night_mode` in dark mode, which many decks style), the sound player (its autoplay
 * waits for `START_AUTOPLAY`), and Anki's
 * `anki.imageOcclusion` for an image occlusion card's own script to call, and MathJax when the
 * side has math. Relative media paths ("flag.svg") resolve against `mediaBase`, the media
 * folder's URI.
 */
export function cardDocument(
  html: string,
  opts: {
    css: string; ord: number; dark: boolean; autoplay: boolean; mediaBase?: string;
    /** The bundled MathJax script's URI (src/core/mathjax.ts), loaded only by a side with math. */
    mathjax?: string;
    /** The app's colors for the page behind the card, so it matches the frame it sits in. */
    colors?: { background: string; text: string; cloze: string };
    /** Sets the page in this font (the bundled files are at `base`, with a trailing slash); the system font leaves the deck's own. */
    font?: { id: AppFont; base: string };
    /** The font for the side's Latin letters, when the learner chose one for the English on this language's cards. */
    english?: { id: AppFont; base: string };
    /** The note's language as a speech tag (`speechLangFor`), for text whose script alone doesn't say: kanji in a Japanese deck. */
    language?: string;
    /** Settings, Thai text size: a side with Thai in it is set at this size and line height, over the deck's own. */
    thai?: { fontSize: number; lineHeight: number };
    /** The reader's Text size as a multiplier (`textScale`): the card's content is zoomed by it, whatever sizes the deck's CSS sets. */
    scale?: number;
    /** The card sits under the language pill a mixed deck draws at its top edge (`CardSurface`): the page starts below it, as a native card does. */
    underPill?: boolean;
    /** The card has a word to pin (PinnedWord.tsx): the answer opens far enough down to clear the bar. */
    pinned?: boolean;
  },
): string {
  const colors = opts.colors ?? (opts.dark
    ? { background: '#1a1d24', text: '#f1f1f1', cloze: '#6fa8ec' }
    : { background: '#ffffff', text: '#1b1b1b', cloze: '#2f6db5' });
  const night = opts.dark ? ' nightMode night_mode' : '';
  const base = opts.mediaBase ? `<base href="${escapeAttr(opts.mediaBase)}">` : '';
  const math = opts.mathjax && needsMathJax(html) ? opts.mathjax : undefined;
  // A side written in Japanese (any kana: kanji alone may be Chinese) is marked so, and has Japanese's
  // face after the system font, so its kanji take their Japanese forms. `lang` reaches a deck that
  // names its own font too (.card { font-family: arial }), as WebKit picks a missing glyph's face by it.
  // Kanji alone reads as Chinese by script, so a Japanese note's language says so (今日 in a Japanese deck).
  const text = htmlToText(html);
  const script = keyboardLanguageForText(text);
  const ja = script === 'ja' || (script === 'zh' && !!opts.language?.toLowerCase().startsWith('ja'));
  // Thai text size reaches a template card too: after the deck's CSS, and more specific than its `.card`.
  const thai = opts.thai && !ja && /[\u0e00-\u0e7f]/.test(text) ? opts.thai : undefined;
  const thaiCss = thai ? `html[lang="th"] body.card { font-size: ${thai.fontSize}px; line-height: ${(thai.lineHeight / thai.fontSize).toFixed(2)}; }` : '';
  const lang = ja ? ' lang="ja"' : thai ? ' lang="th"' : '';
  // A side with an image stays hidden until its images are in (HOLD_SCRIPT below): laid out before they load it paints
  // in the wrong place, shifts when they do (the body centers its content), then scrolls to the answer, three frames
  // of jitter on Show answer. Hidden, WebKit leaves the previous page showing until this one has something to paint.
  const hold = /<img\b/i.test(html) && !math;
  return `<!doctype html><html${lang}${hold ? ' class="hold"' : ''}><head><meta charset="utf-8">${base}
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
html { height: 100%; }
body { margin: 0; padding: ${opts.underPill ? PILL_CLEARANCE_PX : 16}px 16px 16px; min-height: 100%; box-sizing: border-box; display: flex; flex-direction: column; justify-content: center; font-family: -apple-system, system-ui, ${ja ? `"${JAPANESE_FONT}", ` : ''}sans-serif; font-size: 20px; text-align: center;
  background: ${colors.background}; color: ${colors.text}; }
img { max-width: 100%; height: auto; }
html.hold #qa { visibility: hidden; }
#qa:has(#answer) .${SKILL_ASK_CLASS} { display: none !important; }
.cloze { font-weight: bold; color: ${colors.cloze}; }
/* A play button is a round control in the page's own text color, not a link's default blue, fixed in the card's bottom right corner as Review's own Play button is, so it is under the thumb whatever the card's length. A deck's own CSS, after this, can restyle it. */
.replay-button { position: fixed; right: 16px; bottom: 16px; z-index: 1; display: inline-flex; align-items: center; justify-content: center; width: 44px; height: 44px; margin: 0; border-radius: 50%; box-sizing: border-box; padding: 0 0 0 3px; font-size: 18px; line-height: 1; text-decoration: none; color: inherit; background: ${opts.dark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.08)'}; -webkit-tap-highlight-color: transparent; }
/* A typed answer's comparison, as Anki's reviewer styles it (a deck's own CSS, after this, can restyle it). */
code#typeans { display: inline-block; white-space: pre-wrap; font-family: ui-monospace, Menlo, monospace; line-height: 1.75; }
.typeGood { color: black; background: #afa; }
.typeBad { color: black; background: #faa; }
.typeMissed { color: black; background: #ccc; }
/* Image occlusion, as Anki's reviewer lays it out (review.scss): the image and the canvas its masks
   are drawn on fill a box that the page's script gives the image's shape. */
#image-occlusion-container { position: relative; margin: 0 auto; max-height: calc(95vh - 40px); }
#image-occlusion-container img { position: absolute; top: 0; left: 0; width: 100%; height: 100%; max-width: unset; max-height: unset; }
#image-occlusion-canvas { position: absolute; top: 0; left: 0; width: 100%; height: 100%; }
body:has(.replay-button) { padding-bottom: 76px; }
${opts.css}
${thaiCss}
${opts.scale && opts.scale !== 1 ? `#qa { zoom: ${opts.scale}; }` : ''}
${opts.dark ? `/* A deck's plain \`.card { background: white; color: black }\` (Ultimate Geography's) would leave a white
   card in dark mode. \`body.card\` outranks \`.card\` but not a deck's own \`.nightMode .card\`, so a deck
   that styles night mode itself keeps its colors. */
body.card { background: ${colors.background}; color: ${colors.text}; }` : ''}
${cardFontCss(opts.font, opts.english)}
</style>
<script>${occlusionScript(occlusionPlan(html))}</script></head>
<body class="card card${opts.ord + 1}${night}"><div id="qa" style="width:100%${math ? ';opacity:0' : ''}">${ttsButtons(soundButtons(holdMediaAutoplay(html)))}</div>
<script>
var player = null;
// Each sound's start and end go to the app (\`pageAudioMessage\`), for Auto Advance's "Wait for audio".
function postAudio(state) { if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify({ audio: state })); }
function playSound(file) {
  if (player) player.pause();
  player = new Audio(file);
  player.addEventListener('playing', function () { postAudio('start'); });
  player.addEventListener('pause', function () { postAudio('end'); });
  player.addEventListener('ended', function () { postAudio('end'); });
  player.play();
}
window.playSound = playSound;
function tapSound(file) { if (player) player.pause(); if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify({ sound: file })); else playSound(file); }
function speakTts(i) { if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify({ tts: i })); }
${opts.autoplay ? AUTOPLAY_SCRIPT : ''}
window.replay = function (first) {
  var q = first.concat(Array.prototype.map.call(document.querySelectorAll('[data-sound]'), function (a) { return a.dataset.sound; }));
  function from(i) { if (i >= q.length) return; playSound(q[i]); player.onended = function () { from(i + 1); }; }
  from(0);
};
var autoplayed = false;
// A back that repeats a tall front (an image) opens at the line above the answer, as Anki's reviewer does, but stops short of the language pill (a bare scrollIntoView put the answer's first line under it). A text front opens as far down
// as the answer needs and no further, so the card's own first lines (a letter, a word) aren't scrolled off the top for nothing.
function showAnswer() {
  var a = document.getElementById('answer');
  if (!a) return;
  if (document.querySelector('#qa img, #qa video, #qa canvas, #qa object')) { window.scrollTo(0, Math.max(0, a.getBoundingClientRect().top + window.pageYOffset - ${opts.pinned ? PINNED_HEIGHT : opts.underPill ? PILL_CLEARANCE_PX : 0})); }
  else window.scrollTo(0, document.documentElement.scrollHeight);
}
showAnswer();
window.addEventListener('load', showAnswer);
// Placed once its images are in, then shown; a broken or slow one doesn't keep the card hidden past a second and a half.
(function () {
  var root = document.documentElement;
  if (!root || !root.classList.contains('hold')) return;
  function release() { if (!root.classList.contains('hold')) return; showAnswer(); root.classList.remove('hold'); }
  Promise.all(Array.prototype.map.call(document.images, function (img) {
    return img.complete ? 0 : new Promise(function (done) { img.addEventListener('load', done); img.addEventListener('error', done); });
  })).then(release);
  setTimeout(release, 1500);
})();
window.startAutoplay = function () {
  if (autoplayed) return;
  autoplayed = true;
  Array.prototype.forEach.call(document.querySelectorAll('[data-autoplay]'), function (m) {${opts.autoplay ? '' : ' if (!m.muted) return;'} var p = m.play(); if (p && p.catch) p.catch(function () {}); });${opts.autoplay ? '\n  playFrom(0);' : ''}
};
</script>${math ? mathjaxScripts(math) : ''}</body></html>`;
}
