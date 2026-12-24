import { useRouter } from 'expo-router';
import React from 'react';
import { deckBook } from '../../tools/grammarBook/book';
import { NavRow } from '../kit';

/** A deck's row for its language's grammar book, on the deck's overview. Nothing for a deck of a language with none. */
export function GrammarBookRow({ deck }: { deck: string }) {
  const router = useRouter();
  const language = deckBook(deck);
  return language ? <NavRow label="Grammar book" onPress={() => router.push({ pathname: '/tool', params: { id: 'grammar', language } })} /> : null;
}
