import type { FrameCategory } from './frames';
import { nounFacts, nounNames, type NounFact } from './nounFacts';
import { plainMeaning, verbFacts, type VerbFact } from './verbFacts';

/**
 * Words that are the right kind for a sentence's slot and still make nonsense of it. A slot takes a kind of word
 * (`cat::thing`), which can't tell that a phone has a price and the sun doesn't: about one practice sentence in six was
 * "How much is the sun?" or "I wish you a prescription." (seen in `npm run sim`).
 *
 * It goes by the English, the sentence's and the word's meaning, which are English in every language, so one list serves
 * them all. Nouns and describing words go by lists of what doesn't fit, and one no list names is offered, except in the
 * sentences about liking, habits and the people in the learner's life, where a noun goes by its facts (nounFacts.ts). Verbs
 * go by facts everywhere (verbFacts.ts), and one with none is offered only where any verb fits. Leaving a good pair out costs
 * little, since a card needs only a few words that fit: when in doubt, leave it out.
 */

/** Nouns by what can be done with them. A word is found by its whole meaning or its last word ("swimming pool" is a pool). */
const NOUNS = {
  sky: 'sun, moon, sky, star, cloud, world, earth, ground, soil, sand, rock, stone, leaf, wave, nature, horizon, space',
  weather: 'weather, typhoon, heat, wind, rain, snow, sunshine, storm, thunder, lightning, fog, air, climate, season',
  land: 'city, town, country, river, sea, ocean, mountain, hill, lake, forest, field, beach, island, waterfall, fjord, coast, desert, cave, road, street, way, route, corner, square, bridge, intersection, sidewalk, path, alley, countryside, area, place, stop, bus stop, platform, floor, ground, center, neighborhood, border, view, side street, province',
  room: 'room, bedroom, bathroom, restroom, toilet, entrance, exit, living room, dining room, kitchen, hallway, balcony, basement, attic, stairs, elevator, classroom, house, home, apartment, village',
  building: 'wall, window, door, floor, ceiling, roof, room, corner, stairs, gate, fence',
  body: 'body, head, face, eye, ear, mouth, nose, neck, throat, hand, arm, leg, foot, feet, stomach, belly, back, tooth, teeth, tongue, lip, hair, beard, mustache, heart, blood, skin, knee, finger, toe, shoulder, elbow, chest, bone, brain, muscle, nail, voice, wing, tail',
  illness: 'illness, sickness, disease, symptom, fever, cold, flu, cough, headache, stomachache, toothache, pain, infection, wound, injury, allergy',
  measure: 'kilo, kilogram, gram, liter, meter, centimeter, kilometer, mile, inch, pound, degree, percent, dollar, euro, zloty, baht, yen, ruble, krone, crown, half, quarter, dozen, piece, number, amount, height, weight, length, width, speed, distance, price',
  trait: 'hunger, thirst, sleepiness, age, size, color, shape, temperature, health, happiness, luck, bad luck, joy, love, hate, anger, sadness, fear, feeling, mood, emotion, personality, character, looks, appearance, youth, beauty, strength, courage, patience, peace, freedom, success, the future, future, past, life, death, name, first name, last name, surname, nationality, occupation, smell, taste, flavor, relationship, friendship, background, reality, truth',
  thought: 'time, idea, plan, goal, dream, wish, thought, memory, opinion, reason, cause, example, chance, opportunity, experience, problem, trouble, mistake, error, question, answer, word, letter (of the alphabet), kanji, sentence, meaning, grammar, language, history, story, matter, news, information, conversation, secret, lie, promise, decision, choice, change, difference, result, situation, event, tradition, culture, religion, law, rule, task, project, homework, errand, exam, test, hobby, accident, job, work, music, song, money, salary, forecast, help, line, turn, habit, thing, stuff, way, kind, type, part, side, end, beginning',
  trouble: 'problem, trouble, mistake, error, lie, fear, death, war, accident, traffic jam, bill',
  transit: 'bus, train, streetcar, tram, taxi, plane, airplane, boat, ship, ferry, truck, subway, vehicle, traffic light, tuk-tuk, bridge, road, street, sign, view, statue, cow, elephant, pig, sheep, bear, moose, monkey, tiger, lion',
  large: 'car, bus, train, streetcar, tram, taxi, plane, airplane, boat, ship, ferry, truck, subway, motorbike, motorcycle, tuk-tuk, bicycle, bike, vehicle, seat, bed, wardrobe, closet, shelf, table, sofa, couch, desk, refrigerator, fridge, stove, oven, washing machine, bathtub, sink, toilet, shower, air conditioner, air conditioning, tree, birch, christmas tree, horse, cow, elephant, pig, sheep, bear, moose, monkey, tiger, lion, animal, statue, view, reservation, movie, traffic light',
  animal: 'animal, pet, dog, cat, bird, horse, cow, elephant, pig, sheep, goat, bear, monkey, tiger, lion, moose, snake, mouse, rat, rabbit, frog, insect, spider, mosquito, ant, bee, fly, turtle',
  errand: 'check, bill, prescription, medicine, medication, reservation, ticket, message, passport, cash, card, forecast, document, receipt, form, visa, appointment, time, task, answer',
  seasoning: 'sugar, salt, pepper, oil, butter, onion, garlic, egg, flour, vinegar, sauce, fish sauce, miso, wasabi, spice, chili, shallot, basil, holy basil, lime, cilantro, soy sauce, oyster sauce, paste, shrimp paste, oregano, breakfast',
  papers: 'passport, id card, credit card, card, receipt, document, form, visa, homework, address, bank account, phone number, license, certificate',
  dull: 'lid, plug, trash can, garbage bag, garbage, trash, sign, receipt, drinking straw, straw, id card, credit card, basket, box, towel, socket, cable, charger',
  station: 'atm, building, workplace, platform, port, reception desk, accommodation, place to stay',
  unseen: 'wifi, internet, signal, model, network, app, website, bank account',
  drink: 'water, coffee, tea, beer, wine, whiskey, vodka, liquor, alcohol, cocktail, milk, juice, soda, lemonade, smoothie, cocoa, drink, beverage',
} as const;
type Kind = keyof typeof NOUNS;

const words = (list: string): ReadonlySet<string> => new Set(list.split(', '));
const KINDS: ReadonlyMap<Kind, ReadonlySet<string>> = new Map((Object.keys(NOUNS) as Kind[]).map((k) => [k, words(NOUNS[k])]));

/** Whether a word is an animal, by its meaning: Japanese has a verb of its own for one being there (`FramePattern.inanimate`). */
export const isAnimal = (meaning: string): boolean => nounNames(meaning).some((n) => KINDS.get('animal')!.has(n));

/** What nobody hands over, sells or picks up. */
const NOT_GOODS: readonly Kind[] = ['transit', 'sky', 'weather', 'building', 'body', 'illness', 'measure', 'trait', 'thought'];

interface NounRule {
  /** The sentences it is about, by their English. */
  in: RegExp;
  /** The kinds of noun that make no sense there. */
  not?: readonly Kind[];
  /** Single words that make no sense there either. */
  nor?: ReadonlySet<string>;
  /** For a sentence few things fit, or few times: the ones that do. Food, places and people aren't held to it. */
  only?: ReadonlySet<string>;
  /** The fact a noun needs (`NOUN_FACTS`), or either of two. It says all there is to say of a thing, a place, food or an activity, so no list is needed beside it. */
  needs?: readonly NounFact[];
  /** With `needs`, the kinds of word offered without a line in the table: nearly all food is something people like. */
  unlisted?: readonly FrameCategory[];
  /** The fact a person needs there. Anyone fits a sentence without it. */
  who?: NounFact;
  /** People it takes though their facts say no. */
  whoToo?: ReadonlySet<string>;
  /** What the sentence waits for, said for a person after "3 more ", where the kind of word alone would mislead. */
  waitsFor?: string;
}

