import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, ScrollView } from 'react-native';
import { failureText } from '../core/failure';
import { CATEGORY_LABELS, FRAME_CATEGORIES, FRAME_THEMES, FRAMES, type FrameCategory, type FrameThemeId, type SentenceKind } from '../tools/frames';
import type { EnglishForm } from '../tools/englishVerbs';
import { languageOfDeck } from '../tools/skills';
import { applyUserFrames, fromTyped, makeUserFrameId, NO_USER_FRAMES, ROMAN_LANGUAGES, toTyped, userFrameProblems, type UserFrame, type UserFrames } from '../tools/userFrames';
import { LANGUAGES } from '../reader/languages';
import { useApp } from './AppContext';
import { haptic } from './haptics';
import { Button, Card, CheckRow, ErrorNote, Field, Group, Help, Screen, Section, SECTION_GAP, Segments, Select, SwitchRow } from './kit';
import { readable, space } from './theme';

const capitalized = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * A frame of the owner's own (src/tools/userFrames.ts), for the deck's language: what it says in English, how the language
 * says it, the kinds of word its slot takes, its theme, and whether it asks a question. Put ___ where the word goes, in
 * both. Saved in the Anki collection with the others (`setAnkiUserFrames`), so the MCP reads it and a sync carries it; the
 * card is added with the rest of the skill cards. With an `id` it edits that frame, or removes it. The rules it checks are
 * `userFrameProblems`, the same the saved value is read with.
 */
const INFLECT_LABELS: { form: EnglishForm | undefined; label: string }[] = [
  { form: undefined, label: 'As it is' },
  { form: 'participle', label: 'Past participle (eaten)' },
  { form: 'gerund', label: 'Ending in -ing (eating)' },
  { form: 'comparative', label: 'Comparative (bigger)' },
  { form: 'superlative', label: 'Superlative (biggest)' },
];

