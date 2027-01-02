// Who there is to meet at the bar (docs/read-and-listen/architecture.md, Situations, "Meeting someone"): someone new each
// time, put together at random from a face, a name, a way of being and five facts, and kept the same for the whole
// conversation. What they do, love and can't stand are mostly words in the learner's deck. Pure, so it's tested.
import type { Language } from '../api';
import { FRIENDS } from '../justTalk';
import type { Bar } from './bar';
import DRAWINGS from './barDrawings.json';
import type { DrinkId } from './drinks';
import type { FaceId } from './faces';
import { FOODS, isFood, type FoodId } from './foods';
import type { Heard } from './meeting';
import { makeMenu, NO_WORDS, readMenu, wrongDish, type DeckWords, type MenuItem } from './menu';
import type { Guest } from './orders';
import type { SnackId } from './snacks';
import { MONEY } from './stalls';

type Gender = 'male' | 'female';

/** What there is to find out about someone, in the order it's shown, and then to tell the friend. */
export const FACTS = ['name', 'from', 'work', 'loves', 'hates'] as const;
export type Fact = (typeof FACTS)[number];
export const isFact = (v: unknown): v is Fact => FACTS.some((f) => f === v);

// ==== how they look ====

interface Person { gender: Gender; age: string; /** Old enough to be spoken to formally by someone who doesn't know them. */ older?: true; /** Young enough to be a student. */ young?: true; looks: string }
/** The faces a stranger can have (faces.ts), with what Claude is told of each, since the learner sees it and may say something about it. */
export const PEOPLE = {
  denim: { gender: 'female', age: 'in her twenties', young: true, looks: 'long dark brown hair, a blue denim jacket over a cream T-shirt' },
  green: { gender: 'male', age: 'in his twenties', young: true, looks: 'short black hair swept to one side, a green hoodie' },
  coral: { gender: 'female', age: 'in her thirties', looks: 'short black curly hair, a coral V-neck top, round gold earrings' },
  uncle: { gender: 'male', age: 'in his sixties', older: true, looks: 'short gray hair, a gray mustache, a light blue button-up shirt' },
  plum: { gender: 'female', age: 'in her sixties', older: true, looks: 'chin-length gray hair, glasses, a purple turtleneck sweater' },
  flannel: { gender: 'male', age: 'in his thirties', looks: 'short red hair, a red beard, a red button-up shirt' },
  mint: { gender: 'female', age: 'in her twenties', young: true, looks: 'a blond ponytail, a white top with green stripes' },
  navy: { gender: 'male', age: 'in his thirties', looks: 'black hair cut very short, glasses, a navy blue sweater' },
} as const satisfies Partial<Record<FaceId, Person>>;
export type StrangerFace = keyof typeof PEOPLE;
const FACE_IDS = Object.keys(PEOPLE) as StrangerFace[];

/** The language's friend, as they're drawn. */
export const FRIEND_LOOKS: Record<Language, string> = {
  th: 'chin-length black hair, a mustard yellow sweater, red earrings',
  es: 'short black hair, a beard, a teal button-up shirt',
  fr: 'brown hair parted in the middle, a white top with navy stripes',
  de: 'blond hair swept to one side, glasses, a gray hoodie',
  el: 'long dark curly hair, a pink V-neck top, gold earrings',
  en: 'black hair cut very short, a light brown jacket',
  ja: 'long straight black hair, a pink turtleneck sweater',
  nb: 'short blond hair, a beard, a blue turtleneck sweater',
  pl: 'blond hair in a bun, a green sweater, red earrings',
  ru: 'brown hair swept to one side, a dark gray turtleneck sweater',
};

// ==== what they're like ====

export const MANNERS = {
  shy: 'shy at first, with short answers, and warmer once the talk gets going',
  joker: 'a joker, who teases a little and laughs easily',
  talker: 'a big talker, who loves telling about small things that happened',
  blunt: 'a bit blunt, saying just what they think, and kind underneath',
  curious: 'curious about everything, and quick to be impressed',
  dry: 'calm and dry, and funny without showing it',
  cheerful: 'cheerful and easily excited',
  tired: 'tired after a long day, and glad of the company',
  dreamer: 'a dreamer, with big plans and not much idea how to start',
  proud: 'proud of where they come from, and ready to compare anything to it',
} as const;
export type Manner = keyof typeof MANNERS;

