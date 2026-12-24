/**
 * Words that are the right kind for a sentence's slot and still make nonsense of it. A slot takes a kind of word
 * (`cat::thing`), which can't tell that a phone has a price and the sun doesn't: about one practice sentence in six was
 * "How much is the sun?" or "I wish you a prescription." (seen in `npm run sim`).
 *
 * It goes by the English, the sentence's and the word's meaning, which are English in every language, so one list serves
 * them all. A word no list names is offered as before. Leaving a good pair out costs little, since a card needs only a
 * few words that fit: when in doubt, a word goes on the list.
 */

/** Nouns by what can be done with them. A word is found by its whole meaning or its last word ("swimming pool" is a pool). */
const NOUNS = {
  sky: 'sun, moon, sky, star, cloud, world, earth, ground, soil, nature, horizon, space',
  weather: 'weather, wind, rain, snow, sunshine, storm, thunder, lightning, fog, air, climate, season',
  land: 'city, town, country, river, sea, ocean, mountain, hill, lake, forest, field, beach, island, waterfall, coast, desert, cave, road, street, way, route, corner, square, bridge, intersection, sidewalk, path, alley, countryside, area, place, stop, bus stop, platform, floor, ground, center, neighborhood, border, view, side street, province',
  room: 'room, bedroom, bathroom, restroom, toilet, entrance, exit, living room, dining room, kitchen, hallway, balcony, basement, attic, stairs, elevator, house, home, apartment, village',
  building: 'wall, window, door, floor, ceiling, roof, room, corner, stairs, gate, fence',
  body: 'body, head, face, eye, ear, mouth, nose, neck, throat, hand, arm, leg, foot, feet, stomach, belly, back, tooth, teeth, tongue, lip, hair, beard, mustache, heart, blood, skin, knee, finger, toe, shoulder, elbow, chest, bone, brain, muscle, nail, voice',
  illness: 'illness, sickness, disease, symptom, fever, cold, flu, cough, headache, stomachache, toothache, pain, infection, wound, allergy',
  measure: 'kilo, kilogram, gram, liter, meter, centimeter, kilometer, mile, inch, pound, degree, percent, dollar, euro, zloty, baht, yen, ruble, krone, crown, half, quarter, dozen, piece, number, amount, height, weight, length, width, speed, distance, price',
  trait: 'age, size, color, shape, temperature, health, happiness, luck, bad luck, joy, love, hate, anger, sadness, fear, feeling, mood, emotion, personality, character, looks, appearance, youth, beauty, strength, courage, patience, peace, freedom, success, the future, future, past, life, death, name, first name, last name, surname, nationality, occupation, smell, taste, flavor, relationship, friendship, background, reality, truth',
  thought: 'time, idea, plan, goal, dream, wish, thought, memory, opinion, reason, cause, example, chance, opportunity, experience, problem, trouble, mistake, error, question, answer, word, sentence, meaning, grammar, language, story, matter, news, information, conversation, secret, lie, promise, decision, choice, change, difference, result, situation, event, tradition, culture, religion, law, rule, task, project, homework, job, work, music, song, money, salary, forecast, line, turn, habit, thing, stuff, way, kind, type, part, side, end, beginning',
  trouble: 'problem, trouble, mistake, error, lie, fear, death, war, accident, traffic jam, bill',
  transit: 'bus, train, streetcar, tram, taxi, plane, airplane, boat, ship, ferry, truck, subway, vehicle, traffic light, view, statue, cow, elephant, pig, sheep, bear, monkey, tiger, lion',
  large: 'car, bus, train, streetcar, tram, taxi, plane, airplane, boat, ship, ferry, truck, subway, motorbike, motorcycle, vehicle, bed, wardrobe, closet, table, sofa, couch, desk, refrigerator, fridge, stove, oven, washing machine, bathtub, sink, toilet, shower, air conditioner, tree, horse, cow, elephant, pig, sheep, bear, monkey, tiger, lion, animal, statue, view, reservation, movie, traffic light',
  animal: 'animal, dog, cat, bird, horse, cow, elephant, pig, sheep, goat, bear, monkey, tiger, lion, snake, mouse, rat, rabbit, frog, insect, spider, mosquito, ant, bee, fly',
  errand: 'check, bill, prescription, medicine, reservation, ticket, message, passport, cash, card, forecast, document, receipt, form, visa, appointment, time, task, answer',
  seasoning: 'sugar, salt, pepper, oil, butter, onion, garlic, egg, flour, vinegar, sauce, fish sauce, spice, chili, shallot, basil, holy basil, lime, breakfast',
} as const;
type Kind = keyof typeof NOUNS;

