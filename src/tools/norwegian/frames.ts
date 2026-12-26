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
    lesson: '**Jeg heter** gives your name: **Jeg heter Kari**. It is one word for "am called". **Navnet mitt er Kari** is the same, but people seldom say it.\n\nTo ask, say **Hva heter du?**\n\nThe names here are examples. Say your own too.',
    names: [{ text: 'Kari' }, { text: 'Lars' }, { text: 'Ingrid' }, { text: 'Ole' }, { text: 'Nora' }],
    also: [{ text: 'Navnet mitt er _', note: 'People seldom say it' }],
  },
  'im-from': { text: 'Jeg er fra _', nouns: ['name'], lesson: '**Jeg er fra** says where you are from: **Jeg er fra Canada**. **Jeg kommer fra Canada** means the same.\n\nTo ask, say **Hvor kommer du fra?**, with **fra** at the end, as English has "from".', also: [{ text: 'Jeg kommer fra _' }] },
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
  'can-i-have': { ...the('Kan jeg få _?'), lesson: '**Kan jeg få...?** politely asks for something, word for word "can I get": **Kan jeg få menyen?**, **Kan jeg få regningen?**\n\nTo order, name it with **en**, **ei** or **et**: **Kan jeg få en kaffe?**', also: [{ text: 'Jeg vil gjerne ha _' }] },
  'want-to': { text: 'Jeg vil _', lesson: 'After **vil**, the next verb stays in its infinitive with no **å** (**Jeg vil spise**). **Vil** is the same for everyone.\n\nTo sound more polite, add **gjerne**: **Jeg vil gjerne bestille**, "I\'d like to order".', withObject: { text: 'Jeg vil _ det' }, also: [{ text: 'Jeg har lyst til å _', withObject: { text: 'Jeg har lyst til å _ det' } }, { text: 'Jeg vil gjerne _', withObject: { text: 'Jeg vil gjerne _ det' }, note: 'More polite' }] },
  'can': { text: 'Jeg kan _', lesson: 'After **kan**, the next verb stays in its infinitive with no **å** (**Jeg kan hjelpe**).\n\nNorwegian verbs do not change with who is speaking: **kan** is the same for everyone.', withObject: { text: 'Jeg kan _ det' } },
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
  'how-much': { ...the('Hva koster _?'), lesson: '**Hva koster...?** asks a price, word for word "what costs": **Hva koster osten?** The noun takes its ending for "the".\n\nIt is the same for more than one: **Hva koster eplene?** When you point at it, say **Hva koster den?**', also: [{ text: 'Hvor mye koster _?' }] },
  'need': { ...the('Jeg trenger _'), lesson: '**Jeg trenger** is "I need", and what you need follows it: **Jeg trenger nøkkelen**, **Jeg trenger hjelp**.\n\nFor something you need to do, say **Jeg må**: **Jeg må betale**.' },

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
  'last': { text: 'Forrige _', only: [...WEEKDAYS, 'uke', 'måned', 'helg', 'sommer', 'vinter'], lesson: '**Forrige** is "last" with a day, a week or a month, and it never changes: **forrige mandag**, **forrige uke**. The noun has no ending.\n\nLast year is a word of its own, **i fjor**, and last night is **i går kveld**. After any of them the verb comes next: **Forrige uke jobbet jeg**, "Last week I worked".' },
  'see-you': { text: 'Vi ses på _', only: WEEKDAYS, lesson: '**Vi ses** is "see you", word for word "we see each other", and a day takes **på**: **Vi ses på mandag**.\n\nWith other times there is no **på**: **Vi ses i morgen**, **Vi ses senere**. On its own, **Vi ses!** says goodbye.' },

  // Around town.
  'please-do': { text: '_, er du snill', slot: ['action', 'task'], form: 'imperative · du', point: 'nb.imperative', withObject: { text: '_ det, er du snill' }, also: [{ text: 'Vær så snill å _', form: null, withObject: { text: 'Vær så snill å _ det' } }] },
  'dont': { text: 'Ikke _!', slot: ['action', 'task'], form: 'imperative · du', point: 'nb.imperative', withObject: { text: 'Ikke _ det!' } },
  'where-is': { ...the('Hvor er _?'), lesson: '**Hvor er...?** asks where something is, and the noun takes its ending for "the": **Hvor er stasjonen?**, **Hvor er toalettet?**\n\nTo a stranger, start with **unnskyld**: **Unnskyld, hvor er banken?**' },
  'go-to': { ...the('Jeg vil dra til _'), skip: NEAR_BY, lesson: '**Dra til** is "go to", for any trip that isn\'t only on foot: **Jeg vil dra til museet**. **Gå** is walking: **Jeg går til butikken**.\n\nFor going to school, to work and home, the words are fixed: **på skolen**, **på jobb**, **hjem**.', also: [{ text: 'Jeg har lyst til å dra til _' }, { text: 'Jeg vil gjerne dra til _', note: 'More polite' }, { text: 'Jeg vil gå til _', skip: ['flyplass', 'øy'], note: 'On foot' }] },
  'get-to': { ...the('Hvordan kommer jeg til _?'), skip: NEAR_BY, lesson: '**Hvordan kommer jeg til...?** asks the way, word for word "how come I to?": **Hvordan kommer jeg til stasjonen?**\n\nA city has no ending: **Hvordan kommer jeg til Bergen?**' },
  'next-to': { ...the('Det er ved siden av _'), lesson: '**Ved siden av** is "next to", word for word "by the side of": **Det er ved siden av banken**.\n\n**Bak** is "behind" and **foran** is "in front of": **bak kirken**, **foran museet**.', also: [{ text: 'Den er ved siden av _', note: 'For an en or ei word' }] },

  // Work.
  'like-to': { text: 'Jeg liker å _', point: 'nb.infinitive', withObject: { text: 'Jeg liker å _ det' } },
  'planning': { text: 'Jeg planlegger å _', point: 'nb.infinitive', withObject: { text: 'Jeg planlegger å _ det' } },
  'ready-to': { text: 'Er du klar til å _?', point: 'nb.infinitive', withObject: { text: 'Er du klar til å _ det?' } },
  'need-to': { text: 'Jeg må _', lesson: 'After **må**, the next verb stays in its infinitive with no **å** (**Jeg må gå**). **Må** is the same for everyone.', withObject: { text: 'Jeg må _ det' } },
  'work-at': { ...agreeing('Jeg jobber i en _', 'Jeg jobber i ei _', 'Jeg jobber i et _'), nouns: ['count'], lesson: '**Jeg jobber** says where you work, with **i** for some places and **på** for others: **Jeg jobber i en butikk**, but **Jeg jobber på en skole**, **på et sykehus**, **på et kontor**.\n\nTo say what you do, there is no word for "a": **Jeg er lærer**.', also: [withEn('Jeg jobber i EN _')] },
  'still': { text: 'Jeg _ fortsatt', form: 'present · jeg', lesson: '**Fortsatt** is "still", and it goes after the verb: **Jeg jobber fortsatt**. A verb of two words has it in between: **Jeg lager fortsatt mat**.\n\n**Ennå** and **enda** mean the same. "Not yet" is **ikke ennå**.', withObject: { text: 'Jeg _ det fortsatt' }, also: [{ text: 'Jeg _ ennå', withObject: { text: 'Jeg _ det ennå' } }, { text: 'Jeg _ enda', withObject: { text: 'Jeg _ det enda' } }] },

  // Free time.
  'going-to': { text: 'Jeg skal _', skip: UNPLANNED, point: 'nb.future', withObject: { text: 'Jeg skal _ det' }, also: [{ text: 'Jeg kommer til å _', withObject: { text: 'Jeg kommer til å _ det' }, note: 'For a prediction, not a plan' }] },
  'shall-we': { text: 'Skal vi _?', point: 'nb.future', withObject: { text: 'Skal vi _ det?' } },
  'wont': { text: 'Jeg kommer ikke til å _', point: 'nb.future', later: true, withObject: { text: 'Jeg kommer ikke til å _ det' }, also: [{ text: 'Jeg skal ikke _', skip: UNPLANNED, withObject: { text: 'Jeg skal ikke _ det' }, note: 'When you have decided' }] },
  'think-its': { ...the('Jeg tror at det er _'), point: 'nb.at', also: [{ text: 'Jeg tror det er _' }] },
  'think-ill': { text: 'Jeg tror at jeg skal _', skip: UNPLANNED, point: 'nb.at', withObject: { text: 'Jeg tror at jeg skal _ det' }, also: [{ text: 'Jeg tror jeg skal _', withObject: { text: 'Jeg tror jeg skal _ det' } }] },
  'hope-you': { text: 'Jeg håper at du _', form: 'present · jeg', point: 'nb.at', withObject: { text: 'Jeg håper at du _ det' }, also: [{ text: 'Jeg håper du _', withObject: { text: 'Jeg håper du _ det' } }] },
  'id-like-to': { text: 'Jeg har lyst til å _', lesson: '**Jeg har lyst til å** says what you feel like doing: **Jeg har lyst til å danse**, "I\'d like to dance". **Lyst** on its own is "desire".\n\nFor food or a thing, it is **lyst på**: **Jeg har lyst på kaffe**. To ask, say **Har du lyst til å...?**', withObject: { text: 'Jeg har lyst til å _ det' }, also: [{ text: 'Jeg vil gjerne _', withObject: { text: 'Jeg vil gjerne _ det' }, note: 'More polite' }] },

  // Friends.
  'help': { ...the('Kan du hjelpe meg med _?'), point: 'nb.object_pronouns' },
  'for-you': { text: 'Jeg skal _ det for deg', point: 'nb.object_pronouns', also: [{ text: 'Jeg _ det for deg', form: 'present · jeg' }] },
  'visit': { ...my('Jeg skal besøke _ MIN'), english: "I'm visiting my {}.", lesson: '**Besøke** is "to visit": **Jeg skal besøke bestemoren min**. With **skal** it is a plan, and that is how Norwegian says "I\'m visiting" of a visit to come.\n\nTo be there already is **på besøk**: **Jeg er på besøk hos broren min**.', also: [my('Jeg besøker _ MIN'), { ...my('Jeg er på besøk hos _ MIN'), note: "When you're already there" }, myFirst('Jeg skal besøke MIN _')] },
  'miss': { ...my('Jeg savner _ MIN'), english: 'I miss my {}.', lesson: '**Savne** is "to miss" someone or something: **Jeg savner broren min**, **Jeg savner deg**.\n\nIt isn\'t for a bus or a train. Missing one of those is **ikke rekke**: **Jeg rakk ikke bussen**.', also: [myFirst('Jeg savner MIN _')] },
  'go-with': { ...my('Jeg skal dra med _ MIN'), english: "I'm going with my {}.", lesson: '**Med** is "with": **Jeg skal dra med søsteren min**. After it, the words for people are **meg**, **deg**, **ham** and **henne**: **Bli med meg!**, "Come with me!"', also: [my('Jeg drar med _ MIN'), myFirst('Jeg skal dra med MIN _')] },
  'live-with': { ...my('Jeg bor sammen med _ MIN'), english: 'I live with my {}.', lesson: '**Sammen med** is "together with", and it says who you live with: **Jeg bor sammen med kjæresten min**.\n\nWith your parents, people say **hos**, "at the home of": **Jeg bor hos foreldrene mine**. To live alone is **alene**: **Jeg bor alene**.', also: [my('Jeg bor med _ MIN'), { ...my('Jeg bor hos _ MIN'), only: OWN_HOME, note: "When it's their home" }, myFirst('Jeg bor sammen med MIN _')] },

  // Clothes.
  'take-this': { ...theAgreeing('Jeg tar denne _', 'Jeg tar denne _', 'Jeg tar dette _'), point: 'nb.demonstratives', also: [{ ...theAgreeing('Jeg tar denne _ her', 'Jeg tar denne _ her', 'Jeg tar dette _ her'), note: 'Pointing at it' }] },
  'how-much-that': { ...theAgreeing('Hva koster den _?', 'Hva koster den _?', 'Hva koster det _?'), point: 'nb.demonstratives', also: [theAgreeing('Hvor mye koster den _?', 'Hvor mye koster den _?', 'Hvor mye koster det _?'), { ...theAgreeing('Hva koster den _ der?', 'Hva koster den _ der?', 'Hva koster det _ der?'), note: 'Pointing at it' }] },
  'want-thing': { ...theAgreeing('Vil du ha den nye _?', 'Vil du ha den nye _?', 'Vil du ha det nye _?'), english: 'Do you want the new {}?', slot: ['thing'], point: 'nb.double_definite' },
  'looking-for': { ...theAgreeing('Jeg leter etter den nye _', 'Jeg leter etter den nye _', 'Jeg leter etter det nye _'), english: "I'm looking for the new {}.", point: 'nb.double_definite' },
  'ill-take-it': { ...theAgreeing('_? Jeg tar den', '_? Jeg tar den', '_? Jeg tar det'), point: 'nb.den_det' },
  'dont-have-it': { ...theAgreeing('_? Jeg har den ikke', '_? Jeg har den ikke', '_? Jeg har det ikke'), point: 'nb.den_det' },
  // Favoritten min whatever the word's gender, so no agreeing.
  'favorite': { ...the('_ er favoritten min'), lesson: '**Favoritten min** is "my favorite", with **min** after the noun, and it is the same for anything: **Kjolen er favoritten min**, **Skjerfet er favoritten min**.\n\nBefore another word it joins on: **yndlingsfargen min** or **favorittfargen min**, "my favorite color".', also: [{ text: '_ er min favoritt' }] },
  'too': { text: 'Den er for _', skip: [...NO_DEGREE, ...OF_PEOPLE], lesson: '**For** before a describing word is "too": **Den er for stor**, "It\'s too big".\n\nThe describing word still matches the thing: **Jakken er for stor**, **Skjørtet er for stort**, **Skoene er for store**.', also: [{ text: 'Det er for _', only: SAME_WITH_DET, note: 'For an et word, or things in general' }] },

  // Weather.
  'its-today': { text: 'Det er _ i dag', point: 'nb.det_regner', names: [{ text: 'kaldt', english: 'cold' }, { text: 'varmt', english: 'warm' }, { text: 'sol', english: 'sunny' }, { text: 'overskyet', english: 'cloudy' }, { text: 'glatt', english: 'slippery' }], also: [{ text: 'I dag er det _' }] },
  'not-feeling': { text: 'Jeg er ikke _', lesson: '**Jeg er ikke** says how you don\'t feel, with **ikke** after the verb: **Jeg er ikke sulten**, "I\'m not hungry".\n\nIn a question, **ikke** goes after the person: **Er du ikke sulten?**' },
  'a-little': { text: 'Jeg er litt _', skip: [...NO_DEGREE, 'klar', 'frisk', 'glad', 'rolig', 'stolt'], lesson: '**Litt** is "a little", before a describing word: **Jeg er litt kald**, "I\'m a little cold".\n\nWith a thing it needs nothing else: **litt vann**, "a little water".' },
  'so': { text: 'Den er så _!', skip: OF_PEOPLE, lesson: '**Så** before a describing word is "so", as in English: **Den er så fin!** Of the weather, or of things in general, say **det** and add **-t**: **Det er så kaldt!**\n\n"How nice!" is **Så fint!**', also: [{ text: 'Det er så _!', only: SAME_WITH_DET, note: 'For an et word, or things in general' }] },

  // A day in my life. Reflexive's own sentences take only a verb with meg and deg.
  'i-early': { text: 'Jeg _ tidlig', form: 'present · jeg', only: REFLEXIVE, point: 'nb.reflexive' },
  'do-you-early': { text: '_ du tidlig?', form: 'present · jeg', only: REFLEXIVE, point: 'nb.reflexive' },
  'first': { text: 'Først _ jeg', form: 'present · jeg', only: REFLEXIVE, point: 'nb.reflexive', also: [{ text: 'Jeg _ først' }, { text: 'Jeg skal _ først', form: null }] },
  'did-not': { text: 'Jeg _ ikke', form: 'past · jeg', only: REFLEXIVE, point: 'nb.reflexive' },
  'do-you-often': { text: 'Pleier du å _?', english: 'Do you usually {}?', point: 'nb.pleier', withObject: { text: 'Pleier du å _ det?' } },
  'before-bed': { text: 'Jeg pleier å _ før jeg legger meg', english: 'I usually {} before bed.', point: 'nb.pleier', withObject: { text: 'Jeg pleier å _ det før jeg legger meg' } },
  'used-to': { text: 'Jeg pleide å _', point: 'nb.pleier', later: true, withObject: { text: 'Jeg pleide å _ det' } },
  'dont-have-to': { text: 'Du trenger ikke å _', lesson: '**Du trenger ikke å** is "you don\'t have to": **Du trenger ikke å vente**. The **å** is often left out: **Du trenger ikke vente**.\n\nIt doesn\'t forbid anything. "You mustn\'t" is **Du må ikke**: **Du må ikke røyke her**.', withObject: { text: 'Du trenger ikke å _ det' }, also: [{ text: 'Du trenger ikke _', withObject: { text: 'Du trenger ikke _ det' } }] },

  // Cooking.
  'one-must': { text: 'Man må _', point: 'nb.man', withObject: { text: 'Man må _ det' }, also: [{ text: 'Du må _', withObject: { text: 'Du må _ det' }, note: 'To one person, or in conversation' }] },
  'can-here': { text: 'Her kan man _', point: 'nb.man', withObject: { text: 'Her kan man _ det' }, also: [{ text: 'Man kan _ her', withObject: { text: 'Man kan _ det her' } }, { text: 'Her kan du _', withObject: { text: 'Her kan du _ det' }, note: 'To one person, or in conversation' }, { text: 'Du kan _ her', withObject: { text: 'Du kan _ det her' }, note: 'To one person, or in conversation' }] },
  'cant-here': { text: 'Her kan man ikke _', point: 'nb.man', withObject: { text: 'Her kan man ikke _ det' }, also: [{ text: 'Man kan ikke _ her', withObject: { text: 'Man kan ikke _ det her' } }, { text: 'Her kan du ikke _', withObject: { text: 'Her kan du ikke _ det' }, note: 'To one person, or in conversation' }, { text: 'Du kan ikke _ her', withObject: { text: 'Du kan ikke _ det her' }, note: 'To one person, or in conversation' }] },
  'craving': { text: 'Jeg har lyst på _', nouns: ['mass'], lesson: '**Jeg har lyst på** is "I feel like having": **Jeg har lyst på kaffe**. For one of something, add **en**, **ei** or **et**: **Jeg har lyst på et eple**.\n\nFor something you feel like doing, it is **lyst til å**: **Jeg har lyst til å danse**.' },
  'allergic': { ...many('Jeg er allergisk mot _'), nouns: ['count'], lesson: '**Allergisk mot** is "allergic to", word for word "allergic against": **Jeg er allergisk mot nøtter**, **Jeg er allergisk mot melk**.\n\nYou can also say **Jeg tåler ikke nøtter**, "I can\'t have nuts".', also: [{ text: 'Jeg tåler ikke _', skip: ANIMALS }] },
  'pass-me': { ...the('Kan du gi meg _?'), lesson: '**Kan du gi meg...?** asks someone to hand you something, word for word "can you give me": **Kan du gi meg saltet?**\n\nAt a table, people also say **Kan du sende meg saltet?**', also: [{ text: 'Kunne du gi meg _?', note: 'More polite' }, { text: 'Kan du sende meg _?', only: ON_THE_TABLE, note: 'At a table' }] },

  // Getting around.
  'so-i-can': { text: 'Jeg sparer penger for å _', point: 'nb.for_aa', withObject: { text: 'Jeg sparer penger for å _ det' }, also: [{ text: 'Jeg sparer for å _', withObject: { text: 'Jeg sparer for å _ det' } }] },
  'how-long': { ...the('Hvor lang tid tar det å komme til _?'), skip: NEAR_BY, lesson: '**Hvor lang tid tar det?** asks how long something takes, and **å komme til** adds where to: **Hvor lang tid tar det å komme til flyplassen?**\n\nThe answer is **Det tar en time**.' },
  'dont-forget': { ...the('Ikke glem _'), lesson: '**Ikke glem** tells someone not to forget something: **Ikke glem passet**. As with every command, **ikke** can come first.\n\nBefore a verb, it takes **å**: **Ikke glem å ringe**.', also: [{ text: 'Glem ikke _', note: 'More formal' }] },
  'bus-goes-to': { ...the('Går denne bussen til _?'), lesson: 'A bus or a train "walks" in Norwegian: **Går denne bussen til flyplassen?** For a train, say **Går dette toget til Bergen?**\n\n**Gå** is also for when it leaves: **Når går bussen?**' },
  'thanks-for-the': { ...the('Takk for _'), lesson: '**Takk for** thanks someone for something, and the noun takes its ending: **Takk for hjelpen**, **Takk for turen**.\n\nSome are said every day: **Takk for maten** after a meal, **Takk for i dag** at the end of a class or a day at work, and **Takk for sist** when you meet again.' },

  // On vacation.
  'have-done': { text: 'Jeg har allerede _', form: 'perfect · participle', point: 'nb.perfect', withObject: { text: 'Jeg har allerede _ det' } },
  'i-have': { text: 'Jeg har _', form: 'perfect · participle', point: 'nb.perfect', withObject: { text: 'Jeg har _ det' } },
  'ever': { text: 'Har du noen gang _?', form: 'perfect · participle', point: 'nb.perfect', withObject: { text: 'Har du noen gang _ det?' } },
  'most': { text: 'Det er den _ stranden', english: "That's the {} beach.", point: 'nb.superlative', names: [{ text: 'største', english: 'big' }, { text: 'minste', english: 'small' }, { text: 'fineste', english: 'nice' }, { text: 'beste', english: 'good' }] },
  'like-most': { text: 'Jeg liker _ best', nouns: ['mass'], point: 'nb.superlative' },
  'been-to': { text: 'Har du noen gang vært i _?', nouns: ['name'], lesson: '**Har du noen gang vært i...?** asks whether someone has ever been to a place: **Har du noen gang vært i Bergen?** **Vært** is from **være**, "to be".\n\nTo answer, say **Ja, to ganger** or **Nei, aldri**. An island and some towns inland take **på**: **på Svalbard**, **på Lillehammer**.' },

  // Health.
  'hurts': { ...the('Jeg har vondt i _'), point: 'nb.vondt' },
  'hurt-many': { text: 'Jeg har vondt i _', commonNouns: true, form: 'definite · plural', inflect: 'plural', point: 'nb.vondt' },
  'since': { text: 'Siden _', only: WEEKDAYS, lesson: '**Siden** says since when: **Siden mandag**, **Siden i går**.\n\nAfter an amount of time, the same word is "ago": **for to dager siden**, "two days ago". How long something has gone on takes **i**: **Jeg har vært syk i to dager**, "I\'ve been sick for two days".' },
  'should': { text: 'Du bør _', lesson: 'After **bør**, the next verb stays in its infinitive with no **å** (**Du bør hvile**). **Bør** is the same for everyone.\n\n**Du burde** is a little softer, and people say it as often.', withObject: { text: 'Du bør _ det' }, also: [{ text: 'Du burde _', withObject: { text: 'Du burde _ det' }, note: 'A little softer' }] },
  'feel': { text: 'Jeg føler meg _', lesson: '**Jeg føler meg** is "I feel", word for word "I feel me", with a describing word after it: **Jeg føler meg syk**, **Jeg føler meg bedre**.\n\nFor being hungry, thirsty or cold, people say **Jeg er**: **Jeg er sulten**.', also: [{ text: 'Jeg er _', only: ['sulten', 'tørst', 'kald'] }] },

  // Animals and nature.
  'that-i-like': { ...the('_ som jeg liker'), point: 'nb.som', also: [{ text: '_ jeg liker' }] },
  'afraid-of': { ...many('Jeg er redd for _'), slot: ['thing'], nouns: ['count'], lesson: '**Redd for** is "afraid of": **Jeg er redd for slanger**. Before a verb, it is **redd for å**: **Jeg er redd for å fly**.\n\nOn its own, **Jeg er redd** is "I\'m afraid".' },
  'hate': { ...many('Jeg hater _'), nouns: ['count'], slot: ['food', 'thing'], lesson: '**Jeg hater** is "I hate", with no article for things in general: **Jeg hater mygg**, **Jeg hater edderkopper**.\n\nIt is a strong word. For something milder, say **Jeg liker ikke**.' },

  // Feelings.
  'because-must': { text: 'Jeg blir fordi jeg må _', point: 'nb.fordi', withObject: { text: 'Jeg blir fordi jeg må _ det' } },
  'tired-because': { text: 'Jeg er sliten fordi jeg _', form: 'past · jeg', point: 'nb.fordi', withObject: { text: 'Jeg er sliten fordi jeg _ det' } },
  'very': { text: 'Jeg er veldig _', skip: NO_DEGREE, lesson: '**Veldig** is "very", before a describing word: **Jeg er veldig glad**.\n\nWith a verb, "very much" is **veldig godt** or **kjempegodt**: **Jeg liker det veldig godt**.' },
  'why-are-you': { text: 'Hvorfor er du _?', lesson: '**Hvorfor** is "why", and the verb comes right after it: **Hvorfor er du trist?**\n\nThe answer starts with **fordi**, "because": **Fordi jeg må dra**, "Because I have to go".' },
  'worried': { ...my('Jeg er bekymret for _ MIN'), english: "I'm worried about my {}.", lesson: '**Bekymret for** is "worried about": **Jeg er bekymret for moren min**, **Jeg er bekymret for deg**.\n\nTo tell someone not to worry, say **Slapp av!**, "Relax!", or **Ikke vær bekymret**.', also: [myFirst('Jeg er bekymret for MIN _')] },
  'proud-of': { ...my('Jeg er stolt av _ MIN'), english: "I'm proud of my {}.", lesson: '**Stolt av** is "proud of": **Jeg er stolt av datteren min**, **Jeg er stolt av deg**.\n\nFor something you did, it is **stolt av at**: **Jeg er stolt av at jeg klarte det**, "I\'m proud that I managed it".', also: [myFirst('Jeg er stolt av MIN _')] },

  // Describing people.
  'more': { text: 'Han er _ enn meg', english: "He's {} than me.", point: 'nb.comparative', names: [{ text: 'høyere', english: 'tall' }, { text: 'eldre', english: 'old' }, { text: 'yngre', english: 'young' }, { text: 'sterkere', english: 'strong' }] },
  'like-more': { text: 'Jeg liker _ bedre enn kaffe', nouns: ['mass'], skip: ['kaffe', 'en kaffe'], point: 'nb.comparative' },
  'not-very': { text: 'Den er ikke så _', skip: [...NO_DEGREE, ...OF_PEOPLE], lesson: '**Ikke så** is the everyday "not very": **Den er ikke så dyr**, word for word "it is not so expensive". Of a person, say **han** or **hun**: **Han er ikke så høy**.\n\nIt softens a criticism: **Det var ikke så bra** means it was rather bad.', also: [{ text: 'Den er ikke veldig _' }, { text: 'Det er ikke så _', only: SAME_WITH_DET, note: 'For an et word, or things in general' }] },
  'trust': { ...my('Jeg stoler på _ MIN'), english: 'I trust my {}.', lesson: '**Stole på** is "to trust", and the person comes after **på**: **Jeg stoler på venninnen min**, **Jeg stoler på deg**.\n\nIt has nothing to do with **en stol**, "a chair".', also: [myFirst('Jeg stoler på MIN _')] },
  'you-look': { text: 'Du ser _ ut', lesson: '**Se ut** is "to look", and the describing word goes in the middle: **Du ser glad ut**, "You look happy".\n\nFor looking like someone, it is **ligne på**: **Du ligner på broren din**.' },

  // Telling a story.
  'while-i': { text: 'Noen ringte da jeg _', english: 'Someone called when I was {}.', form: 'past · jeg', point: 'nb.da', withObject: { text: 'Noen ringte da jeg _ det' }, also: [{ text: 'Noen ringte mens jeg _', withObject: { text: 'Noen ringte mens jeg _ det' } }] },
  'i-had': { text: 'Jeg hadde _', form: 'perfect · participle', point: 'nb.pluperfect', withObject: { text: 'Jeg hadde _ det' } },
  'just': { text: 'Jeg har nettopp _', form: 'perfect · participle', lesson: '**Nettopp** with **har** is "just", for something that ended a moment ago: **Jeg har nettopp spist**, "I\'ve just eaten". It goes between **har** and the other verb.\n\n"Only" is another word, **bare**: **Jeg har bare en**, "I just have one".', withObject: { text: 'Jeg har nettopp _ det' } },
  'forgot-to': { text: 'Jeg glemte å _', lesson: '**Jeg glemte å** says what you forgot to do: **Jeg glemte å betale**. Leaving something behind is **glemme igjen**: **Jeg glemte igjen paraplyen**.\n\nThe opposite is **huske**: **Husk å ringe!**, "Remember to call!"', withObject: { text: 'Jeg glemte å _ det' } },

  // Celebrations.
  'want-you-to': { text: 'Jeg vil at du skal _', point: 'nb.vil_at', withObject: { text: 'Jeg vil at du skal _ det' }, also: [{ text: 'Jeg vil gjerne at du skal _', withObject: { text: 'Jeg vil gjerne at du skal _ det' }, note: 'More polite' }] },
  'wish-you': { text: 'Jeg ønsker deg _', nouns: ['mass'], lesson: '**Jeg ønsker deg** wishes someone something, with no article: **Jeg ønsker deg lykke**.\n\n"Good luck!" is **Lykke til!** On a birthday, people say **Gratulerer med dagen!**' },

  // Plans and wishes.
  'if-time': { text: 'Hvis du har tid, kan vi _', point: 'nb.hvis', withObject: { text: 'Hvis du har tid, kan vi _ det' } },
  'if-tell': { text: 'Hvis jeg _, sier jeg fra', form: 'present · jeg', point: 'nb.hvis', withObject: { text: 'Hvis jeg _ det, sier jeg fra' }, also: [{ text: 'Hvis jeg _, skal jeg si fra', withObject: { text: 'Hvis jeg _ det, skal jeg si fra' } }] },
  'would': { text: 'Hvis jeg var deg, ville jeg _', english: 'If I were you, I would {}.', point: 'nb.ville', withObject: { text: 'Hvis jeg var deg, ville jeg _ det' } },
  'might': { text: 'Jeg skal kanskje _', skip: UNPLANNED, lesson: 'Norwegian has no word like "might". It says **kanskje**, "maybe", after **skal**: **Jeg skal kanskje flytte**, "I might move".\n\nPut first, it is often followed by the person, not the verb: **Kanskje jeg flytter**.', withObject: { text: 'Jeg skal kanskje _ det' }, also: [{ text: 'Kanskje jeg _', form: 'present · jeg', withObject: { text: 'Kanskje jeg _ det' } }, { text: 'Kanskje _ jeg', form: 'present · jeg', withObject: { text: 'Kanskje _ jeg det' } }] },

  // Learning Norwegian.
  'could-you': { text: 'Kunne du _?', lesson: '**Kunne du...?** politely asks someone to do something, and the next verb has no **å**: **Kunne du gjenta det?** **Kan du...?** is just as polite with friends.\n\nTo say please, add **være så snill å**: **Kunne du være så snill å vente?**', withObject: { text: 'Kunne du _ det?' }, also: [{ text: 'Kan du _?', withObject: { text: 'Kan du _ det?' }, note: 'With friends' }, { text: 'Kunne du være så snill å _?', withObject: { text: 'Kunne du være så snill å _ det?' }, note: 'More polite' }] },
  'what-means': { text: 'Hva betyr «_»?', lesson: '**Hva betyr...?** asks what a word means: **Hva betyr «kos»?** Norwegian writes its quotation marks as **«** and **»**.\n\nTo ask how to say something, use **Hvordan sier man...?**: **Hvordan sier man «thank you» på norsk?**' },
};
