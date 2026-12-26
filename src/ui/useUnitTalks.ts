import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { skillsPausedIn } from '../anki/skillSettings';
import { nextStudyDayStart } from '../core/day';
import { failureText } from '../core/failure';
import { noClaudeKey, serverOutdated, TURN_ON_SERVER } from '../core/serverCopy';
import type { Card, Note } from '../core/types';
import type { AnkiLink } from '../db/ankiLink';
import type { Repo } from '../db/repo';
import { ApiError, type Api, type Language } from '../reader/api';
import { LANGUAGES } from '../reader/languages';
import { COURSES, coursesIn } from '../tools/courses';
import { drillSeenFor, loadDrillSeen } from '../tools/drillSeenStorage';
import { drillOfTags } from '../tools/skills';
import { isTalkStep, nextTalk, TALK_CARDS, talkLines, talkPlaces, talkSet, talkUnit, talksWanted, type TalkQuestion } from '../tools/unitTalk';
import { hasTalks, loadUnitTalks, onTalksChanged, saveTalks, talksOf } from '../tools/unitTalkStorage';
import { useApp } from './AppContext';
import { drillClip, voiceClip } from './drillClips';

/**
 * Gets what the Listening and Replying cards ask (src/tools/unitTalk.ts) from the server, which writes a unit's the first
 * time it's asked: `useTalksAhead` before the cards need them, with the recordings of the next ones up, and `useTalkSet`
 * for a card already on screen that has none on this phone (a new phone, or its file lost).
 */

/** How long after a session opens the work ahead starts: its first card is up and being read. */
const AHEAD_AFTER_MS = 3_000;
/** How long the server is given between asking for a set and asking whether it's written. */
const WRITING_RECHECK_MS = 60_000;
/** How many times a session asks again: past that the next session does. */
const WRITING_CHECKS = 5;
/** The most cards a session records sound for before they come up. */
const CLIPS_AHEAD = 6;

type Asked = { state: 'ready' } | { state: 'writing' | 'failed' | 'unreached'; problem: string };

// One request per card at a time: the work ahead may be asking for the one that comes up.
const asking = new Map<string, Promise<Asked>>();

/** Asks the server for a card's set, and keeps it when it's there. */
function askForTalks(api: Api | null, stepId: string): Promise<Asked> {
  const card = TALK_CARDS.find((t) => t.id === stepId);
  const unit = card && COURSES[card.language]?.find((u) => u.id === card.unit);
  if (!card || !unit) return Promise.resolve({ state: 'failed', problem: 'This unit is no longer in the course.' });
  if (!api) return Promise.resolve({ state: 'failed', problem: `Your server writes what this card asks. ${TURN_ON_SERVER}` });
  let asked = asking.get(stepId);
  if (!asked) {
    asked = api.unitCards({ language: card.language, kind: card.group, unit: talkUnit(unit) }).then((got): Asked => {
      if (got.state === 'writing') return { state: 'writing', problem: 'Your server is writing what this card asks. It takes a minute or two.' };
      if (got.state === 'off') return { state: 'failed', problem: noClaudeKey('write what this card asks', 'come back to this card') };
      const set = talkSet(card.group, card.unit, got);
      if (!set.length) return { state: 'failed', problem: "Your server couldn't write what this card asks. It tries again the next time you review." };
      saveTalks(stepId, set);
      return { state: 'ready' };
    }).catch((e): Asked => ({
      state: 'unreached',
      problem: e instanceof ApiError && e.status === 404
        ? serverOutdated('come back to this card after that')
        : failureText(e, { what: "Couldn't get what this card asks.", next: 'Come back to it later.' }),
    })).finally(() => asking.delete(stepId));
    asking.set(stepId, asked);
  }
  return asked;
}

/** A Listening or Replying card's questions, as its card draws them. */
export interface TalksOnCard {
  set?: readonly TalkQuestion[];
  /** Why there are none yet. Undefined while they're being asked for. */
  problem?: string;
}