/** Food and activities are things people like, nearly all of them. */
const ENJOYED: readonly FrameCategory[] = ['food', 'activity'];

/** A list with some left out. */
const without = (list: string, out: string): string => list.split(', ').filter((v) => !words(out).has(v)).join(', ');
/** Countries and bigger, by the names a note has for them. */
const COUNTRY = 'thai, thailand, laos, cambodia, vietnam, myanmar, malaysia, singapore, indonesia, philippines, japan, china, taiwan, korea, south korea, india, nepal, australia, new zealand, america, usa, united states, canada, mexico, brazil, england, uk, united kingdom, britain, ireland, france, germany, italy, spain, portugal, netherlands, belgium, switzerland, austria, poland, czech republic, ukraine, russia, sweden, norway, denmark, finland, greece, turkey, israel, egypt, europe, asia, africa';
/** Times too short to be the last one, and the parts of a day. */
const SHORT_TIMES = 'second, minute, hour, day';
const PART_OF_DAY = 'morning, early morning, late morning, noon, afternoon, evening, night, nighttime, daytime, dawn';

/** Animals nobody owns, sells, brings or asks for. */
const WILD = 'bear, moose, snake, insect, spider, mosquito, bee';
/** What nobody says they have, and who they know through work, whom they do. */
const NOT_OWNED = words(`${WILD}, bridge, sign, traffic light, road, street, side street, way, train, bus, streetcar, tram, subway, taxi, plane, airplane, ship, ferry, view, statue, sentence, word, letter (of the alphabet)`);
const MET_AT_WORK = words('customer, client, guest, guide, driver, doctor');

/** What a shop's customer never asks for, though it can be on a counter. */
const NOT_SOLD = `${WILD}, animal, bill, check, letter, message, package, parcel, email, help, reservation`;

/** What there is one of, or one each, so never more than one of it: "I like suns a lot." */
const ONLY_ONE = words('sun, moon, sky, earth, world, life, weather, subway');