// ==== where they're from and what they're called ====

/** Names as the app writes them and as they're spelled in the language. None is a friend's (justTalk.ts), or an everyday word as well, which would be taken for the name (`saysName`, meeting.ts). */
type Name = string | readonly [name: string, spelled: string];
interface Spelled { name: string; spelled: string }
const spelledOut = (n: Name): Spelled => (typeof n === 'string' ? { name: n, spelled: n } : { name: n[0], spelled: n[1] });
const NAMES: Record<Language, Partial<Record<Gender, readonly Name[]>>> = {
  th: { female: [['Ploy', 'พลอย'], ['Fern', 'เฟิร์น'], ['Mint', 'มิ้นต์'], ['Jane', 'เจน'], ['Ning', 'หนิง']], male: [['Nat', 'นัท'], ['Pong', 'ป้อง'], ['Max', 'แม็กซ์'], ['Beam', 'บีม'], ['Tum', 'ตั้ม']] },
  es: { female: ['Lucía', 'Carmen', 'Elena', 'Paula', 'Sofía'], male: ['Javier', 'Andrés', 'Luis', 'Tomás', 'Mateo'] },
  fr: { female: ['Léa', 'Claire', 'Sophie', 'Julie', 'Manon'], male: ['Hugo', 'Antoine', 'Julien', 'Lucas', 'Nicolas'] },
  de: { female: ['Lena', 'Anna', 'Katrin', 'Julia', 'Eva'], male: ['Felix', 'Lukas', 'Stefan', 'Paul', 'Markus'] },
  el: { male: [['Nikos', 'Νίκος'], ['Giannis', 'Γιάννης'], ['Kostas', 'Κώστας'], ['Petros', 'Πέτρος'], ['Andreas', 'Ανδρέας']] },
  en: { female: ['Grace', 'Nora', 'Jess', 'Kate', 'Maya'], male: ['Ben', 'Leo', 'Owen', 'Jack', 'Theo'] },
  ja: { female: [['Haruka', 'はるか'], ['Emi', 'えみ'], ['Naomi', 'なおみ'], ['Mika', 'みか'], ['Sakura', 'さくら']], male: [['Kenta', 'けんた'], ['Daiki', 'だいき'], ['Takumi', 'たくみ'], ['Ryo', 'りょう'], ['Yuta', 'ゆうた']] },
  nb: { female: ['Ingrid', 'Silje', 'Nora', 'Kari', 'Maren'] },
  pl: { female: ['Magda', 'Ania', 'Zosia', 'Ewa', 'Ola'], male: ['Tomek', 'Marek', 'Piotr', 'Kuba', 'Adam'] },
  ru: { female: [['Anya', 'Аня'], ['Katya', 'Катя'], ['Olga', 'Ольга'], ['Masha', 'Маша'], ['Sveta', 'Света']] },
};
/** Genders a stranger can have: the friend's voice is taken, and where the language has no second one of that gender (the server's languages.py), they're the other. */
export const gendersIn = (language: Language): Gender[] => (['female', 'male'] as const).filter((g) => NAMES[language][g]);
export const namesIn = (language: Language, gender: Gender): Spelled[] => (NAMES[language][gender] ?? []).map(spelledOut);

