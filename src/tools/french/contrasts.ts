import { plainSet, verbSet } from '../contrastBuild';
import type { ContrastSet } from '../contrasts';

/** French's Which word fits sets (src/tools/contrasts.ts). Hand-written; a French speaker's check is worth more than the tests. */
export const FRENCH_CONTRASTS: readonly ContrastSet[] = [
  verbSet(plainSet('fr-bring', [
    { word: 'amener', rule: 'To bring a person here, to where you are or are going.' },
    { word: 'apporter', rule: 'To bring a thing here.' },
    { word: 'emmener', rule: 'To take a person away, somewhere else.' },
    { word: 'emporter', rule: 'To take a thing away with you.' },
  ], [
    ['Tu peux _ du vin ce soir ?', 1, 'Can you bring some wine tonight?'],
    ['Je pars en voyage et je vais _ les enfants avec moi.', 2, "I'm going on a trip and I'm taking the kids with me."],
    ['Ne sors pas sans _ ton parapluie.', 3, "Don't go out without taking your umbrella."],
    ['Vous pouvez _ votre ami chez nous ce soir.', 0, 'You can bring your friend over to our place tonight.'],
    ["Le serveur va _ l'addition.", 1, 'The waiter is going to bring the check.'],
    ['Sur place ou à _ ?', 3, 'For here or to go?'],
    ['Pendant les vacances, il _ sa copine avec lui au Maroc.', 2, "During the vacation, he's taking his girlfriend with him to Morocco.", 'emmène'],
    ['_ ta sœur dimanche, on sera contents de la voir.', 0, "Bring your sister on Sunday, we'll be glad to see her.", 'Amène'],
    ["Je t'ai _ un cadeau.", 1, 'I brought you a present.', 'apporté'],
    ['Le vent a _ mon chapeau.', 3, 'The wind blew my hat away.', 'emporté'],
    ['Pars sans moi, mais _ les enfants avec toi.', 2, 'Go without me, but take the kids with you.', 'Emmène'],
    ['Qui va _ grand-mère ici demain ?', 0, "Who's bringing Grandma here tomorrow?"],
  ])),
  plainSet('fr-some', [
    { word: 'du', rule: 'Some of a masculine thing you can\'t count: du pain, du café. Also du sport.' },
    { word: 'de la', rule: 'Some of a feminine thing you can\'t count: de la soupe, de la chance.' },
    { word: 'de', rule: 'After a "not" (pas de, plus de) or an amount (beaucoup de, un peu de), in place of du, de la or des.' },
    { word: 'des', rule: 'Some, of things you count: des pommes, des enfants.' },
  ], [
    ['Je voudrais _ pain.', 0, "I'd like some bread."],
    ['Tu veux _ soupe ?', 1, 'Do you want some soup?'],
    ['Je ne bois pas _ café.', 2, "I don't drink coffee."],
    ['Il y a _ pommes sur la table.', 3, 'There are apples on the table.'],
    ['Elle mange _ viande tous les jours.', 1, 'She eats meat every day.'],
    ['Il a beaucoup _ travail.', 2, 'He has a lot of work.'],
    ['On achète _ fromage ?', 0, 'Shall we buy some cheese?'],
    ["Il n'y a plus _ lait.", 2, "There's no more milk."],
    ["J'ai acheté _ fleurs pour ma mère.", 3, 'I bought some flowers for my mom.'],
    ['Mets _ crème dans la sauce.', 1, 'Put some cream in the sauce.'],
    ['Nous avons _ chance !', 1, "We're lucky!"],
    ['Il fait _ sport le week-end.', 0, 'He plays sports on weekends.'],
    ['Un peu _ sucre, merci.', 2, 'A little sugar, thanks.'],
    ['Elle a _ enfants ?', 3, 'Does she have children?'],
  ], []),
  plainSet('fr-y-en', [
    { word: 'y', rule: 'There, or it after à: in place of à and a place or a thing (nous y allons, elle y pense). Also il y a.' },
    { word: 'en', rule: 'Some, of it, or from there: in place of de and a thing, an amount or a place left (ils en ont trois, nous en revenons).' },
  ], [
    ['Vous allez à Paris ? Oui, nous _ allons demain.', 0, "Are you going to Paris? Yes, we're going there tomorrow."],
    ['Du café ? Oui, il _ reste un peu.', 1, "Coffee? Yes, there's a little left."],
    ['Elle pense à son voyage ? Oui, elle _ pense tout le temps.', 0, 'Is she thinking about her trip? Yes, she thinks about it all the time.'],
    ["Combien d'enfants ont-ils ? Ils _ ont trois.", 1, 'How many children do they have? They have three.'],
    ['Il _ a un problème.', 0, "There's a problem."],
    ['Vous avez parlé de votre projet ? Oui, nous _ avons parlé hier.', 1, 'Did you talk about your project? Yes, we talked about it yesterday.'],
    ['Ils reviennent du marché ? Oui, ils _ reviennent.', 1, "Are they coming back from the market? Yes, they're coming back from there."],
    ['Ton sac est sur la chaise ? Oui, il _ est.', 0, 'Is your bag on the chair? Yes, it is.'],
    ['Des pommes ? Elle _ a acheté cinq.', 1, 'Apples? She bought five.'],
    ['Ils habitent à Lyon ? Oui, ils _ habitent depuis dix ans.', 0, "Do they live in Lyon? Yes, they've lived there for ten years."],
    ['Du pain ? Nous _ avons assez.', 1, 'Bread? We have enough.'],
    ['Le musée ? Nous _ allons samedi.', 0, "The museum? We're going on Saturday."],
  ], []),
];
