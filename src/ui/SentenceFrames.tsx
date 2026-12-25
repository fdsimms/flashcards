import { useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, View } from 'react-native';
import { SkillsRefused } from '../anki/skillCards';
import { DEFAULT_SKILL_SETTINGS, type SkillSettings } from '../anki/skillSettings';
import { studyDayStart } from '../core/day';
import { failureText } from '../core/failure';
import { retrievability } from '../core/order';
import { isInProgress } from '../core/progress';
import { paramsForDeck } from '../core/scheduler';
import { categoryTag, framesIn, MIN_FILLERS } from '../tools/frames';
import { fillersIn, verbsIn, frameSections, knownIn, languageOfDeck, missingByCard, SKILL_TAG, type FrameThemeSection } from '../tools/skills';
import { useApp } from './AppContext';
import { Form, Unread } from './Ghost';
import { EmptyState, ErrorNote, Group, Help, NavRow, Screen, Section, SECTION_GAP, SwitchRow, Tag } from './kit';
import { SheetScroll } from './SheetScroll';
import { SkillRowView } from './SkillRowView';
import { space, usePaper } from './theme';

/**
 * Sentence frames (src/tools/frames.ts), from a deck's Skill cards: every frame the deck's language has, grouped in
 * themes. Each theme is a skill group of its own (`frames-<theme>`), so it has its own switch, saved in the
 * collection with the other skill settings (src/anki/skillSettings.ts); it also shows how many of its frames are
 * added and running. A frame is added with the rest of the skill cards, from Skill cards. Words for frames
 * (FrameWords.tsx) says which words feed them. Every language deck but English reaches it (`FRAME_LANGUAGES`), and New
 * frame is where the learner writes their own.
 */