/** What the card on screen asks, when it's a Listening or Replying card: from the phone, else asked for now, and again every minute while the server writes it. */
export function useTalkSet(note: Note | undefined): TalksOnCard | undefined {
  const { api } = useApp().reader;
  const stepId = useMemo(() => {
    const step = note && drillOfTags(note.tags)?.step;
    return step && isTalkStep(step) ? step.id : undefined;
  }, [note]);
  const set = useSyncExternalStore(onTalksChanged, () => (stepId ? talksOf(stepId) : undefined));
  const [trouble, setTrouble] = useState<{ stepId: string; problem: string } | null>(null);
  const missing = !!stepId && !set;
  useEffect(() => {
    if (!stepId || !missing) return undefined;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    setTrouble(null);
    const ask = async () => {
      await loadUnitTalks();
      if (!live || hasTalks(stepId)) return;
      const got = await askForTalks(api, stepId);
      if (!live || got.state === 'ready') return;
      setTrouble({ stepId, problem: got.problem });
      if (got.state === 'writing') timer = setTimeout(() => void ask(), WRITING_RECHECK_MS);
    };
    void ask();
    return () => { live = false; clearTimeout(timer); };
  }, [api, stepId, missing]);
  const problem = trouble?.stepId === stepId ? trouble?.problem : undefined;
  return useMemo(() => (stepId ? { set, problem } : undefined), [stepId, set, problem]);
}

/** Records what a card is about to say, so it plays at once when it comes up. False when the server couldn't. */
export async function recordTalk(repo: Repo, api: Api, language: Language, question: TalkQuestion): Promise<boolean> {
  const { speech } = LANGUAGES[language];
  for (const line of talkLines(question)) {
    // With no voice chosen in Settings the phone says the example answer, so only a line with a voice of its own says how the server is doing.
    const uri = line.voice ? await voiceClip(api, line.text, line.voice, speech) : await drillClip(repo, api, line.text, speech);
    if (!uri && line.voice) return false;
  }
  return true;
}

/** Once a review session: has the server write the sets the decks' cards need soon, and records the ones due today. Nothing is asked for with the server off. */
export function useTalksAhead(repo: Repo & Pick<AnkiLink, 'ankiSkillSettings'>, cards: Card[] | null, notes: Map<string, Note>, dayStartsAtHour: number): void {
  const { api } = useApp().reader;
  const open = useRef(true);
  useEffect(() => { open.current = true; return () => { open.current = false; }; }, []);
  const done = useRef(false);
  useEffect(() => {
    if (done.current || !api || !cards || !notes.size) return;
    done.current = true;
    void (async () => {
      const wait = (ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms); });
      await wait(AHEAD_AFTER_MS);
      if (!open.current) return;
      await Promise.all([loadUnitTalks(), loadDrillSeen()]);
      let settings;
      try { settings = await repo.ankiSkillSettings(); } catch { return; }
      if (!open.current) return;
      const courses = coursesIn(notes.values(), cards, new Set()).filter((p) => !skillsPausedIn(p.deck, settings));

      const until = nextStudyDayStart(new Date(), dayStartsAtHour).getTime();
      let clips = 0;
      for (const card of cards) {
        if (clips >= CLIPS_AHEAD) break;
        if (card.suspended || card.retired || new Date(card.sched.due).getTime() >= until) continue;
        const drill = drillOfTags(notes.get(card.noteId)?.tags ?? []);
        const next = drill && isTalkStep(drill.step) ? nextTalk(talksOf(drill.step.id) ?? [], drillSeenFor(drill.language, drill.step.id)) : undefined;
        if (!drill || !next) continue;
        clips++;
        if (!(await recordTalk(repo, api, drill.language, next)) || !open.current) break;
      }

      let wanted = talksWanted(talkPlaces(courses), hasTalks);
      for (let check = 0; check < WRITING_CHECKS && wanted.length && open.current; check++) {
        if (check) await wait(WRITING_RECHECK_MS);
        const writing: string[] = [];
        for (const stepId of wanted) {
          if (!open.current) return;
          const { state } = await askForTalks(api, stepId);
          if (state === 'unreached') return; // The next session asks.
          if (state === 'writing') writing.push(stepId);
        }
        wanted = writing;
      }
    })();
  }, [repo, api, cards, notes, dayStartsAtHour]);
}
