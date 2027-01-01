import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { whichWay } from '../../core/levelLine';
import { LANGUAGES } from '../../reader/languages';
import { drewFrom, drewSays, firstTime, markPair, PAIR_WORDS, pairRound, PAIRS_TITLE, wordAbout, type Drew, type PairWord } from '../../reader/picture/tonePairs';
import { gameRef } from '../../tools/planGames';
import { recordPlanItem } from '../../tools/planStorage';
import { loadToolMarks, saveToolMarks, toolMarks } from '../../tools/storage';
import { useApp } from '../AppContext';
import { drillClip } from '../drillClips';
import { haptic } from '../haptics';
import { Help, Screen, Text, TextButton } from '../kit';
import { idleMode } from '../listeningAudio';
import { PaperPage } from '../PaperPage';
import { NO_PITCH, PitchChart } from '../PitchChart';
import { usePitchLines } from '../pitchLines';
import { PlayDot } from '../PlayCircle';
import { RecordYourself } from '../RecordYourself';
import { RoundProgress } from '../RoundProgress';
import { RoundScore } from '../RoundScore';
import { HoldButton } from '../SpeakButton';
import { hairline, radius, readable, smooth, space, type, usePaper } from '../theme';
import { useHeaderInset } from '../useHeaderInset';
import { useSelfRecording } from '../useSelfRecording';
import { useSoundingButton } from '../useSoundingButton';
import { friendIn } from './PictureStart';
import { FootButton } from './PracticeCard';
import { TheirDrawing, WordPicture } from './TonePairPictures';
import { useCorrectedVoice } from './useCorrectedVoice';

const LANGUAGE = 'th' as const;
const SPEECH = LANGUAGES[LANGUAGE].speech;

/** Why a hold came to nothing, and what to do: let go before the microphone was on, or no pitch to be heard in it. */
const UNHEARD = {
  short: { title: 'That was too quick', why: 'Hold the button down while you say the word, then let go.' },
  quiet: { title: NO_PITCH.what, why: 'Say it again a little louder, or closer to the phone.' },
};

/**
 * Which one did you say? (src/reader/picture/tonePairs.ts): the learner's picture is of a word that another word differs from
 * only by its tone. They hold the button and say it, and the friend's drawing falls into place: the word their voice's pitch
 * made it, or a question mark where it did neither clearly. Then the two pitches one over the other, both words to hear, and
 * another try. What's missed the first time comes up first in the next round (marks.ts), on this phone alone.
 *
 * The take is measured on the phone and thrown away with the word; nothing is sent, and no card is graded.
 */
export function TonePairs({ onDone }: { onDone: () => void }) {
  const [round, setRound] = useState<{ words: PairWord[]; no: number } | null>(null);
  const [first, setFirst] = useState<Drew[]>([]);
  const [at, setAt] = useState(0);
  const deal = useCallback(() => {
    void loadToolMarks().then(() => {
      setFirst([]);
      setAt(0);
      setRound((was) => ({ words: pairRound(toolMarks(), Date.now()), no: (was?.no ?? 0) + 1 }));
    });
  }, []);
  useEffect(deal, [deal]);

  const word = round?.words[at];
  if (round && !word) return <HowItWent words={round.words} first={first} onAgain={deal} onDone={onDone} />;
  if (!round || !word) return <Screen title={PAIRS_TITLE} largeTitle={false}><PaperPage><View /></PaperPage></Screen>;
  return (
    <Asking
      key={`${round.no} ${at}`}
      word={word}
      progress={<RoundProgress results={first.map((d) => d === 'right')} total={round.words.length} at={at} />}
      onFirst={(drew) => {
        setFirst((all) => [...all, drew]);
        // After the stored tallies are in, so they don't write over it.
        void loadToolMarks().then(() => saveToolMarks(markPair(toolMarks(), word, drew, Date.now())));
      }}
      onNext={() => {
        // A round to its end, for Today's plan (src/tools/planGames.ts).
        if (at + 1 === round.words.length) recordPlanItem(gameRef('pairs'), LANGUAGE);
        setAt(at + 1);
      }}
    />
  );
}

/** Says the pairs' words: their Azure recordings, kept on the phone, since there are only six. */
const usePairVoice = () => {
  const { repo, reader } = useApp();
  return useCorrectedVoice({ repo, readerApi: reader.api, language: LANGUAGE, keep: true });
};