const NOUN_RULES: readonly NounRule[] = [
  // Buying, ordering and asking for things.
  { in: /^(?:I'll take this|The \{\}\? I'll take it)/, not: [...NOT_GOODS, 'papers'], nor: words(`${NOT_SOLD}, money, cash`) },
  { in: /^(?:What kinds of|Do you have any|We don't have any)/, not: [...NOT_GOODS, 'papers'], nor: words(NOT_SOLD) },
  // French du and de la, some of what isn't counted.
  { in: /^(?:I'd like some \{\} too|\{\}\? (?:Do you want some|We don't have any))/, not: NOT_GOODS, nor: words('breakfast, lunch, dinner, meal') },
  // Said to a waiter, so not of a dog, which can be asked about ("Do you have any dogs?") and bought.
  { in: /^(?:No \{\}, please|I'd like \{\} too|(?:A|Two|Five) \{\}, please)/, not: [...NOT_GOODS, 'papers', 'animal'], nor: words('bill, check, letter, message, email, package, parcel') },
  { in: /^How much is/, not: [...NOT_GOODS, 'station', 'papers'], nor: words(`${NOT_SOLD}, money, cash`) },
  { in: /^(?:Can I have|\{\} is fine)/, not: [...NOT_GOODS, 'station', 'animal'], nor: words('passport, id card, bank account, message, email') },
  // What a home or a shop has a supply of, so not a phone, which is only ever sold out.
  {
    in: /^We're out of/,
    only: words('paper, tissue, napkin, soap, shampoo, toothpaste, detergent, sunscreen, medicine, medication, pill, battery, gas, gasoline, money, cash, change, time, ticket, bag, plastic bag, garbage bag, envelope, stamp, straw, drinking straw, chopsticks, ice, candle, cigarette, ink, mask, bandage'),
    nor: words('breakfast, lunch, dinner, meal'),
    waitsFor: 'words for something you run out of (milk, paper, soap)',
  },
  // Handing over, carrying and putting down.
  { in: /^Could you pass me/, not: [...NOT_GOODS, 'large', 'unseen', 'animal'] },
  { in: /^Can I borrow the/, not: [...NOT_GOODS, 'large', 'unseen', 'animal', 'papers', 'errand', 'dull'], nor: words('tissue, toilet paper, soap, shampoo, toothpaste, toothbrush, pill, ice, cigarette, flower, cherry blossom, gift, present, package, parcel, letter, email, stamp, envelope, luggage, fireworks, menu, souvenir') },
  { in: /^(?:Bring the|Take the|Don't forget the)/, not: [...NOT_GOODS, 'large', 'unseen', 'animal'], nor: words('seat, help') },
  { in: /\{\}(?: is| that's) (?:on|under) the table/, not: [...NOT_GOODS, 'large', 'unseen', 'animal'], nor: words('seat, help, email, appointment, reservation, address') },
  // Something new to pick out or point at.
  { in: /^(?:Do you want|I'm looking for) the new /, not: ['sky', 'weather', 'land', 'body', 'illness', 'measure', 'trait', 'thought', 'animal', 'transit', 'building', 'errand', 'drink', 'seasoning'], nor: words('present, gift, project, letter, email') },
  { in: /^I want the/, not: [...NOT_GOODS, 'papers'], nor: words(`${NOT_SOLD}, language`) },
  { in: /^(?:I need the|Do you want the|The \{\}\? I don't have it)/, not: ['sky', 'weather', 'building', 'body', 'illness', 'measure', 'trait'], nor: words(`${WILD}, mouse, bridge, sign, language, time, problem, view, subway`) },
  { in: /^I'm looking for the/, not: ['sky', 'weather', 'building', 'body', 'illness', 'measure', 'trait', 'thought'] },
  { in: /^(?:Can you help me with|What kind of)/, not: ['sky', 'weather', 'body', 'measure', 'trait'] },
  { in: /^I don't have any/, not: ['sky', 'weather', 'building', 'body', 'measure', 'trait'], nor: words('bridge, sign, forecast, flu') },
  { in: /^I have a new /, not: ['sky', 'weather', 'building', 'body', 'illness', 'measure', 'trait'], nor: NOT_OWNED, who: 'close', whoToo: MET_AT_WORK },
  { in: /^(?:I have a|Do you have a) /, not: ['sky', 'weather', 'building', 'body', 'measure', 'trait'], nor: NOT_OWNED, who: 'close', whoToo: MET_AT_WORK },
  { in: /^There's no/, not: ['body', 'illness', 'measure', 'trait', 'building'], nor: words('weather, climate, season, forecast, ground, sky, nature, world, history, culture, hobby') },
  { in: /^There's a \{\} here/, not: ['sky', 'weather', 'body', 'illness', 'measure', 'trait', 'thought'], nor: words('floor, ground') },
  { in: /^The \{\} is new/, not: ['sky', 'weather', 'land', 'body', 'illness', 'measure', 'trait', 'thought', 'animal'], nor: words('breakfast, lunch, dinner, meal, food') },
  { in: /^Whose/, not: NOT_GOODS, nor: words(`${WILD}, menu`) },
  { in: /^This is our \{\}/, not: NOT_GOODS, nor: words(`${WILD}, animal, wife, husband, boyfriend, girlfriend`), who: 'mine' },
  { in: /^This is (?:my|your) \{\}/, not: NOT_GOODS, nor: words(`${WILD}, animal, menu`), who: 'mine' },
  { in: /^It's my \{\}'s book/, who: 'mine', nor: words('baby') },
  // Said to someone's face, so not of everyone who is "mine".
  { in: /^Thank you, \{\}!/, who: 'mine', whoToo: words('sir, madam, doctor, teacher'), nor: words('family, wife, husband, child, baby, boss, coworker, colleague, girlfriend, boyfriend') },
  { in: /^Thank you for the/, not: ['transit', 'sky', 'weather', 'building', 'body', 'illness', 'measure', 'trait', 'trouble', 'dull'], nor: words(`${WILD}, mouse, language`) },
  // Liking and disliking.
  { in: /^I like \{\} more than coffee/, not: ['seasoning'], nor: words('coffee, potato, fruit, vegetable') },
  { in: /^I like \{\}/, needs: ['liked'], unlisted: ENJOYED },
  // Of an illness people say something else ("I hate having a cough").
  { in: /^I don't like \{\}/, needs: ['liked', 'bad'], unlisted: ENJOYED, not: ['illness'] },
  { in: /^(?:I hate|I don't like)/, needs: ['liked', 'bad'], unlisted: ENJOYED },
  { in: /^\{\} makes me happy/, needs: ['joy'], unlisted: ENJOYED },
  { in: /^I'm hooked on/, needs: ['habit'], unlisted: ENJOYED },
  { in: /^I'm sick of/, needs: ['tiresome'], unlisted: ENJOYED },
  { in: /^I'm used to/, needs: ['usual'], waitsFor: 'words for something you get used to (weather, bed, city)' },
  // About one particular thing, so a glass can be the favorite or the one I like, which nobody says of glasses.
  { in: /^(?:\{\} is my favorite|This is my favorite|The \{\} I like)/, not: ['building', 'body', 'illness', 'measure', 'trait', 'trouble', 'errand', 'dull', 'station', 'papers'], nor: words('entrance, exit, floor, ground, pill, sentence, question, answer, word, letter (of the alphabet), reason, meaning, example, seat, email, money, salary, change, errand, hobby, typhoon, bus stop, traffic light, leaf, mosquito, help, bank, office, company, factory, hospital, pharmacy, post office, police station, parking lot, gas station, exam, test, envelope, package, parcel, luggage, weather, world') },
  // The people in the learner's life.
  { in: /^I live with/, who: 'close', nor: words('teacher, student, boss, coworker, colleague, doctor, neighbor, ex, classmate'), waitsFor: 'words for people in your life (mother, friend, husband)' },
  { in: /^(?:I miss|I'm worried about|I'm proud of|He's proud of|I'm jealous of)/, who: 'close', waitsFor: 'words for people in your life (mother, friend, teacher)' },
  // Where they live, so not the people the learner lives with.
  { in: /^I'm going to my \{\}'s place/, who: 'mine', nor: words('wife, husband, child, baby'), waitsFor: 'words for people in your life (mother, friend, sister)' },
  // A language with one word for "my" here (Spanish's "a mi _") asks it of the learner's own people, never "my waiter".
  { in: /^(?:I'm going to see|I'm going with|I'm calling|I'm helping|I'm visiting|I trust) my/, who: 'mine', waitsFor: 'words for people in your life (mother, friend, boss)' },
  { in: /^(?:I trust|I'm going with|I'm going to see|I'm waiting for)/, nor: words('thief') },
  // What it is and what it's called.
  { in: /^Is this your/, not: ['body', 'measure', 'trait', 'sky', 'weather', 'land', 'illness', 'building'], nor: words(`${WILD}, man, woman, boy, girl, person, people, police, foreigner, tourist, thief, world, view, ground, subway, train, plane, climate, forecast, sun, cloud, time, help`) },
  { in: /^(?:Is this|This is \{\})/, not: ['body', 'measure', 'trait'], nor: words('weather, climate, nature, wind, air, world, life, countryside, sun, moon, sky, space') },
  { in: /^(?:This is|These are|It's (?:not )?the|I think it's the)/, not: ['body', 'measure', 'trait'], nor: words('nature, world') },
  { in: /^I'm thinking about the/, not: ['building', 'body', 'measure'] },
  { in: /^Where is the/, not: ['weather', 'body', 'illness', 'measure', 'trait', 'thought'], nor: words('world, nature, space, sky, countryside') },
  {
    in: /^It's in the/,
    only: words('bag, backpack, suitcase, luggage, purse, wallet, pocket, box, basket, drawer, closet, wardrobe, cupboard, cabinet, shelf, refrigerator, fridge, freezer, oven, pot, pan, bowl, cup, glass, water glass, bottle, can, jar, trash can, garbage bag, trash, garbage, envelope, package, parcel, book, notebook, newspaper, magazine, letter, message, document, menu, dictionary, computer, phone, cell phone, car, taxi, bus, train, van, boat, ship, truck, airplane, plane, tent, bed, sink, bathtub, washing machine, jacket, coat, water'),
    // Places, which aren't held to the list, that something is at or on.
    nor: words('letter (of the alphabet), floor, pier, side street, street, road, platform, entrance, exit, atm, workplace, beach, island, place to stay, accommodation'),
    waitsFor: 'words for something you keep things in (bag, box, drawer)',
  },
  // The body: "My head hurts.", never "My beard hurts." More than one of them hurts only where there is more than one: "My legs hurt."
  {
    in: /^My \{\} hurt\./,
    only: words('hand, arm, leg, foot, eye, ear, tooth, lip, knee, finger, toe, shoulder, elbow, muscle, bone'),
    waitsFor: 'words for parts of the body you have two or more of (hand, eye, tooth)',
  },
  {
    in: /^My \{\} hurts\./,
    only: words('body, head, face, eye, ear, nose, neck, throat, hand, arm, leg, foot, stomach, belly, back, tooth, tongue, lip, knee, finger, toe, shoulder, elbow, chest, muscle, bone, heart'),
    waitsFor: 'words for parts of the body (head, tooth, stomach)',
  },
  // Places.
  { in: /^It's (?:next to|in front of|behind) the/, not: ['sky', 'land'] },
  { in: /^I work at a/, not: ['sky', 'land', 'room', 'station'], nor: words('pier, pyramid') },
  { in: /^What time does the/, not: ['sky', 'land', 'room'], nor: words('atm, building, workplace, place to stay, accommodation') },
  { in: /^(?:I want to go to|Shall we go to)/, not: ['sky'], nor: words('floor, street, side street, road, sidewalk, corner, intersection') },
  { in: /^How do I get to/, not: ['sky'], nor: words('floor') },
  { in: /^(?:I walk|We go) to the \{\} every day/, not: ['sky', 'room', 'building'], nor: words('floor, street, side street, road, city, country, countryside, province, area, place') },
  { in: /^I'm walking to the/, not: ['sky'], nor: words('floor, street, side street, road, city, country, province, area, place') },
  { in: /^How long does it take/, not: ['sky', 'room', 'building'] },
  { in: /^I(?:'m driving| drive) to the/, not: ['sky', 'room', 'building'], nor: words('street, side street, road, sidewalk, path, bus stop, stop, platform, area, place') },
  // As far as a taxi or a bus goes, so a town by name and not a country.
  { in: /^(?:Take me to|Does this bus go to)/, not: ['sky', 'room', 'building'], nor: words(`street, side street, road, sidewalk, path, bus stop, stop, platform, area, place, place to stay, hometown, country, province, ${COUNTRY}`) },
  { in: /^Have you ever been to/, not: ['sky', 'room', 'building', 'station'], nor: words('bus stop, stop, pier, side street, street, road, province') },
  { in: /^(?:Shall we go for|I'm craving)/, not: ['seasoning'] },
  { in: /^I can't eat/, not: ['drink'], nor: words('breakfast, lunch, dinner, meal, food') },
  // Somewhere to go for fun, to eat or to stay, so not where you work or change trains.
  { in: /^Can you recommend a/, not: ['sky', 'room', 'building', 'station'], nor: words('airport, train station, bus station, station, bus stop, stop, pier, street, side street, road, sidewalk, path, way, corner, square, intersection, border, area, center, floor, ground, city, town, hometown, country, province, sea, ocean, river, forest, field, desert, office, company, factory, home, embassy, police station, prison') },
  // Sentences that only a few things fit.
  {
    in: /^I wish you/,
    only: words('health, happiness, luck, good luck, joy, love, success, peace, strength, courage, patience, money, time, rest, fun, good weather, a good trip, prosperity, wealth, freedom'),
    waitsFor: 'words for a wish (health, luck, success)',
  },
  { in: /^I'm interested in/, only: words(`${NOUNS.animal}, ${NOUNS.sky}, book, music, song, movie, photo, picture, art, computer, language, word, story, history, car, train, plane, bike, map, plant, tree, flower, garden, weather, money, recipe, idea, plan, dream, project, sport, game, culture, religion, tradition, law, news, clothes, the future, future, health, politics, science, technology, question, problem, job, work, apartment, reservation, ticket, offer`) },
  { in: /^I'm allergic to/, only: words(`${NOUNS.animal}, flower, grass, tree, plant, leaf, pollen, dust, medicine, medication, antibiotic, penicillin, soap, perfume, gold, silver, wool, metal, plastic, latex, sun, smoke, cold, cigarette`), nor: words('cold (an illness), snack, beverage, drink, soup, candy, breakfast, lunch, dinner, meal, food') },
  // Counted back from now, these are "a minute ago" and "yesterday", not "last minute" and "last day", and a part of the day has a
  // word of its own ("last night"). Nothing has gone on since a day that hasn't come.
  { in: /^Since /, nor: words(`${SHORT_TIMES}, ${PART_OF_DAY}, today, tonight, tomorrow, now, season, this year, next week, next month, next year`) },
  { in: /^Last /, nor: words(`${SHORT_TIMES}, ${PART_OF_DAY}`) },
  // A sentence of the learner's own (Thai's ตอน_), which the app has no frame for: "In the morning.", never "In the month." or "In the noon."
  { in: /^In the \{\}\.$/, only: words(`${without(PART_OF_DAY, 'noon, dawn')}, summer, winter, spring, fall, autumn, season`), waitsFor: 'words for a part of the day or a season (morning, evening, summer)' },
  { in: /^See you/, only: words('monday, tuesday, wednesday, thursday, friday, saturday, sunday, today, tonight, tomorrow'), waitsFor: 'words for a day (Monday, tomorrow, tonight)' },
  { in: /^I'm afraid of/, only: words(`${NOUNS.animal}, storm, thunder, lightning, wind, water, fire, the dark, dark, night, sea, height, plane, airplane, future, the future, death, disease, illness, pain, blood, mistake, problem, war, accident, exam, test, question, needle, knife, gun, elevator, ghost, love, change`), nor: words('rabbit, sheep, goat, turtle, change (money back)'), who: 'feared' },
];

/** A verb sentence with its object already in it ("I'll {} it for you."): its word goes in with that "it", so only a verb that takes one fits. */
export const OWN_OBJECT = /\{\} it\b/;

/** A sentence for something unwelcome done to the speaker (Thai's โดน): "I got pushed.", never "I got opened." */
const DONE_TO_SPEAKER = /^I got \{\}/;

/** A question about what a verb is done to (Thai's จะกินอะไร): "What are you going to eat?", never "What are you going to sleep?" */
const ASKS_WHAT = /^What are you going to \{\}/;

/** Whether what the verb is done to is said elsewhere in the sentence (the speaker, or the "what" being asked), so the verb takes no "it". */
export const objectElsewhere = (template: string): boolean => DONE_TO_SPEAKER.test(template) || ASKS_WHAT.test(template);

/** What a verb must be for a sentence to take it. */
export interface VerbSentence {
  /**
   * The facts it needs (`VERB_FACTS`), all of them, or either of two joined by `|`. `it` is for a verb said with "it",
   * which makes some sentences sensible for any verb: "Have you ever eaten?" is an odd question and "Have you ever eaten
   * it?" is not. Empty for a sentence that suits any verb.
   */
  needs: string;
  /** Verbs it takes though their facts say no, and verbs it doesn't though they say yes: the pairs a fact can't tell apart. */
  also?: string;
  not?: string;
  /** For a sentence only so many verbs fit, whatever their facts: the ones that do, with `needs` empty. */
  only?: string;
  /** What it waits for with `only`, said for a person after "3 more ". */
  waitsFor?: string;
}

/** What fits "I'm not up to it", which asks for effort, among verbs that take a while. */
const NO_EFFORT = 'order, book, pay, check in, choose, decide, withdraw cash, transfer money, call, chat, park, buy, sell, send, relax, rest, record, print, hurry, look, get a haircut, take a photo, change, check, get in touch';
/** What can't be planned, put off or timed, though it is done on purpose. */
const NOT_PLANNED = 'hurry, find, be careful, look, look at, touch, hold, catch, smile, pay attention, continue, keep, shout, scream, whisper';
/** What someone does at a place others would ask about. */
const AT_A_PLACE = { needs: 'chosen busy', also: 'live, stay, go, get on, get off, sit down', not: 'hurry, try, try hard, decide, choose, follow, move, help, carry, hold, correct, compare, pay attention, wear, complain, laugh, smile, whisper, look, look at, look for, search, check, explain, tell a story, think, think about, take medicine, park, stop, call, translate, shout, lift, decorate, compete, scroll on the phone, push, pull' };
/** What was done over and over, or was so for a long time. */
const HABIT = { needs: 'busy|fun', also: 'live, stay, believe, know, like, love, hate, forget, be late, be afraid, lose, win, go, come, lie, hope, be happy', not: 'get dressed, change clothes, get undressed, start, begin' };
/** What there is a moment of nearly having done. */
const NEARLY = { needs: 'ends', not: 'study, learn, practice, exercise, look, look at, watch, use, try, work out, ask, say, taste, celebrate, hear, visit, stop, park' };
const PLEASANT = { needs: 'fun', also: 'sleep, rest, meet, see, go, come, stay, help, speak, talk, hear, hold, use, try, go home, touch, buy, win' };
const TOGETHER = { needs: 'together' };
const IN_SPARE_TIME = { needs: 'together', not: 'hurry, give up, quit, stop, get up, run away, wait, keep, be careful, turn, get on, get off, get in, get out, sit down, enter, finish, sleep, get married, move, pay, close, put in, turn off, throw away, continue, save money' };
/** What is done on purpose, and that nobody says of themselves or asks about in passing. */
const SELDOM_SAID = 'live, remain, flee, escape, run away, steal, refuse, imagine, exhale, compete';
/** Going, which can't come first in "then go". */
const LEAVING = 'go, go away, go back, go down, go for a walk, go home, go in, go out, go shopping, go sightseeing, go to bed, go to school, go to sleep, go to work, go up, come, come back, come home, come in, come out, come over, leave, leave home, depart, set off, get going, get home, get in, get off, get on, get out, get down, enter, exit, drive away, move, turn left, turn right';
/** What people do most days. */
const EVERYDAY = "eat, drink, cook, read, write, study, practice, exercise, work, work out, train, walk, take a walk, go for a walk, run, jog, swim, dance, sing, play, play games, play music, play soccer, play sports, draw, paint, watch, watch tv, watch a movie, listen, listen to music, shower, take a shower, take a bath, bathe, brush your teeth, brush one's teeth, wash, wash clothes, do laundry, wash the dishes, clean, clean up, do homework, pray, meditate, relax, rest, sleep, nap, take a nap, talk, chat, call, text, think, laugh, smile, cry, dream, smoke, drive, cycle, ride a bicycle, ride a bike, ride a motorbike, take medicine, take a photo, take a picture, take photos, make coffee, make tea, go, come, go to work, eat breakfast, eat lunch, eat dinner, have breakfast, have lunch, have dinner, buy, use, do, make, see, wear, speak, order";
/** What someone may do for pleasure or know how to, so it is worth asking whether they do. */
const HABITUAL = {
  needs: 'fun|skill',
  also: 'work, exercise, smoke',
  not: 'speak, eat, apply, bargain, book, bow, celebrate, change, chat, check, check in, cross, enroll, explain, give alms, go out, hide, jump, log in, log out, make a reservation, massage, order, organize, park, party, pay, perform, prepare, race, register, roast, sign, sign up, spell, splash water, take a taxi, tell a story, transfer money, visit, wai, wash, withdraw cash, withdraw money',
};
/** What people do often or seldom, so it is worth asking how much. */
const OFTEN: VerbSentence = {
  needs: '',
  only: `${without(EVERYDAY, 'eat, drink, shower, take a shower, take a bath, bathe, sleep')}, travel, eat out, party, go out, go out for leisure, go shopping, go swimming, shop, visit, hang out, hike, camp, fish, ski, skate, surf, climb, garden, bake, fly, take a taxi, stay up late, sleep in, get a haircut, make merit, give alms, complain, argue, fight, lie, worry, forget, get lost, be late, get sick, lose`,
  waitsFor: 'words for something people do often or seldom (swim, travel, eat)',
};
/** What is done in the evening. */
const BEFORE_BED: VerbSentence = {
  needs: '',
  only: "read, write, study, practice, review, do homework, listen, listen to music, watch, watch tv, watch a movie, play, play games, sing, draw, shower, take a shower, take a bath, bathe, brush your teeth, brush one's teeth, wash, clean, clean up, tidy up, wash the dishes, eat, drink, take medicine, make tea, smoke, exercise, walk, take a walk, go for a walk, pray, meditate, relax, think, talk, chat, call, text, scroll on the phone, tell a story, do",
  waitsFor: 'words for something you do in the evening (read, shower, watch)',
};
/** What was going on when something else happened. */
const GOING_ON: VerbSentence = { needs: 'busy', not: 'call, decide, hope, worry' };
/** What is done at an early hour or a late one. */
const EARLY = { needs: '', only: 'get up, wake up, go to bed, fall asleep, get ready, wash, come, shower, take a shower, take a bath, bathe, get dressed, change clothes, leave, eat, work, start, finish, arrive', waitsFor: 'words for something you do early (get up, go to bed, leave)' };
/** What someone has to get done, at home as well as anywhere. */
const HAS_TO_GET_DONE = { needs: 'chosen busy chore', also: 'babysit, bake, do, do homework, finish, fix, look after, pack, practice, prepare, repair, take care of, translate', not: 'buy, shop, go shopping, run, jog, drive, walk, move, go, travel, hurry' };
/** And what keeps someone at home without being work. */
const KEEPS_YOU_IN = { ...HAS_TO_GET_DONE, also: `${HAS_TO_GET_DONE.also}, sleep, rest, wait` };
/** What a place is for, or lets you do. */
const ALLOWED_HERE = { needs: 'chosen busy', also: 'live, stay, get on, get off, enter, sit down, lie down', not: `${without(AT_A_PLACE.not, 'park, stop, call')}, speak, listen, do, stir, cut, cut out, cut up, slice, mix, pour, fill, fold, wipe, rinse` };

/**
 * Every sentence with a verb in its gap, by its English, with what it needs of the verb. `tests/tools/oddPairs.test.ts` fails
 * when a language's sentence isn't here, so a new one has to say what suits it. To stop one bad pair, correct the verb's facts
 * (verbFacts.ts) when they are wrong, which mends every sentence at once, and add it to `not` when they aren't.
 */
const VERB_SENTENCES: Readonly<Record<string, VerbSentence>> = {
  // Any verb: something that may happen, did or didn't.
  'I might {}.': { needs: '' },
  'I {} too.': { needs: '', not: 'breathe, wake up' },
  "I didn't {}.": { needs: '' },
  'I {}.': { needs: '' },
  'I have {}.': { needs: '' },
  'I had {}.': { needs: '' },
  'He {}.': { needs: '' },
  "He'll {}.": { needs: '' },
  'He would {}.': { needs: '' },
  // Asking someone, and thanking them.
  'Can you {} for me?': { needs: 'favor', not: 'hurry, look, look at, search, watch, listen' },
  'Could you {}?': { needs: 'favor', not: 'search' },
  "I'll {} it for you.": { needs: 'favor', not: 'give, lend, show, say, keep, recommend, suggest, share, answer, drop off' },
  'Thank you for {}.': { needs: 'favor', also: 'remember, understand, visit, believe', not: 'hang up' },
  'Please {}.': { needs: 'chosen', also: 'remember, understand, breathe, wake up', not: 'get lost, steal, quit, refuse, run away, compete, smoke' },
  // Meaning to, wanting to, having to, being able to.
  "I'm going to {}.": { needs: 'chosen|mishap', also: 'win, succeed, know, arrive' },
  "I'm planning to {}.": { needs: 'chosen', not: NOT_PLANNED },
  'When are you going to {}?': { needs: 'chosen', also: 'wake up', not: without(NOT_PLANNED, 'find') },
  // `object` is the verbs that can't do without one, and `also` the ones that can and still have a "what" to ask about.
  'What are you going to {}?': {
    needs: 'chosen object',
    also: 'eat, drink, order, cook, bake, grill, fry, roast, watch, read, write, study, learn, teach, play, sing, draw, paint, sew, plan, prepare, practice, change, choose, decide, clean, wash, check, ask, answer, explain, translate, book, rent, pack, decorate, organize, perform, serve, share, donate, visit',
    not: `${NOT_PLANNED}, allow, enjoy, face, guard, lift, look after, lower, shake, squeeze, take care of`,
  },
  "I'll {} first.": { needs: 'chosen', not: NOT_PLANNED },
  "I think I'll {}.": { needs: 'chosen', not: 'find, be careful, hurry' },
  "I'll {}, okay?": { needs: 'chosen' },
  'I would {}.': { needs: 'chosen|wished' },
  "I'll {}.": { needs: 'chosen|wished|mishap' },
  "I'll {} tomorrow.": { needs: 'chosen', not: NOT_PLANNED },
  "I won't {}.": { needs: 'chosen|wished|mishap' },
  "I'll make him {}.": { needs: 'chosen', also: 'cry, laugh, forget, remember, get angry, get tired' },
  'I want to {}.': { needs: 'chosen|wished', not: 'hurry' },
  'I want to {} today.': { needs: 'chosen', not: NOT_PLANNED },
  'I wanted to {}.': { needs: 'chosen|wished', not: 'hurry' },
  "I'd like to {}.": { needs: 'chosen|wished', not: 'hurry, wake up, shout, scream' },
  'I want you to {}.': { needs: 'chosen|wished' },
  'I want him to {}.': { needs: 'chosen|wished' },
  'I hope you {}.': { needs: 'wished', also: 'arrive, call, come, come back, dance, decide, eat, find, go, have fun, help, learn, rest, sleep, stay, travel, try, visit, write', not: 'find out, cry, forget' },
  "I don't want to {}.": { needs: 'chosen|wished|mishap' },
  'I need to {}.': { needs: 'chosen|wished', also: 'breathe' },
  'I have to {}.': { needs: 'chosen|wished', also: 'breathe' },
  'You have to {}.': { needs: 'chosen', also: 'understand, remember, know, believe, win, wake up, breathe' },
  'You should {}.': { needs: 'chosen', not: 'smoke', also: 'understand, remember, know, forget, wake up' },
  'If I were you, I would {}.': { needs: 'chosen', not: NOT_PLANNED },
  'I can {}.': { needs: 'chosen|wished', also: 'breathe', not: 'live, cry, disappear, fall asleep, wake up' },
  "Don't {}.": { needs: 'chosen|mishap', also: 'worry, lie, joke, kid, breathe, wake up', not: 'find' },
  "I'm about to {}.": { needs: 'chosen|mishap', also: 'arrive', not: 'remain, stay, be careful, find, hurry' },
  "I'll {} it myself.": { needs: 'chosen' },
  'Try {} it.': { needs: 'chosen', not: 'choose, confirm' },
  "I'm staying because I have to {}.": KEEPS_YOU_IN,
  "Since I have to {}, I'm staying home.": KEEPS_YOU_IN,
  "I'm coming even though I have to {}.": HAS_TO_GET_DONE,
  'I think that I have to {}.': { needs: 'chosen', not: NOT_PLANNED },
  'If you {}, you\'ll understand.': { needs: 'chosen busy', also: 'go, come, ask, see, meet, find out', not: 'sleep, take a shower, take a bath, shower, shave, bathe, get dressed, change clothes, get undressed, get a haircut, lie down, hurry, park, take a nap, wash, get ready' },
  "I can't {}.": { needs: 'chosen', not: SELDOM_SAID },
  "You don't have to {}.": { needs: 'chosen', also: 'worry, be afraid, know, understand', not: SELDOM_SAID },
  'Do I have to {}?': { needs: 'chosen', not: `${without(NOT_PLANNED, 'hurry, be careful')}, ${SELDOM_SAID}, disagree, complain, hide, yell, whistle` },
  'Can I {} here?': ALLOWED_HERE,
  'How do I {} it?': { needs: 'skill', also: 'eat, drink, find, wear, play, clean' },
  'I forgot to {}.': { needs: 'chosen ends', not: `${SELDOM_SAID}, give up, quit, get divorced, get engaged, get married, break up, retire, agree, come in, come home, drive away, depart, graduate, look, look at, decide, choose, move, stand up, sit down, lie down, get going, go away, start over, celebrate, watch a movie, confess, hide, see, catch, accomplish, achieve, adopt, examine, inspect` },
  'Go ahead and {}.': { needs: 'chosen', not: `${SELDOM_SAID}, ${without(NOT_PLANNED, 'look, look at, touch, continue')}, stop, get up, wake up, sleep in, hide, get divorced, break up, give up, quit, disagree, complain, avoid, help each other, wait, hold on, try hard, work hard` },
  "I'll {} first, then go.": {
    needs: 'chosen ends|busy',
    not: `${SELDOM_SAID}, ${NOT_PLANNED}, ${LEAVING}, travel, walk, run, drive, fly, wander, ride, get married, get divorced, get engaged, graduate, retire, quit, break up, enroll, give up, stop, push, pull, put down, park, turn, turn around, start, start over, visit, hide, yell`,
  },
  'Could you {} again?': {
    needs: '',
    only: 'say, speak, explain, repeat, read, write, spell, pronounce, show, play, sing, draw, check, count, look, look at, look for, listen, watch, try, ask, call, text, answer, send, translate, type, print, open, close, turn on, press, do, make, cook, add, fill, measure, clean, wash, start, come, help, take a photo, take a picture, tell a story',
    waitsFor: 'words for something you ask someone to repeat (say, read, explain)',
  },
  'Are you ready to {}?': { needs: 'chosen', not: `${SELDOM_SAID}, ${NOT_PLANNED}, disagree, complain, hide, break up, hold on, wait, stay, stay home, sleep in, get ready, avoid, ignore, think about` },
  'He refuses to {}.': { needs: 'chosen', also: 'believe, understand', not: `${SELDOM_SAID}, find` },
  "I didn't mean to {}.": {
    needs: 'mishap|unwelcome',
    also: 'say, lie, delete, close, open, buy, send, throw away, turn off, press, touch, shout, cut',
    not: 'die, be hospitalized, faint, be sick, get sick, fall ill, catch a cold, get tired, feel dizzy, feel down, suffer, be bored, be disappointed, vomit, throw up, sweat, run out, ask, call, check, search, watch, inspect, complain about, attack, beat, confine, abandon, chase, regret',
  },
  "I'm tired because I {}.": {
    needs: '',
    only: 'work, work hard, walk, run, jog, swim, exercise, work out, train, study, practice, clean, clean up, tidy up, sweep, do laundry, wash clothes, do homework, cook, drive, travel, move, dance, climb, hike, cycle, ride a bicycle, ride a bike, play, play soccer, play sports, teach, stand, stand in line, stay up late, shop, go shopping, pack, unpack, dig, garden, cry, argue, carry, lift, look after, take care of, babysit, do',
    waitsFor: 'words for something tiring (work, run, clean)',
  },
  "I can't go because I have to {}.": KEEPS_YOU_IN,
  // How often, and when.
  'Do you {} often?': OFTEN,
  'I {} every day.': { needs: '', only: `${without(EVERYDAY, 'sleep')}, shave, sweep, tidy up, go to school`, waitsFor: 'words for something you do every day (eat, work, walk)' },
  'Do you usually {}?': { needs: '', only: `${without(EVERYDAY, 'sleep, nap, rest, come, make, do, see, use')}, travel, eat out, go out, shop, bake, take a taxi, stay up late, sleep in, shave`, waitsFor: 'words for something you do every day (eat, work, walk)' },
  'I {} early.': EARLY,
  'Do you {} early?': EARLY,
  'Do you {} a lot?': OFTEN,
  'I {} before bed.': BEFORE_BED,
  'I usually {} before bed.': BEFORE_BED,
  // How long it takes, and whether it is done.
  "I'm {}.": { needs: 'busy' },
  "I'm {} now.": { needs: 'busy' },
  "I'm {} right now.": { needs: 'busy' },
  "I'm not {} right now.": { needs: 'busy' },
  "I'm still {}.": { needs: 'busy' },
  'I was {}.': { needs: 'busy', also: 'joke, kid' },
  "He'll be {}.": { needs: 'busy' },
  'Someone called while I was {}.': GOING_ON,
  'Someone called when I was {}.': GOING_ON,
  "I've been {} for two days.": { needs: 'long' },
  'He was {} all day.': { needs: 'long', also: 'eat, drink, laugh, speak' },
  "I'll be {} all day.": { needs: 'long', also: 'eat, drink, laugh, speak' },
  "I've finished {}.": { needs: 'busy ends', also: 'work, teach, play, use', not: 'look, park, choose' },
  "I've just {}.": { needs: 'ends' },
  "He's just {}.": { needs: 'ends' },
  "I've almost {}.": NEARLY,
  "He's almost {}.": NEARLY,
  "I've already {}.": { needs: 'ends' },
  'He has already {}.': { needs: 'ends' },
  'She has already {}.': { needs: 'ends' },
  'He finally {}.': { needs: 'ends', also: 'sleep, rest, laugh, stay' },
  'Have you {} yet?': { needs: 'ends', not: 'fall asleep, stop, park, fall, fall down, get lost, fail, trip, spill, drop, break, steal, run away' },
  "I haven't {} yet.": { needs: 'ends', not: 'stop, park, fall, fall down, get lost, look, steal, run away' },
  "I didn't {} yesterday.": { needs: 'chosen|ends|wished' },
  'I {} yesterday.': { needs: 'chosen|ends', also: 'sleep', not: 'manage' },
  'If I {}, I\'ll tell you.': { needs: 'ends|wished', not: 'get dressed, change clothes, get undressed, lie down, laugh, mix, wash' },
  // Before now, and how often.
  "I've {} before.": { needs: 'rare|it', not: 'remember, confirm, choose, find' },
  'Have you ever {}?': { needs: 'rare|it', not: 'remember, confirm, choose, find' },
  'I like to {}.': { needs: 'fun', also: 'work, exercise, smoke, eat, drink, sleep, rest, help, learn, study, practice, teach, speak, talk, clean, clean up, explain, laugh, visit, invite, stay' },
  'I used to {}.': HABIT,
  'He used to {}.': HABIT,
  'I want to {} every day.': { needs: 'fun', also: 'work, exercise, go, rest, sleep, train, work out, meditate, jog, listen' },
  // Company, enjoyment, effort and fear.
  "Let's {}.": TOGETHER,
  'Shall we {}?': TOGETHER,
  'If you have time, we can {}.': IN_SPARE_TIME,
  'If you have time, do you want to {}?': IN_SPARE_TIME,
  'Have fun {}!': { needs: 'fun' },
  'I got to {}.': PLEASANT,
  "I'm glad I got to {}.": PLEASANT,
  "I'm saving up so I can {}.": { needs: 'costly' },
  'I know how to {}.': { needs: 'skill' },
  'Do you know how to {}?': { needs: 'skill' },
  'Can you manage to {}?': { needs: 'chosen busy|chore', not: NO_EFFORT },
  "I can't {} any more.": { needs: 'chosen busy|chore', not: NO_EFFORT },
  "I'm too lazy to {}.": { needs: 'chore' },
  "I'm afraid to {}.": { needs: 'scary' },
  "I'm afraid I'll {}.": { needs: 'mishap' },
  'I risk {}.': { needs: 'mishap' },
  "I've {} by mistake.": { needs: 'chosen it', also: 'enter, get on, get off, go, leave, call, order, fall asleep', not: 'look for, search, find, think about, check, fix, repair, save, help' },
  'I got {}.': { needs: 'unwelcome' },
  // Where.
  'Where do you {}?': AT_A_PLACE,
  'You can {} here.': ALLOWED_HERE,
  "You can't {} here.": ALLOWED_HERE,
  'Do you {}, sir?': HABITUAL,
  "Do you {}, ma'am?": HABITUAL,
  'Excuse me, do you {}?': HABITUAL,
  'Hi, do you {}?': HABITUAL,
  'Excuse me, do you {} here?': HABITUAL,
  'Hi, do you {} here?': HABITUAL,
};

/** A sentence that asks for more of something, and what can be asked for: "Slower, please.", never "More dangerous, please." */
const MORE_OF = /^(?:\{\}, please|Do you have one that's \{\}\?)/;
const ADJUSTABLE = words('fast, quick, slow, loud, quiet, soft, gentle, light, strong, big, small, long, short, tall, high, low, wide, narrow, thick, thin, near, close, far, early, late, hot, warm, cool, cold, bright, dark, clear, clean, tidy, neat, careful, sweet, sour, salty, spicy, crispy, tender, fresh, cheap, easy, simple, pretty, good, new, tight, loose, straight');

/** What can be asked for of how something is done, and not of a thing in a shop. */
const NOT_OF_A_THING = words('careful, straight, early, late, near, close, far');
/** Said of people, and not of a thing or a place. */
const OF_A_PERSON = words('handsome, young, kind, shy, smart, clever, intelligent, hard-working, lazy, polite, stingy, brave, stubborn, talkative, patient, generous, honest, chubby, rich, tired, hungry, thirsty, sleepy, bored, happy, sad, angry, lonely, sick, drunk, single, married');

/** Comparing a man with the speaker ("He's taller than me.") or with how he was ("He's not shy anymore."), and what else than `OF_A_PERSON` people are compared by. */
const THAN_ME = /^He's (?:\{\} than me|not \{\} anymore)/;
const COMPARES_PEOPLE = words('tall, short, big, small, strong, weak, fast, slow, thin, fat, slim, heavy, beautiful, pretty, cute, ugly, nice, friendly, funny, fun, boring, interesting, serious, strict, famous, poor, quiet, loud, calm, careful, clean, tidy, neat, good, bad, wild, healthy');

/** Describing words that can't stand alone after "is": "many people", never "It's many." */
const NOT_ALONE = words('many, several, few, single, only, older, younger, every, each, all, other, another, main, whole, own, certain, various');

/** A sentence that says how much of something it is, and the words that have no more or less: "It's too public." */
/** Sentences read as being about a thing, where the language itself doesn't say "it" (Thai's น่าจะ_). */
const OF_A_THING = /^(?:It's (?:probably \{\}|not \{\} at all)|This one is (?:the )?\{\})/;
const AT_ALL = /^It's not \{\} at all/;
const HOW_MUCH = /^(?:It's too|It's so|It's not very|It's very|It's a little|It's not \{\} at all)/;
const UNGRADED = words('right, wrong, correct, public, private, free, dead, alive, married, broken, open, closed, finished, late at night, same, different, necessary, real, fake, empty, full, true, false, terrible');
const COLOR = /(?:^|\s)(?:red|blue|green|yellow|orange|purple|pink|brown|black|white|gray|gold|silver|beige)$/;

/** The rule a sentence with a noun in its gap goes by, or undefined for one that suits any noun. */
export const nounRule = (template: string): NounRule | undefined => NOUN_RULES.find((r) => r.in.test(template));

/**
 * Whether a noun makes nonsense of the sentence. `as` is what it is there: the kinds of word it is that the slot takes, and
 * whether it is a name (`en::name`). A city or a country is something anyone gets used to, and the table can't list them.
 * `several` is whether the sentence says more than one of it.
 */
export function oddNoun(template: string, meaning: string, as: { kinds: readonly FrameCategory[]; name: boolean; several: boolean }): boolean {
  const found = nounNames(meaning);
  if (as.several && found.some((n) => ONLY_ONE.has(n))) return true;
  const rule = nounRule(template);
  if (!rule) return false;
  if (as.kinds.includes('person')) {
    if (rule.who && !nounFacts(meaning)?.has(rule.who) && !found.some((n) => rule.whoToo?.has(n))) return true;
  } else if (rule.needs) {
    const facts = nounFacts(meaning);
    if (!facts) return !as.name && !as.kinds.some((k) => rule.unlisted?.includes(k));
    if (!rule.needs.some((need) => facts.has(need))) return true;
  }
  if (rule.only && as.kinds.every((k) => k === 'thing' || k === 'time') && !found.some((n) => rule.only!.has(n))) return true;
  return found.some((n) => rule.nor?.has(n)) || !!rule.not?.some((k) => found.some((n) => KINDS.get(k)!.has(n)));
}

/** A sentence's needs ready to check: each of `needs`' words split at its `|`. */
interface VerbRule { needs: readonly (readonly string[])[]; also: ReadonlySet<string>; not: ReadonlySet<string>; only?: ReadonlySet<string>; waitsFor?: string }
const ruleOf = ({ needs, also = '', not = '', only, waitsFor }: VerbSentence): VerbRule => ({ needs: needs.split(' ').filter(Boolean).map((n) => n.split('|')), also: words(also), not: words(not), ...(only ? { only: words(only) } : {}), waitsFor });
const ANY_VERB = ruleOf({ needs: '' });
const VERB_RULES: ReadonlyMap<string, VerbRule> = new Map(Object.entries(VERB_SENTENCES).map(([template, sentence]) => [template, ruleOf(sentence)]));

/** The verb sentences by how they open, the shortest of each, for a sentence that has no entry of its own. */
const opening = (template: string): string => template.split('{}')[0];
const BY_OPENING: ReadonlyMap<string, VerbRule> = new Map([...VERB_RULES].sort(([a], [b]) => b.length - a.length).map(([template, rule]) => [opening(template), rule]));

/**
 * What a sentence needs of its verb: its own entry, or for one the learner wrote (userFrames.ts), the entry that opens the same
 * way ("I want to {} tonight." is "I want to {}."). One that opens like none of them suits any verb.
 */
const verbRule = (template: string): VerbRule => VERB_RULES.get(template) ?? BY_OPENING.get(opening(template)) ?? ANY_VERB;

/** The sentences that say what someone does with the verb as it is listed, where "be careful" would be "I be careful too." */
const AS_LISTED = /^(?:I \{\} (?:too|every day|early|before bed)|If (?:I|you) \{\}|I hope you \{\})/;

/** Every verb sentence with an entry of its own, for the tests. */
export const LISTED_SENTENCES: ReadonlyMap<string, VerbSentence> = new Map(Object.entries(VERB_SENTENCES));

/**
 * Whether a verb makes nonsense of the sentence. `said` is what its note says of its English: `it`, that it is said with
 * "it" (its `trans` tag, or an `eng::` phrase with "it"), and `phrase`, its own `eng::` phrase, which is whole as it is and
 * is what the sentence says, so its facts come first: หา is "to look for", said as "find it".
 */
export function oddVerb(template: string, meaning: string, said: { it: boolean; phrase?: string }): boolean {
  const known = (said.phrase ? verbFacts(said.phrase) : undefined) ?? verbFacts(meaning);
  const facts = known?.facts;
  // Done to the speaker, so whether it can stand with "it" says nothing.
  if (DONE_TO_SPEAKER.test(template)) return !facts?.has('unwelcome');
  // Nobody is a "what", and it is what the verb is done to, so no "it" is needed.
  if (ASKS_WHAT.test(template)) {
    if (!facts || facts.has('person')) return true;
  } else if (!said.phrase) {
    if (!facts && !said.it) return true;
    if (facts?.has('never') || (facts?.has('object') && !said.it)) return true;
    if (said.it && (facts?.has('person') || /\(someone\)/.test(meaning))) return true;
  }
  const rule = verbRule(template);
  const verb = known?.verb ?? plainMeaning(meaning);
  if (AS_LISTED.test(template) && /^be\b/.test(verb)) return true;
  if (rule.only) return !rule.only.has(verb);
  if (rule.also.has(verb)) return false;
  if (rule.not.has(verb)) return true;
  return !rule.needs.every((either) => either.some((need) => (need === 'it' ? said.it : !!facts?.has(need as VerbFact))));
}

/** Whether a describing word makes nonsense of the sentence. `compared`: the sentence says "cleaner" or "cleanest". */
export function oddQuality(template: string, meaning: string, compared: boolean): boolean {
  const word = plainMeaning(meaning);
  if (MORE_OF.test(template)) return !ADJUSTABLE.has(word) || (template.startsWith('Do you have') && (NOT_OF_A_THING.has(word) || OF_A_PERSON.has(word)));
  if (OF_A_THING.test(template) && OF_A_PERSON.has(word)) return true;
  if (THAN_ME.test(template) && !OF_A_PERSON.has(word) && !COMPARES_PEOPLE.has(word)) return true;
  return NOT_ALONE.has(word) || ((compared || HOW_MUCH.test(template)) && UNGRADED.has(word)) || ((compared || AT_ALL.test(template)) && COLOR.test(word));
}

/** What a card waits for when its sentence needs a fact, said for a person after "3 more ". What is done on purpose is most verbs, so it says nothing more than the kind of word does. */
const WAITS_FOR: Partial<Record<string, string>> = {
  favor: 'words for something you ask someone to do (wait, open, explain)',
  busy: 'words for something that takes a while (cook, read, wait)',
  long: 'words for something that can take all day (work, travel, study)',
  ends: 'words for something you get done (eat, pay, arrive)',
  fun: 'words for something fun (dance, travel, swim)',
  together: 'words for something you do together (eat, go, wait)',
  skill: 'words for something you learn to do (swim, drive, cook)',
  scary: 'words for something people are afraid to do (ask, fly, quit)',
  chore: 'words for something people put off (clean, study, get up)',
  costly: 'words for something you save money for (buy, travel, move)',
  rare: 'words for something not everyone has done (fly, swim, get lost)',
  mishap: 'words for something that goes wrong (fall, forget, get lost)',
};

/** What a sentence that only some words fit waits for ("words for a wish"), where the kind of word alone would mislead. `verb`: its gap takes a verb. */
export const waitsForWords = (template: string, verb: boolean): string | undefined =>
  DONE_TO_SPEAKER.test(template) ? 'words for something done to you (push, ask, call)'
    : OWN_OBJECT.test(template) || ASKS_WHAT.test(template) ? 'words for something you do to a thing (open, read, buy)'
      : verb ? verbRule(template).waitsFor ?? verbRule(template).needs.flatMap(([first]) => WAITS_FOR[first] ?? [])[0]
        : MORE_OF.test(template) ? 'words for how you want something (slow, spicy, cheap)'
          : nounRule(template)?.waitsFor;