/** As the app writes them, and as they're spelled in the language where that's different. */
const HOMES: Record<Language, readonly Name[]> = {
  th: [['Chiang Mai', 'เชียงใหม่'], ['Phuket', 'ภูเก็ต'], ['Khon Kaen', 'ขอนแก่น'], ['Hat Yai', 'หาดใหญ่'], ['Ayutthaya', 'อยุธยา'], ['Krabi', 'กระบี่']],
  es: ['Oaxaca', 'Puebla', 'Mérida', 'Veracruz', 'León', 'Tijuana'],
  fr: ['Lyon', 'Marseille', 'Bordeaux', 'Nantes', 'Lille', 'Toulouse'],
  de: ['Hamburg', ['Cologne', 'Köln'], ['Munich', 'München'], 'Leipzig', 'Dresden', 'Bremen'],
  el: [['Patras', 'Πάτρα'], ['Volos', 'Βόλος'], ['Chania', 'Χανιά'], ['Corfu', 'Κέρκυρα'], ['Rhodes', 'Ρόδος'], ['Kavala', 'Καβάλα']],
  en: ['Chicago', 'Boston', 'Denver', 'Austin', 'Seattle', 'Portland'],
  ja: [['Osaka', '大阪'], ['Kyoto', '京都'], ['Sapporo', '札幌'], ['Fukuoka', '福岡'], ['Nagoya', '名古屋'], ['Kobe', '神戸']],
  nb: ['Bergen', 'Trondheim', 'Tromsø', 'Stavanger', 'Bodø', 'Molde'],
  pl: ['Kraków', 'Gdańsk', 'Wrocław', 'Poznań', 'Lublin', 'Łódź'],
  ru: [['Kazan', 'Казань'], ['Sochi', 'Сочи'], ['Samara', 'Самара'], ['Tomsk', 'Томск'], ['Perm', 'Пермь'], ['Omsk', 'Омск']],
};
export const homesIn = (language: Language): Spelled[] => HOMES[language].map(spelledOut);

// ==== what they do, love and can't stand ====

type DrawingId = keyof typeof DRAWINGS;
/** A drawing off the cards (drawings/), which the owner has seen. */
export const DRAWING_IDS = Object.keys(DRAWINGS) as DrawingId[];
export const drawingOf = (id: DrawingId): string => DRAWINGS[id];

/** What two things can't both be true of somebody for. */
type Kin = 'exercise' | 'flying' | 'cold' | 'heat' | 'milk' | 'farm' | 'food';

interface Job {
  /** As it's said of someone: "a nurse". */
  english: string;
  drawing: Partial<Record<Gender, DrawingId>>;
  /** What a card for it may mean, besides its name without "a". */
  names?: readonly string[];
  young?: true;
  /** What goes without saying for somebody who does it, so it's nothing to find out besides. */
  own?: LikeId;
  kin?: readonly Kin[];
}
const both = (id: string) => ({ female: `${id}-woman` as DrawingId, male: `${id}-man` as DrawingId });
const JOB_LIST = {
  nurse: { english: 'a nurse', drawing: both('nurse') },
  doctor: { english: 'a doctor', drawing: both('doctor') },
  teacher: { english: 'a teacher', drawing: both('teacher') },
  cook: { english: 'a cook', drawing: both('cook'), names: ['chef'], own: 'cooking', kin: ['food'] },
  artist: { english: 'an artist', drawing: both('artist'), names: ['painter'], own: 'drawing' },
  student: { english: 'a university student', drawing: both('university-student'), names: ['student', 'college student'], young: true },
  police: { english: 'a police officer', drawing: { female: 'policewoman', male: 'policeman' }, names: ['policeman', 'policewoman', 'police'], kin: ['exercise'] },
  firefighter: { english: 'a firefighter', drawing: { female: 'firefighter', male: 'firefighter' }, names: ['fireman'], kin: ['exercise', 'heat'] },
  singer: { english: 'a singer', drawing: { female: 'singer' }, own: 'singing' },
  farmer: { english: 'a farmer', drawing: { male: 'farmer' }, own: 'gardening', kin: ['farm', 'heat', 'cold'] },
  driver: { english: 'a driver', drawing: { male: 'driver' }, names: ['taxi driver', 'bus driver'], own: 'driving' },
  hairdresser: { english: 'a hairdresser', drawing: { male: 'hairdresser' }, names: ['barber'] },
} as const satisfies Record<string, Job>;
export type JobId = keyof typeof JOB_LIST;
export const JOBS: Record<JobId, Job> = JOB_LIST;
export const JOB_IDS = Object.keys(JOB_LIST) as JobId[];

