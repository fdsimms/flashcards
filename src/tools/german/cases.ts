import type { CaseLanguage } from '../cases';

/**
 * German words and the case after them. A two-way preposition (in, auf, an) is listed once for
 * motion (accusative) and once for location (dative).
 */
export const GERMAN_CASES: CaseLanguage = {
  cases: ['accusative', 'dative', 'genitive'],
  governors: [
    { word: 'durch', meaning: 'through', kind: 'preposition', case: 'accusative', example: { text: 'Wir gehen durch den Park.', translation: "We're walking through the park." } },
    { word: 'für', meaning: 'for', kind: 'preposition', case: 'accusative', example: { text: 'Das Geschenk ist für meine Mutter.', translation: 'The gift is for my mother.' } },
    { word: 'gegen', meaning: 'against', kind: 'preposition', case: 'accusative', example: { text: 'Er spielt gegen mich.', translation: "He's playing against me." } },
    { word: 'ohne', meaning: 'without', kind: 'preposition', case: 'accusative', example: { text: 'Ich trinke Kaffee ohne Zucker.', translation: 'I drink coffee without sugar.' } },
    { word: 'um', meaning: 'around', kind: 'preposition', case: 'accusative', example: { text: 'Wir sitzen um den Tisch.', translation: "We're sitting around the table." } },
    { word: 'in', meaning: 'into', kind: 'preposition', case: 'accusative', sense: 'motion', example: { text: 'Ich gehe in die Schule.', translation: "I'm going to school." } },
    { word: 'auf', meaning: 'onto', kind: 'preposition', case: 'accusative', sense: 'motion', example: { text: 'Ich lege das Buch auf den Tisch.', translation: "I'm putting the book on the table." } },
    { word: 'an', meaning: 'to (the side of)', kind: 'preposition', case: 'accusative', sense: 'motion', example: { text: 'Ich hänge das Bild an die Wand.', translation: "I'm hanging the picture on the wall." } },
    { word: 'aus', meaning: 'out of, from', kind: 'preposition', case: 'dative', example: { text: 'Er kommt aus dem Haus.', translation: "He's coming out of the house." } },
    { word: 'bei', meaning: 'at, near', kind: 'preposition', case: 'dative', example: { text: 'Ich wohne bei meinen Eltern.', translation: 'I live with my parents.' } },
    { word: 'mit', meaning: 'with', kind: 'preposition', case: 'dative', example: { text: 'Ich fahre mit dem Bus.', translation: "I'm going by bus." } },
    { word: 'nach', meaning: 'after, to', kind: 'preposition', case: 'dative', example: { text: 'Nach dem Essen gehen wir spazieren.', translation: 'After the meal we go for a walk.' } },
    { word: 'seit', meaning: 'since, for (time)', kind: 'preposition', case: 'dative', example: { text: 'Ich lerne seit einem Jahr Deutsch.', translation: "I've been learning German for a year." } },
    { word: 'von', meaning: 'from, of', kind: 'preposition', case: 'dative', example: { text: 'Das Buch ist von meinem Bruder.', translation: 'The book is from my brother.' } },
    { word: 'zu', meaning: 'to', kind: 'preposition', case: 'dative', example: { text: 'Ich gehe zu meiner Freundin.', translation: "I'm going to my friend's place." } },
    { word: 'in', meaning: 'in', kind: 'preposition', case: 'dative', sense: 'location', example: { text: 'Ich wohne in der Stadt.', translation: 'I live in the city.' } },
    { word: 'auf', meaning: 'on', kind: 'preposition', case: 'dative', sense: 'location', example: { text: 'Das Buch liegt auf dem Tisch.', translation: 'The book is on the table.' } },
    { word: 'an', meaning: 'at, on (the side of)', kind: 'preposition', case: 'dative', sense: 'location', example: { text: 'Das Bild hängt an der Wand.', translation: 'The picture is hanging on the wall.' } },
    { word: 'helfen', meaning: 'to help', kind: 'verb', case: 'dative', person: true, example: { text: 'Ich helfe meiner Schwester.', translation: "I'm helping my sister." } },
    { word: 'danken', meaning: 'to thank', kind: 'verb', case: 'dative', person: true, example: { text: 'Ich danke meiner Oma für das Essen.', translation: 'I thank my grandma for the meal.' } },
    { word: 'gefallen', meaning: 'to be liked by', kind: 'verb', case: 'dative', person: true, example: { text: 'Der Film gefällt meinem Bruder.', translation: 'My brother likes the movie.' } },
    { word: 'gehören', meaning: 'to belong to', kind: 'verb', case: 'dative', person: true, example: { text: 'Das Auto gehört meinem Vater.', translation: 'The car belongs to my father.' } },
    { word: 'antworten', meaning: 'to answer (someone)', kind: 'verb', case: 'dative', person: true, example: { text: 'Ich antworte dem Lehrer.', translation: "I'm answering the teacher." } },
    { word: 'wegen', meaning: 'because of', kind: 'preposition', case: 'genitive', example: { text: 'Wegen des Regens bleiben wir zu Hause.', translation: "Because of the rain, we're staying home." } },
    { word: 'während', meaning: 'during', kind: 'preposition', case: 'genitive', example: { text: 'Während des Films darf man nicht sprechen.', translation: "You mustn't talk during the movie." } },
    { word: 'trotz', meaning: 'despite', kind: 'preposition', case: 'genitive', example: { text: 'Trotz des Regens gehen wir spazieren.', translation: "We're going for a walk despite the rain." } },
    { word: 'statt', meaning: 'instead of', kind: 'preposition', case: 'genitive', example: { text: 'Statt des Busses nehmen wir das Fahrrad.', translation: "We're taking the bike instead of the bus." } },
  ],
};