export function SentenceFrames({ deck, onWords, onNew, onEdit }: { deck: string; onWords: () => void; /** Opens the editor for a new frame of the owner's own. */ onNew: () => void; /** Opens the editor for one of the owner's frames. */ onEdit: (id: string) => void }) {
  const c = usePaper();
  const { repo, undo } = useApp();
  const found = useMemo(() => languageOfDeck(deck), [deck]);
  const [settings, setSettings] = useState<SkillSettings>(DEFAULT_SKILL_SETTINGS);
  // Null until the deck has been read: no frames counted yet isn't none added.
  const [sections, setSections] = useState<FrameThemeSection[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loads, setLoads] = useState(0);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const busy = useRef(false);
  // Read again when the screen comes back (a frame was saved in the editor).
  const [shown, setShown] = useState(0);
  useFocusEffect(useCallback(() => { setShown((n) => n + 1); }, []));
  // The deck's skill cards, read again after a switch changes (and after an undo).
  useEffect(() => {
    if (!found) return undefined;
    let live = true;
    (async () => {
      const [notes, cards, params, collection, saved] = await Promise.all([repo.listNotes(), repo.listCards(), repo.listDeckParams(), repo.collectionSettings(), repo.ankiSkillSettings()]);
      const now = new Date();
      const H = collection.dayStartsAtHour;
      const today = studyDayStart(now, H).getTime();
      const missing = missingByCard(cards, new Map(notes.map((n) => [n.id, n])), knownIn(notes, cards), fillersIn(notes, cards), verbsIn(notes, cards));
      const skillNotes = new Map(notes.filter((n) => n.tags.includes(SKILL_TAG) && (n.deck === deck || n.deck.startsWith(`${deck}::`))).map((n) => [n.id, n]));
      const info = cards.filter((cd) => skillNotes.has(cd.noteId) && !cd.retired).map((cd) => {
        const n = skillNotes.get(cd.noteId)!;
        const r = retrievability(cd, now, paramsForDeck(n.deck, params)?.weights ?? []);
        return {
          noteId: n.id, tags: n.tags, suspended: !!cd.suspended, started: cd.sched.state !== 0, settled: cd.sched.state !== 0 && !isInProgress(cd),
          dueInDays: Math.round((studyDayStart(new Date(cd.sched.due), H).getTime() - today) / 86_400_000),
          percent: r === undefined ? undefined : Math.round(r * 100),
          missing: missing.get(cd.id),
        };
      });
      if (live) { setSections(frameSections(found.language, info)); setSettings(saved.get(deck) ?? DEFAULT_SKILL_SETTINGS); setError(null); }
    })().catch((e) => { if (live) setError(failureText(e, { what: "Couldn't read your decks.", next: 'Try again.' })); });
    return () => { live = false; };
  }, [repo, deck, found, undo.version, shown, loads]);

  // Saves the deck's settings in the collection first, then shows them; a failed save puts the old ones back.
  const setTheme = async (group: string, on: boolean) => {
    if (busy.current) return;
    busy.current = true;
    const before = settings;
    const next = { ...settings, off: on ? settings.off.filter((o) => o !== group) : [...settings.off, group].sort() } as SkillSettings;
    setSettings(next);
    try {
      if (!(await repo.setAnkiSkillSettings(deck, next))) throw new SkillsRefused(`Anki doesn't have a deck called "${deck}" yet. Sync with your Anki server, then try again.`);
    } catch (e) {
      setSettings(before);
      Alert.alert("Couldn't save skill card settings", failureText(e, { next: 'Try again.' }));
    } finally {
      busy.current = false;
    }
  };

  // The owner's frames in this language, which `shown` reads again on coming back from the editor.
  const mine = useMemo(() => (found ? framesIn(found.language).filter((f) => f.frame.user) : []), [found, shown, sections]);
  // Known without reading the deck, so the screen doesn't show "no frames" while its cards load.
  const hasFrames = useMemo(() => (found ? framesIn(found.language).length > 0 : false), [found, shown, sections]);
  const loading = hasFrames && !sections && !error;
  // The themes are the language's own; only how many of each are added is the deck's.
  const themes = sections ?? (loading && found ? frameSections(found.language, []) : []);
  const total = themes.reduce((n, s) => n + s.rows.length, 0);
  const added = themes.reduce((n, s) => n + s.added, 0);
  const running = themes.reduce((n, s) => n + s.running, 0);
  return (
    <Screen title="Sentence frames" largeTitle={false}>
      <SheetScroll gap={SECTION_GAP}>
        {!found ? (
          <Help>{"This deck's name doesn't say which language it's in. Sentence frames need a deck named after its language, e.g. Thai or Polski."}</Help>
        ) : (
          <>
            {hasFrames ? themes.length > 0 && (
              <Form loading={loading} quiet gap={0}>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
                  <Unread>
                    <Tag text={`${total} frames`} color={c.accentInk} fill={c.accentFill} />
                    <Tag text={`${added} added`} color={c.textSecondary} fill={c.fill} />
                    <Tag text={`${running} running`} color={c.goodInk} fill={c.goodFill} />
                  </Unread>
                </View>
              </Form>
            ) : (
              <EmptyState icon="text.bubble" title={`No sentence frames for ${found.name} yet`} />
            )}
            <Section footer={(
              <>
                {hasFrames ? null : <Help>{`A frame is a sentence with a gap that a word from your deck fills, e.g. "I want to go to the ___". Each time its card comes up, a different word goes in the gap. Franki has none for ${found.name}, so write your own with New frame.`}</Help>}
                <Help>{`A frame starts once you know ${MIN_FILLERS} words of a kind it takes, each tagged with its kind, such as ${categoryTag('place')}. Words for frames shows what you have.`}</Help>
              </>
            )}>
              <Group>
                <NavRow first label="Words for frames" detail="Which words each kind of frame uses" onPress={onWords} />
                <NavRow label="New frame" detail="Add a sentence pattern of your own" icon={{ name: 'plus', color: c.accentInk }} onPress={onNew} />
              </Group>
            </Section>
            {mine.length ? (
              <Section title="Your frames" footer={<Help>Frames you added. They are saved with your collection, so Claude can see and add them too. A new one's card is added from Skill cards, with the Add button there. If automatic adding is on, your server adds it after your next sync.</Help>}>
                <Group>
                  {mine.map((f, i) => <NavRow key={f.frame.id} first={i === 0} label={f.english.replace(/\{\}/, '___')} detail={f.pattern.text.replace('_', '___')} onPress={() => onEdit(f.frame.id)} />)}
                </Group>
              </Section>
            ) : null}
            {hasFrames && error ? <ErrorNote message={error} onRetry={() => { setError(null); setLoads((n) => n + 1); }} /> : null}
            <Form loading={loading} gap={SECTION_GAP}>
            {themes.map((sec, si) => {
              const on = !settings.off.includes(sec.group);
              const shown = !!open[sec.id];
              return (
                <Section key={sec.id} title={sec.title} footer={si === themes.length - 1 ? <Help>Frames come in two at a time: a new one starts once you have reviewed one that started. Add frames from Skill cards.</Help> : undefined}>
                  <Group>
                    <NavRow first label={shown ? 'Hide frames' : 'Show frames'} detail={`${sec.added} of ${sec.rows.length} added\n${sec.running} running`} onPress={() => setOpen((o) => ({ ...o, [sec.id]: !o[sec.id] }))} />
                    <SwitchRow label="Practice these frames" hint={on ? undefined : 'Switched off: no new cards are added for this theme. Ones already added stay.'} value={on} onValueChange={(v) => void setTheme(sec.group, v)} />
                  </Group>
                  {shown ? (
                    <View>
                      {sec.rows.map((row, i) => <SkillRowView key={row.title} row={row} first={i === 0} />)}
                    </View>
                  ) : null}
                </Section>
              );
            })}
            </Form>
          </>
        )}
      </SheetScroll>
    </Screen>
  );
}
