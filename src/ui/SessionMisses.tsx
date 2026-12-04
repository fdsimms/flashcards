import React, { useMemo } from 'react';
import { View } from 'react-native';
import type { ConfusedPair } from '../core/confusedPairs';
import { headword } from '../core/forms';
import { htmlToText } from '../core/html';
import { missReasonsFor } from '../core/misses';
import type { AnswerRecord } from '../core/session';
import { missedCardText, type MissedCardText } from '../core/missedCard';
import type { Card, Note, NoteType } from '../core/types';
import type { Language } from '../reader/api';
import { hearingFromMisses, hearingPracticeLabel } from '../tools/hearing';
import { missedPracticeLabel, mixupLanguage, mixupSet, practiceFromMisses, type MixupMode } from '../tools/mixups';
import { isSkillNote } from '../core/skillTag';
import { drillOfTags } from '../tools/skills';
import { haptic } from './haptics';
import { Icon, Tag, Text } from './kit';
import { space, type, useTheme } from './theme';
import { HoverPressable } from './hover';
import { MISSED_ROW, MissedDivider, MissedList } from './MissedList';

/** The first field with text in it, for a note whose first field is only a picture. */
function firstText(note: Note): string {
  for (const value of Object.values(note.fields)) {
    const text = htmlToText(value).replace(/\s+/g, ' ').trim();
    if (text) return text;
  }
  return '';
}

/** A skill drill's row: the language and step (the Front's first line) over what to do. */
function drillRow(note: Note, selfCheck: string): { word: string; meaning: string } {
  const title = htmlToText((note.fields.Front ?? '').split('</div>')[0]).replace(/\s+/g, ' ').trim();
  return { word: title || firstText(note), meaning: selfCheck };
}

/**
 * A skill card with no drill step (a native card, such as which case a word takes): its Front's
 * blocks are the key (the first) and what it shows and asks, so the row reads "po" over
 * "after · Which case does it take?" and not every block run together on one line.
 */
function skillCardRow(note: Note): { word: string; meaning: string } {
  const parts = (note.fields.Front ?? '').split('</div>').map((h) => htmlToText(h).replace(/\s+/g, ' ').trim()).filter(Boolean);
  return { word: parts[0] ?? firstText(note), meaning: parts.slice(1).join(' · ') };
}

export interface MixupRequest {
  noteIds: string[];
  mode: MixupMode;
  language: Language;
}

/** What a session's misses open: Similar words on the words missed, or Hearing sounds on a group of sounds (Thai tones). */
export type PracticeRequest = ({ tool: 'mixups' } & MixupRequest) | { tool: 'hearing'; language: Language; group: string };

/**
 * At a session's end: the words answered Again, each with the reason chosen on Again's menu, and
 * what Similar words can practice of them (src/tools/mixups.ts): those missed on how a word
 * sounds by ear, the rest by meaning, each among the words it's confused with. A Thai word missed
 * on its tone or vowel length opens Hearing sounds on that group instead (src/tools/hearing.ts). Practicing changes
 * nothing about when the cards come back. `practicable` false (no route to the tool) offers none.
 * The practice is worked out only while `atEnd` (the screen that offers it is up): it reads every
 * studied word, and the cards change with each answer.
 */