function Asking({ word, progress, onFirst, onNext }: { word: PairWord; progress: React.ReactElement; onFirst: (drew: Drew) => void; onNext: () => void }) {
  const c = usePaper();
  const { repo, reader } = useApp();
  const { api } = reader;
  const friend = friendIn(LANGUAGE);
  const { thai, drawn, other } = PAIR_WORDS[word];
  const voice = usePairVoice();
  const header = useHeaderInset();
  const [shown, setShown] = useState(false);
  const [drew, setDrew] = useState<Drew | null>(null);
  const [unheard, setUnheard] = useState<keyof typeof UNHEARD | null>(null);
  const [recording, setRecording] = useState<string>();
  useEffect(() => {
    let live = true;
    void drillClip(repo, api, thai, SPEECH, { keep: true }).then((uri) => { if (live) setRecording(uri); });
    return () => { live = false; };
  }, [repo, api, thai]);

  const stopRef = useRef<() => void>(() => undefined);
  const stopMine = useCallback(() => stopRef.current(), []);
  const rec = useSelfRecording(word, idleMode(), { onBeforeAudio: () => voice.claim(stopMine), original: () => voice.original(thai) });
  stopRef.current = () => { rec.stop(false); rec.stopTake(); };
  const say = (text: string) => { stopMine(); voice.claim(stopMine); return voice.play(text); };

  // The button can be let go before the microphone is on (the first time, iOS asks for it): that take ends as it starts.
  const held = useRef(false);
  const early = useRef(false);
  const { recording: isRecording, stop } = rec;
  useEffect(() => { if (isRecording && !held.current) { early.current = true; setUnheard('short'); stop(false); } }, [isRecording, stop]);

  const lines = usePitchLines(rec.takeUri ?? undefined, recording);
  // Each take is drawn from once. The lines come again when the word's recording does, and when the word is said again they're still the last take's.
  const judged = useRef<string | null>(null);
  const counted = useRef(false);
  useEffect(() => {
    if (!lines || judged.current === lines.take) return;
    judged.current = lines.take;
    if (early.current) { early.current = false; return; }
    if ('failed' in lines || !lines.yours) { setUnheard('quiet'); return; }
    const now = drewFrom(word, whichWay(lines.yours));
    setDrew(now);
    if (now === 'right') haptic.right(); else haptic.wrong();
    if (!counted.current) { counted.current = true; onFirst(now); }
  }, [lines]); // eslint-disable-line react-hooks/exhaustive-deps
  const measuring = !drew && !!rec.takeUri && judged.current !== rec.takeUri;

  const again = () => { stopMine(); voice.claim(stopMine); setDrew(null); setUnheard(null); setShown(true); };
  const says = drew ? drewSays(word, drew, friend.name, friend.they) : unheard ? UNHEARD[unheard]
    : { title: 'Say the word for your picture', why: `Another word sounds the same except for its tone. ${friend.name} draws the one ${friend.they} hears.` };
  const pitch = drew && lines && !('failed' in lines) && lines.yours ? lines : null;

  return (
    <Screen
      title={PAIRS_TITLE}
      largeTitle={false}
      footer={drew === 'right' ? <FootButton label="Next" onPress={onNext} /> : drew ? (
        <View style={{ flexDirection: 'row', gap: space.s }}>
          <FootButton label="Next" variant="secondary" onPress={onNext} style={{ flex: 1 }} />
          <FootButton label="Say it again" icon="mic.fill" variant="speak" onPress={again} style={{ flex: 2 }} />
        </View>
      ) : (
        <HoldButton
          active={isRecording}
          disabled={measuring}
          activeLabel="Let go when you've said it"
          hint={`Hold, say the word, and let go for ${friend.name} to draw it`}
          onHold={() => { held.current = true; early.current = false; rec.start(); }}
          onRelease={() => { held.current = false; stop(false); }}
        />
      )}
    >
      <View ref={header.ref} onLayout={header.onLayout} style={{ flex: 1, ...header.hold, paddingTop: header.top }}>
        <PaperPage>
          <ScrollView key={drew ? 'drawn' : 'asking'} contentContainerStyle={{ ...readable, padding: space.l, gap: space.l }}>
            {progress}
            <View style={{ flexDirection: 'row', gap: space.m }}>
              <WordPicture word={word} caption="Your picture" label={`Your picture: ${drawn}`} />
              <TheirDrawing word={word} drew={drew} name={friend.name} />
            </View>
            <View accessible accessibilityLiveRegion="polite" style={{ gap: space.xs }}>
              <Text style={{ ...type.sheetTitle, color: drew === 'right' ? c.goodInk : c.text, textAlign: drew ? 'left' : 'center' }}>{says.title}</Text>
              <Text style={{ ...type.body, color: c.textSecondary, textAlign: drew ? 'left' : 'center' }}>{says.why}</Text>
            </View>
            {drew ? (
              <>
                {pitch?.yours ? (
                  <View style={{ gap: space.m, padding: space.m, borderRadius: radius.l, ...smooth, backgroundColor: c.surface, borderWidth: hairline, borderColor: c.border }}>
                    <PitchChart recording={pitch.recording} yours={pitch.yours} />
                    <View style={{ flexDirection: 'row' }}><RecordYourself rec={rec} label="Record" size="box" retake={false} /></View>
                  </View>
                ) : null}
                <View>{[word, other].map((w) => <WordRow key={w} word={w} onPlay={() => say(PAIR_WORDS[w].thai)} />)}</View>
              </>
            ) : shown ? <TheWord thai={thai} onPlay={() => say(thai)} /> : (
              <View style={{ alignItems: 'center' }}><TextButton label="Show the word" onPress={() => { haptic.tap(); setShown(true); }} /></View>
            )}
          </ScrollView>
        </PaperPage>
      </View>
    </Screen>
  );
}

