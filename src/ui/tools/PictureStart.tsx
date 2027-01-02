import { router } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { failureText } from '../../core/failure';
import type { Language } from '../../reader/api';
import { friendRoles } from '../../reader/justTalk';
import { LANGUAGES } from '../../reader/languages';
import { SHORT_WINDOW } from '../../reader/picture/fit';
import { gameAbout, gameTitle, type ChatPicture, type FriendGame, type Game } from '../../reader/picture/games';
import { layOut, type Spot } from '../../reader/picture/layout';
import { DIFFER_SAMPLE, DIFFER_THEIRS, MOVE_SAMPLE, ROW_SAMPLE, START_DRAWING, START_SAMPLE } from '../../reader/picture/samples';
import type { Regular } from '../../reader/picture/regulars';
import { isStall } from '../../reader/picture/stalls';
import type { ThingId } from '../../reader/picture/things';
import { haptic } from '../haptics';
import { ErrorNote, Icon, Tappable, Text, TextButton } from '../kit';
import { footerGap, hairline, radius, smooth, space, type, useTheme } from '../theme';
import { useSpokenAnswer } from '../useSpokenAnswer';
import { BAR_HOW, BarExample } from './BarStart';
import type { ToolScreenProps } from './index';
import { newPicture, type MadeHere } from './newPicture';
import { PicturesLow } from './PicturesLow';
import { PictureView } from './PictureView';
import { FootButton } from './PracticeCard';
import { StallExample, stallHow } from './StallStart';
import { TutorStart } from './TutorStart';

const NOTHING = () => undefined;
/** The friend, as a sentence says them. */
interface Friend {
  name: string;
  they: string;
  their: string;
}
export const friendIn = (language: Language): Friend => {
  const { name, gender } = friendRoles(language);
  return gender === 'female' ? { name, they: 'she', their: 'her' } : { name, they: 'he', their: 'his' };
};

/** What the row and start screen of each game with the friend show, and the words on them. */
interface Shown {
  row: { spots: readonly Spot[]; rings?: ReadonlySet<ThingId> };
  /** On the start screen: the learner's picture, and beside it the friend's where there's one. */
  mine: readonly Spot[];
  theirs?: { spots: readonly Spot[]; drawn?: boolean };
  rings?: ReadonlySet<ThingId>;
  how: (friend: Friend) => string[];
}

const TOLD = layOut(START_SAMPLE), MOVED = layOut(MOVE_SAMPLE), DIFFERENT = layOut(DIFFER_SAMPLE), SHIRT: ReadonlySet<ThingId> = new Set(['shirt']);
const SHOWN: Record<FriendGame, Shown> = {
  tell: {
    row: { spots: layOut(ROW_SAMPLE) },
    mine: TOLD,
    theirs: { spots: layOut(START_DRAWING, TOLD), drawn: true },
    how: ({ name, they }) => [
      `You get a picture that ${name} can't see. Say what's in it, and ${they} draws it.`,
      "Don't know a word? Tap the thing in your picture, then ask what it's called.",
      'At the end, you see how close it is.',
    ],
  },
  move: {
    row: { spots: MOVED },
    mine: MOVED,
    how: ({ name }) => [
      `Your things are waiting outside a new room. Say what each one is and where it goes, and ${name} carries it in.`,
      "Don't know a word? Tap the thing, then ask what it's called.",
      'Use “on”, “under” and “in” at least once each.',
    ],
  },
  differ: {
    row: { spots: DIFFERENT, rings: SHIRT },
    mine: DIFFERENT,
    theirs: { spots: layOut(DIFFER_THEIRS, DIFFERENT) },
    rings: SHIRT,
    how: ({ name, their }) => [
      `You and ${name} each have a picture of the same place, and can't see each other's. Three things in them aren't the same.`,
      `Ask ${name} about ${their} picture. When something isn't like yours, tap it in yours.`,
      'At the end, you see both pictures.',
    ],
  },
};

