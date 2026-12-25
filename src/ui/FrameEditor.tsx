import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, View } from 'react-native';
import { failureText } from '../core/failure';
import { GRAMMAR_POINTS } from '../core/grammar';
import { TURN_ON_SERVER } from '../core/serverCopy';
import { CATEGORY_LABELS, FRAME_CATEGORIES, FRAME_THEMES, FRAMES, patternForms, type FrameCategory, type FrameThemeId, type SentenceKind } from '../tools/frames';
import type { EnglishForm } from '../tools/englishVerbs';
import { languageOfDeck } from '../tools/skills';
import type { WritingCheck } from '../reader/api';
import { applyUserFrames, frameCheckRequest, fromTyped, makeUserFrameId, NO_USER_FRAMES, ROMAN_LANGUAGES, toTyped, userFrameProblems, type UserFrame, type UserFrames } from '../tools/userFrames';
import { LANGUAGES } from '../reader/languages';
import { useApp } from './AppContext';
import { haptic } from './haptics';
import { Button, Card, CheckRow, ErrorNote, Field, Group, Help, Screen, Section, SECTION_GAP, Segments, Select, SwitchRow, Text } from './kit';
import { sheetFooter, SheetScroll } from './SheetScroll';
import { space, type, usePaper } from './theme';

const capitalized = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * A frame of the owner's own (src/tools/userFrames.ts), for the deck's language: what it says in English, how the language
 * says it, the kinds of word its slot takes, its theme, whether it asks a question, and the grammar point it is practice for
 * (with the form of the verb it takes, and whether it starts later: src/tools/grammarCards.ts). Put ___ where the word goes, in
 * both. Saved in the Anki collection with the others (`setAnkiUserFrames`), so the MCP reads it and a sync carries it; the
 * card is added with the rest of the skill cards. With an `id` it edits that frame, or removes it. The rules it checks are
 * `userFrameProblems`, the same the saved value is read with.
 */
/** What the two Grammar pickers show when nothing is chosen. */
const NO_POINT = 'None';
const NO_FORM = 'As in its note';

const INFLECT_LABELS: { form: EnglishForm | undefined; label: string }[] = [
  { form: undefined, label: 'As it is' },
  { form: 'participle', label: 'Past participle (eaten)' },
  { form: 'past', label: 'Past (ate)' },
  { form: 'gerund', label: 'Ending in -ing (eating)' },
  { form: 'comparative', label: 'Comparative (bigger)' },
  { form: 'superlative', label: 'Superlative (biggest)' },
];