/** How it's easiest asked about (barLines.ts): what someone does with their time, eats, drinks, is scared of, or anything else. */
export type LikeKind = 'do' | 'food' | 'drink' | 'scary' | 'thing';
interface Like {
  english: string;
  drawing: DrawingId;
  kind: LikeKind;
  can: readonly ('loves' | 'hates')[];
  names?: readonly string[];
  /** Several, where a language's word for liking goes by how many: "le gustan los gatos". */
  many?: true;
  kin?: readonly Kin[];
}
const LOVES = ['loves'] as const, HATES = ['hates'] as const, EITHER = ['loves', 'hates'] as const;
const LIKE_LIST = {
  cats: { english: 'cats', drawing: 'cat', kind: 'thing', can: EITHER, many: true },
  dogs: { english: 'dogs', drawing: 'dog', kind: 'thing', can: LOVES, many: true },
  horses: { english: 'horses', drawing: 'horse', kind: 'thing', can: LOVES, many: true },
  elephants: { english: 'elephants', drawing: 'elephant', kind: 'thing', can: LOVES, many: true },
  dolphins: { english: 'dolphins', drawing: 'dolphin', kind: 'thing', can: LOVES, many: true },
  flowers: { english: 'flowers', drawing: 'flowers', kind: 'thing', can: LOVES, names: ['flower'], many: true },
  singing: { english: 'singing', drawing: 'to-sing', kind: 'do', can: LOVES },
  dancing: { english: 'dancing', drawing: 'to-dance', kind: 'do', can: EITHER, kin: ['exercise'] },
  cooking: { english: 'cooking', drawing: 'to-cook', kind: 'do', can: EITHER },
  swimming: { english: 'swimming', drawing: 'to-swim', kind: 'do', can: LOVES, kin: ['exercise'] },
  biking: { english: 'riding a bike', drawing: 'to-ride-a-bike', kind: 'do', can: LOVES, names: ['bicycle', 'bike', 'to ride', 'to cycle'], kin: ['exercise'] },
  soccer: { english: 'soccer', drawing: 'football', kind: 'do', can: LOVES, names: ['soccer', 'soccer ball'], kin: ['exercise'] },
  traveling: { english: 'traveling', drawing: 'to-travel', kind: 'do', can: LOVES, kin: ['flying'] },
  reading: { english: 'reading', drawing: 'to-read', kind: 'do', can: LOVES, names: ['book'] },
  movies: { english: 'movies', drawing: 'movie', kind: 'do', can: LOVES, names: ['film'] },
  drawing: { english: 'drawing', drawing: 'to-draw', kind: 'do', can: LOVES },
  photos: { english: 'taking photos', drawing: 'to-take-a-photo', kind: 'do', can: LOVES, names: ['photo', 'to photograph', 'camera'] },
  gardening: { english: 'gardening', drawing: 'garden', kind: 'do', can: LOVES, kin: ['farm'] },
  driving: { english: 'driving', drawing: 'to-drive', kind: 'do', can: EITHER },
  beach: { english: 'the beach', drawing: 'beach', kind: 'thing', can: LOVES, kin: ['heat'] },
  mountains: { english: 'the mountains', drawing: 'mountain', kind: 'thing', can: LOVES, kin: ['cold', 'farm'] },
  sea: { english: 'the sea', drawing: 'sea', kind: 'thing', can: LOVES, names: ['ocean'] },
  snow: { english: 'snow', drawing: 'snow', kind: 'thing', can: EITHER, kin: ['cold'] },
  coffee: { english: 'coffee', drawing: 'coffee', kind: 'drink', can: EITHER },
  tea: { english: 'tea', drawing: 'tea', kind: 'drink', can: LOVES },
  chocolate: { english: 'chocolate', drawing: 'chocolate', kind: 'food', can: LOVES, kin: ['milk'] },
  iceCream: { english: 'ice cream', drawing: 'ice-cream', kind: 'food', can: LOVES, kin: ['milk'] },
  cake: { english: 'cake', drawing: 'cake', kind: 'food', can: LOVES, kin: ['milk'] },
  mangoes: { english: 'mangoes', drawing: 'mango', kind: 'food', can: LOVES, many: true },
  noodles: { english: 'noodle soup', drawing: 'noodle-soup', kind: 'food', can: LOVES, names: ['noodles', 'noodle'] },
  spicy: { english: 'spicy food', drawing: 'spicy', kind: 'food', can: EITHER, names: ['chili', 'chili pepper'], kin: ['food'] },
  onions: { english: 'onions', drawing: 'onion', kind: 'food', can: HATES, many: true, kin: ['food'] },
  garlic: { english: 'garlic', drawing: 'garlic', kind: 'food', can: HATES, kin: ['food'] },
  mushrooms: { english: 'mushrooms', drawing: 'mushroom', kind: 'food', can: HATES, many: true, kin: ['food'] },
  fish: { english: 'fish', drawing: 'fish', kind: 'food', can: HATES, kin: ['food'] },
  shrimp: { english: 'shrimp', drawing: 'shrimp', kind: 'food', can: HATES, names: ['prawn'], kin: ['food'] },
  milk: { english: 'milk', drawing: 'milk', kind: 'drink', can: HATES, kin: ['milk', 'food'] },
  bugs: { english: 'bugs', drawing: 'bug', kind: 'scary', can: HATES, names: ['insect', 'beetle'], many: true, kin: ['farm'] },
  snakes: { english: 'snakes', drawing: 'snake', kind: 'scary', can: HATES, many: true, kin: ['farm'] },
  mice: { english: 'mice', drawing: 'mouse', kind: 'scary', can: HATES, many: true, kin: ['farm'] },
  flying: { english: 'flying', drawing: 'airplane', kind: 'scary', can: HATES, names: ['plane', 'to fly'], kin: ['flying'] },
  mosquitoes: { english: 'mosquitoes', drawing: 'mosquito', kind: 'thing', can: HATES, many: true, kin: ['farm'] },
  rain: { english: 'rain', drawing: 'rain', kind: 'thing', can: HATES, names: ['to rain'], kin: ['farm'] },
  cold: { english: 'the cold', drawing: 'freezing-cold', kind: 'thing', can: HATES, names: ['cold'], kin: ['cold'] },
  heat: { english: 'hot weather', drawing: 'hot', kind: 'thing', can: HATES, kin: ['heat'] },
  mornings: { english: 'getting up early', drawing: 'alarm-clock', kind: 'thing', can: HATES, names: ['to get up', 'to wake up', 'early'] },
  exercise: { english: 'exercise', drawing: 'to-exercise', kind: 'thing', can: HATES, names: ['exercise', 'to work out'], kin: ['exercise'] },
  waiting: { english: 'waiting', drawing: 'to-wait', kind: 'thing', can: HATES },
  ironing: { english: 'ironing', drawing: 'iron', kind: 'thing', can: HATES, names: ['to iron'] },
  laundry: { english: 'doing laundry', drawing: 'to-wash-clothes', kind: 'thing', can: HATES, names: ['to do laundry', 'laundry', 'to wash'] },
} as const satisfies Record<string, Like>;
export type LikeId = keyof typeof LIKE_LIST;
export const LIKES: Record<LikeId, Like> = LIKE_LIST;
export const LIKE_IDS = Object.keys(LIKE_LIST) as LikeId[];

