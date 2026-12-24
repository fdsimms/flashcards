import { useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { View } from 'react-native';
import type { GlossLanguage, RecapLine, Word } from '../../reader/api';
import { readFont, scaledFontSize } from '../../reader/fonts';
import { useReadingFont } from './useReadingFont';
import { glossInfo } from '../../reader/languages';
import { prefs } from '../../reader/storage';
import { besideNumber, wrapGroups } from '../../reader/wordLayout';
import { Help, Text, TextButton } from '../kit';
import { FoldRow } from './FoldRow';
import { WordView } from './ReadWord';
import { hairline, space, type, useTheme } from '../theme';

type Recap = {
  recap: string;
  line: RecapLine | null | undefined;
  language: GlossLanguage;
  /** The word whose meaning is showing, ringed while it is. */
  tapped: Word | null;
  onTap: (word: Word, x: number, y: number) => void;
};

/** Whether the English is showing. Hidden again whenever the screen is left, so the line is read before its English each time. */
function useEnglish() {
  const [english, setEnglish] = useState(false);
  useFocusEffect(useCallback(() => () => setEnglish(false), []));
  return [english, setEnglish] as const;
}

function EnglishButton({ english, onChange }: { english: boolean; onChange: (english: boolean) => void }) {
  return <TextButton label={english ? 'Hide English' : 'Show English'} chevron={english ? 'up' : 'down'} accessibilityState={{ expanded: english }} onPress={() => onChange(!english)} style={{ alignSelf: 'flex-start' }} />;
}

/**
 * Last time, at the top of an episode in the reader: what happened in the episode just read. An episode written since
 * the recap was asked for in the story's language shows it as words to tap, with its English
 * behind Show English; an older one has only the English recap and shows that.
 */
export function ReadRecap(props: Recap) {
  const c = useTheme();
  const [english, setEnglish] = useEnglish();
  if (!props.recap && !props.line) return null;
  return (
    <View style={{ marginTop: space.s, paddingTop: space.m, gap: space.xs, borderTopWidth: hairline, borderTopColor: c.border }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m }}>
        <Text style={{ ...type.subhead, fontWeight: '600', color: c.textSecondary }}>Last time</Text>
        {props.line ? <EnglishButton english={english} onChange={setEnglish} /> : null}
      </View>
      <RecapWords {...props} english={english} />
    </View>
  );
}

/** Last time on a series' page: closed until it's tapped, since the next episode opens on it. */
export function ReadRecapRow({ first, ...props }: Recap & { first?: boolean }) {
  const [open, setOpen] = useState(false);
  const [english, setEnglish] = useEnglish();
  if (!props.recap && !props.line) return null;
  return (
    <FoldRow title="Last time" first={first} open={open} onToggle={() => setOpen(!open)}>
      <RecapWords {...props} english={english} />
      {props.line ? <EnglishButton english={english} onChange={setEnglish} /> : null}
    </FoldRow>
  );
}

function RecapWords({ recap, line, language, tapped, onTap, english }: Recap & { english: boolean }) {
  const c = useTheme();
  const readingFont = useReadingFont(language);
  if (!line) return <Help>{recap}</Help>;
  const info = glossInfo(language);
  // A little under the reader's own size, as the card's secondary part; Thai stays larger, as there.
  const fontSize = scaledFontSize(info.fontSize, prefs().textSize) - 3;
  const textStyle = { fontSize, lineHeight: fontSize * info.lineHeight, font: readFont(language, readingFont) };
  return (
    <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}>
        {wrapGroups(line.words).map((chunk, j) => (
          <View key={j} style={{ flexDirection: 'row', alignItems: 'center' }}>
            {chunk.map((word, m) => (
              <WordView
                key={m}
                word={word}
                besideNumber={besideNumber(line.words, word)}
                textStyle={textStyle}
                grammar={null}
                flagged={false}
                highlighted={false}
                named={false}
                selected={tapped === word}
                onPress={onTap}
              />
            ))}
          </View>
        ))}
      </View>
      {english ? <Text style={{ ...type.subhead, color: c.textSecondary, lineHeight: 21 }}>{line.english}</Text> : null}
    </>
  );
}
