import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import type { Api } from '../reader/api';
import { LANGUAGES } from '../reader/languages';
import { COUNTED, thaiNumber, type CountWord } from '../reader/picture/counted';
import { lessonQuestion } from '../reader/phraseSource';
import { standsFor, TUTOR, WHY_ROWS, WHY_TEXT } from '../reader/picture/lesson';
import { useApp } from './AppContext';
import { Button, Field, Screen, Text, TextButton } from './kit';
import { PlayDot } from './PlayCircle';
import { sheetClose } from './sheetClose';
import { SHEET_PAD } from './TableSheet';
import { hairline, readable, space, type, useTheme } from './theme';
import { CountSlips } from './tools/CountSlips';
import { FootButton } from './tools/PracticeCard';
import { PhraseThread } from './reader/ReaderPhraseAsk';
import { usePhraseQuestions } from './reader/usePhraseQuestions';
import { useRecordedVoice } from './useRecordedVoice';
import { useSoundingButton } from './useSoundingButton';

/** Why a counting word is needed and what the others count, in English (the `lesson-why` sheet), for a learner who has just been told `word`. */
export function LessonWhy({ word }: { word: CountWord }) {
  const c = useTheme();
  const router = useRouter();
  const readerApi = useApp().reader.api;
  const body = { ...type.body, color: c.text } as const;
  return (
    <Screen title={`Why ${word}?`} largeTitle={false} toolbar={sheetClose(() => router.back())} footer={<FootButton label="Back to the lesson" onPress={() => router.back()} />}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentContainerStyle={{ ...readable, paddingHorizontal: SHEET_PAD, paddingVertical: space.l, gap: space.l }}>
        <Text style={body}>{WHY_TEXT}</Text>
        <CountSlips slips={[{ word: COUNTED[standsFor(word)].thing, under: 'noun' }, { word: thaiNumber(2), under: 'number' }, { word, under: 'classifier', marked: true }]} />
        <View>
          {WHY_ROWS.map((row, i) => <Row key={row.word} {...row} first={!i} told={row.word === word} />)}
        </View>
        {readerApi ? <Ask api={readerApi} word={word} /> : null}
      </ScrollView>
    </Screen>
  );
}

/** A question of the learner's own about it, answered in English. Nothing is sent until they send one. */
function Ask({ api, word }: { api: Api; word: CountWord }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const source = useMemo(() => lessonQuestion(api, word, [WHY_TEXT, ...WHY_ROWS.map((r) => `${r.word}: ${r.counts}. ${r.example}, ${r.english}.`)].join('\n')), [api, word]);
  const { turns, asking, error, send, retry } = usePhraseQuestions(source);
  if (!open) return <TextButton label={`Ask ${TUTOR.name} something else`} onPress={() => setOpen(true)} style={{ alignSelf: 'center' }} />;
  return (
    <View style={{ gap: space.m }}>
      <PhraseThread turns={turns} asking={asking} error={error} onRetry={retry} />
      <Field label="Question" value={text} onChangeText={setText} placeholder={turns.length ? 'Ask a follow-up' : 'e.g. What do I use for eggs?'} autoFocus multiline />
      <Button label="Ask" variant="secondary" busy={asking} disabled={!text.trim()} onPress={() => { const question = text; setText(''); void send(question); }} />
    </View>
  );
}

function Row({ word, counts, example, english, first, told }: (typeof WHY_ROWS)[number] & { first: boolean; told: boolean }) {
  const c = useTheme();
  const { say } = useRecordedVoice(useApp().repo);
  const { playing, loading, tap } = useSoundingButton();
  const thai = { ...type.title, color: c.text } as const;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.s, borderTopWidth: first ? 0 : hairline, borderTopColor: c.border }}>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.m }}>
          <Text accessibilityLanguage="th-TH" style={{ ...thai, fontWeight: '700', minWidth: 48 }}>{word}</Text>
          <Text style={{ ...type.body, fontWeight: told ? '600' : '400', color: c.text, flexShrink: 1 }}>{counts}</Text>
        </View>
        <Text accessibilityLanguage="th-TH" style={{ ...thai, fontSize: type.body.fontSize, lineHeight: 28 }}>{example}</Text>
        <Text style={{ ...type.footnote, color: c.textSecondary }}>{english}</Text>
      </View>
      <PlayDot label={`Play ${example}`} playing={playing} loading={loading} onPress={() => tap(() => say(example, LANGUAGES.th.speech, { keep: true }))} />
    </View>
  );
}