export function FrameEditor({ deck, id, onDone }: { deck: string; id?: string; onDone: () => void }) {
  const { repo, refresh } = useApp();
  const found = useMemo(() => languageOfDeck(deck), [deck]);
  const [all, setAll] = useState<UserFrames | undefined>();
  const [english, setEnglish] = useState('');
  const [pattern, setPattern] = useState('');
  const [roman, setRoman] = useState('');
  const [theme, setTheme] = useState<FrameThemeId>(FRAME_THEMES[0].id);
  const [kind, setKind] = useState<SentenceKind>('question');
  const [slot, setSlot] = useState<FrameCategory[]>([]);
  const [verb, setVerb] = useState(false);
  const [inflect, setInflect] = useState<EnglishForm | undefined>();
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const filled = useRef(false);

  // The owner's frames as they are saved, read once, and the one being edited filled in.
  useEffect(() => {
    let live = true;
    repo.ankiUserFrames().then(({ frames }) => {
      if (!live) return;
      setAll(frames);
      const mine = id ? frames.frames.find((f) => f.id === id) : undefined;
      if (mine && found && !filled.current) {
        filled.current = true;
        const p = mine.patterns[found.language];
        setEnglish(toTyped(mine.english)); setPattern(p ? toTyped(p.text) : ''); setRoman(p?.roman ? toTyped(p.roman) : '');
        setTheme(mine.theme); setKind(mine.kind); setSlot(mine.slot); setVerb(!!mine.verb); setInflect(mine.inflect);
      }
    }).catch(() => { if (live) setAll(NO_USER_FRAMES); });
    return () => { live = false; };
  }, [repo, id, found]);

  const taken = useMemo(() => new Set([...FRAMES.map((f) => f.id), ...(all?.frames ?? []).map((f) => f.id)].filter((x) => x !== id)), [all, id]);
  const needsRoman = !!found && (ROMAN_LANGUAGES as string[]).includes(found.language);
  // A form of the word the pattern asks for (a Japanese verb's te-form) is set through the MCP; editing keeps it.
  const ownForm = found ? all?.frames.find((f) => f.id === id)?.patterns[found.language]?.form : undefined;
  const candidate: UserFrame | undefined = found ? {
    id: id ?? makeUserFrameId(english, taken),
    theme, english: fromTyped(english, '{}'), slot, kind,
    ...(verb ? { verb: true } : {}), ...(inflect ? { inflect } : {}),
    patterns: { ...(all?.frames.find((f) => f.id === id)?.patterns ?? {}), [found.language]: { text: fromTyped(pattern, '_'), ...(needsRoman || roman ? { roman: fromTyped(roman, '_') } : {}), ...(ownForm ? { form: ownForm } : {}) } },
  } : undefined;
  const problems = candidate ? userFrameProblems(candidate, taken) : [];

  const save = async () => {
    if (!candidate || !all || saving) return;
    setTried(true);
    if (problems.length) { haptic.warning(); return; }
    setSaving(true);
    try {
      const next: UserFrames = { ...all, frames: [...all.frames.filter((f) => f.id !== candidate.id), candidate] };
      await repo.setAnkiUserFrames(next);
      applyUserFrames(next);
      haptic.success();
      await refresh();
      onDone();
    } catch (e) {
      Alert.alert("Couldn't save the frame", failureText(e, { next: 'Try again.' }));
    } finally {
      setSaving(false);
    }
  };

  const remove = () => Alert.alert('Remove this frame?', 'Its card stays in your deck until you delete it from Skill cards. The frame stops being offered.', [
    { text: 'Cancel', style: 'cancel' },
    {
      text: 'Remove', style: 'destructive',
      onPress: () => void (async () => {
        if (!all || saving) return;
        setSaving(true);
        try {
          const next: UserFrames = { ...all, frames: all.frames.filter((f) => f.id !== id) };
          await repo.setAnkiUserFrames(next);
          applyUserFrames(next);
          haptic.success();
          await refresh();
          onDone();
        } catch (e) {
          Alert.alert("Couldn't remove the frame", failureText(e, { next: 'Try again.' }));
        } finally {
          setSaving(false);
        }
      })(),
    },
  ]);

  const languageName = found ? LANGUAGES[found.language].name : '';
  return (
    <Screen title={id ? 'Edit frame' : 'New frame'} largeTitle={false} footer={found ? <Button label="Save" busy={saving} disabled={!all} onPress={() => void save()} /> : undefined}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" contentContainerStyle={{ ...readable, padding: space.l, gap: SECTION_GAP }}>
        {!found ? (
          <Card><Help>{"This deck's name doesn't say which language it's in. Frames need a deck named after its language, e.g. Thai or Polski."}</Help></Card>
        ) : (
          <>
            <Section footer={<Help>Put ___ where the word goes. Each time the card comes up, a word from your deck takes its place.</Help>}>
              <Card style={{ gap: space.m }}>
                <Field label="English" value={english} onChangeText={setEnglish} placeholder="I want to see ___." autoCapitalize="sentences" autoCorrect keyboardLanguage="en-US" error={tried && !!problems.find((p) => p.startsWith('The English'))} />
                <Field label={`${languageName} pattern`} value={pattern} onChangeText={setPattern} placeholder={`${languageName} with ___`} autoCapitalize="none" autoCorrect={false} keyboardLanguage={LANGUAGES[found.language].speech} error={tried && !!problems.find((p) => p.includes('pattern needs'))} />
                {needsRoman ? (
                  <Field label={found.language === 'ja' ? 'Reading in kana' : 'Romanization'} value={roman} onChangeText={setRoman} placeholder="Same, with ___ in the same place" autoCapitalize="none" autoCorrect={false} error={tried && !!problems.find((p) => /romanization|reading/.test(p))} />
                ) : null}
              </Card>
            </Section>
            <Section title="Kind of sentence">
              <Segments options={[{ value: 'question' as const, label: 'Question' }, { value: 'statement' as const, label: 'Statement' }]} value={kind} onChange={setKind} />
            </Section>
            <Section title="Words that fit the slot" footer={<Help>A word fits when its note is tagged with the kind, such as cat::place. Choose one to four.</Help>}>
              <Group>
                {FRAME_CATEGORIES.map((cat, i) => (
                  <CheckRow key={cat} first={i === 0} label={capitalized(CATEGORY_LABELS[cat])} selected={slot.includes(cat)} onPress={() => setSlot((s) => (s.includes(cat) ? s.filter((x) => x !== cat) : [...s, cat]))} />
                ))}
              </Group>
            </Section>
            <Section title="Theme">
              <Select label="Shown under" options={FRAME_THEMES.map((t) => t.title)} value={FRAME_THEMES.find((t) => t.id === theme)!.title} onChange={(title) => setTheme(FRAME_THEMES.find((t) => t.title === title)!.id)} />
            </Section>
            <Section footer={<Help>Turn this on when the slot is a verb ("Could you ___?"). It leaves the "to" off the English: "Could you wait?" and not "Could you to wait?".</Help>}>
              <Group>
                <SwitchRow first label="The slot is a verb" value={verb} onValueChange={setVerb} />
              </Group>
            </Section>
            <Section footer={<Help>How the English says the word where it goes, when the sentence needs more than the word as it is: "Have you eaten yet?" from "to eat", "I'm eating" or "It's bigger".</Help>}>
              <Select label="English says it as" options={INFLECT_LABELS.map((l) => l.label)} value={INFLECT_LABELS.find((l) => l.form === inflect)!.label} onChange={(label) => setInflect(INFLECT_LABELS.find((l) => l.label === label)!.form)} />
            </Section>
            {tried && problems.length ? <ErrorNote message={`This frame can't be saved yet. ${problems.join(' ')}`} /> : null}
            {id ? <Button label="Remove frame…" variant="destructive" onPress={remove} /> : null}
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