/** The word, for someone who didn't have it. */
function TheWord({ thai, onPlay }: { thai: string; onPlay: () => Promise<void> }) {
  const c = usePaper();
  const { playing, loading, tap } = useSoundingButton();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.m }}>
      <Text accessibilityLanguage={SPEECH} style={{ ...type.title, color: c.text }}>{thai}</Text>
      <PlayDot label="Play the word" playing={playing} loading={loading} onPress={() => tap(onPlay)} />
    </View>
  );
}

/** One of the words with its drawing, what it means and which way it goes, to hear. `went`: how it was drawn the first time. */
function WordRow({ word, went, onPlay }: { word: PairWord; went?: { text: string; right: boolean }; onPlay: () => Promise<void> }) {
  const c = usePaper();
  const { playing, loading, tap } = useSoundingButton();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.s, borderTopWidth: hairline, borderTopColor: c.border }}>
      <WordPicture word={word} size={48} />
      <View style={{ flex: 1 }}>
        <Text accessibilityLanguage={SPEECH} style={{ ...type.sheetTitle, fontWeight: '500', color: c.text }}>{PAIR_WORDS[word].thai}</Text>
        <Text style={{ ...type.subhead, color: c.textSecondary }}>{wordAbout(word)}</Text>
        {went ? <Text style={{ ...type.subhead, fontWeight: went.right ? '600' : '400', color: went.right ? c.goodInk : c.text }}>{went.text}</Text> : null}
      </View>
      <PlayDot label={`Play ${PAIR_WORDS[word].english}`} playing={playing} loading={loading} onPress={() => tap(onPlay)} />
    </View>
  );
}

function HowItWent({ words, first, onAgain, onDone }: { words: readonly PairWord[]; first: readonly Drew[]; onAgain: () => void; onDone: () => void }) {
  const voice = usePairVoice();
  const header = useHeaderInset();
  const { name } = friendIn(LANGUAGE);
  const right = first.filter((d) => d === 'right').length;
  const stop = useCallback(() => undefined, []);
  return (
    <Screen
      title="How it went"
      largeTitle={false}
      footer={(
        <View style={{ flexDirection: 'row', gap: space.s }}>
          <FootButton label="Go again" variant="secondary" onPress={onAgain} style={{ flex: 1 }} />
          <FootButton label="Done" onPress={onDone} style={{ flex: 1 }} />
        </View>
      )}
    >
      <View ref={header.ref} onLayout={header.onLayout} style={{ flex: 1, ...header.hold, paddingTop: header.top }}>
        <PaperPage>
          <ScrollView contentContainerStyle={{ ...readable, padding: space.l, gap: space.l }}>
            <RoundScore right={right} asked={words.length} what="right the first time" />
            {right < words.length ? <View style={{ alignItems: 'center' }}><Help>The rest come up first next time.</Help></View> : null}
            <View>
              {words.map((w, i) => (
                <WordRow key={w} word={w} went={{ text: firstTime(w, first[i]!, name), right: first[i] === 'right' }} onPlay={() => { voice.claim(stop); return voice.play(PAIR_WORDS[w].thai); }} />
              ))}
            </View>
          </ScrollView>
        </PaperPage>
      </View>
    </Screen>
  );
}