/** What a drawing is called on a card it's on: "to-sing" is "to sing", or just "sing" as an English deck has it. */
const asMeaning = (drawing: string): string => drawing.replaceAll('-', ' ');
const withBare = (names: readonly string[]): string[] => names.flatMap((n) => (n.startsWith('to ') ? [n, n.slice(3)] : [n]));
export const jobNames = (id: JobId): string[] => [JOBS[id].english.replace(/^an? /, ''), ...(JOBS[id].names ?? [])];
export const likeNames = (id: LikeId): string[] => withBare([asMeaning(LIKES[id].drawing), ...(LIKES[id].names ?? [])]);

// ==== what's on the table ====

/** What they can be having when the learner sits down, who has a lime soda. */
const POURED = { orange: 'soda', cola: 'cola', beer: 'beer', wine: 'wine' } as const satisfies Record<Exclude<DrinkId, 'lime'>, FoodId>;
/** The bowls on the table in the conversations from before there was a menu. */
const SNACK_NAMES: Record<SnackId, string> = {
  peanuts: 'peanuts', fries: 'fries', wings: 'chicken wings', chips: 'chips with guacamole', edamame: 'edamame', olives: 'olives', skewers: 'grilled pork skewers', rolls: 'spring rolls', popcorn: 'popcorn', pizza: 'pizza',
};
type TheirDrink = keyof typeof POURED;
const DRINK_IDS = Object.keys(POURED) as TheirDrink[];
/** What's in front of each: of the friend, only once something has been ordered for them. */
export type Glasses = { learner: FoodId; stranger: FoodId; friend?: FoodId };
/** That when the learner sits down: what they were having last time, or what they've been poured. */
export const firstGlasses = ({ drink, glasses }: Pick<Meeting, 'drink' | 'glasses'>): Glasses => ({ learner: 'limeSoda', stranger: POURED[drink], ...glasses });