/** One of them in Situations' list: opens its start screen. The stalls are tiles under these (StallStart.tsx). */
export function PictureRow({ game, language, onPress }: { game: FriendGame; language: Language; onPress: () => void }) {
  const { row } = SHOWN[game];
  return <GameRow title={gameTitle(game, language)} about={gameAbout(game, language)} onPress={onPress} picture={(style) => <PictureView {...row} mine style={style} />} />;
}

/** What a row's words and its chevron need beside the picture, at the usual text size. With less, they go under it, so a long word isn't broken. */
const WORDS_ROOM = 120;

/** A row of the list, for these and for Which one did you say? (TonePairsRow.tsx): a picture, what it's called and what happens in it. */
export function GameRow({ title, about, picture, onPress }: { title: string; about: string; picture: (style: StyleProp<ViewStyle>) => React.ReactElement; onPress: () => void }) {
  const c = useTheme();
  const { fontScale } = useWindowDimensions();
  const edge = { borderWidth: hairline, borderColor: c.cards?.edge ?? c.border, ...smooth } as const;
  return (
    <Tappable
      onPress={() => { haptic.tap(); onPress(); }}
      accessibilityRole="button"
      scaleTo={0.985}
      style={{ ...edge, backgroundColor: c.surface, borderRadius: radius.l, padding: space.m, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.m }}
    >
      {picture({ ...edge, width: '36%', maxWidth: 180, borderRadius: radius.m })}
      <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: WORDS_ROOM * fontScale, flexDirection: 'row', alignItems: 'center', gap: space.m }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ ...type.headline, color: c.text }}>{title}</Text>
          <Text style={{ ...type.subhead, color: c.textSecondary }}>{about}</Text>
        </View>
        <Icon name="chevron.right" size={13} color={c.textDim} />
      </View>
    </Tappable>
  );
}

/** A game's start screen, as the front of a card: an example, and what will happen. */
export function PictureStart({ repo, game, language, onDrill }: { repo: ToolScreenProps['repo']; game: MadeHere; language: Language; /** From a lesson's: a drill instead. */ onDrill?: () => void }) {
  const c = useTheme();
  const framed = { borderWidth: hairline, borderColor: c.cards?.edge ?? c.border, borderRadius: radius.m, ...smooth } as const;
  if (game === 'lesson') return <TutorStart framed={framed} onDrill={onDrill} />;
  return (
    <View style={{ gap: space.m, alignItems: 'center' }}>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: space.m, alignSelf: 'stretch', paddingBottom: space.s }}>
        {isStall(game) ? <View style={{ flex: 1, maxWidth: 260 }}><StallExample stall={game} style={framed} /></View> : game === 'meet' ? <View style={{ flex: 1, maxWidth: 340 }}><BarExample language={language} style={framed} /></View> : <Example {...SHOWN[game]} framed={framed} />}
      </View>
      <Text accessibilityRole="header" style={{ ...type.heroLong, color: c.text, textAlign: 'center' }}>{gameTitle(game, language)}</Text>
      {(isStall(game) ? stallHow(game) : game === 'meet' ? BAR_HOW : SHOWN[game].how(friendIn(language))).map((line) => (
        <Text key={line} style={{ ...type.body, color: c.textSecondary, textAlign: 'center', maxWidth: 340 }}>{line}</Text>
      ))}
      {game in SHOWN ? <PicturesLow repo={repo} language={language} /> : null}
    </View>
  );
}

function Example({ mine, theirs, rings, framed }: Pick<Shown, 'mine' | 'theirs' | 'rings'> & { framed: StyleProp<ViewStyle> }) {
  return (
    <>
      <View style={{ flex: 1, maxWidth: theirs ? undefined : 260 }}><PictureView spots={mine} mine rings={rings} style={framed} /></View>
      {theirs ? <View style={{ flex: 1 }}><PictureView spots={theirs.spots} mine={!theirs.drawn} rings={rings} style={framed} /></View> : null}
    </>
  );
}

