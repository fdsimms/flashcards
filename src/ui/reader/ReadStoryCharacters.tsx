import React, { useState } from 'react';
import type { StoryCharacter } from '../../reader/api';
import { NavRow } from '../kit';
import { ReaderXray } from './ReaderXray';

/**
 * A series page's Characters: how many the episodes read so far have introduced (X-Ray). Tapping it
 * opens the same sheet the reader has, which lists them.
 */
export function ReadStoryCharacters({ characters, read, first }: { characters: StoryCharacter[]; read: number; first?: boolean }) {
  const [open, setOpen] = useState(false);
  if (characters.length === 0) return null;
  return (
    <>
      <NavRow first={first} label="Characters" value={String(characters.length)} onPress={() => setOpen(true)} />
      {open ? <ReaderXray characters={characters} episode={read} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
