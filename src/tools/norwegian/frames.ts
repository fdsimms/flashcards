import type { AlsoSaid, FramePattern } from '../frames';

/*
 * Norwegian's frames (src/tools/frames.ts), in everyday bokmål, by the unit of the course that teaches them
 * (src/tools/courses/norwegian.ts). After a helper (a modal or a short phrase) the slot takes the verb as its headword, which is
 * its infinitive, so nothing is conjugated. A grammar point's own sentences (`point`, grammarCards.ts) may ask for a form of the
 * word (`form`), read from the note's Forms field as Forms practice reads it: a verb's present, or a noun with its ending for "the".
 * The words around a noun follow its gender (`genders`).
 *
 * A pattern is written with one gap, where the verb's first word goes. Its other words (står opp, legger meg) are put where
 * Norwegian has them by wordOrder.ts, which also says seg for whoever the sentence is about.
 *
 * Hand-written, and not checked against a live source: a native speaker's look is worth more than the tests here.
 */

type Agreeing = Pick<FramePattern, 'text' | 'genders' | 'commonNouns' | 'form'>;

/** A sentence whose words agree with an en, an ei or an et word, with the noun as it is listed (en bil). Never before a name (en Bergen). */
const agreeing = (m: string, f: string, n: string): Agreeing => ({ text: m, commonNouns: true, genders: { m: { text: m }, f: { text: f }, n: { text: n } } });

/** The noun with its ending for "the" (bilen), in a sentence that is the same for every gender. */
const the = (text: string): Pick<FramePattern, 'text' | 'commonNouns' | 'form'> => ({ text, commonNouns: true, form: 'definite · singular' });

/** The same where the words around it agree with it (bilen min, huset mitt). */
const theAgreeing = (m: string, f: string, n: string): Agreeing => ({ ...agreeing(m, f, n), form: 'definite · singular' });

/** The noun with its ending and "my" after it. A feminine noun whose ending is -en takes the first (boken min, boka mi), which `frameView` sees to. */
const my = (text: string): Agreeing => theAgreeing(text.replace('MIN', 'min'), text.replace('MIN', 'mi'), text.replace('MIN', 'mitt'));

/** The same with min first and the noun as it is listed (min bror), as another way to say it. An ei word takes min too there: mi first isn't the formal way. */
const myFirst = (text: string): AlsoSaid => ({ ...agreeing(text.replace('MIN', 'min'), text.replace('MIN', 'min'), text.replace('MIN', 'mitt')), form: null, note: 'More formal' });

/** A sentence with "a", as another way to say it, for the ei words that take en too (en bok). Of an en or an et word it is the pattern's own sentence, which isn't listed twice. */
const withEn = (text: string): AlsoSaid => agreeing(text.replace('EN', text.startsWith('EN') ? 'En' : 'en'), text.replace('EN', text.startsWith('EN') ? 'En' : 'en'), text.replace('EN', text.startsWith('EN') ? 'Et' : 'et'));

/** More than one of a noun. */
const many = (text: string): Pick<FramePattern, 'text' | 'commonNouns' | 'form' | 'inflect'> => ({ text, commonNouns: true, form: 'indefinite · plural', inflect: 'plural' });

const WEEKDAYS = ['mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag', 'lørdag', 'søndag'];

/** Verbs of a day said with meg and deg. */
const REFLEXIVE = ['legge seg', 'kle på seg', 'vaske seg', 'barbere seg', 'sette seg', 'skynde seg'];

/** What nobody sets out to do, so it isn't said with skal, which says what someone means to do. */
const UNPLANNED = ['glemme', 'miste', 'våkne', 'sovne', 'falle', 'forstå', 'tro', 'gråte', 'ødelegge', 'høre', 'huske', 'finne', 'le', 'hende'];

/** Rooms, corners and streets, which nobody travels to. */
const NEAR_BY = ['bad', 'toalett', 'kjøkken', 'stue', 'soverom', 'rom', 'gang', 'hjørne', 'inngang', 'utgang', 'gate', 'vei'];

/** Words that already say "very", so there is no more or less of them. */
const NO_DEGREE = ['perfekt', 'fantastisk', 'forferdelig', 'nydelig', 'utmerket'];

/** Describing words for people, which don't go with a thing. */
const OF_PEOPLE = ['ung', 'sjenert', 'gift', 'alene', 'flink', 'kjekk', 'snill', 'hyggelig', 'rik', 'tynn', 'tykk'];

// The lists from here to the frames are for the other ways to say one (`also`), where a way doesn't fit every word the frame takes.

/** Places a town has or doesn't, which det finnes goes with. */
const FOUND_IN_TOWN = ['butikk', 'marked', 'bank', 'apotek', 'kafé', 'restaurant', 'hotell', 'museum', 'kirke', 'skole', 'bibliotek', 'sykehus', 'postkontor', 'stasjon', 'svømmehall', 'kino', 'park', 'strand', 'holdeplass', 'flyplass'];

/** People whose home you live in (hos moren min). */
const OWN_HOME = ['mor', 'far', 'mamma', 'pappa', 'bestemor', 'bestefar', 'mormor', 'morfar', 'farmor', 'farfar', 'tante', 'onkel'];

/** Describing words with no -t to add, so they are the same after det: the others would need a form their notes don't have. */
const SAME_WITH_DET = ['vanskelig', 'lett', 'billig', 'dårlig', 'viktig', 'farlig', 'kjedelig', 'interessant', 'deilig', 'krydret', 'kort', 'bra'];

/** Animals: "Jeg tåler ikke hunder" can also be that you can't stand them. */
const ANIMALS = ['hund', 'katt', 'hest', 'ku', 'fugl', 'mus', 'bjørn', 'elg', 'slange', 'edderkopp', 'mygg', 'kjæledyr', 'dyr', 'kanin', 'sau', 'gris', 'geit'];

/** What is sent round at a meal. */
const ON_THE_TABLE = ['salt', 'pepper', 'sukker', 'melk', 'fløte', 'smør', 'brød', 'ost', 'vann', 'vin', 'saus', 'salat', 'ris', 'potet', 'suppe', 'olje', 'sennep', 'syltetøy', 'honning', 'kniv', 'skje', 'gaffel', 'tallerken', 'glass', 'kopp', 'flaske', 'serviett', 'meny'];

