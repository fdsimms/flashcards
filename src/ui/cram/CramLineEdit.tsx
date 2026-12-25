import React from 'react';
import { withTalkLine, type CramLine } from '../../core/cram';
import { ghostWords } from '../../core/ghost';
import type { Api } from '../../reader/api';
import type { AppRepo } from '../AppContext';
import { Form } from '../Ghost';
import { Help, Screen } from '../kit';
import { SheetScroll } from '../SheetScroll';
import { space } from '../theme';
import { cramsNow, saveCram, useCramAndLanguage } from '../useCrams';
import { LineEditor } from './LineEditor';
import { useTalkSize } from './talkSize';
import { useKeyboardScroll } from '../useKeyboardScroll';

/** What the form is drawn with until the cram is read. */
const SAMPLE_LINE: CramLine = { text: ghostWords(36), english: '' };

/**
 * One of a kept talking point's lines to say (by its place, `index`), edited from the cram's page (its
 * ⋯ menu): Claude checks the new version and writes its English (`LineEditor`), and it replaces the
 * line on the cram (`withTalkLine`), read as the cram is when it's saved.
 */
export function CramLineEdit({ repo, api, id, title, index, onDone }: { repo: AppRepo; api: Api; id: string; title: string; index: number; onDone: () => void }) {
  const [size] = useTalkSize();
  const { scrollProps, bottomPadding } = useKeyboardScroll();
  const { cram, language, waiting } = useCramAndLanguage(repo, id);
  const line = cram?.themes?.find((t) => t.title === title)?.says?.[index];
  if (!waiting && (!cram || !line || !language)) {
    return (
      <Screen title={title} largeTitle={false}>
        <SheetScroll><Help>{!language && line ? "Choose the cram's language first (Edit, on its page)." : 'This line is gone from the talking point.'}</Help></SheetScroll>
      </Screen>
    );
  }
  const save = async (next: CramLine) => {
    const now = cramsNow().find((x) => x.id === id) ?? cram;
    if (!now) return;
    await saveCram(repo, withTalkLine(now, title, index, next));
    onDone();
  };
  // Until the cram is read, the form is drawn with a stand-in for the line.
  const shown = line ?? SAMPLE_LINE;
  const into = language ?? 'es';
  return (
    <Screen title={title} largeTitle={false}>
      <SheetScroll keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" keyboard={bottomPadding} {...scrollProps}>
        <Form loading={waiting} gap={space.l}>
          <LineEditor
            line={shown}
            language={into}
            size={size}
            check={(attempt) => api.checkWriting({ kind: 'translate', language: into, attempt, english: shown.english, reference: shown.text })}
            onSave={save}
            onCancel={onDone}
          />
        </Form>
      </SheetScroll>
    </Screen>
  );
}
