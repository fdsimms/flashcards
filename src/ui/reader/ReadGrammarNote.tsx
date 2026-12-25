import React, { useState } from 'react';
import { View } from 'react-native';
import { noteWithExample } from '../../core/grammar';
import { ApiError, type Api, type GrammarChoice, type TextGrammar } from '../../reader/api';
import { ErrorNote, HeaderAction, Text } from '../kit';
import { space, type, useTheme } from '../theme';

/**
 * The tapped word's grammar, in the reader's popover: why the word is marked, and for a point
 * never marked, buttons to mark it from here (docs/read-and-listen/architecture.md, Grammar).
 * `chosen` is what was picked for it earlier in this session, which the text itself doesn't know.
 */
export function ReadGrammarNote({ grammar, api, chosen, onChosen }: {
  grammar: TextGrammar;
  api: Api;
  chosen: GrammarChoice | undefined;
  onChosen: (id: string, state: GrammarChoice) => void;
}) {
  const c = useTheme();
  // The choice being saved.
  const [busy, setBusy] = useState<GrammarChoice | null>(null);
  const [error, setError] = useState<string | null>(null);
  const gloss = noteWithExample(grammar);
  const about = `${grammar.name}. ${gloss}.`;
  // A known point worked in for review (role 'review') has no note: it needs nothing from the reader.
  const line = ({
    practice: `Grammar you're practicing: ${about}`,
    avoid: `${grammar.name}, which you don't know yet, slipped in here. ${gloss}.`,
    unset: `Grammar you haven't marked yet: ${about}`,
  } as Partial<Record<typeof grammar.role, string>>)[grammar.role];

  const mark = async (state: GrammarChoice) => {
    if (busy) return;
    setBusy(state);
    setError(null);
    try {
      await api.setGrammar(grammar.id, state);
      onChosen(grammar.id, state);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't change that. Try again.");
    } finally {
      setBusy(null);
    }
  };

  if (!line) return null;

  return (
    <View style={{ gap: space.xs }}>
      <Text style={{ ...type.footnote, color: c.textSecondary }}>{line}</Text>
      {grammar.role === 'unset' && chosen ? (
        <Text style={{ ...type.footnote, color: c.textSecondary }}>
          {chosen === 'avoid' ? "Marked as not known. It's kept out of texts written from now on." : 'Marked as known. Applies to texts written from now on.'}
        </Text>
      ) : grammar.role === 'unset' ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.m }}>
          <HeaderAction label="I know it" accessibilityLabel={`I know the ${grammar.name}`} busy={busy === 'normal'} onPress={() => mark('normal')} />
          <HeaderAction label="I don't know it" accessibilityLabel={`I don't know the ${grammar.name}`} busy={busy === 'avoid'} onPress={() => mark('avoid')} />
        </View>
      ) : null}
      {error ? <ErrorNote message={error} /> : null}
    </View>
  );
}
