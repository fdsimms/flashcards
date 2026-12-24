import React from 'react';
import { View } from 'react-native';
import type { Language } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import { heardSoFar, speakerLabel, type ScriptEntry } from '../../reader/lessonScript';
import { haptic } from '../haptics';
import { Divider, Group, Help, Tappable, Text, TextButton } from '../kit';
import { space, type, useTheme } from '../theme';

/** How many of the latest things said the transcript shows. */
const SHOWN = 8;

/**
 * An audio lesson's transcript as it plays (lessonScript.ts): what's been said so far, the latest at
 * the bottom and the one playing marked. What's coming isn't shown, so an answer stays hidden until
 * it's been said, and Hide puts it all away to listen only. A tap on something said goes back to it. Each speaker's name has a line of its
 * own above what they say, so a long name or a large text size never runs into the words.
 */
export function LessonTranscript({ entries, seconds, language, shown, onShown, onSeek }: {
  /** Null for a lesson made before transcripts were kept. */
  entries: readonly ScriptEntry[] | null;
  seconds: number;
  /** The language being taught, so what's said in it is drawn in its font (Text menu). */
  language: Language;
  shown: boolean;
  onShown: (shown: boolean) => void;
  onSeek: (ms: number) => void;
}) {
  const c = useTheme();
  return (
    <View style={{ gap: space.s }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m }}>
        <Text accessibilityRole="header" style={{ ...type.sheetTitle, color: c.text, flexShrink: 1 }}>Transcript</Text>
        {entries ? <TextButton label={shown ? 'Hide' : 'Show'} accessibilityLabel={shown ? 'Hide the transcript' : 'Show the transcript'} onPress={() => onShown(!shown)} /> : null}
      </View>
      {!entries ? <Help>This lesson was made before transcripts were kept, so it has none.</Help>
        : shown ? <Said entries={entries} seconds={seconds} language={language} onSeek={onSeek} />
          : null}
    </View>
  );
}

function Said({ entries, seconds, language, onSeek }: { entries: readonly ScriptEntry[]; seconds: number; language: Language; onSeek: (ms: number) => void }) {
  const c = useTheme();
  const ms = seconds * 1000;
  const heard = heardSoFar(entries, seconds).slice(-SHOWN);
  if (!heard.length) return <Help>The transcript follows the lesson once it plays.</Help>;
  return (
    <Group accessibilityRole="list">
      {heard.map((e, i) => {
        const now = ms >= e.start && ms < e.end;
        const turn = e.kind === 'turn';
        const row = (
          <View style={{ paddingVertical: space.m, paddingHorizontal: space.l, gap: 2, backgroundColor: now ? c.accentFill : undefined, opacity: now || i >= heard.length - 3 ? 1 : 0.6 }}>
            {i === 0 ? null : <Divider inset={space.l} />}
            <Text style={{ ...type.footnote, fontWeight: '600', color: now ? c.accentInk : c.textSecondary }}>{speakerLabel(e)}</Text>
            <Text accessibilityLanguage={turn ? undefined : LANGUAGES[language].speech} style={{ ...type.body, color: turn ? c.accentInk : c.text, fontStyle: turn ? 'italic' : 'normal' }}>{turn ? 'Your turn' : e.text}</Text>
            {!turn && e.voice === 'native' && e.english ? <Text style={{ ...type.subhead, color: c.textSecondary }}>{e.english}</Text> : null}
          </View>
        );
        return turn ? <View key={`${e.start}-turn`}>{row}</View> : (
          <Tappable key={`${e.start}-say`} onPress={() => { haptic.tap(); onSeek(e.start); }} accessibilityRole="button" accessibilityLabel={`${speakerLabel(e)}: ${e.text}`} accessibilityHint="Plays the lesson from here" scaleTo={0.99}>
            {row}
          </Tappable>
        );
      })}
    </Group>
  );
}
