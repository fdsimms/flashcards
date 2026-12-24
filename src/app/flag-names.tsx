import React from 'react';
import { useApp } from '../ui/AppContext';
import { FlagNames } from '../ui/FlagNames';
import { OnTable } from '../ui/look';

/** Settings > Decks and cards > Flag names: a name of your own for each flag. */
export default function FlagNamesRoute() {
  const { repo, undo } = useApp();
  return <OnTable><FlagNames repo={repo} undo={undo} /></OnTable>;
}
