import { plainSet, verbSet } from '../contrastBuild';
import type { ContrastSet } from '../contrasts';

/** Greek's Which word fits sets (src/tools/contrasts.ts). Hand-written; a Greek speaker's check is worth more than the tests. */
export const GREEK_CONTRASTS: readonly ContrastSet[] = [
  verbSet(plainSet('el-see', [
    { word: 'βλέπω', rule: 'To see. Also to watch TV or a movie.' },
    { word: 'κοιτάζω', rule: 'To look at: to turn your eyes to something on purpose. Κοίτα! is "Look!"' },
  ], [
    ['Δεν _ τίποτα, είναι σκοτάδι.', 0, "I can't see anything, it's dark.", 'βλέπω'],
    ['_ εδώ!', 1, 'Look here!', 'Κοίτα'],
    ['Χθες _ μια ταινία.', 0, 'I watched a movie yesterday.', 'είδα'],
    ['Γιατί με _ έτσι;', 1, 'Why are you looking at me like that?', 'κοιτάζεις'],
    ['_ τον Νίκο στο σούπερ μάρκετ.', 0, 'I saw Nikos at the supermarket.', 'Είδα'],
    ['_ έξω από το παράθυρο.', 1, 'I looked out the window.', 'Κοίταξα'],
    ['Από εδώ _ τη θάλασσα.', 0, 'From here we can see the sea.', 'βλέπουμε'],
    ['_ τον χάρτη πριν φύγουμε.', 1, 'Look at the map before we leave.', 'Κοίτα'],
    ['Τα παιδιά _ τηλεόραση.', 0, 'The kids are watching TV.', 'βλέπουν'],
    ['Μην _ το κινητό σου στο τραπέζι.', 1, "Don't look at your phone at the table.", 'κοιτάς'],
  ])),
  plainSet('el-aspect', [
    { word: 'ongoing', label: true, rule: 'After να or θα, the present: something going on, repeated or a habit. θα γράφω: I\'ll be writing, I\'ll write regularly.' },
    { word: 'one action', label: true, rule: 'After να or θα, the stem from the simple past: one whole action, done. έγραψα, θα γράψω: I\'ll write it.' },
  ], [
    ['Αύριο θα _ στη γιαγιά μου.', 1, "Tomorrow I'll call my grandmother.", 'τηλεφωνήσω'],
    ['Από τώρα και πέρα θα _ κάθε μέρα.', 0, "From now on I'll exercise every day.", 'γυμνάζομαι'],
    ['Θέλω να _ ένα γράμμα.', 1, 'I want to write a letter.', 'γράψω'],
    ['Μου αρέσει να _ βιβλία.', 0, 'I like reading books.', 'διαβάζω'],
    ['Μπορείς να μου _ το αλάτι;', 1, 'Can you pass me the salt?', 'δώσεις'],
    ['Όταν μεγαλώσω, θα _ σε ένα μεγάλο σπίτι.', 0, "When I grow up, I'll live in a big house.", 'μένω'],
    ['Πρέπει να _ αμέσως.', 1, 'I have to leave right away.', 'φύγω'],
    ['Θα σε _ όλη την ώρα.', 0, "I'll be thinking of you all the time.", 'σκέφτομαι'],
    ['Θα _ στις οκτώ.', 1, "I'll arrive at eight.", 'φτάσω'],
    ['Συνήθιζε να _ καφέ το πρωί.', 0, 'He used to drink coffee in the morning.', 'πίνει'],
    ['Θέλεις να _ μια ταινία απόψε;', 1, 'Do you want to watch a movie tonight?', 'δούμε'],
    ['Τα παιδιά θέλουν να _ στον κήπο όλη μέρα.', 0, 'The kids want to play in the yard all day.', 'παίζουν'],
  ], [], 'el.aspect'),
];
