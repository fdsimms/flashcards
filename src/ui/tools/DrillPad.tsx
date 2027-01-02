import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { drillPageSaid, saidIt, type Cue, type Drill, type DrillPage } from '../../reader/picture/drill';
import { PAPER } from '../../reader/picture/pad';
import { fitLine, padWords } from '../../reader/picture/padLine';
import type { Mood } from '../../reader/picture/people';
import { drawingAlone } from '../../reader/picture/stage';
import { Icon } from '../kit';
import { Across, Gap, Ink, Note, PadFrame, Slip, type PadRoom } from './PadView';

/** The tutor's notepad in a drill (src/reader/picture/drill.ts): what to say and what to say it about, and with help how it's said. */
export function DrillPad({ page, drill, mood, only, label, style }: { page: DrillPage; drill: Pick<Drill, 'word' | 'means' | 'drawings'>; mood: Mood; only?: boolean; /** VoiceOver says what's on it. */ label?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <PadFrame title={drill.word} mood={mood} only={only} label={label ? drillPageSaid(page, drill) : undefined} style={style}>
      {(room) => <Written page={page} drill={drill} {...room} />}
    </PadFrame>
  );
}

/** What to do, which can have a word of the language in it: Thai needs the taller line. */
const Tell = ({ size, bold, quiet, children }: { size: number; bold?: boolean; quiet?: boolean; children: string }) => <Ink size={size} bold={bold} quiet={quiet} style={{ lineHeight: size * 1.4, maxWidth: '98%' }}>{children}</Ink>;

function Written({ page: p, drill, u, small, readable }: PadRoom & { page: DrillPage; drill: Pick<Drill, 'word' | 'means' | 'drawings'> }) {
  const note = Math.max(13, 3.9 * u);
  // On a row of the list there's only room for what's drilled.
  if (!readable || p.page === 'title') return <Word word={drill.word} means={drill.means} u={u} small={small} readable={readable} />;
  switch (p.page) {
    case 'ask': return p.cues.length ? (
      <>
        <Tell size={note} quiet>{p.tell}</Tell>
        <Cues cues={p.cues} kind={p.kind} drawings={drill.drawings} u={u} small={small} />
      </>
    ) : (
      <>
        <Note size={note}>Your turn</Note>
        <Tell size={Math.max(15, 4.6 * u)} bold>{p.tell}</Tell>
      </>
    );
    case 'like': return (
      <>
        <Across gap={2 * u}>
          <Slip word={p.use.text} size={fitWord(p.use.text, 5 * u, 46 * u)} small={small} gold tight />
          <Ink size={small} quiet style={{ flexShrink: 1, textAlign: 'left' }}>{p.use.english}</Ink>
        </Across>
        {p.cues.length ? <Cues cues={p.cues} kind={p.kind} drawings={drill.drawings} u={u * 0.7} small={small} tight /> : <Tell size={note} bold>{p.tell}</Tell>}
      </>
    );
    case 'told': {
      const words = padWords(p.words), { size, glossed, gap } = fitLine(words, { wide: 90 * u, tall: 18 * u, small });
      return (
        <>
          <Note size={note}>Say it like this</Note>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: gap, rowGap: gap }}>
            {words.map((w, i) => <Slip key={i} word={w.text} under={glossed ? w.gloss || ' ' : undefined} size={size} small={small} gold tight />)}
          </View>
        </>
      );
    }
    case 'over': return <Ink size={Math.max(15, 4.8 * u)} bold>{saidIt(p.said)}</Ink>;
  }
}

/** As big as it is, or as small as it has to be to stay on one line. */
const fitWord = (word: string, size: number, wide: number): number => Math.min(size, wide / (Math.max(1, [...word.normalize('NFD')].filter((ch) => !/\p{M}/u.test(ch)).length) * 0.62));

function Word({ word, means, u, small, readable }: { word: string; means: string; u: number; small: number; readable: boolean }) {
  return <Slip word={word} under={readable && means.length <= 44 ? means : undefined} size={fitWord(word, 10 * u, 72 * u)} small={small} gold />;
}

/** What to answer with: one drawing or two in order, or a word and where the sentence made of it goes. */
function Cues({ cues, kind, drawings, u, small, tight }: { cues: readonly Cue[]; kind: string; drawings: Drill['drawings']; u: number; small: number; /** There's something over them. */ tight?: boolean }) {
  const then = <Icon name="chevron.right" size={Math.max(12, 4 * u)} color={PAPER.quiet} />;
  return (
    <Across gap={3 * u}>
      {cues.map((cue, i) => (
        <React.Fragment key={i}>
          {i ? then : null}
          {cue.drawing && drawings[cue.drawing] ? <SvgXml xml={drawingAlone(drawings[cue.drawing])} width={20 * u} height={20 * u} /> : <Slip word={cue.word || cue.drawing.replace(/-/g, ' ')} under={cue.english || undefined} size={fitWord(cue.word || cue.drawing, 7 * u, (cues.length > 1 || kind === 'change' ? 34 : 70) * u)} small={small} tight={tight} />}
        </React.Fragment>
      ))}
      {kind === 'change' ? <>{then}<Gap size={7 * u} /></> : null}
    </Across>
  );
}