const words = (list: string): ReadonlySet<string> => new Set(list.split(', '));
const KINDS: ReadonlyMap<Kind, ReadonlySet<string>> = new Map((Object.keys(NOUNS) as Kind[]).map((k) => [k, words(NOUNS[k])]));

/** What nobody hands over, sells or picks up. */
const NOT_GOODS: readonly Kind[] = ['transit', 'sky', 'weather', 'building', 'body', 'illness', 'measure', 'trait', 'thought'];

interface NounRule {
  /** The sentences it is about, by their English. */
  in: RegExp;
  /** The kinds of noun that make no sense there. */
  not?: readonly Kind[];
  /** Single words that make no sense there either. */
  nor?: ReadonlySet<string>;
  /** For a sentence few things fit: the things that do. Food and people aren't held to it. */
  only?: ReadonlySet<string>;
  /** With `only`, what the sentence waits for, said for a person after "3 more ". */
  waitsFor?: string;
}

const NOUN_RULES: readonly NounRule[] = [
  // Buying, ordering and asking for things.
  { in: /^(?:How much is|Do you have any|Can I have|No \{\}, please|What kinds of|We don't have any|I'd like \{\} too|I'll take this|Two \{\}, please|\{\} is fine)/, not: NOT_GOODS },
  // Handing over, carrying and putting down.
  { in: /^(?:Bring the|Take the|Could you pass me|The \{\} is (?:on|under) the table|Don't forget the)/, not: [...NOT_GOODS, 'large'] },
  { in: /^(?:I need the|I want the)/, not: ['sky', 'weather', 'building', 'body', 'illness', 'measure', 'trait'] },
  { in: /^I'm looking for the/, not: ['sky', 'weather', 'building', 'body', 'illness', 'measure', 'trait', 'thought'] },
  { in: /^(?:Can you help me with|What kind of)/, not: ['sky', 'weather', 'body', 'measure', 'trait'] },
  { in: /^(?:I don't have any|I have a )/, not: ['sky', 'weather', 'building', 'body', 'measure', 'trait'] },
  { in: /^There's no/, not: ['body', 'illness', 'measure', 'trait', 'building'], nor: words('weather, climate, season') },
  { in: /^Whose/, not: NOT_GOODS },
  { in: /^Thank you for the/, not: ['transit', 'sky', 'weather', 'building', 'body', 'illness', 'measure', 'trait', 'trouble'] },
  // Liking and disliking.
  { in: /^(?:I like|\{\} is my favorite|The \{\} I like|\{\} makes me happy|I'm hooked on|I'm used to)/, not: ['building', 'body', 'illness', 'measure', 'trait', 'trouble', 'errand'] },
  { in: /^(?:I hate|I don't like|I'm sick of)/, not: ['building', 'body', 'illness', 'measure', 'trait'] },
  // What it is and what it's called.
  { in: /^(?:Is this|This is|These are|It's not the|I think it's the)/, not: ['measure', 'trait'] },
  { in: /^I'm thinking about the/, not: ['building', 'body', 'measure'] },
  { in: /^Where is the/, not: ['weather', 'body', 'illness', 'measure', 'trait', 'thought'] },
  // A thing has to hold something: "It's in the bag.", never "It's in the fork."
  {
    in: /^It's in the/,
    not: ['sky', 'weather', 'building', 'body', 'illness', 'measure', 'trait', 'thought', 'animal'],
    only: words('bag, backpack, purse, handbag, suitcase, luggage, box, package, drawer, closet, wardrobe, cabinet, cupboard, refrigerator, fridge, freezer, oven, microwave, washing machine, sink, bathtub, trash, trash can, car, truck, taxi, bus, train, boat, ship, plane, airplane, bottle, glass, cup, mug, can, jar, bowl, pot, pan, kettle, basket, bucket, envelope, wallet, pocket, tent, book, notebook, dictionary, newspaper, magazine, menu, letter, email, message, document, photo, picture, computer'),
  },
  // Places.
  { in: /^It's (?:next to|in front of|behind) the/, not: ['sky', 'land'] },
  { in: /^(?:I work at a|What time does the)/, not: ['sky', 'land', 'room'] },
  { in: /^(?:I want to go to|I'm going to the|How do I get to)/, not: ['sky'] },
  { in: /^(?:How long does it take|Have you ever been to)/, not: ['sky', 'room', 'building'] },
  { in: /^Shall we go for/, not: ['seasoning'] },
  // Sentences that only a few things fit.
  {
    in: /^I wish you/,
    only: words('health, happiness, luck, good luck, joy, love, success, peace, strength, courage, patience, money, time, rest, fun, good weather, a good trip, prosperity, wealth, freedom'),
    waitsFor: 'words for a wish (health, luck, success)',
  },
  { in: /^I'm interested in/, only: words(`${NOUNS.animal}, ${NOUNS.sky}, book, music, song, movie, photo, picture, art, computer, language, word, story, history, car, train, plane, bike, map, plant, tree, flower, garden, weather, money, recipe, idea, plan, dream, project, sport, game, culture, religion, tradition, law, news, clothes, the future, future, health, politics, science, technology, question, problem, job, work, apartment, reservation, ticket, offer`) },
  { in: /^I'm allergic to/, only: words(`${NOUNS.animal}, flower, grass, tree, plant, leaf, pollen, dust, medicine, antibiotic, penicillin, soap, perfume, gold, silver, wool, metal, plastic, latex, sun, smoke, cold, cigarette`) },
  // Counted back from now, these are "a minute ago" and "yesterday", not "last minute" and "last day".
  { in: /^Since /, nor: words('second, minute, hour, day') },
  { in: /^I'm afraid of/, only: words(`${NOUNS.animal}, storm, thunder, lightning, wind, water, fire, the dark, dark, night, sea, height, plane, airplane, future, the future, death, disease, illness, pain, blood, mistake, problem, war, accident, exam, test, question, needle, knife, gun, elevator, ghost, love, change`) },
];

/** Verbs no sentence here can say without more words after them: "You have to feel.", "He's almost thought." */
const UNFINISHED = words('be glad, feel, seem, become, look, look like, feel like, mean, happen, cost, fit, suit, belong, need, think, be, be called, be born, be about, intend, prefer, taste, smell, have, contain, depend');

/** What nobody means to do, so nobody plans it, asks for it or thanks you for it. */
const UNWANTED = words('lose, get lost, forget, be late, be afraid, fall, fall down, trip, cough, sneeze, hurt, get hurt, break, break down, fail, die, cry, worry, get sick, be sick, catch a cold, have a cold, hate, miss, suspect, steal, make a mistake, be wrong, run out, be left over, be bored, regret, suffer');

/** Sentences about something meant: a wish, a plan, a request, advice, a thank-you. */
const MEANT = /^(?:I want|I don't want|I wanted|I'd like to|Let's|Shall we|If you have time|I'm saving up|I'm planning|Could you|Can you|Please|You should|You have to|I need to|I know how|Do you know how|I can \{\}|I can't \{\} any more|I got to|I'm glad|Thank you for|Have fun|I'm too lazy|I'm staying because|When are you going to|Where do you|I'll \{\} (?:it|first)|I'll \{\}, okay|I'll make him|I'm about to|Have you \{\} yet|I haven't|I've finished|I'm going to \{\}|Try)/;

/** Verbs done to a person, which "it" can't stand for: "we can meet it". */
const TO_A_PERSON = words('meet, get to know, know, invite, marry, greet, thank, hug, kiss, introduce, help, love, miss, raise, treat, take, worry about, call, tell, teach');

/** A verb sentence with its object already in it ("I'll {} it for you."): its word goes in with that "it", so only a verb that takes one fits. */
export const OWN_OBJECT = /\{\} it\b/;

/** A sentence for something unwelcome done to the speaker (Thai's โดน), and the verbs for it: "I got pushed.", never "I got opened." or "I got booked." */
const DONE_TO_SPEAKER = /^I got \{\}/;
const UNWELCOME = words('ask, call, push, pull, check, search, inspect, look at, stare at, watch, follow, catch, arrest, stop, hit, slap, punch, kick, beat, bite, sting, scratch, hurt, attack, scold, yell at, shout at, laugh at, tease, blame, criticize, insult, complain about, gossip about, warn, threaten, bother, disturb, annoy, interrupt, cheat, trick, deceive, lie to, rob, fine, punish, fire, reject, dump, abandon, leave behind, forget, kick out, run over, force');

/** A question about what a verb is done to (Thai's จะกินอะไร), and the verbs with a "what" to ask about: "What are you going to eat?", never "What are you going to sleep?" */
const ASKS_WHAT = /^What are you going to \{\}/;
const HAS_A_WHAT = words('eat, drink, buy, order, cook, make, bake, do, watch, see, read, write, study, learn, teach, sell, wear, put on, play, sing, listen to, draw, paint, build, choose, pick, bring, take, give, send, look for, find, say, ask, talk about, try, taste, use, wash, clean, repair, fix, change, open, cut, book, reserve, collect, plant, grow, rent, borrow, translate, explain, pay for, throw away, save, keep, plan, prepare, practice, call, check, visit');

/** Whether what the verb is done to is said elsewhere in the sentence (the speaker, or the "what" being asked), so the verb takes no "it". */
export const objectElsewhere = (template: string): boolean => DONE_TO_SPEAKER.test(template) || ASKS_WHAT.test(template);

/** A sentence that asks for more of something, and what can be asked for: "Slower, please.", never "More dangerous, please." */
const MORE_OF = /^\{\}, please/;
const ADJUSTABLE = words('fast, quick, slow, loud, quiet, soft, gentle, light, strong, big, small, long, short, tall, high, low, wide, narrow, thick, thin, near, close, far, early, late, hot, warm, cool, cold, bright, dark, clear, clean, tidy, neat, careful, sweet, sour, salty, spicy, crispy, tender, fresh, cheap, easy, simple, pretty, good, new, tight, loose, straight');

/** What someone saves money for. */
const COSTLY = words('buy, travel, go, go out, fly, visit, see, study, learn, move, rent, build, get married, celebrate, rest, help, invite, pay, change, quit, go sightseeing, renovate, open, order, give, return, come back, retire');
const SAVING_UP = /^I'm saving up/;

/** What is over in a moment, or is a state nobody is busy with: "I'll be finishing all day.", "He was knowing all day." */
const NOT_ALL_DAY = words('arrive, leave, leave behind, depart, go, go in, go out, go away, go home, go back, go to bed, come, come in, come out, come back, return, enter, exit, get in, get on, get off, get out, get up, get down, stand up, sit down, lie down, wake up, fall asleep, get dressed, get undressed, put on, take off, put, place, put down, pick up, take, bring, give, give back, get, receive, send, show, buy, pay, open, close, shut, lock, turn on, turn off, start, begin, finish, end, complete, stop, continue, quit, find, find out, lose, win, forget, remember, notice, recognize, realize, see, hear, meet, get to know, marry, get married, get engaged, get divorced, be born, die, live, exist, decide, choose, agree, accept, refuse, promise, join, enroll, register, sign up, sign, add, change, throw, throw away, drop, fall, fall down, trip, break, know, understand, believe, want, like, love, hate, own, invite, say, answer, reserve, cancel, graduate, retire, allow, let, succeed, fail, turn, cross, appear, disappear');
const ALL_DAY = /\ball day\.$/;

/** What is done once, or has no "every day" to it: "I want to be born every day.", "I want to decide every day." */
const NOT_DAILY = words('arrive, leave, leave behind, depart, go away, enter, exit, start, begin, finish, end, stop, continue, quit, decide, choose, agree, accept, refuse, be born, die, get married, marry, get engaged, get divorced, graduate, retire, move, stay, remain, live, exist, wait, last, enroll, register, sign up, join, meet, get to know, return, come back, find out, know, understand, notice, realize, recognize, remember, change, appear, disappear');
const EVERY_DAY = /\bevery day\.$/;

/** A word's meaning as the lists write it: no notes in parentheses, no article or "to", in lowercase. */
const plain = (meaning: string): string => meaning.replace(/\s*\([^()]*\)/g, '').replace(/^(?:a|an|the|to)\s+(?=\S)/i, '').trim().toLowerCase();

/** The meaning, its last word, and each without a plural's -s, to look up. */
function names(meaning: string): string[] {
  const whole = plain(meaning);
  const last = whole.split(' ').at(-1)!;
  return [whole, last].flatMap((w) => [w, w.replace(/s$/, ''), w.replace(/es$/, '')]);
}

/** Whether a noun makes nonsense of the sentence. `thing`: it is there as a thing, not as food or a person. */
export function oddNoun(template: string, meaning: string, thing: boolean): boolean {
  const rule = NOUN_RULES.find((r) => r.in.test(template));
  if (!rule) return false;
  const found = names(meaning);
  if (rule.only && thing && !found.some((n) => rule.only!.has(n))) return true;
  return found.some((n) => rule.nor?.has(n)) || !!rule.not?.some((k) => found.some((n) => KINDS.get(k)!.has(n)));
}

/** Whether a verb makes nonsense of the sentence. `transitive`: it is said with "it". `gerund`: it is said with -ing, as being late isn't ("He'll be being late"). */
export function oddVerb(template: string, meaning: string, transitive: boolean, gerund: boolean): boolean {
  const verb = plain(meaning);
  // The object is said elsewhere, so whether it can stand with "it" says nothing.
  if (DONE_TO_SPEAKER.test(template)) return !UNWELCOME.has(verb);
  if (ASKS_WHAT.test(template)) return !HAS_A_WHAT.has(verb);
  return UNFINISHED.has(verb)
    || (gerund && verb.startsWith('be '))
    || (transitive && (TO_A_PERSON.has(verb) || /\(someone\)/.test(meaning)))
    || (MEANT.test(template) && UNWANTED.has(verb))
    || (SAVING_UP.test(template) && !COSTLY.has(verb))
    || (ALL_DAY.test(template) && NOT_ALL_DAY.has(verb))
    || (EVERY_DAY.test(template) && NOT_DAILY.has(verb));
}

/** Whether a describing word makes nonsense of the sentence. */
export const oddQuality = (template: string, meaning: string): boolean => MORE_OF.test(template) && !ADJUSTABLE.has(plain(meaning));

/** What a sentence that only a few words fit waits for ("words for a wish"), where the kind of word alone would mislead. */
export const waitsForWords = (template: string): string | undefined =>
  DONE_TO_SPEAKER.test(template) ? 'words for something done to you (push, ask, call)'
    : OWN_OBJECT.test(template) || ASKS_WHAT.test(template) ? 'words for something you do to a thing (open, read, buy)'
      : MORE_OF.test(template) ? 'words for how you want something (slow, spicy, cheap)'
        : NOUN_RULES.find((r) => r.in.test(template))?.waitsFor;
