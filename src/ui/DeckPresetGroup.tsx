import React from 'react';
import { PRESET_GROUPS, type PresetGroup } from '../core/presetMore';
import type { AnkiLink } from '../db/ankiLink';
import type { Repo } from '../db/repo';
import { DeckOwnPage } from './DeckOwnPage';
import { PresetMorePage } from './PresetMorePage';
import { PresetOptionsPage } from './PresetOptionsPage';
import type { UndoState } from './useUndo';

/** One group of Anki options (DeckPreset.tsx), on its own page with its own Save. */
export function DeckPresetGroup({ repo, undo, deck, group }: { repo: Repo & AnkiLink; undo: UndoState; deck: string; group: PresetGroup }) {
  const g = PRESET_GROUPS.find((x) => x.id === group);
  const title = g?.title ?? 'Anki options';
  if (group === 'thisDeck') return <DeckOwnPage repo={repo} undo={undo} deck={deck} title={title} />;
  if (group === 'limits' || group === 'steps' || group === 'scheduling') return <PresetOptionsPage repo={repo} undo={undo} deck={deck} group={group} title={title} />;
  return <PresetMorePage repo={repo} undo={undo} deck={deck} group={group} title={title} named={g?.named ?? 'options'} />;
}