// ==== someone new ====

/** What a chat keeps of who was met; what's been said is worked out from the lines (meeting.ts). */
export interface Meeting {
  game: 'meet';
  /** What they speak, which says who the friend is too. */
  language: Language;
  name: string;
  spelled: string;
  gender: Gender;
  face: StrangerFace;
  manner: Manner;
  home: string;
  work: JobId;
  loves: LikeId;
  hates: LikeId;
  /** Which of the two is true of the friend as well. */
  shared: 'loves' | 'hates';
  drink: TheirDrink;
  snacks: SnackId[];
  /** What there is to order (menu.ts). Without one it's a conversation from before there was. */
  menu?: MenuItem[];
  /** What the waiter brings instead of the first dish ordered, where they get it wrong (orders.ts). */
  wrong?: FoodId;
  /** What each of them was having last time, which is in front of them from the start. */
  glasses?: Partial<Record<Guest, FoodId>>;
  /** They've met before (regulars.ts): what the learner goes by is how things were then. */
  back?: Back;
}

/** What can be different about somebody by the next time: never their name or where they're from. */
export const CHANGING = ['work', 'loves', 'hates'] as const satisfies readonly Fact[];
export type Changing = (typeof CHANGING)[number];
/** Since the last time they talked. */
export interface Back {
  /** When that was. */
  at: number;
  /** How many times they had met by then. */
  times: number;
  /** Which of the waits (regulars.ts) this one was. */
  wait: number;
  /** How it was then, for each thing that's different now: one or two. */
  was: { work?: JobId; loves?: LikeId; hates?: LikeId };
  /** What they understood of the learner, mistakes included. */
  heard: Heard[];
}
/** Whether it's different now from what they said last time. */
export const isChanged = (m: Meeting, fact: Fact): boolean => CHANGING.some((f) => f === fact && m.back?.was[f] !== undefined);
/** Them as they were last time. */
export const asBefore = (m: Meeting): Meeting => ({ ...m, ...m.back?.was });

/** How often each of the three is a word the learner knows, where they know one. */
const MOSTLY = 0.8;
const akin = (a: readonly Kin[] | undefined, b: readonly Kin[] | undefined): boolean => !!a && !!b && a.some((k) => b.includes(k));

/** Whether a stranger can have all three at once. */
export function goTogether(work: JobId, loves: LikeId, hates: LikeId): boolean {
  const job = JOBS[work];
  return loves !== hates && job.own !== loves && job.own !== hates && !akin(LIKES[hates].kin, LIKES[loves].kin) && !akin(LIKES[hates].kin, job.kin);
}

/** What someone with this face can do. In Russian a student isn't said to work as one, which is how it's told there (barLines.ts). */
export const jobsFor = (face: StrangerFace, language: Language): JobId[] => { const { gender, young }: Person = PEOPLE[face]; return JOB_IDS.filter((id) => !!JOBS[id].drawing[gender] && (!JOBS[id].young || (!!young && language !== 'ru'))); };
/** Faces anybody met in the language can have. */
export const facesIn = (language: Language): StrangerFace[] => FACE_IDS.filter((id) => gendersIn(language).includes(PEOPLE[id].gender));

/** Mostly the ones whose word is in the learner's deck, where there are any. */
export function mostlyKnown<T extends JobId | LikeId>(of: readonly T[], names: (id: T) => string[], { known }: DeckWords, random: () => number): readonly T[] {
  const said = of.filter((id) => names(id).some((n) => known.has(n)));
  return said.length && random() < MOSTLY ? said : of;
}

/**
 * Someone to meet. `words`: what the words in the learner's deck mean (`deckWords`), which most of it is made of, the menu
 * too. `met`: who this one mustn't be taken for, first the ones it matters most for.
 */
