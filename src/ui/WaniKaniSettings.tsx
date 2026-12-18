import React, { useState } from 'react';
import { Alert, ScrollView } from 'react-native';
import { showActionSheet } from './actionSheet';
import { problemText, WaniKaniError } from '../wanikani/api';
import { APPRENTICE_LIMIT_CHOICES, NEW_PER_DAY_CHOICES, parseLimit } from '../wanikani/prefs';
import { PRODUCTION_BATCH } from '../wanikani/productionService';
import { Button, Card, CheckRow, ErrorNote, Field, Group, Help, NavRow, Screen, Section, SECTION_GAP, SwitchRow, Text } from './kit';
import { NumberRow, PickerRow } from './SettingRows';
import type { WaniKaniState } from './useWaniKani';
import { space, type, useTheme, readable } from './theme';
import { useKeyboardScroll } from './useKeyboardScroll';

/**
 * Turning WaniKani on (its API token) or off, and its options: how answers are given, lessons a
 * day, and the hand-off at Guru. Like Read & Listen it's off until set up here, since it uses the
 * network (CLAUDE.md, Data flow).
 */
export function WaniKaniSettings({ wanikani, decks }: {
  wanikani: WaniKaniState;
  /** The Anki decks handed-off words can go in. */
  decks: string[];
}) {
  const c = useTheme();
  const { scrollProps, bottomPadding } = useKeyboardScroll();
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { prefs, setPrefs } = wanikani;
  // Custom chosen and its number not yet entered, so no preset shows a check meanwhile.
  const [lessonsOpen, setLessonsOpen] = useState(false);
  const [apprenticeOpen, setApprenticeOpen] = useState(false);

  const signIn = async () => {
    if (!value.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      await wanikani.signIn(value);
      setValue('');
    } catch (e) {
      setError(problemText(e instanceof WaniKaniError ? e.problem : 'unavailable'));
    } finally {
      setBusy(false);
    }
  };

  const turnOff = () => {
    const n = wanikani.unsent;
    const unsentLine = n
      ? ` The ${n === 1 ? "answer that hasn't" : `${n} answers that haven't`} reached WaniKani yet ${n === 1 ? 'stays' : 'stay'} on this iPhone and ${n === 1 ? 'is' : 'are'} sent when you turn WaniKani back on.`
      : '';
    Alert.alert(
      'Turn off WaniKani?',
      `Franki forgets your API token on this iPhone. Notes for words already handed off stay in your deck.${unsentLine}`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Turn off', style: 'destructive', onPress: wanikani.signOut },
      ],
    );
  };

  const bringBack = (subjectId: number, name: string) => {
    showActionSheet({ title: name, options: ['Bring back', 'Cancel'], cancelButtonIndex: 1 }, (i) => {
      if (i === 0) wanikani.unskip(subjectId);
    });
  };

  return (
    <Screen title="WaniKani">
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingHorizontal: space.l, paddingBottom: space.xl + bottomPadding, gap: SECTION_GAP }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" {...scrollProps}>
        <Card>
          <Help>
            Study your WaniKani reviews and lessons as a deck. Answers go to WaniKani, which keeps its own schedule,
            so your progress is the same on wanikani.com.
          </Help>
          <Help>Franki talks only to api.wanikani.com, and only once a token is entered here.</Help>
        </Card>
        {wanikani.on === null ? null : wanikani.on ? (
          <Card>
            <Text style={{ ...type.headline, color: c.text }}>WaniKani is on</Text>
            {wanikani.user ? <Help>{`Signed in as ${wanikani.user.username}, level ${wanikani.user.level}.`}</Help> : null}
            {wanikani.problem ? <ErrorNote message={problemText(wanikani.problem)} onRetry={() => wanikani.refresh(true)} /> : null}
            {wanikani.unsent ? (
              <Help>{`${wanikani.unsent} ${wanikani.unsent === 1 ? "answer hasn't" : "answers haven't"} reached WaniKani yet. Franki sends them once WaniKani answers.`}</Help>
            ) : null}
            <Button label="Turn off" variant="destructive" onPress={turnOff} />
          </Card>
        ) : (
          <Card>
            <Field
              label="API token"
              value={value}
              onChangeText={setValue}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="go"
              onSubmitEditing={signIn}
            />
            <Help>
              {'On wanikani.com, open Settings, then API Tokens, and generate a token. Check "reviews:create" and "assignments:start" so Franki can send your answers and start lessons. Franki keeps the token in the Keychain.'}
            </Help>
            {error ? <ErrorNote message={error} /> : null}
            <Button label="Turn on" onPress={signIn} busy={busy} disabled={!value.trim()} />
          </Card>
        )}

        <Section title="Answers">
          <Group>
            <SwitchRow
              first
              label="Type the meaning"
              hint="As on WaniKani. When off, you see the answer and rate it Again or Good. Again sends WaniKani one wrong answer."
              value={prefs.typeMeaning}
              onValueChange={(typeMeaning) => setPrefs({ typeMeaning })}
            />
            <SwitchRow
              label="Type the reading"
              hint="Romaji turns into kana as you type. When off, you see the answer and rate it."
              value={prefs.typeReading}
              onValueChange={(typeReading) => setPrefs({ typeReading })}
            />
          </Group>
          <Group>
            <SwitchRow
              first
              label="Ask meaning and reading separately"
              hint="Ask for the meaning and the reading as two questions, as on WaniKani."
              value={prefs.separate}
              onValueChange={(separate) => setPrefs({ separate })}
            />
            <SwitchRow
              label="Play audio with the answer"
              hint="WaniKani's recording of a word, when its reading is shown."
              value={prefs.autoplay}
              onValueChange={(autoplay) => setPrefs({ autoplay })}
            />
            <SwitchRow
              label="Animate level ups"
              hint="Fade in the popup when a word moves to a new stage. Reduce Motion in iOS Settings turns this off too."
              value={prefs.stageAnimation}
              onValueChange={(stageAnimation) => setPrefs({ stageAnimation })}
            />
          </Group>
        </Section>

        <Section
          title="Lessons per day"
          footer={(
            <Help>
              {`Lessons done on wanikani.com count toward the day's lessons too.${wanikani.on ? ` ${wanikani.startedToday} done today.` : ''}`}
            </Help>
          )}
        >
          <Group accessibilityRole="radiogroup">
            {NEW_PER_DAY_CHOICES.map((n, i) => (
              <CheckRow key={n} first={i === 0} label={n ? String(n) : 'None'} selected={!lessonsOpen && prefs.newPerDay === n} onPress={() => { setLessonsOpen(false); setPrefs({ newPerDay: n }); }} />
            ))}
            <CustomLimit label="Lessons per day" value={prefs.newPerDay} custom={!NEW_PER_DAY_CHOICES.includes(prefs.newPerDay)} open={lessonsOpen} setOpen={setLessonsOpen} onSet={(newPerDay) => setPrefs({ newPerDay })} />
          </Group>
        </Section>

        <Section
          title="Apprentice limit"
          footer={(
            <Help>
              {`Stop offering lessons once this many items are at Apprentice. Reviews always show.${wanikani.on && wanikani.apprentice !== null ? ` ${wanikani.apprentice} at Apprentice now.` : ''}`}
            </Help>
          )}
        >
          <Group accessibilityRole="radiogroup">
            {APPRENTICE_LIMIT_CHOICES.map((n, i) => (
              <CheckRow key={n ?? 'none'} first={i === 0} label={n === null ? 'No limit' : String(n)} selected={!apprenticeOpen && prefs.maxApprentice === n} onPress={() => { setApprenticeOpen(false); setPrefs({ maxApprentice: n }); }} />
            ))}
            <CustomLimit label="Apprentice limit" value={prefs.maxApprentice} custom={!APPRENTICE_LIMIT_CHOICES.includes(prefs.maxApprentice)} open={apprenticeOpen} setOpen={setApprenticeOpen} onSet={(maxApprentice) => setPrefs({ maxApprentice })} />
          </Group>
        </Section>

        {wanikani.skipped.length ? (
          <Section
            title="Skipped words"
            footer={<Help>These words don't come up in lessons or reviews on this iPhone. WaniKani still lists them, so they stay on wanikani.com. Tap one to bring it back.</Help>}
          >
              <Group>
                {wanikani.skipped.map((w, i) => (
                  <NavRow
                    key={w.subjectId}
                    first={i === 0}
                    label={w.characters || w.meaning}
                    detail={w.characters ? w.meaning : undefined}
                    onPress={() => bringBack(w.subjectId, w.characters || w.meaning)}
                  />
                ))}
              </Group>
          </Section>
        ) : null}

        <Section
          title="Hand off to Franki"
          footer={(
            <>
              {prefs.production && !wanikani.productionDeck ? (
                <Help>Choose the deck handed-off words go in.</Help>
              ) : null}
              {prefs.production && wanikani.production.waiting && !wanikani.production.refused ? (
                <Help>{`${wanikani.production.waiting} more ${wanikani.production.waiting === 1 ? 'word is' : 'words are'} waiting. Franki sends up to ${PRODUCTION_BATCH} to the note queue at a time, and more once you've saved those.`}</Help>
              ) : null}
            </>
          )}
        >
          <Group>
            <SwitchRow
              first
              label="Hand off words at Guru"
              hint="When a word reaches Guru, Claude fills in a note for it in the note queue, with WaniKani's reading and recording. Once you save the note and study its first card, Franki schedules the word and it stops coming up in WaniKani reviews. Answering it in Franki also answers its WaniKani review. Radicals stop coming up once they reach Guru."
              value={prefs.production}
              onValueChange={(production) => setPrefs({ production })}
            />
            {prefs.production ? (
              <PickerRow
                label="Deck"
                options={deckOptions(decks, wanikani.productionDeck)}
                value={wanikani.productionDeck ?? ''}
                onChange={(productionDeck) => { if (productionDeck) setPrefs({ productionDeck }); }}
              />
            ) : null}
          </Group>
          {prefs.production && wanikani.production.refused ? <ErrorNote message={`Couldn't hand off words at Guru. ${wanikani.production.refused}`} /> : null}
        </Section>
      </ScrollView>
    </Screen>
  );
}

