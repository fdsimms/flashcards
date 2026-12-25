import React from 'react';
import { OnPaper } from '../ui/look';
import { NewDeck } from '../ui/NewDeck';

/** New deck, as a sheet: its name, its notes' language and whether they ask both ways. */
export default function DeckNewRoute() {
  return <OnPaper><NewDeck /></OnPaper>;
}