export function makeStranger(language: Language, words: DeckWords = NO_WORDS, met: readonly Meeting[] = [], random: () => number = Math.random): Meeting {
  const one = <T>(of: readonly T[]): T => of[Math.floor(random() * of.length)]!;
  /** One of them that none of those met has, or as few of the last ones as it takes to leave somebody. */
  const fresh = <T>(of: readonly T[], had: (m: Meeting) => T): T => {
    const taken = met.map(had);
    for (let n = taken.length; n; n--) {
      const left = of.filter((x) => !taken.slice(0, n).includes(x));
      if (left.length) return one(left);
    }
    return one(of);
  };
  const leaning = <T extends JobId | LikeId>(of: readonly T[], names: (id: T) => string[], had: (m: Meeting) => T): T => fresh(mostlyKnown(of, names, words, random), had);
  const face = fresh(facesIn(language), (m) => m.face), person: Person = PEOPLE[face];
  const name = fresh(namesIn(language, person.gender).map((n) => n.name), (m) => m.name);
  const work = leaning(jobsFor(face, language), jobNames, (m) => m.work);
  const loves = leaning(LIKE_IDS.filter((id) => LIKES[id].can.includes('loves') && JOBS[work].own !== id), likeNames, (m) => m.loves);
  const hates = leaning(LIKE_IDS.filter((id) => LIKES[id].can.includes('hates') && goTogether(work, loves, id)), likeNames, (m) => m.hates);
  const menu = makeMenu(words, { loves, hates }, MONEY[language], random), wrong = wrongDish(menu, hates, random);
  return {
    game: 'meet', language, name, spelled: namesIn(language, person.gender).find((n) => n.name === name)!.spelled, gender: person.gender, face,
    manner: one(Object.keys(MANNERS) as Manner[]), home: fresh(homesIn(language).map((h) => h.name), (m) => m.home), work, loves, hates, shared: one(EITHER), drink: one(DRINK_IDS), snacks: [], menu, ...(wrong ? { wrong } : {}),
  };
}

/** A saved menu and what's brought wrong, which has to be on it. */
function menuOf(r: { menu?: unknown; wrong?: unknown }): Pick<Meeting, 'menu' | 'wrong'> {
  const menu = readMenu(r.menu);
  return menu ? { menu, ...(isFood(r.wrong) && menu.some((i) => i.id === r.wrong) ? { wrong: r.wrong } : {}) } : {};
}

const isOne = (x: unknown, of: object): boolean => typeof x === 'string' && Object.hasOwn(of, x);
const isText = (x: unknown): x is string => typeof x === 'string' && !!x;
const isCount = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 0;

/** What was understood of the learner, as it's kept between two evenings. */
export const readHeard = (v: unknown): Heard[] => (Array.isArray(v) ? v : []).flatMap((x) => { const h = x as Partial<Record<keyof Heard, unknown>> | null; return h && isText(h.about) && isText(h.what) ? [{ about: h.about, what: h.what, ...(isText(h.said) ? { said: h.said } : {}), ...(isText(h.picture) ? { picture: h.picture } : {}) }] : []; });

/** Undefined when it isn't one, or nothing in it is different, which there always is. */
function readBack(v: unknown, { work, loves, hates }: Pick<Meeting, Changing>, gender: Gender): Back | undefined {
  const r = v as Partial<Record<keyof Back, unknown>> | null | undefined, was = (r?.was ?? {}) as Partial<Record<Changing, unknown>>;
  if (!r || typeof r.at !== 'number' || !isCount(r.times) || !isCount(r.wait)) return undefined;
  const then: Back['was'] = {
    ...(isOne(was.work, JOBS) && was.work !== work && JOBS[was.work as JobId].drawing[gender] ? { work: was.work as JobId } : {}),
    ...(isOne(was.loves, LIKES) && was.loves !== loves ? { loves: was.loves as LikeId } : {}), ...(isOne(was.hates, LIKES) && was.hates !== hates ? { hates: was.hates as LikeId } : {}),
  };
  return Object.keys(then).length ? { at: r.at, times: r.times, wait: r.wait, was: then, heard: readHeard(r.heard) } : undefined;
}
/** What was in front of each, leaving out what this app doesn't have. */
function readGlasses(v: unknown): Pick<Meeting, 'glasses'> {
  const r = (v ?? {}) as Partial<Record<Guest, unknown>>, drunk = (['learner', 'stranger'] as const).filter((g) => isFood(r[g]));
  return drunk.length ? { glasses: Object.fromEntries(drunk.map((g) => [g, r[g] as FoodId])) } : {};
}