export function FrameEditor({ deck, id, onDone }: { deck: string; id?: string; onDone: () => void }) {
  const { repo, refresh, reader } = useApp();
  const c = usePaper();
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
  const [point, setPoint] = useState<string | undefined>();
  const [form, setForm] = useState<string | undefined>();
  const [later, setLater] = useState(false);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  // Saving to take the frame out, which Remove shows rather than Save.
  const [removing, setRemoving] = useState(false);
  // Claude's check of the pattern, asked on a tap. It belongs to the words it was asked about, so an edit hides it.
  const [checked, setChecked] = useState<{ key: string; result: WritingCheck } | undefined>();
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState<string | undefined>();
  const asking = useRef(0);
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
        setPoint(p?.point); setForm(p?.form); setLater(!!p?.later);
      }
    }).catch(() => { if (live) setAll(NO_USER_FRAMES); });
    return () => { live = false; };
  }, [repo, id, found]);

  const taken = useMemo(() => new Set([...FRAMES.map((f) => f.id), ...(all?.frames ?? []).map((f) => f.id)].filter((x) => x !== id)), [all, id]);
  const needsRoman = !!found && (ROMAN_LANGUAGES as string[]).includes(found.language);
  // The language's grammar points, in the order they're learned, and the forms of a verb or a noun its notes have (none for most languages).
  const points = useMemo(() => (found ? GRAMMAR_POINTS.filter((g) => g.language === found.language).sort((a, b) => (a.level ?? 0) - (b.level ?? 0)) : []), [found]);
  const forms = found ? patternForms(found.language) : [];
  const candidate: UserFrame | undefined = found ? {
    id: id ?? makeUserFrameId(english, taken),
    theme, english: fromTyped(english, '{}'), slot, kind,
    ...(verb ? { verb: true } : {}), ...(inflect ? { inflect } : {}),
    patterns: { ...(all?.frames.find((f) => f.id === id)?.patterns ?? {}), [found.language]: { text: fromTyped(pattern, '_'), ...(needsRoman || roman ? { roman: fromTyped(roman, '_') } : {}), ...(form ? { form } : {}), ...(point ? { point, ...(later ? { later: true } : {}) } : {}) } },
  } : undefined;
  const problems = candidate ? userFrameProblems(candidate, taken) : [];

  // What Claude was asked, and the words it was asked about: an answer is shown only while both are still what was typed.
  const checkRequest = found ? frameCheckRequest(found.language, english, pattern, slot) : undefined;
  const checkKey = `${english}\n${pattern}`;
  const checkPattern = async () => {
    if (!reader.api || !checkRequest || checking) return;
    const asked = ++asking.current;
    const askedKey = checkKey;
    setChecking(true);
    setCheckError(undefined);
    try {
      const result = await reader.api.checkWriting(checkRequest);
      if (asked === asking.current) setChecked({ key: askedKey, result });
    } catch (e) {
      if (asked === asking.current) setCheckError(failureText(e, { what: "Couldn't check the pattern.", next: 'Try again.' }));
    } finally {
      if (asked === asking.current) setChecking(false);
    }
  };
  const applyChecked = (corrected: string) => {
    haptic.tap();
    setPattern(toTyped(corrected));
    // The romanization or reading no longer matches the new wording, so it is asked for again.
    if (needsRoman) setRoman('');
    setChecked(undefined);
  };
  const shown = checked && checked.key === checkKey ? checked.result : undefined;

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
        setRemoving(true);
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
          setRemoving(false);
        }
      })(),
    },
  ]);

  const languageName = found ? LANGUAGES[found.language].name : '';
  return (
    <Screen title={id ? 'Edit frame' : 'New frame'} largeTitle={false} {...sheetFooter(c, found ? <Button label="Save" busy={saving && !removing} disabled={!all || removing} onPress={() => void save()} /> : null)}>
      <SheetScroll gap={SECTION_GAP} keyboardShouldPersistTaps="handled">
        {!found ? (
          <Help>{"This deck's name doesn't say which language it's in. Frames need a deck named after its language, e.g. Thai or Polski."}</Help>
        ) : (
          <>
            <Section footer={<Help>Put ___ where the word goes. Each time the card comes up, a word from your deck takes its place.</Help>}>
              <View style={{ gap: space.m }}>
                <Field label="English" value={english} onChangeText={setEnglish} placeholder="I want to see ___." autoCapitalize="sentences" autoCorrect keyboardLanguage="en-US" error={tried && !!problems.find((p) => p.startsWith('The English'))} />
                <Field label={`${languageName} pattern`} value={pattern} onChangeText={setPattern} placeholder={`${languageName} with ___`} autoCapitalize="none" autoCorrect={false} keyboardLanguage={LANGUAGES[found.language].speech} error={tried && !!problems.find((p) => p.includes('pattern needs'))} />
                {needsRoman ? (
                  <Field label={found.language === 'ja' ? 'Reading in kana' : 'Romanization'} value={roman} onChangeText={setRoman} placeholder="Same, with ___ in the same place" autoCapitalize="none" autoCorrect={false} error={tried && !!problems.find((p) => /romanization|reading/.test(p))} />
                ) : null}
              </View>
            </Section>
            <Section footer={<Help>{reader.api ? 'Claude says whether a native speaker would put it this way, in everyday polite speech.' : `Check with Claude uses your server. ${TURN_ON_SERVER}`}</Help>}>
              <Button label="Check with Claude" variant="secondary" busy={checking} busyLabel="Checking" disabled={!reader.api || !checkRequest} onPress={() => void checkPattern()} />
              {checkError ? <ErrorNote message={checkError} onRetry={() => checkPattern()} /> : null}
              {shown ? (
                <Card style={{ gap: space.s }}>
                  <Text style={{ ...type.headline, color: shown.verdict === 'right' ? c.goodInk : shown.verdict === 'almost' ? c.warningInk : c.danger }}>
                    {shown.verdict === 'right' ? 'Sounds natural' : shown.verdict === 'almost' ? 'Close' : 'Claude would say it differently'}
                  </Text>
                  {shown.verdict !== 'right' ? <Text style={{ ...type.body, color: c.text }} selectable>{shown.corrected}</Text> : null}
                  {shown.notes.map((note) => <Text key={note} style={{ ...type.subhead, color: c.textSecondary }}>{note}</Text>)}
                  {shown.verdict !== 'right' ? <Button label="Use this wording" variant="tinted" size="small" onPress={() => applyChecked(shown.corrected)} /> : null}
                </Card>
              ) : null}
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
            {points.length || forms.length ? (
              <Section
                title="Grammar"
                footer={<Help>{point
                  ? `Turn on Starts later for a negative or past sentence. It joins the card once you know the plain sentences well.${form ? ' With a form chosen, only words whose note has that form are asked.' : ''}`
                  : points.length
                    ? 'Choose a grammar point when this sentence is practice for it. The point gets a card in your reviews that asks its sentences, and this frame has no card of its own.'
                    : 'With a form chosen, only words whose note has that form are asked.'}</Help>}
              >
                {points.length ? <Select label="Practice for" options={[NO_POINT, ...points.map((g) => g.name)]} value={points.find((g) => g.id === point)?.name ?? NO_POINT} onChange={(name) => { const chosen = points.find((g) => g.name === name)?.id; setPoint(chosen); if (!chosen) setLater(false); }} /> : null}
                {forms.length ? <Select label="Form of the word" options={[NO_FORM, ...forms]} value={form ?? NO_FORM} onChange={(label) => setForm(label === NO_FORM ? undefined : label)} /> : null}
                {point ? <Group><SwitchRow first label="Starts later" value={later} onValueChange={setLater} /></Group> : null}
              </Section>
            ) : null}
            {tried && problems.length ? <ErrorNote message={`This frame can't be saved yet. ${problems.join(' ')}`} /> : null}
            {id ? <Button label="Remove frame…" variant="destructive" busy={removing} disabled={saving} onPress={remove} /> : null}
          </>
        )}
      </SheetScroll>
    </Screen>
  );
}
