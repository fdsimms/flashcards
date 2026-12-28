import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Text } from './kit';
import Svg, { Line, Path } from 'react-native-svg';
import { decodeForPitch, PITCH_SAMPLE_RATE } from '../../modules/audio-samples';
import { htmlToText } from '../core/html';
import { hasNative } from '../core/nativeRecording';
import { pitchLine, pitchPath, pitchRange, showsPitch, toneCaption, trackPitch, type PitchLine as Line_ } from '../core/pitch';
import { accentsOf } from '../core/accentDictionary';
import { accentCheck, accentReading } from '../core/pitchAccent';
import { thaiSyllables, toneCheck } from '../core/toneCheck';
import { isNorwegian, tonesOf } from '../core/norwegianTones';
import { hasWordTone, wordToneCheck, type WordTone } from '../core/wordTone';
import type { Note } from '../core/types';
import { pitchEveryLanguage } from './pitchPrefs';
import type { SelfRecording } from './useSelfRecording';
import { hairline, radius, smooth, space, type, useTheme, type Colors } from './theme';
import { ACCENT_GUIDE, AccentCheck } from './AccentCheck';
import { WORD_TONE_GUIDE, WordToneCheck } from './WordToneCheck';
import { useAccentDictionary } from './accentDictionaryFile';
import { useNorwegianTones } from './norwegianTonesFile';
import { TONE_GUIDE, ToneCheck } from './ToneCheck';

const WIDTH = 300;
const HEIGHT = 120;

/** The card recordings' lines, by file: a recording doesn't change, so it's measured once. */
const recordings = new Map<string, Line_ | null>();

async function lineOf(uri: string): Promise<Line_ | null | undefined> {
  const samples = await decodeForPitch(uri);
  // A build made before the module was added: no line at all, rather than one that says it can't hear.
  if (samples === null) return undefined;
  return pitchLine(trackPitch(samples, PITCH_SAMPLE_RATE));
}

type Lines = { take: string; recording: Line_ | null; yours: Line_ | null } | { take: string; failed: true };

type PitchProps = {
  takeUri: string;
  /** The recording the take is drawn over; none draws the take alone. */
  recordingUri?: string;
  caption?: string | null;
  roman?: string;
  morae?: readonly string[];
  /** The word's accents from the accent dictionary, for the accent check's Dictionary row. */
  accents?: readonly number[];
  /** A Norwegian word of two syllables or more gets the word tone check: its tones in the tone dictionary (none when it isn't there). */
  wordTone?: readonly WordTone[];
};

/** The take's line and the recording's, measured on the phone. Null until they are, and with no take. */
function usePitchLines(takeUri: string | undefined, recordingUri: string | undefined): Lines | null {
  const [lines, setLines] = useState<Lines | null>(null);

  useEffect(() => {
    if (!takeUri) return;
    let live = true;
    (async () => {
      try {
        const cached = recordingUri ? recordings.get(recordingUri) : null;
        const recording = cached !== undefined ? cached : await lineOf(recordingUri!);
        const yours = await lineOf(takeUri);
        if (recording === undefined || yours === undefined) return;
        if (recordingUri) recordings.set(recordingUri, recording);
        // The take or the card can change while these were measured: only this take's lines are kept.
        if (live) setLines({ take: takeUri, recording, yours });
      } catch {
        if (live) setLines({ take: takeUri, failed: true });
      }
    })();
    return () => { live = false; };
  }, [takeUri, recordingUri]);

  return lines && lines.take === takeUri ? lines : null;
}

/**
 * The pitch line's chart and the checks under it, and the guide line of each check shown. `bare` leaves
 * those lines off the checks, for a box that says them elsewhere.
 */
function drawPitch(c: Colors, lines: Lines, { recordingUri, caption, roman, morae, accents, wordTone }: PitchProps, bare: boolean): { body: React.ReactNode; guides: string[] } {
  if ('failed' in lines || !lines.yours) {
    return {
      guides: [],
      body: (
        <View style={{ alignItems: 'center', gap: space.s }} accessible accessibilityLabel="Couldn't hear a pitch in your take. Record it again a little louder, or closer to the phone.">
          <Text style={{ ...type.subhead, color: c.text, textAlign: 'center' }}>{"Couldn't hear a pitch in your take."}</Text>
          <Text style={{ ...type.footnote, color: c.textSecondary, textAlign: 'center' }}>Record it again a little louder, or closer to the phone.</Text>
        </View>
      ),
    };
  }

  const checks = lines.recording && roman ? toneCheck(lines.recording, lines.yours, thaiSyllables(roman)) : [];
  const word = wordTone && (lines.recording || wordTone.length) ? wordToneCheck(lines.recording, lines.yours, wordTone) : null;
  const accent = lines.recording && morae?.length ? accentCheck(lines.recording, lines.yours, morae) : null;
  const shown = checks.length ? roman : caption;
  const range = pitchRange(lines.recording, lines.yours);
  const grid = [HEIGHT / 4, HEIGHT / 2, (HEIGHT * 3) / 4];
  return {
    guides: [...(checks.length ? [TONE_GUIDE] : []), ...(word ? [WORD_TONE_GUIDE] : []), ...(accent ? [ACCENT_GUIDE] : [])],
    body: (
      <>
        <View style={{ gap: space.s }} accessible accessibilityLabel={`Pitch line: your pitch${recordingUri ? " drawn over the recording's" : ''}${caption ? `. ${caption}` : ''}.`}>
          <View style={{ height: HEIGHT }}>
            <Svg width="100%" height={HEIGHT} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none">
              {grid.map((y) => <Line key={y} x1={0} x2={WIDTH} y1={y} y2={y} stroke={c.border} strokeWidth={1} />)}
              {lines.recording ? <Path d={pitchPath(lines.recording, WIDTH, HEIGHT, range)} fill="none" stroke={c.accent} strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" /> : null}
              <Path d={pitchPath(lines.yours, WIDTH, HEIGHT, range)} fill="none" stroke={c.countNew} strokeWidth={3} strokeDasharray="7 5" strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
            <Text style={{ ...type.caption, color: c.textTertiary, position: 'absolute', top: 0, left: space.xs }}>higher</Text>
            <Text style={{ ...type.caption, color: c.textTertiary, position: 'absolute', bottom: 0, left: space.xs }}>lower</Text>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.m }}>
            {lines.recording ? <Key color={c.accent} label="Recording" /> : recordingUri ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{"The recording's pitch couldn't be read."}</Text> : null}
            <Key color={c.countNew} label="Yours" dashed />
            {shown ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{shown}</Text> : null}
          </View>
        </View>
        <ToneCheck checks={checks} bare={bare} />
        {word ? <WordToneCheck check={word} withRecording={!!recordingUri} bare={bare} /> : null}
        {accent ? <AccentCheck check={accent} dictionary={accents} bare={bare} /> : null}
      </>
    ),
  };
}

