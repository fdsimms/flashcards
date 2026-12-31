import React from 'react';
import { ScrollView, View } from 'react-native';
import { untiered } from '../core/deckTree';
import { ghostWords, nothing } from '../core/ghost';
import { SWITCH_FIELDS } from '../core/noteSwitches';
import { omnilanguageFieldNames } from '../import/models';
import { Ghost, Real } from './Ghost';
import { Field, Select } from './kit';
import { SHEET_PAD } from './TableSheet';
import { readable, space } from './theme';

/** The fields the language decks' notes have, as far as a phone shows, and about how much is in each. */
const FIELDS = omnilanguageFieldNames.filter((name) => !SWITCH_FIELDS.includes(name)).slice(0, 12);
const FILLED: Record<string, number> = { Entry: 8, Meaning: 16, Audio: 26, Context: 34, ContextTranslation: 36, Notes: 60 };

/**
 * The note editor's form while the note is read. Which fields it has depends on its note type, so their names are gray
 * too. `deck` is the one a new note was asked for in; without one it's a note already there, whose fields are filled in.
 */
export function NoteEditorSkeleton({ deck, top }: { deck?: string | null; /** What comes over the form and needs no note (WordChoiceCard, NotePicture). */ top?: React.ReactNode }) {
  const row = <Select first label="Deck" options={[]} value={deck ? untiered(deck) : ghostWords(12)} onChange={nothing} />;
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingHorizontal: SHEET_PAD, gap: space.m }}>
      {top}
      <Ghost>
        <View>
          {deck ? <Real>{row}</Real> : row}
          <Select label="Note type" options={[]} value="Omnilanguage" onChange={nothing} />
          {FIELDS.map((name) => <Field key={name} open unread multiline label={name} value={deck === undefined && FILLED[name] ? ghostWords(FILLED[name]) : ''} />)}
        </View>
      </Ghost>
    </ScrollView>
  );
}
