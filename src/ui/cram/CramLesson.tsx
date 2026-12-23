import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import type { NoteStore } from '../../anki/noteService';
import { cramLanguageOf, cramNotes, hasTalkLines, lineRoundId, lineSaid, linesSaid, meaningOf, talkSummary, withCapture, withLineSaid, withoutCapture, withQuestionAsked, type Cram, type CramTalk, type LineKind, type PracticeLine } from '../../core/cram';
import { Stack } from 'expo-router';
import { failureText } from '../../core/failure';
import { headword } from '../../core/forms';
import { talkTextStyle } from '../../reader/fonts';
import { LANGUAGES } from '../../reader/languages';
import { haptic } from '../haptics';
import { Button, Card, CheckboxRow, ErrorNote, Field, Group, Help, Icon, RemovableChip, Screen, SectionTitle, Tappable, Text } from '../kit';
import { LoadingRows } from '../Skeleton';
import { radius, readable, smooth, space, type, useTheme } from '../theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeyboardScroll } from '../useKeyboardScroll';
import { keyboardPadding } from '../useKeyboardInset';
import { cramsNow, finishCram, saveCram, useCollection, useCrams } from '../useCrams';
import { usePhoneSpeech } from '../usePhoneSpeech';
import { useWordAudio } from '../useWordAudio';
import { phraseIsUsed, withPhraseUsed } from '../../core/cramPhrases';
import { phrasesByKind } from '../../core/cramMissed';
import { LessonMissed } from './LessonMissed';
import type { Repo } from '../../db/repo';
import { TalkLine } from './TalkLine';
import { useCardGlossing } from '../useCardGlossing';
import { useTalkGlosses } from './useTalkGlosses';
import { talkSizeMenu, useTalkSize } from './talkSize';
import { useTextFont } from '../textMenu';

/**
 * Lesson mode, during the day itself (a lesson, a trip, a talk with a friend), on one screen: the lines got
 * wrong in Situations first, to say right (LessonMissed); then the talking points (one open at a time, the first to begin with), each with what you'll say, the questions
 * the other person may ask with your answer, and the questions you ask, each line checked off as it's said
 * (`withLineSaid`, the marks the MCP's take_lesson_notes makes too); then the questions about the language,
 * checked off too; then the phrases, checked off as they're used. A cram with no talking points has its
 * words as big tiles instead, tapped when used (a long press plays one). A field in the footer, always a
 * tap away, jots down a word you heard, kept on the cram to make cards from afterwards, and notes taken
 * through the MCP are shown at the end. Every tap is kept as it's made, so the screen can be left and come
 * back to. Finish ends the cram: the lines not said (or the words not used) go into the next cram.
 */
