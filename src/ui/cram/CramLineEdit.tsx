import React from 'react';
import { ScrollView } from 'react-native';
import { cramLanguageOf, withTalkLine, type CramLine } from '../../core/cram';
import type { Api } from '../../reader/api';
import type { AppRepo } from '../AppContext';
import { Help, Screen } from '../kit';
import { LoadingRows } from '../Skeleton';
import { readable, space } from '../theme';
import { cramsNow, saveCram, useCollection, useCrams } from '../useCrams';
import { LineEditor } from './LineEditor';
import { useTalkSize } from './talkSize';
import { useKeyboardScroll } from '../useKeyboardScroll';

/**
 * One of a kept talking point's lines to say (by its place, `index`), edited from the cram's page (its
 * ⋯ menu): Claude checks the new version and writes its English (`LineEditor`), and it replaces the
 * line on the cram (`withTalkLine`), read as the cram is when it's saved.
 */
export function CramLineEdit({ repo, api, id, title, index, onDone }: { repo: AppRepo; api: Api; id: string; title: string; index: number; onDone: () => void }) {
  const { crams, loaded } = useCrams(repo);
  const collection = useCollection(repo);
  const [size] = useTalkSize();
  const { scrollProps, bottomPadding } = useKeyboardScroll();
  const cram = crams.find((x) => x.id === id);
  const line = cram?.themes?.find((t) => t.title === title)?.says?.[index];
  const language = cram && collection.loaded ? cramLanguageOf(cram, collection.notes) : undefined;
  if (!loaded || !collection.loaded) return <Screen title={title} largeTitle={false}><LoadingRows /></Screen>;
  if (!cram || !line || !language) {
    return (
      <Screen title={title} largeTitle={false}>
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l }}><Help>{!language && line ? "Choose the cram's language first (Edit, on its page)." : 'This line is gone from the talking point.'}</Help></ScrollView>
      </Screen>
    );
  }
  const save = async (next: CramLine) => {
    const now = cramsNow().find((x) => x.id === id) ?? cram;
    await saveCram(repo, withTalkLine(now, title, index, next));
    onDone();
  };
  return (
    <Screen title={title} largeTitle={false}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" contentContainerStyle={{ ...readable, padding: space.l, paddingBottom: space.l + bottomPadding, gap: space.m }} {...scrollProps}>
        <LineEditor
          line={line}
          language={language}
          size={size}
          check={(attempt) => api.checkWriting({ kind: 'translate', language, attempt, english: line.english, reference: line.text })}
          onSave={save}
          onCancel={onDone}
        />
      </ScrollView>
    </Screen>
  );
}
