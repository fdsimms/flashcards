import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { AUTOPLAY_WAIT_MS, sounding, whenQuiet } from '../core/sounding';
import { hasSoundTurn, takeSoundTurn } from '../core/soundTurn';
import type { Repo } from '../db/repo';
import { LANGUAGES } from '../reader/languages';
import type { HearingWord } from '../tools/hearing';
import { cardWords, heardOf } from '../tools/hearingCards';
import { questionKey, type HearingStep } from '../tools/skills';
import { answerStateOf } from './AnswerChoice';
import { useApp } from './AppContext';
import { haptic } from './haptics';
import { Text, TextButton } from './kit';
import { MissedRow } from './DrillScore';
import type { SkillDrillState } from './SkillDrill';
import { space, type, useTheme } from './theme';
import { ListenFor, NOT_PLAYED, voiceLine, WordChoice } from './tools/HearingParts';
import { FootButton, ListenPrompt, PickFooter } from './tools/PracticeCard';
import { PlayButton, Status, ToolLanguage } from './tools/ToolScreen';
import { useHearingAudio, type HeardIn } from './tools/useHearingAudio';
import type { useAnswerScroll } from './useAnswerScroll';
import type { useDrillSound } from './useDrillSound';
import { useLasting } from './useLasting';
import { useSoundWait } from './useSoundingButton';

/**
 * Hearing sounds as a skill card in Review (src/tools/hearingCards.ts): a word plays as the question comes up, in a
 * different voice from the last one, and the words it could have been are under the card. The one tapped is only
 * marked in the drill: the rating is the learner's, as on every skill card. Practice's Hearing sounds
 * (tools/HearingTool.tsx) asks the same way, from the same pieces and the same recordings.
 */

