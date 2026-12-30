import React, { useEffect, useRef, useState } from 'react';
import { Modal, ScrollView, View, useColorScheme, type TextInputInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { failureText } from '../../core/failure';
import type { Api, FormExplanation, Language, Word } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import { checkForm, formParts, markDecider, type FormCheck, type Settled } from '../../reader/formQuiz';
import { FormTable, usePrimers } from './ReadFormSheet';
import { Button, ErrorNote, Icon, SheetHeader, Text, TextButton, TextInput } from '../kit';
import { useReservedKeyboard } from '../useReservedKeyboard';
import { MIN_TAP, hairline, radius, smooth, space, type, useTheme } from '../theme';
import { MissingKeyboardNote } from '../useMissingKeyboard';

/** How long after Check a change in the box is still the IME committing its composition. */
const IME_COMMIT_MS = 500;

/**
 * The sheet a fill-in slot opens (reader/formQuiz.ts): the line in a card with a slot where the word is, the
 * word's dictionary form, and a field for the form that fits. Check says right or what the text has in one
 * result card (the form's name as a chip, its explanation with the endings table the summary points to, the word of the line that goes with it, Explain why), and the
 * buttons stay pinned under the scroll, above the keyboard. Practice only: nothing is
 * graded, rated or saved, and a miss changes no card's schedule. Skip, a right answer or Done ends the
 * slot, so the text shows the word; closing the sheet any other way leaves it open. After a miss,
 * Explain asks Claude on the server why the line has that form (api.explainForm, kept per word),
 * only on the tap, and shows it as the line with the deciding word marked, the change as before and
 * after, and a tip, not as paragraphs.
 */
export function ReaderFormQuiz({ api, language, textId, line, word, before, after, onSettle, onClose }: {
  api: Api;
  /** The text's language, for the keyboard the form is typed on. */
  language: Language;
  textId: number;
  line: number;
  word: Word;
  before: string;
  after: string;
  onSettle: (result: Settled) => void;
  onClose: () => void;
}) {
  const c = useTheme();
  const dark = useColorScheme() === 'dark';
  const insets = useSafeAreaInsets();
  const input = useRef<TextInputInstance>(null);
  const [typed, setTyped] = useState('');
  const [result, setResult] = useState<FormCheck | null>(null);
  // The text the last Check graded, drawn in the field and the sentence once checked, so what the
  // screen shows is always what was marked, even if `typed` and the ref `check` reads ever disagree.
  const [graded, setGraded] = useState('');
  const checked = result !== null && result !== 'empty';
  const right = result === 'right';
  const tint = right ? c.countDue : checked ? c.danger : c.accent;

  // Why the line has this form: asked on the tap, and an answer that arrives after the sheet is closed is dropped.
  const [why, setWhy] = useState<{ state: 'loading' } | { state: 'done'; explanation: FormExplanation } | { state: 'failed'; message: string } | null>(null);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);
  const explain = async () => {
    if (why?.state === 'loading') return;
    setWhy({ state: 'loading' });
    try {
      const explanation = await api.explainForm(textId, line, word);
      if (alive.current) setWhy({ state: 'done', explanation });
    } catch (e) {
      if (alive.current) setWhy({ state: 'failed', message: failureText(e, { what: "Couldn't explain this form.", next: 'Try again.' }) });
    }
  };

  // The latest text, written the moment the field reports it. With an IME (kana), the first tap on
  // Check commits the composition while the render's `typed` is still the old value, so Check read
  // an empty field (and was disabled) and the tap did nothing until a second one.
  const latest = useRef('');
  // True from a Check until Try again. The field can't be typed in meanwhile, so a text change that
  // arrives now is the IME committing its composition right after the tap: it regrades the new text
  // instead of clearing the result, which flashed the answer and took it away on the first Check.
  const gradedNow = useRef(false);
  // When that Check was: the box stays editable after it, and only a change this soon is the IME's.
  const gradedAt = useRef(0);
  const check = () => {
    const found = checkForm(latest.current, word, language);
    if (found === 'empty') input.current?.focus();
    else {
      gradedNow.current = true;
      gradedAt.current = Date.now();
      setGraded(latest.current);
      setResult(found);
    }
  };
  const changed = (t: string) => {
    // Typing over a checked answer does nothing.
    if (gradedNow.current && Date.now() - gradedAt.current > IME_COMMIT_MS) return;
    latest.current = t;
    setTyped(t);
    if (!gradedNow.current) {
      if (result) setResult(null);
      return;
    }
    const found = checkForm(t, word, language);
    if (found === 'empty') {
      gradedNow.current = false;
      setResult(null);
    } else {
      setGraded(t);
      setResult(found);
    }
  };
  const again = () => {
    gradedNow.current = false;
    setResult(null);
    setWhy(null);
    setTyped(graded);
    latest.current = graded;
    input.current?.focus();
  };
  // What the form means, from the same fixed text as the form chip's sheet; left out until it has loaded.
  const { primers } = usePrimers(api, language);
  const primer = word.form ? primers?.find((p) => p.id === word.form?.id) : undefined;
  const meaning = primer?.summary;
  const form = formParts(word);
  const sentence = { ...type.reading, color: c.text };
  // The actions are pinned under the scroll, so the keyboard's height goes into their bottom padding
  // (the sheet reaches the screen's bottom, so the keyboard's height is its overlap).
  const keyboard = useReservedKeyboard(checked ? '' : word.text, LANGUAGES[language].speech);
  // The blank: an underline while empty, the typed text as it's typed, the text's word once checked.
  const slot = checked
    ? { text: word.text, color: right ? c.goodInk : c.accentInk, backgroundColor: right ? c.goodFill : c.accentFill }
    : typed.trim()
      ? { text: typed.trim(), color: c.accentInk, backgroundColor: c.accentFill }
      : { text: '\u00A0'.repeat(8), color: c.accent, backgroundColor: undefined };

  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose} backdropColor={c.surface}>
      <View style={{ flex: 1, backgroundColor: c.surface }}>
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingHorizontal: space.l, paddingTop: space.l, paddingBottom: space.l, gap: space.l }}
          keyboardShouldPersistTaps="handled"
        >
          <SheetHeader onClose={onClose}>
            <Text accessibilityRole="header" style={{ ...type.headline, color: c.text }}>Practice the form</Text>
          </SheetHeader>

          <View style={{ backgroundColor: c.fill, borderRadius: radius.m, ...smooth, padding: space.l }}>
            <Text style={sentence}>
              {before}
              <Text style={{ color: slot.color, backgroundColor: slot.backgroundColor, fontWeight: '600', textDecorationLine: typed.trim() || checked ? 'none' : 'underline' }}>{slot.text}</Text>
              {after}
            </Text>
          </View>

          <View style={{ gap: space.xs }}>
            <Text style={{ ...type.overline, color: c.textSecondary }}>Dictionary form</Text>
            <Text style={{ ...type.cardBack, color: c.accent }}>{word.lemma}</Text>
          </View>

          {word.gloss ? (
            <View style={{ gap: space.xs }}>
              <Text style={{ ...type.overline, color: c.textSecondary }}>Meaning in the line</Text>
              <Text style={{ ...type.body, color: c.text }}>{word.gloss}</Text>
            </View>
          ) : null}

          <View
            style={{
              flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: MIN_TAP + space.s, ...smooth, borderRadius: radius.m,
              paddingHorizontal: space.m, borderWidth: 1.5,
              backgroundColor: right ? c.goodFill : checked ? c.dangerFill : c.fill,
              borderColor: right ? c.countDue : checked ? c.danger : 'transparent',
            }}
          >
            <TextInput
              ref={input}
              keyboardLanguage={LANGUAGES[language].speech}
              value={checked ? graded : typed}
              onChangeText={changed}
              // Editable once checked too (the owner's choice, 30 December 2026): iOS drops the keyboard when a box stops being.
              caretHidden={checked}
              submitBehavior="submit"
              autoFocus
              autoCapitalize="none"
              autoCorrect={false}
              spellCheck={false}
              returnKeyType="done"
              onSubmitEditing={checked ? undefined : check}
              accessibilityLabel={`Type the form of ${word.lemma} that fills the blank`}
              placeholder="Type the word for the blank"
              placeholderTextColor={c.textTertiary}
              selectionColor={c.accent}
              keyboardAppearance={dark ? 'dark' : 'light'}
              style={{ ...type.reading, flex: 1, color: c.text, paddingVertical: space.s }}
            />
            {checked ? <Icon name={right ? 'checkmark' : 'xmark'} size={18} color={tint} weight="bold" /> : null}
          </View>
          <MissingKeyboardNote speechTag={LANGUAGES[language].speech} />

          {checked ? (
            <View accessibilityLiveRegion="polite" style={{ backgroundColor: right ? c.goodFill : c.fill, borderRadius: radius.m, ...smooth, padding: space.l, gap: space.m }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
                <View style={{ width: 24, height: 24, borderRadius: radius.pill, backgroundColor: tint, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name={right ? 'checkmark' : 'xmark'} size={12} color={c.surface} weight="bold" />
                </View>
                <Text style={{ ...type.headline, color: c.text, flex: 1 }}>
                  {right ? 'Right' : result === 'accents' ? `The letters are right, but the accents aren't. The text says "${word.text}".` : `The text says "${word.text}".`}
                </Text>
              </View>
              {form ? (
                <View style={{ alignSelf: 'flex-start', backgroundColor: c.accentFill, borderRadius: radius.s, ...smooth, paddingHorizontal: space.m, paddingVertical: space.xs }}>
                  <Text style={{ ...type.subhead, fontWeight: '600', color: c.accentInk }}>{form.name}</Text>
                </View>
              ) : null}
              {form?.note ? <Text style={{ ...type.subhead, color: c.textSecondary }}>{form.note}.</Text> : null}
              {meaning ? <Text style={{ ...type.subhead, color: c.textSecondary }}>{meaning}</Text> : null}
              {primer?.table ? <FormTable table={primer.table} /> : null}
              {!right && why?.state !== 'done' ? (
                <>
                  <View style={{ height: hairline, backgroundColor: c.border, marginHorizontal: -space.l }} />
                  <TextButton icon="sparkles" label={why?.state === 'failed' ? 'Try explaining again' : 'Explain why'} busy={why?.state === 'loading'} busyLabel="Explaining" onPress={explain} style={{ alignSelf: 'center' }} />
                  {why?.state === 'failed' ? <ErrorNote message={why.message} /> : null}
                </>
              ) : null}
            </View>
          ) : null}

          {checked && !right && why?.state === 'done' ? <FormWhy word={word} before={before} after={after} explanation={why.explanation} /> : null}
        </ScrollView>

        <View style={{ flexDirection: 'row', gap: space.m, paddingHorizontal: space.l, paddingTop: space.m, paddingBottom: keyboard > 0 ? keyboard + space.m : Math.max(insets.bottom, space.l), borderTopWidth: hairline, borderTopColor: c.border, backgroundColor: c.surface }}>
          {checked && !right ? (
            <>
              <Button label="Try again" variant="secondary" onPress={again} style={{ flex: 1 }} />
              <Button label="Done" onPress={() => onSettle('missed')} style={{ flex: 1 }} />
            </>
          ) : right ? (
            <Button label="Done" onPress={() => onSettle('right')} style={{ flex: 1 }} />
          ) : (
            <>
              <Button label="Skip" variant="secondary" onPress={() => onSettle('skipped')} style={{ flex: 1 }} />
              <Button label="Check" onPress={check} style={{ flex: 1 }} />
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

/**
 * Why the form: the line with the deciding word marked and the answer in its place, what that word does,
 * the change as before and after chips, and a tip. The server keeps each part short (explain.py, clean_form).
 */
function FormWhy({ word, before, after, explanation }: { word: Word; before: string; after: string; explanation: FormExplanation }) {
  const c = useTheme();
  const pieces = markDecider(before, after, explanation.deciding);
  const sentence = (parts: { text: string; mark: boolean }[]) =>
    parts.map((p, i) => (p.mark
      ? <Text key={i} style={{ backgroundColor: c.accentFill, color: c.accentInk, fontWeight: '600' }}>{p.text}</Text>
      : p.text));
  const chip = (text: string, tone: 'plain' | 'accent' | 'answer') => (
    <View style={{ borderRadius: radius.s, ...smooth, paddingHorizontal: space.m, paddingVertical: space.s, backgroundColor: tone === 'answer' ? c.dangerFill : tone === 'accent' ? c.accentFill : c.surface }}>
      <Text style={{ ...type.headline, color: tone === 'answer' ? c.danger : tone === 'accent' ? c.accentInk : c.text }}>{text}</Text>
    </View>
  );
  return (
    <View accessibilityLiveRegion="polite" style={{ backgroundColor: c.fill, borderRadius: radius.m, ...smooth, padding: space.m, gap: space.m }}>
      <Text style={{ ...type.overline, color: c.textSecondary }}>Why {word.text}</Text>
      <Text style={{ ...type.reading, color: c.text }}>
        {sentence(pieces.before)}
        <Text style={{ color: c.danger, fontWeight: '600', textDecorationLine: 'underline' }}>{word.text}</Text>
        {sentence(pieces.after)}
      </Text>
      <Text style={{ ...type.body, color: c.text }}>{explanation.rule}</Text>
      {explanation.changes.map((change, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.s }}>
          {chip(change.before, 'plain')}
          <Icon name="arrow.right" size={14} color={c.textSecondary} />
          {chip(change.after, i === 0 ? 'answer' : 'accent')}
        </View>
      ))}
      {explanation.tip ? (
        <Text style={{ ...type.body, color: c.text }}>
          <Text style={{ fontWeight: '600', color: c.accentInk }}>Check  </Text>
          {explanation.tip}
        </Text>
      ) : null}
    </View>
  );
}
