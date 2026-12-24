import React from 'react';
import { LookContext } from './theme';

/**
 * The card table (Today, Review and WaniKani): `OnTable` around a screen draws everything in it on the gold table
 * (brown in dark mode), and `OnPaper` around part of it draws that part on cream paper, i.e. what's on a
 * card or on the sheet under the table. They only choose which colors `useTheme` gives (theme.ts), so the
 * background itself is still drawn by whoever wraps: `Screen` for the table, the card or sheet for paper.
 */
export function OnTable({ children }: { children: React.ReactNode }) {
  return <LookContext.Provider value="table">{children}</LookContext.Provider>;
}

export function OnPaper({ children }: { children: React.ReactNode }) {
  return <LookContext.Provider value="paper">{children}</LookContext.Provider>;
}