/** The card's sounds: Review holds it, since the card's face and the footer under it both play its words. Off for every other card. */
export function useSkillHearing({ skill, showing, repo, sound }: { skill: SkillDrillState; showing: string | undefined; repo: Repo; /** Review's rules for a sound that plays by itself. */ sound: ReturnType<typeof useDrillSound> }) {
  const { api } = useApp().reader;
  const { drill, question } = skill;
  const step = drill?.step.group === 'hearing' ? (drill.step as HearingStep) : undefined;
  const language = step ? drill?.language : undefined;
  const about = step?.sound;
  const words = useMemo(() => (language && about ? cardWords(language, about) : []), [language, about]);
  const audio = useHearingAudio(repo, api, language, { ahead: words });
  const { play: playWord, prepare, drop, ready } = audio;
  const asked = question?.kind === 'sound' && !skill.done ? heardOf(question) : undefined;
  const target = asked?.words[asked.target];
  /** This asking of the question: a pair that comes round again, or the next one after a skip, is another. */
  const key = asked && question ? `${showing} ${skill.results.length} ${skill.total} ${questionKey(question)}` : undefined;
  const keyNow = useRef(key);
  keyNow.current = key;
  // Its recording is made the first time it's heard: the play button shows that, as it does the wait for the language's voices.
  const { wait: shownWait, loading } = useSoundWait();
  const voicesWait = useLasting(!!key && !ready);
  // How the latest word asked for was played: null while it's on its way.
  const [heard, setHeard] = useState<{ key: string | undefined; how: HeardIn | null } | null>(null);
  // The voice of the next word: each one moves on, across questions too, so no word is in the voice of the one before.
  const turn = useRef(Math.floor(Math.random() * 4));
  const latest = useRef(0);

  const start = useCallback(async (word: HearingWord, { wait, compare }: { wait?: boolean; compare?: boolean }) => {
    const mine = ++latest.current;
    drop();
    // Another word on the screen waiting to sound (a line being recorded) gives way to this one.
    const place = takeSoundTurn();
    setHeard({ key: keyNow.current, how: null });
    // The last card's word finishes before one that plays by itself; a play button's replaces it at once.
    if (wait) await whenQuiet(sounding, AUTOPLAY_WAIT_MS);
    if (mine !== latest.current || !hasSoundTurn(place)) return;
    sounding.stop();
    const voice = turn.current;
    if (!compare) turn.current++;
    const playing = playWord(word, voice);
    if (wait) shownWait(playing);
    const how = await playing;
    if (mine === latest.current) setHeard({ key: keyNow.current, how });
  }, [playWord, drop, shownWait]);

  const { auto, dropHeld } = sound;
  useEffect(() => {
    if (!key || !target || !ready || skill.shown) return;
    auto(() => void start(target, { wait: true }));
    // Its question gone before it could play (a held one, one still being recorded): it's dropped.
    return () => { latest.current++; drop(); dropHeld(); };
  }, [key, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  const how = heard && heard.key === key ? heard.how : undefined;

  // The next question's word is recorded while this one is answered: the list recorded ahead isn't in the round's order.
  const coming = skill.next?.kind === 'sound' ? heardOf(skill.next) : undefined;
  const comingWord = coming?.words[coming.target];
  useEffect(() => {
    // Until this question's word has played, its own voice is still to be used up.
    if (comingWord) prepare(comingWord, turn.current + (how ? 0 : 1));
  }, [comingWord, how, prepare]);

  return {
    /** The question's words, the one played and what to listen for in it. */
    asked,
    /** The word again, in the next voice. */
    again: () => { if (!target || !ready) return undefined; dropHeld(); return start(target, {}); },
    /** One of the words, to compare: all in one voice, so only the sound differs. */
    compare: (word: HearingWord) => start(word, { compare: true }),
    /** The question's word is on its way. */
    loading: loading || voicesWait,
    /** The line under the play button: that it's waiting to be played, or that it was in the phone's voice. Where it waits for a tap, the line's room is kept once it's heard, so the card doesn't move. */
    line: how === undefined && !sound.playsAlone ? 'Tap the play button to hear the word.' : voiceLine(how ?? null) ?? (sound.playsAlone ? undefined : ' '),
    /** The word couldn't be played: it needs its recording, and there is none. */
    unplayed: how?.kind === 'none',
  };
}

export type SkillHearing = ReturnType<typeof useSkillHearing>;

/** What to do about a word that can't be played, as the footer offers it. */
const stuckLine = (skill: SkillDrillState) => `${NOT_PLAYED} ${skill.results.length ? 'Skip it to go on.' : skill.canSkip ? 'Bury the card until tomorrow, or skip this word.' : 'Bury the card until tomorrow.'}`;

/** The question on the card: the play button and what's asked, then once a word is picked, whether it was that one and what to listen for. */
export function SoundFace({ skill, hearing, mark }: { skill: SkillDrillState; hearing: SkillHearing; /** Scrolls the answer into view. */ mark: ReturnType<typeof useAnswerScroll>['mark'] }) {
  const c = useTheme();
  const { asked } = hearing;
  if (!asked) return null;
  const { words, target, tip, label } = asked;
  const right = skill.picked === target;
  return (
    <View style={{ alignSelf: 'stretch', gap: space.xl }}>
      <ListenPrompt wave beside answered={skill.shown} label="Play the word again" question="Which did you hear?" hint={hearing.unplayed ? stuckLine(skill) : hearing.line} loading={!skill.shown && hearing.loading} onPlay={hearing.again} />
      {skill.shown ? (
        <View style={{ gap: space.m }}>
          <View {...mark} style={{ height: 1, backgroundColor: c.textTertiary, opacity: 0.6 }} />
          {right ? <Status tone="good">Right.</Status> : <Status tone="bad">{`Incorrect. It was ${words[target].word}.`}</Status>}
          {right ? null : <ListenFor label={label} tip={tip} compare />}
          {hearing.unplayed ? <Text style={{ ...type.subhead, color: c.textSecondary }}>{NOT_PLAYED}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

/** Under the card: the words it could have been, then Next. A word that can't be played has none to pick from, and is skipped or the card buried. */
export function SoundFooter({ skill, hearing, onFinished, onBury }: { skill: SkillDrillState; hearing: SkillHearing; onFinished: () => void; onBury: () => void }) {
  const { asked } = hearing;
  if (!skill.drill || !asked) return null;
  const { words, target } = asked;
  const pick = (i: number) => {
    if (i === target) haptic.right(); else haptic.wrong();
    skill.pick(i);
  };
  const skip = () => { haptic.select(); if (skill.skip()) onFinished(); };
  if (hearing.unplayed && !skill.shown) {
    // With nothing answered there is nothing to rate, so the card waits for tomorrow; after that the round goes on without the word.
    if (skill.results.length) return <FootButton label="Skip this word" onPress={skip} />;
    return (
      <View style={{ gap: space.s }}>
        {skill.canSkip ? <TextButton label="Skip this word" onPress={skip} style={{ alignSelf: 'center' }} /> : null}
        <FootButton label="Bury until tomorrow" onPress={onBury} />
      </View>
    );
  }
  return (
    <ToolLanguage.Provider value={skill.drill.language}>
      <PickFooter
        answered={skill.shown}
        next={skill.results.length + 1 >= skill.total ? 'See how you did' : 'Next'}
        onNext={() => { haptic.select(); if (skill.mark(!!skill.checked)) onFinished(); }}
        giveUp={{ label: "I don't know", onPress: () => pick(-1) }}
      >
        {words.map((w, i) => (
          <WordChoice key={w.word} word={w} beside state={answerStateOf(skill.shown, i === target, i === skill.picked)} onPress={() => pick(i)} onPlay={skill.shown ? () => hearing.compare(w) : undefined} />
        ))}
      </PickFooter>
    </ToolLanguage.Provider>
  );
}

/** The words missed in this drill, each with the one picked instead and a play button, on the card's back once the drill is done. */
export function MissedSounds({ skill, hearing }: { skill: SkillDrillState; hearing: SkillHearing }) {
  const c = useTheme();
  if (skill.drill?.step.group !== 'hearing') return null;
  const speech = LANGUAGES[skill.drill.language].speech;
  return (
    <ToolLanguage.Provider value={skill.drill.language}>
      {skill.asked.map(({ question, right, picked }, i) => {
        const found = question.kind === 'sound' && !right ? heardOf(question) : undefined;
        if (!found) return null;
        const word = found.words[found.target];
        const instead = picked === undefined || picked === found.target ? undefined : found.words[picked];
        return (
          <MissedRow
            key={i}
            answer={word.word}
            speech={speech}
            under={instead ? `You picked ${instead.word}` : picked === -1 ? "You didn't know" : undefined}
            play={<PlayButton label={`Play ${word.word}`} onPress={() => hearing.compare(word)} />}
          />
        );
      })}
      {hearing.unplayed ? <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{NOT_PLAYED}</Text> : null}
    </ToolLanguage.Provider>
  );
}