/**
 * Its two ways to start: talking hands-free, with each of the other person's lines heard before its text shows, or with the
 * text there from the start. The first needs Answer by speaking for the language, and opens where that's turned on while it's off.
 * `again`: who is at the bar again, and `onSomeoneNew` meets somebody else instead.
 */
export function PictureStartButtons({ repo, game, language, again, onSomeoneNew, make, disabled, onStart }: {
  repo: ToolScreenProps['repo'];
  game: Game;
  language: Language;
  again?: Regular;
  onSomeoneNew?: () => void;
  /** Makes a role-play (PlayStart.tsx) or a drill (DrillStart.tsx), which Claude writes: it can take a while, and fail. What to say while it does, and when it has. */
  make?: { picture: () => Promise<ChatPicture>; writing: string; failed: string };
  /** There's something to fill in first. */
  disabled?: boolean;
  /** `spoken`: Listen and speak was tapped rather than Show text from the start. */
  onStart: (picture: ChatPicture, spoken: boolean) => void;
}) {
  const c = useTheme();
  const hearing = useSpokenAnswer(LANGUAGES[language].speech, { onHeard: NOTHING });
  const [failed, setFailed] = useState<string | null>(null);
  const [making, setMaking] = useState<'spoken' | 'text' | null>(null);
  const beside = useWindowDimensions().height < SHORT_WINDOW && !!again;
  // Set while a picture is being made, so a second tap makes no second one; cleared by leaving, so it doesn't start then.
  const wanted = useRef<object | null>(null);
  useEffect(() => () => { wanted.current = null; }, []);
  const start = async (spoken: boolean) => {
    if (wanted.current) return;
    const mine = {};
    wanted.current = mine;
    haptic.tap();
    setMaking(spoken ? 'spoken' : 'text');
    setFailed(null);
    try {
      const picture = make ? await make.picture() : game === 'play' || game === 'drill' ? null : await newPicture(repo, language, game, again);
      if (picture && wanted.current === mine) onStart(picture, spoken);
    } catch (e) {
      if (wanted.current !== mine) return;
      wanted.current = null;
      setMaking(null);
      setFailed(failureText(e, { what: make?.failed ?? "Couldn't make a picture.", next: 'Try again, or pick another one.' }));
    }
  };
  return (
    <View style={{ gap: footerGap(c) }}>
      {failed ? <ErrorNote message={failed} /> : null}
      <View style={{ gap: space.s }}>
        <FootButton label="Listen and speak" icon="mic.fill" variant={hearing.available ? 'primary' : 'secondary'} busy={making === 'spoken'} disabled={disabled || making === 'text'} onPress={() => { if (hearing.available) void start(true); else router.push('/speaking'); }} />
        <Text style={{ ...type.footnote, color: c.textSecondary, textAlign: 'center' }}>
          {making && make ? make.writing : hearing.available ? "Each line's text shows once you've answered it, or when you tap Show the text." : 'This needs Answer by speaking for this language. Tap to open Settings, Speaking.'}
        </Text>
      </View>
      <View style={beside ? { flexDirection: 'row', alignItems: 'center', gap: space.s } : { gap: footerGap(c) }}>
        {/* The owner's choice, 2 January 2027: over "With the text" (awkward), "Read along" and "Listen and read". */}
        <FootButton label="Show text from the start" variant={hearing.available ? 'secondary' : 'primary'} busy={making === 'text'} disabled={disabled || making === 'spoken'} style={beside ? { flex: 1 } : undefined} onPress={() => void start(false)} />
        {again && onSomeoneNew ? <TextButton label="Meet someone new" onPress={onSomeoneNew} disabled={!!making} style={{ alignSelf: 'center' }} /> : null}
      </View>
    </View>
  );
}