export function CramLesson({ repo, id, onDone }: { repo: NoteStore; id: string; onDone: () => void }) {
  const c = useTheme();
  const { crams } = useCrams(repo);
  const collection = useCollection(repo);
  const playWord = useWordAudio(repo);
  const phone = usePhoneSpeech(repo);
  // The jot field is in the footer, which the screen doesn't lift over the keyboard: it's raised by the
  // keyboard's height here (less the home indicator's inset, which the footer already pads by).
  const { bottomPadding: keyboard } = useKeyboardScroll();
  const insets = useSafeAreaInsets();
  const cram = crams.find((x) => x.id === id);
  const [used, setUsed] = useState<Set<string>>(new Set());
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  // The talking point open, by its title; unset, the first one is.
  const [openTalk, setOpenTalk] = useState<string | null>();
  const [problem, setProblem] = useState<string>();
  // The saves, one after another, each reading the cram as the last one left it.
  const saves = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => { if (cram?.used) setUsed(new Set(cram.used)); }, [cram?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const [size, chooseSize] = useTalkSize();
  const lessonText = useTextFont(cram && collection.loaded ? cramLanguageOf(cram, collection.notes) : undefined);
  if (!cram || !collection.loaded) return <Screen title="Lesson"><LoadingRows /></Screen>;
  const notes = cramNotes(cram, collection.notes);
  const language = cramLanguageOf(cram, collection.notes);
  const questions = cram.questions ?? [];
  const inLanguage = language ? talkTextStyle(LANGUAGES[language], size, 1) : undefined;
  const captured = cram.captured ?? [];
  const talks = cram.themes ?? [];
  const { missed, others: phrases } = phrasesByKind(cram);
  const opened = openTalk === undefined ? talks[0]?.title : openTalk;
  const say = (text: string) => { if (language) phone.sayLine(text, LANGUAGES[language].speech, false); };
  const overline = { ...type.footnote, color: c.textSecondary, fontWeight: '600' as const };
  // Each change starts from the cram as the save before it left it, so two quick taps both count.
  const keep = (change: (now: Cram) => Cram | undefined, what: string) => {
    setProblem(undefined);
    saves.current = saves.current.then(async () => {
      const next = change(cramsNow().find((x) => x.id === id) ?? cram);
      if (next) await saveCram(repo, next);
    }).catch((e) => setProblem(failureText(e, { what, next: 'Try again.' })));
  };
  const toggleWord = (noteId: string) => {
    haptic.select();
    const next = new Set(used);
    if (next.has(noteId)) next.delete(noteId); else next.add(noteId);
    setUsed(next);
    keep((now) => ({ ...now, used: [...next] }), "Couldn't save that check mark.");
  };
  const jot = () => {
    if (!draft.trim()) return;
    haptic.tap();
    keep((now) => withCapture(now, draft), "Couldn't save that word.");
    setDraft('');
  };
  const finish = async () => {
    if (busy) return;
    haptic.tap();
    setBusy(true);
    setProblem(undefined);
    try {
      await saves.current;
      await finishCram(repo, cramsNow().find((x) => x.id === id) ?? cram, notes, used);
      haptic.success();
      onDone();
    } catch (e) {
      setProblem(failureText(e, { what: "Couldn't finish the cram.", next: 'Try again.' }));
      setBusy(false);
    }
  };
  // A cram with talking points is checked off by line, and its lines not said go into the next cram; one without, by word.
  const byLine = hasTalkLines(cram);
  const lineCount = linesSaid(cram);
  const count = byLine ? lineCount.said : notes.filter((n) => used.has(n.id)).length;
  const total = byLine ? lineCount.total : notes.length;
  const rest = total - count;
  const asked = questions.filter((q) => q.asked).length;
  return (
    <Screen
      title="Lesson"
      largeTitle={false}
      toolbar={<Stack.Toolbar placement="right">{talkSizeMenu(size, chooseSize, lessonText)}</Stack.Toolbar>}
      footerStyle={keyboard ? { marginBottom: keyboardPadding(keyboard, insets.bottom) } : undefined}
      footer={(
        <>
          {problem ? <ErrorNote message={problem} /> : null}
          <Field
            label="Jot down a word you heard"
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={jot}
            submitBehavior="submit"
            returnKeyType="done"
            autoCapitalize="none"
            placeholder="Type it, or use the keyboard's microphone"
          />
          <Button label="Finish" onPress={finish} busy={busy} />
          <Text style={{ ...type.footnote, color: c.textSecondary, textAlign: 'center' }}>
            {`${count} of ${total} ${byLine ? 'said' : 'used'}.${rest ? ` ${rest === 1 ? '1 goes' : `${rest} go`} into your next cram.` : ''}`}
          </Text>
        </>
      )}
    >
      <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" contentContainerStyle={{ ...readable, paddingHorizontal: space.l, paddingBottom: space.xl, gap: space.m }}>
        <Text style={{ ...type.headline, color: c.text }}>{cram.name}</Text>
        {missed.length ? <LessonMissed cram={cram} lines={missed} labelSize={inLanguage} onSaid={(text, on) => { haptic.select(); keep((now) => withPhraseUsed(now, text, on), "Couldn't save that check mark."); }} /> : null}
        {talks.map((talk) => (
          <LessonTalk
            key={talk.title}
            repo={repo}
            cram={cram}
            talk={talk}
            open={opened === talk.title}
            onToggle={() => { haptic.select(); setOpenTalk(opened === talk.title ? null : talk.title); }}
            onSaid={(line, on) => { haptic.select(); keep((now) => withLineSaid(now, line, on), "Couldn't save that check mark."); }}
            language={language}
            size={size}
            say={say}
            overline={overline}
          />
        ))}
        {questions.length ? (
          <>
            <SectionTitle>{`Questions about ${language ? LANGUAGES[language].name : 'the language'} (${asked} of ${questions.length} asked)`}</SectionTitle>
            <Group>
              {questions.map((q, i) => (
                <CheckboxRow key={q.id} first={i === 0} big color={c.countDue} label={q.text} labelSize={language ? talkTextStyle(LANGUAGES[language], size, 0.9) : undefined} checked={!!q.asked} onPress={() => { haptic.select(); keep((now) => withQuestionAsked(now, q.id, !q.asked), "Couldn't save that check mark."); }} />
              ))}
            </Group>
          </>
        ) : null}

        {phrases.length ? (
          <>
            <SectionTitle>{`Phrases (${phrases.filter((p) => phraseIsUsed(cram, p)).length} of ${phrases.length} said)`}</SectionTitle>
            <Group>
              {phrases.map((p, i) => (
                <CheckboxRow
                  key={p.text}
                  first={i === 0}
                  big
                  color={c.countDue}
                  label={p.text}
                  detail={p.english}
                  labelSize={inLanguage}
                  checked={phraseIsUsed(cram, p)}
                  onPress={() => { haptic.select(); keep((now) => withPhraseUsed(now, p.text, !phraseIsUsed(now, p)), "Couldn't save that check mark."); }}
                />
              ))}
            </Group>
          </>
        ) : null}

        {byLine ? null : <SectionTitle>{`Words (${count} of ${notes.length} used)`}</SectionTitle>}
        {byLine ? null : notes.length ? (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
              {notes.map((note) => {
                const on = used.has(note.id);
                const word = headword(note);
                const meaning = meaningOf(note);
                return (
                  <Tappable
                    key={note.id}
                    onPress={() => toggleWord(note.id)}
                    onLongPress={() => { if (language) { haptic.tap(); playWord(word, language).catch(() => undefined); } }}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={`${word}, ${meaning}`}
                    accessibilityHint={language ? 'Long press to hear it.' : undefined}
                    scaleTo={0.96}
                    style={{
                      flexGrow: 1, flexBasis: '45%', minHeight: 72, gap: space.xs, padding: space.m, borderRadius: radius.m, ...smooth, borderWidth: 1.5,
                      backgroundColor: on ? c.goodFill : c.surface, borderColor: on ? c.countDue : c.border,
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.xs }}>
                      <Text style={{ ...type.title, ...inLanguage, color: on ? c.goodInk : c.text, flex: 1 }}>{word || 'Untitled'}</Text>
                      {on ? <Icon name="checkmark.circle.fill" size={18} color={c.countDue} /> : null}
                    </View>
                    {meaning ? <Text numberOfLines={2} style={{ ...type.footnote, color: c.textSecondary }}>{meaning}</Text> : null}
                  </Tappable>
                );
              })}
            </View>
            <Help>{language ? 'Tap a word when you use it. Long press to hear it.' : 'Tap a word when you use it.'}</Help>
          </>
        ) : <Help>This cram has no words yet.</Help>}

        {cram.lessonNotes ? (
          <>
            <SectionTitle>Lesson notes</SectionTitle>
            <Card><Text selectable style={{ ...type.body, color: c.text }}>{cram.lessonNotes}</Text></Card>
          </>
        ) : null}
        {captured.length ? <SectionTitle>New from the lesson</SectionTitle> : null}
        {captured.length ? (
          <Card>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
              {captured.map((text) => (
                <RemovableChip key={text} label={text} labelStyle={language ? talkTextStyle(LANGUAGES[language], size, 0.8) : undefined} onRemove={() => keep((now) => withoutCapture(now, text), "Couldn't change the cram.")} />
              ))}
            </View>
            <Help>These stay with the cram. Make cards from them on its page after the lesson.</Help>
          </Card>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

/**
 * A talking point in lesson mode: folded to its title and what it holds, or open to what you'll say, the other
 * person's questions with your answers, and yours to ask, each line checked off as said (`withLineSaid`).
 */
function LessonTalk({ repo, cram, talk, open, onToggle, onSaid, language, size, say, overline }: {
  repo: Repo;
  cram: Cram;
  talk: CramTalk;
  open: boolean;
  onToggle: () => void;
  onSaid: (line: PracticeLine, said: boolean) => void;
  language: ReturnType<typeof cramLanguageOf>;
  size: ReturnType<typeof useTalkSize>[0];
  say: (text: string) => void;
  overline: object;
}) {
  const c = useTheme();
  const unknown = talk.unknown ?? [];
  const glossFor = useTalkGlosses(useCardGlossing(repo), language, talk);
  const lineOf = (kind: LineKind, text: string, english: string): PracticeLine => ({ id: lineRoundId(text), kind, text, english, talk: talk.title });
  const check = (line: PracticeLine, label: string) => {
    const on = lineSaid(cram, line);
    return (
      <Tappable onPress={() => onSaid(line, !on)} hitSlop={space.s} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`${label}: ${line.text}`} style={{ paddingTop: space.xs + 2 }}>
        <Icon name={on ? 'checkmark.circle.fill' : 'circle'} size={22} color={on ? c.countDue : c.textTertiary} />
      </Tappable>
    );
  };
  return (
    <Card style={{ gap: space.s }}>
      <Tappable onPress={onToggle} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={talk.title} style={{ gap: space.xs, minHeight: 44, justifyContent: 'center' }}>
        <Text style={overline}>{talk.title.toUpperCase()}</Text>
        {!open ? <Text style={{ ...type.subhead, color: c.textSecondary }}>{talkSummary(talk)}</Text> : null}
      </Tappable>
      {open ? (
        <>
          {talk.says?.length ? <Text style={overline}>WHAT YOU'LL SAY</Text> : null}
          {talk.says?.map((l) => {
            const line = lineOf('say', l.text, l.english);
            return (
              <View key={l.text} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.s }}>
                {check(line, 'Said')}
                <View style={{ flex: 1 }}>
                  <TalkLine text={l.text} english={l.english} language={language} size={size} unknown={unknown} onSay={say} gloss={glossFor(l.text, l.english)} muted={lineSaid(cram, line)} />
                </View>
              </View>
            );
          })}
          {talk.expects?.length ? <Text style={{ ...overline, paddingTop: space.xs }}>THEY MAY ASK YOU</Text> : null}
          {talk.expects?.map((e) => (
            <View key={e.question.text}>
              <TalkLine text={e.question.text} english={e.question.english} language={language} size={size} unknown={unknown} onSay={say} gloss={glossFor(e.question.text, e.question.english)} />
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.s, marginTop: 2 }}>
                {check(lineOf('answer', e.answer.text, e.answer.english), 'Answered')}
                <View style={{ flex: 1, borderLeftWidth: 3, borderLeftColor: c.accentFill, paddingLeft: space.s + 2 }}>
                  <TalkLine text={e.answer.text} english={e.answer.english} language={language} size={size} unknown={unknown} onSay={say} gloss={glossFor(e.answer.text, e.answer.english)} scale={0.9} muted={lineSaid(cram, lineOf('answer', e.answer.text, e.answer.english))} />
                </View>
              </View>
            </View>
          ))}
          {talk.questions.length ? <Text style={{ ...overline, paddingTop: space.xs }}>YOU COULD ASK THEM</Text> : null}
          {talk.questions.map((q) => {
            const line = lineOf('ask', q.text, q.english);
            return (
              <View key={q.text} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.s }}>
                {check(line, 'Asked')}
                <View style={{ flex: 1 }}>
                  <TalkLine text={q.text} english={q.english} language={language} size={size} unknown={unknown} onSay={say} gloss={glossFor(q.text, q.english)} muted={lineSaid(cram, line)} />
                </View>
              </View>
            );
          })}
        </>
      ) : null}
    </Card>
  );
}
