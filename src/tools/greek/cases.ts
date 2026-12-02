import type { CaseLanguage } from '../cases';

/**
 * Greek words and the case after them. Most prepositions take the accusative; a few, mostly
 * formal, take the genitive.
 */
export const GREEK_CASES: CaseLanguage = {
  cases: ['accusative', 'genitive'],
  governors: [
    { word: 'σε', meaning: 'in, to, at', kind: 'preposition', case: 'accusative', example: { text: 'Μένω σε μια μικρή πόλη.', translation: 'I live in a small town.' } },
    { word: 'με', meaning: 'with', kind: 'preposition', case: 'accusative', example: { text: 'Πίνω καφέ με γάλα.', translation: 'I drink coffee with milk.' } },
    { word: 'από', meaning: 'from', kind: 'preposition', case: 'accusative', example: { text: 'Είμαι από την Αθήνα.', translation: "I'm from Athens." } },
    { word: 'για', meaning: 'for, about', kind: 'preposition', case: 'accusative', example: { text: 'Αυτό το δώρο είναι για τη μητέρα μου.', translation: 'This gift is for my mother.' } },
    { word: 'χωρίς', meaning: 'without', kind: 'preposition', case: 'accusative', example: { text: 'Πίνω καφέ χωρίς ζάχαρη.', translation: 'I drink coffee without sugar.' } },
    { word: 'προς', meaning: 'towards', kind: 'preposition', case: 'accusative', example: { text: 'Πηγαίνουμε προς το κέντρο.', translation: "We're heading toward the center." } },
    { word: 'ως', meaning: 'until, as far as', kind: 'preposition', case: 'accusative', example: { text: 'Περπατάω ως το σπίτι.', translation: "I'm walking as far as the house." } },
    { word: 'κατά', meaning: 'during, around', kind: 'preposition', case: 'accusative', example: { text: 'Κατά το μεσημέρι έχει ζέστη.', translation: "Around noon it's hot." } },
    { word: 'λόγω', meaning: 'because of', kind: 'preposition', case: 'genitive', example: { text: 'Λόγω της βροχής μένουμε σπίτι.', translation: "Because of the rain, we're staying home." } },
    { word: 'μεταξύ', meaning: 'between', kind: 'preposition', case: 'genitive', example: { text: 'Μεταξύ των δύο σπιτιών υπάρχει ένας κήπος.', translation: "There's a garden between the two houses." } },
    { word: 'εναντίον', meaning: 'against', kind: 'preposition', case: 'genitive', example: { text: 'Παίζουμε εναντίον της ομάδας τους.', translation: "We're playing against their team." } },
    { word: 'υπέρ', meaning: 'in favor of', kind: 'preposition', case: 'genitive', example: { text: 'Ψήφισε υπέρ της πρότασης.', translation: 'He voted in favor of the proposal.' } },
  ],
};