/** A saved one, or undefined when it isn't one this app knows. */
export function readStranger(v: unknown): Meeting | undefined {
  const r = v as Partial<Record<keyof Meeting, unknown>> | null | undefined;
  if (!r || !isText(r.name) || !isText(r.spelled) || !isText(r.home) || !isOne(r.language, HOMES) || !isOne(r.face, PEOPLE) || !isOne(r.manner, MANNERS) || !isOne(r.work, JOBS) || !isOne(r.loves, LIKES) || !isOne(r.hates, LIKES) || !isOne(r.drink, POURED)) return undefined;
  const { language, name, spelled, face, manner, home, work, loves, hates, drink } = r as Meeting, { gender } = PEOPLE[face];
  if (!JOBS[work].drawing[gender] || (r.shared !== 'loves' && r.shared !== 'hates')) return undefined;
  const back = r.back === undefined ? undefined : readBack(r.back, { work, loves, hates }, gender);
  // Without what it was before, everything the learner said of it would read as wrong.
  if (r.back !== undefined && !back) return undefined;
  return { game: 'meet', language, name, spelled, gender, face, manner, home, work, loves, hates, shared: r.shared, drink, ...menuOf(r), ...readGlasses(r.glasses), ...(back ? { back } : {}), snacks: (Array.isArray(r.snacks) ? r.snacks : []).filter((s): s is SnackId => isOne(s, SNACK_NAMES)) };
}

// ==== as it's drawn and as it's told ====

/** The bar with them at it (bar.ts). `table`: what's on it (`tableOn`). */
export const barOf = (m: Meeting, table: Bar['table']): Bar => ({ face: m.face, snacks: m.snacks, friend: m.language, table });

/** One of the facts as it's said of them: "a nurse", "spicy food". */
export const factOf = (m: Meeting, fact: Fact): string => (fact === 'name' ? m.name : fact === 'from' ? m.home : fact === 'work' ? JOBS[m.work].english : LIKES[m[fact]].english);
/** Where they're from as it's spelled in the language, or as it's kept for a place this version doesn't know. */
export const homeSpelled = (m: Meeting): string => homesIn(m.language).find((h) => h.name === m.home)?.spelled ?? m.home;
/** Its drawing, for the ones that have one: a name and a place are words. */
export const factDrawing = (m: Meeting, fact: Fact): string | undefined => (fact === 'work' ? drawingOf(JOBS[m.work].drawing[m.gender]!) : fact === 'loves' || fact === 'hates' ? drawingOf(LIKES[m[fact]].drawing) : undefined);

/** What each has to drink, as Claude is told it, and the bowls from before there was a menu. What's been ordered to eat is sent by itself (`menuSent`). */
export function tableOf(m: Meeting, { learner, stranger, friend }: Glasses): string {
  const there = [`${FOODS[stranger].one} in front of ${m.name}`, `${FOODS[learner].one} in front of the learner`, ...(friend ? [`${FOODS[friend].one} in front of ${FRIENDS[m.language].name}`] : [])];
  return `${there.join(', ')}${m.snacks.length ? `, and ${m.snacks.map((s) => SNACK_NAMES[s]).join(' and ')} to share` : ''}`;
}

/** What the server is told of them, which is all there is. */
export function personSent(m: Meeting, glasses: Glasses) {
  const { age } = PEOPLE[m.face], friend = FRIENDS[m.language];
  return {
    name: m.name, spelled: m.spelled, gender: m.gender, age, manner: MANNERS[m.manner], looks: PEOPLE[m.face].looks,
    home: m.home, work: factOf(m, 'work'), loves: factOf(m, 'loves'), hates: factOf(m, 'hates'),
    friend: friend.name, friend_gender: friend.gender, friend_looks: FRIEND_LOOKS[m.language], table: tableOf(m, glasses), shared: m.shared,
  };
}
