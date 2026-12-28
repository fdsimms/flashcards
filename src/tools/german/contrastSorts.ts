import { plainSentences as m } from '../contrastBuild';
import type { SortMeanings } from '../contrastSort';

/** The meanings German's Which word fits sets are sorted by (src/tools/contrastSort.ts says how to write one). Hand-written; a German speaker's check is worth more than the tests. */
export const GERMAN_SORTS: SortMeanings = {
  'de-to': m([
    ['Er fährt _ Berlin.', 0, "He's driving to Berlin."],
    ['Sie geht _ Hause.', 0, "She's going home."],
    ['Wir reisen _ Japan.', 0, "We're traveling to Japan."],
    ['Der Flug _ Paris ist voll.', 0, 'The flight to Paris is full.'],
    ['Ich gehe _ Zahnarzt.', 1, "I'm going to the dentist.", 'zum'],
    ['Sie bringt das Kind _ Schule.', 1, "She's taking the child to school.", 'zur'],
    ['Komm doch _ mir!', 1, 'Come over to my place!'],
    ['Er läuft _ Supermarkt.', 1, "He's walking to the supermarket.", 'zum'],
  ]),
  'de-ask': m([
    ['Er _ nach dem Preis.', 0, "He's asking about the price.", 'fragt'],
    ['Sie _, ob du kommst.', 0, "She's asking whether you're coming.", 'fragt'],
    ['Wir _ jemanden nach dem Weg.', 0, "We're asking someone the way.", 'fragen'],
    ['Das Kind _ immer: Warum?', 0, 'The child always asks: Why?', 'fragt'],
    ['Er _ um ein Glas Wasser.', 1, "He's asking for a glass of water.", 'bittet'],
    ['Sie _ mich, leiser zu sprechen.', 1, "She's asking me to speak more quietly.", 'bittet'],
    ['Darf ich um Ruhe _?', 1, 'May I ask for quiet?'],
    ['Sie hat um mehr Zeit _.', 1, 'She asked for more time.', 'gebeten'],
  ]),
  'de-since': m([
    ['Es regnet _ heute Morgen.', 0, "It's been raining since this morning."],
    ['Sie ist _ zwei Jahren verheiratet.', 0, "She's been married for two years."],
    ['Er arbeitet _ Mai hier.', 0, "He's worked here since May."],
    ['Ich habe _ gestern Kopfschmerzen.', 0, "I've had a headache since yesterday."],
    ['Sie hat _ zwei Jahren geheiratet.', 1, 'She got married two years ago.'],
    ['Er hat _ einer Stunde angerufen.', 1, 'He called an hour ago.'],
    ['Das war _ langer Zeit.', 1, 'That was a long time ago.'],
    ['Der Film hat _ zehn Minuten angefangen.', 1, 'The movie started ten minutes ago.'],
  ]),
};
