import React from 'react';
import { LookContext } from './theme';

/**
 * The card table (Today, Decks, Practice with its crams, forms, weekly test and grammar pages, Read with its series,
 * lists and books, the reader, Listen with its players, shows, channels, playlists and New lesson pages, the vocabulary check, Suggested words, Review, WaniKani with its progress, Stats, Trouble cards, Your week, and Settings with every page it opens): `OnTable` around a screen draws everything in it on the gold table (brown in dark mode), and `OnPaper` around part of it draws that part on cream paper, i.e. what's
 * on a card or on the sheet under the table. A screen that comes up as a sheet is all paper: `OnPaper` around
 * it. They only choose which colors `useTheme` gives (theme.ts), so the background itself is still drawn by
 * whoever wraps: `Screen` for a whole screen, the card or sheet for part of one.
 */
export function OnTable({ children }: { children: React.ReactNode }) {
  return <LookContext.Provider value="table">{children}</LookContext.Provider>;
}

export function OnPaper({ children }: { children: React.ReactNode }) {
  return <LookContext.Provider value="paper">{children}</LookContext.Provider>;
}