export function useSessionMisses(history: AnswerRecord[], notes: Map<string, Note>, cards: Card[] | null, practicable: boolean, noteTypes: Map<string, NoteType>, pairs: ConfusedPair[], atEnd: boolean) {
  const missed = useMemo(() => history.filter((h) => h.rating === 1).map((h) => ({ noteId: h.before.noteId, kind: h.before.kind, cardId: h.before.id, miss: h.miss })), [history]);
  // An Anki note type's card once (its question and answer say which card), any other note once,
  // each with its latest reason.
  const rows = useMemo(() => {
    const latest = new Map<string, (typeof missed)[number] & { card?: MissedCardText }>();
    for (const m of missed) {
      const note = notes.get(m.noteId);
      // A skill drill has no card text (missedCardText), so it's listed like a word (see `drillRow`).
      const card = note ? missedCardText(note, noteTypes.get(note.model), m.kind) : undefined;
      const key = card ? m.cardId : m.noteId;
      latest.delete(key);
      latest.set(key, { ...m, card });
    }
    return [...latest].flatMap(([key, m]) => {
      const note = notes.get(m.noteId);
      if (!note) return [];
      const reason = m.miss ? missReasonsFor(note).find((r) => r.key === m.miss)?.label : undefined;
      const drill = drillOfTags(note.tags);
      const { word, meaning } = drill ? drillRow(note, drill.step.selfCheck) : isSkillNote(note) ? skillCardRow(note) : { word: headword(note) || firstText(note), meaning: htmlToText(note.fields.Meaning ?? '').replace(/\s+/g, ' ').trim() };
      return [{ key, noteId: m.noteId, word, meaning, card: m.card, reason }];
    });
  }, [missed, notes, noteTypes]);
  const practice = useMemo(() => {
    if (!practicable || !atEnd || !missed.length || !cards) return [];
    const studied = new Set(cards.filter((card) => card.sched.state !== 0).map((card) => card.noteId));
    const labelOf = (key: string | undefined, noteId: string) => {
      const note = notes.get(noteId);
      return key && note ? missReasonsFor(note).find((r) => r.key === key)?.label : undefined;
    };
    const mixups = practiceFromMisses(missed, mixupSet(notes.values(), studied, pairs)).map((p) => ({
      key: `${p.mode}|${p.language}`,
      label: missedPracticeLabel(p, labelOf(p.reason, p.noteIds[0])),
      request: { tool: 'mixups', noteIds: p.noteIds, mode: p.mode, language: p.language } as PracticeRequest,
    }));
    const languageOf = (noteId: string) => { const note = notes.get(noteId); return note ? mixupLanguage(note) : undefined; };
    const hearing = hearingFromMisses(missed, languageOf).map((p) => ({
      key: `hearing|${p.language}|${p.group}`,
      label: hearingPracticeLabel(p),
      request: { tool: 'hearing', language: p.language, group: p.group } as PracticeRequest,
    }));
    return [...hearing, ...mixups];
  }, [practicable, atEnd, missed, notes, cards, pairs]);
  return { rows, practice };
}

export type SessionMissRow = ReturnType<typeof useSessionMisses>['rows'][number];

/** The list of words missed this session. */
export function SessionMissList({ rows, onOpen }: { rows: SessionMissRow[]; /** Opens a row's note to read or fix it; rows aren't tappable without it. */ onOpen?: (noteId: string) => void }) {
  const c = useTheme();
  return (
    <MissedList
      rows={rows}
      row={(r, first) => {
        const spoken = `${r.card ? `${r.card.question}, ${r.card.answer}` : `${r.word}, ${r.meaning}`}${r.reason ? `, missed on ${r.reason.toLowerCase()}` : ''}`;
        const cardName = r.card?.cardName;
        return (
          <HoverPressable
            key={r.key}
            disabled={!onOpen}
            onPress={() => { haptic.tap(); onOpen?.(r.noteId); }}
            accessibilityRole={onOpen ? 'button' : undefined}
            accessibilityLabel={spoken}
            accessibilityHint={onOpen ? 'Opens the note' : undefined}
            style={({ pressed }) => ({ ...MISSED_ROW, backgroundColor: pressed ? c.fill : 'transparent' })}
          >
            <MissedDivider first={first} />
            <View style={{ flex: 1, gap: space.xs }}>
              {r.card ? <Text numberOfLines={2} style={{ ...type.footnote, color: c.textSecondary }}>{r.card.question}</Text> : null}
              <Text style={{ ...type.headline, color: c.text }}>{r.card ? r.card.answer : r.word}</Text>
              {!r.card && r.meaning ? <Text numberOfLines={2} style={{ ...type.subhead, color: c.textSecondary }}>{r.meaning}</Text> : null}
              {cardName || r.reason ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s, marginTop: space.xs }}>
                  {cardName ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{cardName}</Text> : null}
                  {r.reason ? <Tag text={r.reason} color={c.danger} fill={c.dangerFill} /> : null}
                </View>
              ) : null}
            </View>
            {onOpen ? <Icon name="chevron.right" size={14} color={c.textTertiary} weight="semibold" /> : null}
          </HoverPressable>
        );
      }}
    />
  );
}