/**
 * Record yourself's pitch line (src/core/pitch.ts): once a take is made, its pitch drawn over the
 * card recording's, each around its own speaker's middle pitch. Worked out on the phone; the take
 * isn't sent anywhere, and nothing scores it. `caption` is a Thai word's tones from its romanization,
 * and `roman` that romanization, whose syllables the tone check under the chart takes (src/core/toneCheck.ts;
 * its boxes name the tones, so the caption is then the word alone); `morae` is
 * a Japanese word's, for the pitch accent check (src/core/pitchAccent.ts); `wordTone` a Norwegian word's
 * tones in the tone dictionary, for the word tone check (src/core/wordTone.ts).
 * Nothing shows in a build without modules/audio-samples, or while a take is being measured.
 */
export function PitchLine(props: PitchProps) {
  const c = useTheme();
  const lines = usePitchLines(props.takeUri, props.recordingUri);
  if (!lines) return null;
  return (
    <View style={{ alignSelf: 'stretch', gap: space.s, padding: space.m, borderRadius: radius.l, ...smooth, backgroundColor: c.surface, borderWidth: hairline, borderColor: c.border }}>
      {drawPitch(c, lines, props, false).body}
    </View>
  );
}

function Key({ color, label, dashed }: { color: string; label: string; dashed?: boolean }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs + 2 }}>
      <View style={{ width: 18, borderTopWidth: 3, borderColor: color, borderStyle: dashed ? 'dashed' : 'solid' }} />
      <Text style={{ ...type.footnote, color: c.textSecondary }}>{label}</Text>
    </View>
  );
}

/**
 * What Review's pitch line draws for a card, or null where there's none: shown once a take is made, on a card
 * with a recording, in a language whose words pitch tells apart, or any language with Settings, Speaking's
 * setting on (`showsPitch`). A Thai card's caption names its tones from its Transliteration, which also gives
 * the syllables its tone check compares; a Japanese card's kana reading gives the morae its pitch
 * accent check compares. A Norwegian card compares only with a native speaker's recording (`hasNative`):
 * a made voice's word tones are often wrong, so without one the take is drawn alone and checked against
 * the tone dictionary, and a word the check has nothing for (one syllable, a phrase) shows nothing.
 */
function useReviewPitchProps({ rec, recordingUri, speechLang, note }: ReviewPitch): PitchProps | null {
  const everyLanguage = pitchEveryLanguage.use();
  const dictionary = useAccentDictionary();
  const tones = useNorwegianTones(isNorwegian(speechLang));
  const norwegian = isNorwegian(speechLang);
  const native = !!note && hasNative(note);
  if (!rec.takeUri || rec.recording || (!recordingUri && !norwegian) || !showsPitch(speechLang, everyLanguage)) return null;
  const thai = speechLang?.toLowerCase().startsWith('th');
  const roman = thai && note ? htmlToText(note.fields.Transliteration ?? '') : '';
  const caption = roman ? toneCaption(roman) : null;
  const japanese = speechLang?.toLowerCase().startsWith('ja') && note ? accentReading(note) : [];
  const accents = japanese.length && note && dictionary ? accentsOf(dictionary, htmlToText(note.fields.Entry ?? ''), japanese.join('')) : [];
  const wordTone = norwegian && note && hasWordTone(note) ? (tones ? tonesOf(tones, htmlToText(note.fields.Entry ?? '')) : []) : undefined;
  if (norwegian && !native && !wordTone?.length) return null;
  return { takeUri: rec.takeUri, recordingUri: norwegian && !native ? undefined : recordingUri, caption, roman: roman || undefined, morae: japanese.length ? japanese : undefined, accents, wordTone };
}

export type ReviewPitch = {
  rec: Pick<SelfRecording, 'recording' | 'takeUri'>;
  recordingUri: string | undefined;
  speechLang: string | undefined;
  note: Note | undefined;
};

/** Review's pitch line in a box of its own, under Record yourself. */
export function ReviewPitchLine(review: ReviewPitch) {
  const props = useReviewPitchProps(review);
  return props ? <PitchLine {...props} /> : null;
}

/** The same chart and checks for the box under a card's word (ReviewCheck.tsx), which says their guide lines itself. */
export function useReviewPitch(review: ReviewPitch): { body: React.ReactNode; guides: string[] } | null {
  const c = useTheme();
  const props = useReviewPitchProps(review);
  const lines = usePitchLines(props?.takeUri, props?.recordingUri);
  return props && lines ? drawPitch(c, lines, props, true) : null;
}