/** The decks to hand words off to, with the one set kept even if it's gone, and None until one is. */
function deckOptions(decks: string[], current: string | undefined) {
  const names = current && !decks.includes(current) ? [current, ...decks] : decks;
  return [...(current ? [] : [{ value: '', label: 'None' }]), ...names.map((d) => ({ value: d, label: d }))];
}

/**
 * The Custom choice under a limit's presets. Choosing it shows a row to type the number in, which
 * is saved when the field is left, or refused under its name when it isn't a whole number of 1 or
 * more. Left empty, the choice goes back to what was set. `open` is the parent's, so a preset
 * tapped meanwhile can close it.
 */
function CustomLimit({ label, value, custom, open, setOpen, onSet }: {
  label: string;
  value: number | null;
  /** Whether the saved value is one the presets don't cover. */
  custom: boolean;
  open: boolean;
  setOpen: (open: boolean) => void;
  onSet: (n: number) => void;
}) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string>();
  const [typed, setTyped] = useState(false);
  const shown = custom || open;
  const leave = () => {
    if (!typed) return;
    if (!text.trim()) { setTyped(false); setError(undefined); setOpen(false); return; }
    const n = parseLimit(text);
    if (n === null) { setError('Enter a whole number of 1 or more (e.g. 80).'); return; }
    setTyped(false);
    setError(undefined);
    setOpen(false);
    onSet(n);
  };
  return (
    <>
      <CheckRow
        label="Custom"
        selected={shown}
        onPress={() => { if (shown) return; setText(''); setTyped(false); setError(undefined); setOpen(true); }}
      />
      {shown ? (
        <NumberRow
          label={label}
          value={typed ? text : custom && !open ? String(value) : ''}
          onChangeText={(t) => { setTyped(true); setText(t); setError(undefined); }}
          onEndEditing={leave}
          error={error}
          autoFocus={open}
        />
      ) : null}
    </>
  );
}