export const NORWEGIAN_FRAMES: Readonly<Record<string, FramePattern>> = {
  // Hello.
  'my-name-is': {
    text: 'Jeg heter _',
    lesson: "Use **jeg heter** to say your name.\n\n> **Jeg heter** Kari. = My name is Kari.\n\nTo ask, use **hva** (what) and the same verb.\n\n> **Hva heter** du? = What's your name?\n\nThe names here are examples. Say your own too.",
    names: [{ text: 'Kari' }, { text: 'Lars' }, { text: 'Ingrid' }, { text: 'Ole' }, { text: 'Nora' }],
    also: [{ text: 'Navnet mitt er _', note: 'People seldom say it' }],
  },
  'im-from': { text: 'Jeg er fra _', nouns: ['name'], lesson: '**Jeg er fra** means "I\'m from". You can also use **jeg kommer fra**.\n\n> **Jeg er fra** Canada. = I\'m from Canada.\n> **Jeg kommer fra** Canada. = I come from Canada.\n\nTo ask, put **fra** at the end, as in English.\n\n> Hvor kommer du **fra**? = Where are you from?', also: [{ text: 'Jeg kommer fra _' }] },
  'are-you': { text: 'Er du fra _?', english: 'Are you from {}?', slot: ['place'], nouns: ['name'], point: 'nb.vaere', also: [{ text: 'Kommer du fra _?' }] },
  'i-am-a': { text: 'Jeg er _', point: 'nb.vaere', names: [{ text: 'student', noun: 'count' }, { text: 'lærer', english: 'teacher', noun: 'count' }, { text: 'lege', english: 'doctor', noun: 'count' }, { text: 'kokk', english: 'cook', noun: 'count' }] },
  // English has two presents for Norwegian's one, so both are asked.
  'i-am-doing': { text: 'Jeg _', form: 'present · jeg', point: 'nb.present', withObject: { text: 'Jeg _ det' } },
  'also': { text: 'Jeg _ også', form: 'present · jeg', point: 'nb.present', withObject: { text: 'Jeg _ det også' } },
  'where-do-you': { text: 'Hvor _ du?', form: 'present · jeg', point: 'nb.questions', withObject: { text: 'Hvor _ du det?' } },
  'do-you-friend': { text: 'Hei, _ du her?', english: 'Hi, do you {} here?', form: 'present · jeg', skip: ['reise', 'dra', 'kjøre'], point: 'nb.questions' },

  // Family.
  'is-this': { ...agreeing('Er dette en _?', 'Er dette ei _?', 'Er dette et _?'), english: 'Is this a {}?', nouns: ['count'], point: 'nb.articles', also: [withEn('Er dette EN _?')] },
  'i-have-a': { ...agreeing('Jeg har en _', 'Jeg har ei _', 'Jeg har et _'), point: 'nb.articles', also: [withEn('Jeg har EN _')] },
  'do-you-have': { ...agreeing('Har du en _?', 'Har du ei _?', 'Har du et _?'), english: 'Do you have a {}?', slot: ['thing'], nouns: ['count'], point: 'nb.articles', also: [withEn('Har du EN _?')] },
  'a-please': { ...agreeing('En _, takk', 'Ei _, takk', 'Et _, takk'), nouns: ['count'], point: 'nb.articles', also: [withEn('EN _, takk')] },
  'this-is': { ...the('Dette er _'), point: 'nb.definite' },
  'this-is-my': { ...my('Dette er _ MIN'), point: 'nb.possessive', also: [myFirst('Dette er MIN _')] },
  'this-is-your': { ...theAgreeing('Er dette _ din?', 'Er dette _ di?', 'Er dette _ ditt?'), english: 'Is this your {}?', kind: 'question', point: 'nb.possessive', also: [{ ...agreeing('Er dette din _?', 'Er dette din _?', 'Er dette ditt _?'), form: null, note: 'More formal' }] },
  'this-is-our': { ...theAgreeing('Dette er _ vår', 'Dette er _ vår', 'Dette er _ vårt'), point: 'nb.possessive', also: [{ ...agreeing('Dette er vår _', 'Dette er vår _', 'Dette er vårt _'), form: null, note: 'More formal' }] },

  // At a café.
  'can-i-have': { ...the('Kan jeg få _?'), lesson: 'Use **kan jeg få...?** to ask politely for something. The noun has its ending for "the".\n\n> **Kan jeg få** meny**en**? = Can I have the menu?\n> **Kan jeg få** regning**en**? = Can I have the check?\n\nTo order something, use **en**, **ei** or **et**.\n\n> Kan jeg få **en** kaffe? = Can I have a coffee?', also: [{ text: 'Jeg vil gjerne ha _' }] },
  'want-to': { text: 'Jeg vil _', lesson: '**Jeg vil** means "I want to". The verb after it stays in the infinitive, its basic form, without **å** (to).\n\n> **Jeg vil** spise. = I want to eat.\n> Kari **vil** spise. = Kari wants to eat.\n\nTo be more polite, add **gjerne**.\n\n> Jeg vil **gjerne** bestille. = I\'d like to order.', withObject: { text: 'Jeg vil _ det' }, also: [{ text: 'Jeg har lyst til å _', withObject: { text: 'Jeg har lyst til å _ det' } }, { text: 'Jeg vil gjerne _', withObject: { text: 'Jeg vil gjerne _ det' }, note: 'More polite' }] },
  'can': { text: 'Jeg kan _', lesson: '**Jeg kan** means "I can". The verb after it stays in the infinitive, its basic form, without **å** (to).\n\n> **Jeg kan** hjelpe. = I can help.\n\n**Kan** is the same for everyone.\n\n> Du **kan** hjelpe. = You can help.\n> Vi **kan** hjelpe. = We can help.', withObject: { text: 'Jeg kan _ det' } },
  'like': { text: 'Jeg liker _', nouns: ['mass'], skip: ['jobb'], point: 'nb.like' },
  'dont-like': { text: 'Jeg liker ikke _', nouns: ['mass'], skip: ['jobb', 'influensa'], point: 'nb.ikke' },
  'not-want-to': { text: 'Jeg vil ikke _', point: 'nb.ikke', withObject: { text: 'Jeg vil ikke _ det' }, also: [{ text: 'Jeg har ikke lyst til å _', withObject: { text: 'Jeg har ikke lyst til å _ det' } }] },
  'its-not-the': { ...the('Det er ikke _'), point: 'nb.ikke' },

  // Food shopping.
  'two-of': { ...many('To _, takk'), nouns: ['count'], point: 'nb.plural' },
  'five-of': { ...many('Fem _, takk'), nouns: ['count'], point: 'nb.plural' },
  'these-are': { ...many('Dette er _'), nouns: ['count'], point: 'nb.plural' },
  'like-many': { ...many('Jeg liker _ godt'), nouns: ['count'], point: 'nb.plural', also: [{ text: 'Jeg liker _ veldig godt' }] },
  'there-is-a': { ...agreeing('Det er en _ her', 'Det er ei _ her', 'Det er et _ her'), nouns: ['count'], point: 'nb.det_er', also: [agreeing('Her er det en _', 'Her er det ei _', 'Her er det et _'), { ...agreeing('Det finnes en _ her', 'Det finnes ei _ her', 'Det finnes et _ her'), only: FOUND_IN_TOWN }, withEn('Det er EN _ her')] },
  // Noe goes with what you can't count: penger and kontanter are plurals (ikke noen penger), a view is ikke noen utsikt.
  'there-is-no': { text: 'Det er ikke noe _', nouns: ['mass'], skip: ['penger', 'kontanter', 'utsikt', 'uttale'], point: 'nb.det_er' },
  'how-much': { ...the('Hva koster _?'), lesson: '**Hva koster...?** asks the price of something. The noun has its ending for "the".\n\n> **Hva koster** ost**en**? = How much is the cheese?\n\nIt\'s the same for more than one thing.\n\n> **Hva koster** epl**ene**? = How much are the apples?\n\nIf you\'re pointing at something, use **den**.\n\n> Hva koster **den**? = How much is it?', also: [{ text: 'Hvor mye koster _?' }] },
  'need': { ...the('Jeg trenger _'), lesson: '**Jeg trenger** means "I need". What you need goes right after it.\n\n> **Jeg trenger** nøkkelen. = I need the key.\n> **Jeg trenger** hjelp. = I need help.\n\nFor something you need to do, use **jeg må**.\n\n> **Jeg må** betale. = I need to pay.' },

  // At home.
  'its-in': { ...the('Den er i _'), skip: ['inngang', 'utgang'], point: 'nb.i_paa', also: [{ text: 'Det er i _', note: 'For an et word' }] },
  'on-the-table': { ...the('_ er på bordet'), skip: ['bord'], point: 'nb.i_paa' },
  'under-the-table': { ...the('_ er under bordet'), skip: ['bord'], point: 'nb.i_paa' },
  'have-a-new': { ...agreeing('Jeg har en ny _', 'Jeg har ei ny _', 'Jeg har et nytt _'), point: 'nb.adjectives', also: [agreeing('Jeg har en ny _', 'Jeg har en ny _', 'Jeg har et nytt _')] },
  'the-is-new': { ...theAgreeing('_ er ny', '_ er ny', '_ er nytt'), point: 'nb.adjectives' },

  // Days and time.
  'i-did': { text: 'Jeg _ i går', english: 'I {} yesterday.', form: 'past · jeg', point: 'nb.past', withObject: { text: 'Jeg _ det i går' }, also: [{ text: 'I går _ jeg', withObject: { text: 'I går _ jeg det' } }] },
  'didnt-yesterday': { text: 'Jeg _ ikke i går', form: 'past · jeg', point: 'nb.past', withObject: { text: 'Jeg _ det ikke i går' }, also: [{ text: 'I går _ jeg ikke', withObject: { text: 'I går _ jeg det ikke' } }] },
  'right-now': { text: 'Nå _ jeg', form: 'present · jeg', point: 'nb.word_order', withObject: { text: 'Nå _ jeg det' }, also: [{ text: 'Jeg _ nå', withObject: { text: 'Jeg _ det nå' } }] },
  'every-day': { text: 'Hver dag _ jeg', form: 'present · jeg', point: 'nb.word_order', withObject: { text: 'Hver dag _ jeg det' }, also: [{ text: 'Jeg _ hver dag', withObject: { text: 'Jeg _ det hver dag' } }] },
  'last': { text: 'Forrige _', only: [...WEEKDAYS, 'uke', 'måned', 'helg', 'sommer', 'vinter'], lesson: '**Forrige** means "last" with a day, a week or a month. It never changes, and the noun has no ending.\n\n> **forrige** mandag = last Monday\n> **forrige** uke = last week\n\n"Last year" and "last night" have expressions of their own.\n\n> **i fjor** = last year\n> **i går kveld** = last night\n\nIf you start a sentence with one of these, the verb comes next.\n\n> Forrige uke **jobbet** jeg. = Last week I worked.' },
  'see-you': { text: 'Vi ses på _', only: WEEKDAYS, lesson: '**Vi ses** means "see you". With a day of the week, add **på** (on).\n\n> **Vi ses på** mandag. = See you on Monday.\n\nWith other times, leave out **på**.\n\n> **Vi ses** i morgen. = See you tomorrow.\n> **Vi ses** senere. = See you later.\n\nOn its own, it means "goodbye".\n\n> **Vi ses**! = See you!' },

  // Around town.
  'please-do': { text: '_, er du snill', slot: ['action', 'task'], form: 'imperative · du', point: 'nb.imperative', withObject: { text: '_ det, er du snill' }, also: [{ text: 'Vær så snill å _', form: null, withObject: { text: 'Vær så snill å _ det' } }] },
  'dont': { text: 'Ikke _!', slot: ['action', 'task'], form: 'imperative · du', point: 'nb.imperative', withObject: { text: 'Ikke _ det!' } },
  'where-is': { ...the('Hvor er _?'), lesson: '**Hvor er...?** asks where something is. The noun has its ending for "the".\n\n> **Hvor er** stasjon**en**? = Where is the station?\n> **Hvor er** toalett**et**? = Where is the restroom?\n\nIf you ask a stranger, start politely.\n\n> **Unnskyld**, hvor er banken? = Excuse me, where is the bank?' },
  'go-to': { ...the('Jeg vil dra til _'), skip: NEAR_BY, lesson: '**Jeg vil dra til** means "I want to go to". The noun has its ending for "the".\n\n> Jeg vil **dra til** muse**et**. = I want to go to the museum.\n\n**Dra** is for any trip. **Gå** is for walking.\n\n> Jeg **går** til butikken. = I\'m walking to the store.\n\nA few places have expressions of their own.\n\n> **på skolen** = to school\n> **på jobb** = to work\n> **hjem** = home', also: [{ text: 'Jeg har lyst til å dra til _' }, { text: 'Jeg vil gjerne dra til _', note: 'More polite' }, { text: 'Jeg vil gå til _', skip: ['flyplass', 'øy'], note: 'On foot' }] },
  'get-to': { ...the('Hvordan kommer jeg til _?'), skip: NEAR_BY, lesson: 'Use **hvordan kommer jeg til...?** to ask the way. The noun has its ending for "the".\n\n> **Hvordan kommer jeg til** stasjon**en**? = How do I get to the station?\n\nThe name of a city has no ending.\n\n> Hvordan kommer jeg til **Bergen**? = How do I get to Bergen?' },
  'next-to': { ...the('Det er ved siden av _'), lesson: '**Ved siden av** means "next to". The noun has its ending for "the".\n\n> Det er **ved siden av** bank**en**. = It\'s next to the bank.\n\nTwo more words like it are **bak** (behind) and **foran** (in front of).\n\n> Det er **bak** kirken. = It\'s behind the church.\n> Det er **foran** museet. = It\'s in front of the museum.', also: [{ text: 'Den er ved siden av _', note: 'For an en or ei word' }] },

  // Work.
  'like-to': { text: 'Jeg liker å _', point: 'nb.infinitive', withObject: { text: 'Jeg liker å _ det' } },
  'planning': { text: 'Jeg planlegger å _', point: 'nb.infinitive', withObject: { text: 'Jeg planlegger å _ det' } },
  'ready-to': { text: 'Er du klar til å _?', point: 'nb.infinitive', withObject: { text: 'Er du klar til å _ det?' } },
  'need-to': { text: 'Jeg må _', lesson: '**Jeg må** means "I have to" or "I need to". The verb after it stays in the infinitive, its basic form, without **å** (to).\n\n> **Jeg må** gå. = I have to go.\n\n**Må** is the same for everyone.\n\n> Du **må** gå. = You have to go.\n> Vi **må** gå. = We have to go.', withObject: { text: 'Jeg må _ det' } },
  'work-at': { ...agreeing('Jeg jobber i en _', 'Jeg jobber i ei _', 'Jeg jobber i et _'), nouns: ['count'], lesson: '**Jeg jobber** says where you work. Some places take **i**, and others take **på**.\n\n> Jeg jobber **i** en butikk. = I work at a store.\n> Jeg jobber **på** en skole. = I work at a school.\n> Jeg jobber **på** et sykehus. = I work at a hospital.\n\nTo say what your job is, leave out the word for "a".\n\n> **Jeg er** lærer. = I\'m a teacher.', also: [withEn('Jeg jobber i EN _')] },
  'still': { text: 'Jeg _ fortsatt', form: 'present · jeg', lesson: '**Fortsatt** means "still". It goes after the verb.\n\n> Jeg jobber **fortsatt**. = I\'m still working.\n\nIf the verb has two words, it goes between them.\n\n> Jeg lager **fortsatt** mat. = I\'m still cooking.\n\nFor "not yet", use **ikke ennå**.\n\n> Jeg er **ikke** ferdig **ennå**. = I\'m not finished yet.', withObject: { text: 'Jeg _ det fortsatt' }, also: [{ text: 'Jeg _ ennå', withObject: { text: 'Jeg _ det ennå' } }, { text: 'Jeg _ enda', withObject: { text: 'Jeg _ det enda' } }] },

  // Free time.
  'going-to': { text: 'Jeg skal _', skip: UNPLANNED, point: 'nb.future', withObject: { text: 'Jeg skal _ det' }, also: [{ text: 'Jeg kommer til å _', withObject: { text: 'Jeg kommer til å _ det' }, note: 'For a prediction, not a plan' }] },
  'shall-we': { text: 'Skal vi _?', point: 'nb.future', withObject: { text: 'Skal vi _ det?' } },
  'wont': { text: 'Jeg kommer ikke til å _', point: 'nb.future', later: true, withObject: { text: 'Jeg kommer ikke til å _ det' }, also: [{ text: 'Jeg skal ikke _', skip: UNPLANNED, withObject: { text: 'Jeg skal ikke _ det' }, note: 'When you have decided' }] },
  'think-its': { ...the('Jeg tror at det er _'), point: 'nb.at', also: [{ text: 'Jeg tror det er _' }] },
  'think-ill': { text: 'Jeg tror at jeg skal _', skip: UNPLANNED, point: 'nb.at', withObject: { text: 'Jeg tror at jeg skal _ det' }, also: [{ text: 'Jeg tror jeg skal _', withObject: { text: 'Jeg tror jeg skal _ det' } }] },
  'hope-you': { text: 'Jeg håper at du _', form: 'present · jeg', point: 'nb.at', withObject: { text: 'Jeg håper at du _ det' }, also: [{ text: 'Jeg håper du _', withObject: { text: 'Jeg håper du _ det' } }] },
  'id-like-to': { text: 'Jeg har lyst til å _', lesson: "Use **jeg har lyst til å** for something you feel like doing. The verb after it stays in the infinitive, its basic form.\n\n> **Jeg har lyst til å** danse. = I'd like to dance.\n> **Har du lyst til å** danse? = Would you like to dance?\n\nFor food or a thing, use **lyst på**.\n\n> Jeg har **lyst på** kaffe. = I feel like coffee.", withObject: { text: 'Jeg har lyst til å _ det' }, also: [{ text: 'Jeg vil gjerne _', withObject: { text: 'Jeg vil gjerne _ det' }, note: 'More polite' }] },

  // Friends.
  'help': { ...the('Kan du hjelpe meg med _?'), point: 'nb.object_pronouns' },
  'for-you': { text: 'Jeg skal _ det for deg', point: 'nb.object_pronouns', also: [{ text: 'Jeg _ det for deg', form: 'present · jeg' }] },
  'visit': { ...my('Jeg skal besøke _ MIN'), english: "I'm visiting my {}.", lesson: '**Jeg skal besøke** means "I\'m visiting", for a visit you\'ve planned. **Min** (my) goes after the noun, which has its ending for "the".\n\n> **Jeg skal besøke** bror**en min**. = I\'m visiting my brother.\n> **Jeg skal besøke** bestemor**en min**. = I\'m visiting my grandmother.\n\nIf you\'re already there, use **på besøk**.\n\n> Jeg er **på besøk** hos broren min. = I\'m visiting my brother. (now)', also: [my('Jeg besøker _ MIN'), { ...my('Jeg er på besøk hos _ MIN'), note: "When you're already there" }, myFirst('Jeg skal besøke MIN _')] },
  'miss': { ...my('Jeg savner _ MIN'), english: 'I miss my {}.', lesson: '**Jeg savner** means "I miss". **Min** (my) goes after the noun, which has its ending for "the".\n\n> **Jeg savner** bror**en min**. = I miss my brother.\n> **Jeg savner** deg. = I miss you.\n\nFor a bus or a train, use another verb, **rekke** (to be in time for).\n\n> Jeg **rakk ikke** bussen. = I missed the bus.', also: [myFirst('Jeg savner MIN _')] },
  'go-with': { ...my('Jeg skal dra med _ MIN'), english: "I'm going with my {}.", lesson: '**Jeg skal dra med** means "I\'m going with". **Med** means "with".\n\n> Jeg skal dra **med** søsteren min. = I\'m going with my sister.\n\nAfter **med**, use these words for people.\n\n> Bli **med meg**! = Come with me!\n> Jeg skal dra **med deg**. = I\'m going with you.', also: [my('Jeg drar med _ MIN'), myFirst('Jeg skal dra med MIN _')] },
  'live-with': { ...my('Jeg bor sammen med _ MIN'), english: 'I live with my {}.', lesson: "Use **sammen med** (together with) to say who you live with.\n\n> Jeg bor **sammen med** kjæresten min. = I live with my partner.\n\nIf you live at your parents' home, use **hos**.\n\n> Jeg bor **hos** foreldrene mine. = I live with my parents.\n\nTo say that you live alone, use **alene**.\n\n> Jeg bor **alene**. = I live alone.", also: [my('Jeg bor med _ MIN'), { ...my('Jeg bor hos _ MIN'), only: OWN_HOME, note: "When it's their home" }, myFirst('Jeg bor sammen med MIN _')] },

  // Clothes.
  'take-this': { ...theAgreeing('Jeg tar denne _', 'Jeg tar denne _', 'Jeg tar dette _'), point: 'nb.demonstratives', also: [{ ...theAgreeing('Jeg tar denne _ her', 'Jeg tar denne _ her', 'Jeg tar dette _ her'), note: 'Pointing at it' }] },
  'how-much-that': { ...theAgreeing('Hva koster den _?', 'Hva koster den _?', 'Hva koster det _?'), point: 'nb.demonstratives', also: [theAgreeing('Hvor mye koster den _?', 'Hvor mye koster den _?', 'Hvor mye koster det _?'), { ...theAgreeing('Hva koster den _ der?', 'Hva koster den _ der?', 'Hva koster det _ der?'), note: 'Pointing at it' }] },
  'want-thing': { ...theAgreeing('Vil du ha den nye _?', 'Vil du ha den nye _?', 'Vil du ha det nye _?'), english: 'Do you want the new {}?', slot: ['thing'], point: 'nb.double_definite' },
  'looking-for': { ...theAgreeing('Jeg leter etter den nye _', 'Jeg leter etter den nye _', 'Jeg leter etter det nye _'), english: "I'm looking for the new {}.", point: 'nb.double_definite' },
  'ill-take-it': { ...theAgreeing('_? Jeg tar den', '_? Jeg tar den', '_? Jeg tar det'), point: 'nb.den_det' },
  'dont-have-it': { ...theAgreeing('_? Jeg har den ikke', '_? Jeg har den ikke', '_? Jeg har det ikke'), point: 'nb.den_det' },
  // Favoritten min whatever the word's gender, so no agreeing.
  'favorite': { ...the('_ er favoritten min'), lesson: '**Favoritten min** means "my favorite". It\'s the same for every noun.\n\n> Kjolen er **favoritten min**. = The dress is my favorite.\n> Skjerfet er **favoritten min**. = The scarf is my favorite.\n\nTo say "my favorite color" and the like, join **yndlings-** to the noun.\n\n> **yndlings**fargen min = my favorite color', also: [{ text: '_ er min favoritt' }] },
  'too': { text: 'Den er for _', skip: [...NO_DEGREE, ...OF_PEOPLE], lesson: '**For** before an adjective means "too", as in "too big".\n\n> Den er **for** stor. = It\'s too big.\n\nThe adjective still changes to match the noun.\n\n> Jakken er for **stor**. = The jacket is too big.\n> Skjørtet er for **stort**. = The skirt is too big.\n> Skoene er for **store**. = The shoes are too big.', also: [{ text: 'Det er for _', only: SAME_WITH_DET, note: 'For an et word, or things in general' }] },

  // Weather.
  'its-today': { text: 'Det er _ i dag', point: 'nb.det_regner', names: [{ text: 'kaldt', english: 'cold' }, { text: 'varmt', english: 'warm' }, { text: 'sol', english: 'sunny' }, { text: 'overskyet', english: 'cloudy' }, { text: 'glatt', english: 'slippery' }], also: [{ text: 'I dag er det _' }] },
  'not-feeling': { text: 'Jeg er ikke _', lesson: "Use **jeg er ikke** to say how you don't feel. **Ikke** (not) goes after the verb.\n\n> **Jeg er ikke** sulten. = I'm not hungry.\n\nIn a question, **ikke** goes after the person.\n\n> Er du **ikke** sulten? = Aren't you hungry?" },
  'a-little': { text: 'Jeg er litt _', skip: [...NO_DEGREE, 'klar', 'frisk', 'glad', 'rolig', 'stolt'], lesson: '**Litt** before an adjective means "a little".\n\n> Jeg er **litt** kald. = I\'m a little cold.\n\nIt goes before a noun too.\n\n> **litt** vann = a little water' },
  'so': { text: 'Den er så _!', skip: OF_PEOPLE, lesson: '**Så** before an adjective means "so".\n\n> Den er **så** fin! = It\'s so pretty!\n\nFor the weather, or things in general, use **det**. The adjective then ends in **-t**.\n\n> **Det** er så kald**t**! = It\'s so cold!\n> **Så** fin**t**! = How nice!', also: [{ text: 'Det er så _!', only: SAME_WITH_DET, note: 'For an et word, or things in general' }] },

  // A day in my life. Reflexive's own sentences take only a verb with meg and deg.
  'i-early': { text: 'Jeg _ tidlig', form: 'present · jeg', only: REFLEXIVE, point: 'nb.reflexive' },
  'do-you-early': { text: '_ du tidlig?', form: 'present · jeg', only: REFLEXIVE, point: 'nb.reflexive' },
  'first': { text: 'Først _ jeg', form: 'present · jeg', only: REFLEXIVE, point: 'nb.reflexive', also: [{ text: 'Jeg _ først' }, { text: 'Jeg skal _ først', form: null }] },
  'did-not': { text: 'Jeg _ ikke', form: 'past · jeg', only: REFLEXIVE, point: 'nb.reflexive' },
  'do-you-often': { text: 'Pleier du å _?', english: 'Do you usually {}?', point: 'nb.pleier', withObject: { text: 'Pleier du å _ det?' } },
  'before-bed': { text: 'Jeg pleier å _ før jeg legger meg', english: 'I usually {} before bed.', point: 'nb.pleier', withObject: { text: 'Jeg pleier å _ det før jeg legger meg' } },
  'used-to': { text: 'Jeg pleide å _', point: 'nb.pleier', later: true, withObject: { text: 'Jeg pleide å _ det' } },
  'dont-have-to': { text: 'Du trenger ikke å _', lesson: '**Du trenger ikke å** means "you don\'t have to". The verb after it stays in the infinitive, its basic form.\n\n> **Du trenger ikke å** vente. = You don\'t have to wait.\n\nPeople often leave out **å**.\n\n> **Du trenger ikke** vente. = You don\'t have to wait.\n\n**Du må ikke** is different: it says that something isn\'t allowed.\n\n> **Du må ikke** røyke her. = You must not smoke here.', withObject: { text: 'Du trenger ikke å _ det' }, also: [{ text: 'Du trenger ikke _', withObject: { text: 'Du trenger ikke _ det' } }] },

  // Cooking.
  'one-must': { text: 'Man må _', point: 'nb.man', withObject: { text: 'Man må _ det' }, also: [{ text: 'Du må _', withObject: { text: 'Du må _ det' }, note: 'To one person, or in conversation' }] },
  'can-here': { text: 'Her kan man _', point: 'nb.man', withObject: { text: 'Her kan man _ det' }, also: [{ text: 'Man kan _ her', withObject: { text: 'Man kan _ det her' } }, { text: 'Her kan du _', withObject: { text: 'Her kan du _ det' }, note: 'To one person, or in conversation' }, { text: 'Du kan _ her', withObject: { text: 'Du kan _ det her' }, note: 'To one person, or in conversation' }] },
  'cant-here': { text: 'Her kan man ikke _', point: 'nb.man', withObject: { text: 'Her kan man ikke _ det' }, also: [{ text: 'Man kan ikke _ her', withObject: { text: 'Man kan ikke _ det her' } }, { text: 'Her kan du ikke _', withObject: { text: 'Her kan du ikke _ det' }, note: 'To one person, or in conversation' }, { text: 'Du kan ikke _ her', withObject: { text: 'Du kan ikke _ det her' }, note: 'To one person, or in conversation' }] },
  'craving': { text: 'Jeg har lyst på _', nouns: ['mass'], lesson: "Use **jeg har lyst på** for something you feel like eating or drinking.\n\n> **Jeg har lyst på** kaffe. = I'm craving coffee.\n> **Jeg har lyst på** et eple. = I'm craving an apple.\n\nFor something you feel like doing, use **lyst til å**.\n\n> Jeg har **lyst til å** danse. = I feel like dancing." },
  'allergic': { ...many('Jeg er allergisk mot _'), nouns: ['count'], lesson: '**Jeg er allergisk mot** means "I\'m allergic to". There\'s no word for "the" before the noun, and no ending for it either.\n\n> **Jeg er allergisk mot** nøtter. = I\'m allergic to nuts.\n> **Jeg er allergisk mot** melk. = I\'m allergic to milk.\n\nYou can also use **jeg tåler ikke**.\n\n> **Jeg tåler ikke** nøtter. = I can\'t have nuts.', also: [{ text: 'Jeg tåler ikke _', skip: ANIMALS }] },
  'pass-me': { ...the('Kan du gi meg _?'), lesson: 'Use **kan du gi meg...?** to ask someone to hand you something. The noun has its ending for "the".\n\n> **Kan du gi meg** salt**et**? = Could you pass me the salt?\n\nAt the table, people also use **sende**.\n\n> Kan du **sende** meg saltet? = Could you pass me the salt?', also: [{ text: 'Kunne du gi meg _?', note: 'More polite' }, { text: 'Kan du sende meg _?', only: ON_THE_TABLE, note: 'At a table' }] },

  // Getting around.
  'so-i-can': { text: 'Jeg sparer penger for å _', point: 'nb.for_aa', withObject: { text: 'Jeg sparer penger for å _ det' }, also: [{ text: 'Jeg sparer for å _', withObject: { text: 'Jeg sparer for å _ det' } }] },
  'how-long': { ...the('Hvor lang tid tar det å komme til _?'), skip: NEAR_BY, lesson: 'Use **hvor lang tid tar det å komme til...?** to ask how long a trip takes. The noun has its ending for "the".\n\n> **Hvor lang tid tar det å komme til** flyplass**en**? = How long does it take to get to the airport?\n\nThe answer starts with **det tar**.\n\n> **Det tar** en time. = It takes an hour.' },
  'dont-forget': { ...the('Ikke glem _'), lesson: 'Use **ikke glem** to tell someone not to forget something. The noun has its ending for "the".\n\n> **Ikke glem** pass**et**. = Don\'t forget the passport.\n\nFor something to do, use **å** and a verb.\n\n> Ikke glem **å ringe**. = Don\'t forget to call.', also: [{ text: 'Glem ikke _', note: 'More formal' }] },
  'bus-goes-to': { ...the('Går denne bussen til _?'), lesson: 'Use **går denne bussen til...?** to check where a bus is going. The verb is **gå**, the same as for walking.\n\n> **Går denne bussen til** flyplassen? = Does this bus go to the airport?\n> **Går dette toget til** Bergen? = Does this train go to Bergen?\n\n**Går** is also for when it leaves.\n\n> Når **går** bussen? = When does the bus leave?' },
  'thanks-for-the': { ...the('Takk for _'), lesson: '**Takk for** means "thank you for". The noun has its ending for "the".\n\n> **Takk for** hjelp**en**. = Thank you for the help.\n> **Takk for** tur**en**. = Thank you for the trip.\n\nPeople say some of these all the time.\n\n> **Takk for** maten. = Thanks for the food. (after a meal)\n> **Takk for** i dag. = Thanks for today. (after a class or a day at work)\n> **Takk for** sist. = Thanks for last time. (when you meet again)' },

  // On vacation.
  'have-done': { text: 'Jeg har allerede _', form: 'perfect · participle', point: 'nb.perfect', withObject: { text: 'Jeg har allerede _ det' } },
  'i-have': { text: 'Jeg har _', form: 'perfect · participle', point: 'nb.perfect', withObject: { text: 'Jeg har _ det' } },
  'ever': { text: 'Har du noen gang _?', form: 'perfect · participle', point: 'nb.perfect', withObject: { text: 'Har du noen gang _ det?' } },
  'most': { text: 'Det er den _ stranden', english: "That's the {} beach.", point: 'nb.superlative', names: [{ text: 'største', english: 'big' }, { text: 'minste', english: 'small' }, { text: 'fineste', english: 'nice' }, { text: 'beste', english: 'good' }] },
  'like-most': { text: 'Jeg liker _ best', nouns: ['mass'], point: 'nb.superlative' },
  'been-to': { text: 'Har du noen gang vært i _?', nouns: ['name'], lesson: 'Use **har du noen gang vært i...?** to ask whether someone has ever been to a place.\n\n> **Har du noen gang vært i** Bergen? = Have you ever been to Bergen?\n> Nei, **aldri**. = No, never.\n\nIslands, and some towns away from the coast, take **på** in place of **i**.\n\n> **på** Svalbard = in Svalbard\n> **på** Lillehammer = in Lillehammer' },

  // Health.
  'hurts': { ...the('Jeg har vondt i _'), point: 'nb.vondt' },
  'hurt-many': { text: 'Jeg har vondt i _', commonNouns: true, form: 'definite · plural', inflect: 'plural', point: 'nb.vondt' },
  'since': { text: 'Siden _', only: WEEKDAYS, lesson: '**Siden** before a day or a time means "since".\n\n> **siden** mandag = since Monday\n> **siden** i går = since yesterday\n\nAfter an amount of time, it means "ago".\n\n> for to dager **siden** = two days ago\n\nTo say how long something has gone on, use **i**.\n\n> Jeg har vært syk **i** to dager. = I\'ve been sick for two days.' },
  'should': { text: 'Du bør _', lesson: 'Use **du bør** to give advice. The verb after it stays in the infinitive, its basic form, without **å** (to).\n\n> **Du bør** hvile. = You should rest.\n\n**Du burde** is a little softer.\n\n> **Du burde** hvile. = You ought to rest.', withObject: { text: 'Du bør _ det' }, also: [{ text: 'Du burde _', withObject: { text: 'Du burde _ det' }, note: 'A little softer' }] },
  'feel': { text: 'Jeg føler meg _', lesson: '**Jeg føler meg** means "I feel". The adjective goes right after it.\n\n> **Jeg føler meg** syk. = I feel sick.\n> **Jeg føler meg** bedre. = I feel better.\n\nFor being hungry, thirsty or cold, use **jeg er**.\n\n> **Jeg er** sulten. = I\'m hungry.', skip: ['sulten', 'tørst', 'kald'] },

  // Animals and nature.
  'that-i-like': { ...the('_ som jeg liker'), point: 'nb.som', also: [{ text: '_ jeg liker' }] },
  'afraid-of': { ...many('Jeg er redd for _'), slot: ['thing'], nouns: ['count'], lesson: '**Redd for** means "afraid of".\n\n> Jeg er **redd for** slanger. = I\'m afraid of snakes.\n> Jeg er **redd**. = I\'m afraid.\n\nBefore a verb, add **å**.\n\n> Jeg er redd for **å** fly. = I\'m afraid of flying.' },
  'hate': { ...many('Jeg hater _'), nouns: ['count'], slot: ['food', 'thing'], lesson: '**Jeg hater** means "I hate". When you mean something in general, there\'s no word for "the", and no ending for it either.\n\n> **Jeg hater** mygg. = I hate mosquitoes.\n> **Jeg hater** edderkopper. = I hate spiders.\n\nIt\'s a strong word. For something milder, use **jeg liker ikke**.\n\n> **Jeg liker ikke** edderkopper. = I don\'t like spiders.' },

  // Feelings.
  'because-must': { text: 'Jeg blir fordi jeg må _', point: 'nb.fordi', withObject: { text: 'Jeg blir fordi jeg må _ det' } },
  'tired-because': { text: 'Jeg er sliten fordi jeg _', form: 'past · jeg', point: 'nb.fordi', withObject: { text: 'Jeg er sliten fordi jeg _ det' } },
  'very': { text: 'Jeg er veldig _', skip: NO_DEGREE, lesson: '**Veldig** before an adjective means "very".\n\n> Jeg er **veldig** glad. = I\'m very happy.\n\nWith a verb, add **godt**.\n\n> Jeg liker det **veldig godt**. = I like it very much.' },
  'why-are-you': { text: 'Hvorfor er du _?', lesson: '**Hvorfor** means "why". The verb comes right after it.\n\n> **Hvorfor er** du trist? = Why are you sad?\n\nTo answer, start with **fordi** (because).\n\n> **Fordi** jeg må dra. = Because I have to go.' },
  'worried': { ...my('Jeg er bekymret for _ MIN'), english: "I'm worried about my {}.", lesson: '**Bekymret for** means "worried about". **Min** (my) goes after the noun, which has its ending for "the".\n\n> Jeg er **bekymret for** mor**en min**. = I\'m worried about my mother.\n> Jeg er **bekymret for** deg. = I\'m worried about you.\n\nTo tell someone not to worry, use one of these.\n\n> **Slapp av!** = Relax!\n> **Ikke vær bekymret**. = Don\'t be worried.', also: [myFirst('Jeg er bekymret for MIN _')] },
  'proud-of': { ...my('Jeg er stolt av _ MIN'), english: "I'm proud of my {}.", lesson: '**Stolt av** means "proud of". **Min** (my) goes after the noun, which has its ending for "the".\n\n> Jeg er **stolt av** datter**en min**. = I\'m proud of my daughter.\n> Jeg er **stolt av** deg. = I\'m proud of you.\n\nFor something a person did, add **at** (that).\n\n> Jeg er stolt av **at** jeg klarte det. = I\'m proud that I did it.', also: [myFirst('Jeg er stolt av MIN _')] },

  // Describing people.
  'more': { text: 'Han er _ enn meg', english: "He's {} than me.", point: 'nb.comparative', names: [{ text: 'høyere', english: 'tall' }, { text: 'eldre', english: 'old' }, { text: 'yngre', english: 'young' }, { text: 'sterkere', english: 'strong' }] },
  'like-more': { text: 'Jeg liker _ bedre enn kaffe', nouns: ['mass'], skip: ['kaffe', 'en kaffe'], point: 'nb.comparative' },
  'not-very': { text: 'Den er ikke så _', skip: [...NO_DEGREE, ...OF_PEOPLE], lesson: '**Ikke så** means "not very". It\'s a softer way to say what something isn\'t.\n\n> Den er **ikke så** dyr. = It\'s not very expensive.\n\nFor a person, use **han** or **hun**.\n\n> **Han** er ikke så høy. = He\'s not very tall.\n\n**Det var ikke så bra** (it wasn\'t very good) can mean that something was bad.', also: [{ text: 'Den er ikke veldig _' }, { text: 'Det er ikke så _', only: SAME_WITH_DET, note: 'For an et word, or things in general' }] },
  'trust': { ...my('Jeg stoler på _ MIN'), english: 'I trust my {}.', lesson: '**Jeg stoler på** means "I trust". You always need **på**, though English has no word for it.\n\n> **Jeg stoler på** venninnen min. = I trust my friend.\n> **Jeg stoler på** deg. = I trust you.', also: [myFirst('Jeg stoler på MIN _')] },
  'you-look': { text: 'Du ser _ ut', lesson: '**Se ut** means "to look", as in "you look happy". The adjective goes between the two words.\n\n> Du **ser** glad **ut**. = You look happy.\n> Du **ser** trøtt **ut**. = You look tired.\n\nTo say that someone looks like another person, use **ligne på**.\n\n> Du **ligner på** broren din. = You look like your brother.' },

  // Telling a story.
  'while-i': { text: 'Noen ringte da jeg _', english: 'Someone called when I was {}.', form: 'past · jeg', point: 'nb.da', withObject: { text: 'Noen ringte da jeg _ det' }, also: [{ text: 'Noen ringte mens jeg _', withObject: { text: 'Noen ringte mens jeg _ det' } }] },
  'i-had': { text: 'Jeg hadde _', form: 'perfect · participle', point: 'nb.pluperfect', withObject: { text: 'Jeg hadde _ det' } },
  'just': { text: 'Jeg har nettopp _', form: 'perfect · participle', lesson: '**Nettopp** means "just", for something that happened a moment ago. It goes between **har** and the other verb.\n\n> Jeg har **nettopp** spist. = I\'ve just eaten.\n\nWhen "just" means "only", use **bare**.\n\n> Jeg har **bare** en. = I just have one.', withObject: { text: 'Jeg har nettopp _ det' } },
  'forgot-to': { text: 'Jeg glemte å _', lesson: '**Jeg glemte å** means "I forgot to". The verb after it stays in the infinitive, its basic form.\n\n> **Jeg glemte å** betale. = I forgot to pay.\n\nFor a thing you left somewhere, use **glemte igjen**.\n\n> Jeg **glemte igjen** paraplyen. = I left my umbrella behind.\n\nTo remind someone of something, use **husk**.\n\n> **Husk** å ringe! = Remember to call!', withObject: { text: 'Jeg glemte å _ det' } },

  // Celebrations.
  'want-you-to': { text: 'Jeg vil at du skal _', point: 'nb.vil_at', withObject: { text: 'Jeg vil at du skal _ det' }, also: [{ text: 'Jeg vil gjerne at du skal _', withObject: { text: 'Jeg vil gjerne at du skal _ det' }, note: 'More polite' }] },
  'wish-you': { text: 'Jeg ønsker deg _', nouns: ['mass'], lesson: '**Jeg ønsker deg** means "I wish you". There\'s no word for "the" or "a" before what you wish.\n\n> **Jeg ønsker deg** lykke. = I wish you happiness.\n\nTwo wishes have expressions of their own.\n\n> **Lykke til!** = Good luck!\n> **Gratulerer med dagen!** = Happy birthday!' },

  // Plans and wishes.
  'if-time': { text: 'Hvis du har tid, kan vi _', point: 'nb.hvis', withObject: { text: 'Hvis du har tid, kan vi _ det' } },
  'if-tell': { text: 'Hvis jeg _, sier jeg fra', form: 'present · jeg', point: 'nb.hvis', withObject: { text: 'Hvis jeg _ det, sier jeg fra' }, also: [{ text: 'Hvis jeg _, skal jeg si fra', withObject: { text: 'Hvis jeg _ det, skal jeg si fra' } }] },
  'would': { text: 'Hvis jeg var deg, ville jeg _', english: 'If I were you, I would {}.', point: 'nb.ville', withObject: { text: 'Hvis jeg var deg, ville jeg _ det' } },
  'might': { text: 'Jeg skal kanskje _', skip: UNPLANNED, lesson: 'Norwegian has no single word for "might". Use **skal** with **kanskje** (maybe).\n\n> Jeg **skal kanskje** flytte. = I might move.\n\nYou can also start with **kanskje**.\n\n> **Kanskje** jeg flytter. = Maybe I\'ll move.', withObject: { text: 'Jeg skal kanskje _ det' }, also: [{ text: 'Kanskje jeg _', form: 'present · jeg', withObject: { text: 'Kanskje jeg _ det' } }, { text: 'Kanskje _ jeg', form: 'present · jeg', withObject: { text: 'Kanskje _ jeg det' } }] },

  // Learning Norwegian.
  'could-you': { text: 'Kunne du _?', lesson: 'Use **kunne du...?** to ask someone politely to do something. The verb after it stays in the infinitive, its basic form, without **å** (to).\n\n> **Kunne du** gjenta det? = Could you repeat that?\n\nWith friends, **kan du** is polite enough.\n\n> **Kan du** gjenta det? = Can you repeat that?\n\nTo be extra polite, add **være så snill å**.\n\n> Kunne du **være så snill å** vente? = Could you please wait?', withObject: { text: 'Kunne du _ det?' }, also: [{ text: 'Kan du _?', withObject: { text: 'Kan du _ det?' }, note: 'With friends' }, { text: 'Kunne du være så snill å _?', withObject: { text: 'Kunne du være så snill å _ det?' }, note: 'More polite' }] },
  'what-means': { text: 'Hva betyr «_»?', lesson: '**Hva betyr...?** asks what a word means.\n\n> **Hva betyr** «kos»? = What does "kos" mean?\n\nTo ask how to say something, use **hvordan sier man**.\n\n> **Hvordan sier man** «thank you» på norsk? = How do you say "thank you" in Norwegian?' },
};
