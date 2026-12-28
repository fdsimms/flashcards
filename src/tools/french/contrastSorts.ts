import { plainSentences as m } from '../contrastBuild';
import type { SortMeanings } from '../contrastSort';

/**
 * The meanings French's Which word fits sets are sorted by (src/tools/contrastSort.ts says how to write one). Hand-written; a
 * French speaker's check is worth more than the tests. A meaning names the French noun or verb where the word can't be chosen
 * without it: a noun's gender for du or de la, penser à or parler de for y or en.
 */
export const FRENCH_SORTS: SortMeanings = {
  'fr-bring': m([
    ['Il a _ son frère ici hier.', 0, 'He brought his brother here yesterday.', 'amené'],
    ['_ tes amis, la maison est grande !', 0, 'Bring your friends, the house is big!', 'Amène'],
    ['Il nous _ le petit déjeuner au lit.', 1, 'He brings us breakfast in bed.', 'apporte'],
    ['Je vais _ un dessert chez toi.', 1, "I'll bring a dessert to your place."],
    ["Le taxi va les _ à l'aéroport.", 2, 'The taxi is going to take them to the airport.'],
    ['Il _ son fils au zoo.', 2, "He's taking his son to the zoo.", 'emmène'],
    ["Deux pizzas à _, s'il vous plaît.", 3, 'Two pizzas to go, please.'],
    ['Il part une semaine et _ trois livres.', 3, "He's leaving for a week and taking three books.", 'emporte'],
  ]),
  'fr-know': m([
    ['Elle _ cuisiner.', 0, 'She knows how to cook.', 'sait'],
    ['Je ne _ pas pourquoi.', 0, "I don't know why.", 'sais'],
    ['Tu _ si elle vient ?', 0, "Do you know whether she's coming?", 'sais'],
    ["Ils _ que c'est fermé.", 0, "They know it's closed.", 'savent'],
    ['Il _ un bon dentiste.', 1, 'He knows a good dentist.', 'connaît'],
    ['Vous _ Marseille ?', 1, 'Do you know Marseille?', 'connaissez'],
    ['Je _ son frère.', 1, 'I know her brother.', 'connais'],
    ['Tu _ cette chanson ?', 1, 'Do you know this song?', 'connais'],
  ]),
  'fr-hear': m([
    ['Tu _ la pluie ?', 0, 'Can you hear the rain?', 'entends'],
    ['Elle a _ son nom.', 0, 'She heard her name.', 'entendu'],
    ['On _ les voisins à travers le mur.', 0, 'We can hear the neighbors through the wall.', 'entend'],
    ['Nous avons _ une explosion.', 0, 'We heard an explosion.', 'entendu'],
    ['Il _ la radio en cuisinant.', 1, 'He listens to the radio while he cooks.', 'écoute'],
    ['Tu _ quoi en ce moment ?', 1, 'What are you listening to these days?', 'écoutes'],
    ['Nous _ le professeur.', 1, "We're listening to the teacher.", 'écoutons'],
    ['_ bien cette chanson.', 1, 'Listen closely to this song.', 'Écoute'],
  ]),
  'fr-see': m([
    ['Il _ par la fenêtre.', 0, "He's looking out the window.", 'regarde'],
    ['On _ une série ce soir ?', 0, 'Are we watching a series tonight?', 'regarde'],
    ['_ cette photo !', 0, 'Look at this photo!', 'Regarde'],
    ['Elle _ sa montre.', 0, "She's looking at her watch.", 'regarde'],
    ["D'ici, on _ la tour Eiffel.", 1, 'You can see the Eiffel Tower from here.', 'voit'],
    ['Il fait trop noir, on ne _ rien.', 1, "It's too dark to see anything.", 'voit'],
    ['Elle va _ sa grand-mère dimanche.', 1, "She's going to see her grandmother on Sunday."],
    ['Tu _ la différence ?', 1, 'Do you see the difference?', 'vois'],
  ]),
  'fr-spend': m([
    ['Elle a _ un mois à Rome.', 0, 'She spent a month in Rome.', 'passé'],
    ['Il _ ses journées à la plage.', 0, 'He spends his days at the beach.', 'passe'],
    ['Nous avons _ Noël en famille.', 0, 'We spent Christmas with family.', 'passé'],
    ["Je vais _ l'après-midi avec toi.", 0, "I'm going to spend the afternoon with you."],
    ['Elle a _ mille euros pour son vélo.', 1, 'She spent a thousand euros on her bike.', 'dépensé'],
    ['Combien as-tu _ au supermarché ?', 1, 'How much did you spend at the supermarket?', 'dépensé'],
    ['Il a tout _ au casino.', 1, 'He spent it all at the casino.', 'dépensé'],
    ['Nous ne voulons rien _ ce mois-ci.', 1, "We don't want to spend anything this month."],
  ]),
  'fr-some': m([
    ['Il mange _ riz.', 0, 'He eats rice (le riz).'],
    ['Tu as _ beurre ?', 0, 'Do you have any butter (le beurre)?'],
    ['Elle boit _ bière.', 1, "She's drinking beer (la bière)."],
    ['Il y a _ neige.', 1, "There's snow (la neige)."],
    ['Pas _ sel, merci.', 2, 'No salt (le sel), thanks.'],
    ['Elle a trop _ valises.', 2, 'She has too many suitcases (les valises).'],
    ['Tu as _ questions ?', 3, 'Do you have any questions (les questions)?'],
    ['Il y a _ nuages.', 3, 'There are clouds (les nuages).'],
  ]),
  'fr-y-en': m([
    ['Elle _ va demain.', 0, "She's going there tomorrow."],
    ['Nous _ pensons souvent.', 0, 'We often think about it (penser à).'],
    ['Il _ a du monde.', 0, 'There are a lot of people.'],
    ['Ils _ sont encore.', 0, "They're still there."],
    ['Nous _ voulons deux.', 1, 'We want two of them.'],
    ['Elle _ mange beaucoup.', 1, 'She eats a lot of it.'],
    ['Ils _ parlent souvent.', 1, 'They often talk about it (parler de).'],
    ['Il _ revient.', 1, "He's coming back from there."],
  ]),
};
