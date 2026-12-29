import type { FramePattern } from '../frames';

/*
 * Spanish's frames (src/tools/frames.ts), in Mexico's Spanish, by the unit of the course that teaches them
 * (src/tools/courses/spanish.ts). After a helper (a modal or a short phrase) the slot takes the verb as its headword, which is
 * its infinitive, with a reflexive's pronoun put in for the person (reflexive.ts). A grammar point's own sentences (`point`,
 * grammarCards.ts) may ask for a form of the word (`form`), read from the note's Forms field as Forms practice reads it, or for
 * a noun's plural (src/core/plural.ts). The article follows the word (`genders`), and la is el before agua (elision.ts).
 * Hand-written, and not checked against a live source: a native speaker's look is worth more than the tests here.
 */

/** A sentence whose words agree with a masculine or a feminine noun, listed by its masculine. Never before a name (la México). */
const agreeing = (m: string, f: string): Pick<FramePattern, 'text' | 'genders' | 'commonNouns'> => ({ text: m, commonNouns: true, genders: { m: { text: m }, f: { text: f } } });

/** The same for more than one: the noun's plural goes in. */
const agreeingMany = (m: string, f: string): Pick<FramePattern, 'text' | 'genders' | 'commonNouns' | 'form' | 'inflect'> => ({ ...agreeing(m, f), form: 'plural', inflect: 'plural' });

/**
 * The other place for the pronoun of a verb with an object: before the helper verb, not on the end of the infinitive (Lo quiero
 * comprar, Quiero comprarlo; es.lo_la). Of a verb with no object it says what the pattern does, so it isn't listed. Not of a
 * reflexive one, whose own pronoun would have to come along (Me lo quiero probar).
 */
const loFirst = (text: string, object: string): Pick<FramePattern, 'text' | 'withObject' | 'impersonal'> => ({ text, withObject: { text: object }, impersonal: 'none' });

const WEEKDAYS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

/** The verbs of a morning and an evening said with me and te. */
const REFLEXIVE = ['levantarse', 'despertarse', 'acostarse', 'bañarse', 'vestirse', 'dormirse', 'irse'];

/** What someone can do because they learned to, which Spanish says with sé (Sé nadar), not only puedo. */
const LEARNED_SKILLS = ['nadar', 'cocinar', 'manejar', 'conducir', 'bailar', 'cantar', 'leer', 'escribir', 'esquiar'];

/** Compared with a word of their own, mejor and peor, not with más. */
const OWN_COMPARATIVE = ['bueno', 'malo'];

/** Words that already say "very", so there is no more or less of them. */
const NO_DEGREE = ['excelente', 'perfecto', 'horrible', 'increíble', 'delicioso'];

export const SPANISH_FRAMES: Readonly<Record<string, FramePattern>> = {
  // Hello.
  'my-name-is': {
    text: 'Me llamo _',
    lesson: 'Use **me llamo** to say your name. Word for word it means "I call myself".\n\n> **Me llamo** Ana. = My name is Ana.\n\nTo ask someone\'s name politely, use **se llama**. To a child or someone your own age, use **te llamas**.\n\n> ¿Cómo **se llama**? = What\'s your name?\n> ¿Cómo **te llamas**? = What\'s your name?\n\nThe names here are examples. Say your own too.',
    names: [{ text: 'Ana' }, { text: 'Carlos' }, { text: 'Lucía' }, { text: 'Miguel' }, { text: 'Sofía' }],
    also: [{ text: 'Mi nombre es _', note: 'More formal' }],
  },
  'im-from': { text: 'Soy de _', lesson: '**Soy de** means "I\'m from". Most countries go right after it, with no word for "the".\n\n> **Soy de** Canadá. = I\'m from Canada.\n> **Soy de** Estados Unidos. = I\'m from the United States.\n\nTo ask, put **de dónde** (from where) first.\n\n> ¿**De dónde** es? = Where are you from?' },
  'are-you': { text: '¿Eres de _?', english: 'Are you from {}?', slot: ['place'], point: 'es.ser', also: [{ text: '¿Es de _?', note: 'More formal' }] },
  // Jobs that are the same for a man and a woman, so the sentence is right whoever says it.
  'i-am-a': { text: 'Soy _', point: 'es.ser', names: [{ text: 'estudiante', english: 'student', noun: 'count' }, { text: 'artista', english: 'artist', noun: 'count' }, { text: 'dentista', english: 'dentist', noun: 'count' }, { text: 'periodista', english: 'journalist', noun: 'count' }] },
  'also': { text: 'Yo también _', form: 'present · yo', point: 'es.present', withObject: { text: 'Yo también lo _' } },
  'do-you-often': { text: '¿_ mucho?', english: 'Do you {} a lot?', form: 'present · tú', point: 'es.present', withObject: { text: '¿Lo _ mucho?' }, also: [{ text: '¿_ mucho?', form: 'present · él', withObject: { text: '¿Lo _ mucho?' }, note: 'More formal' }] },
  // The English says who you're speaking to, which is what picks usted or tú.
  'do-you-stranger': { text: 'Disculpe, ¿usted _?', form: 'present · él', point: 'es.usted' },
  'do-you-friend': { text: 'Hola, ¿tú _?', form: 'present · tú', point: 'es.usted' },

  // Family.
  'this-is': { ...agreeing('Es el _', 'Es la _'), english: "It's the {}.", point: 'es.articles' },
  'is-this': { ...agreeing('¿Es un _?', '¿Es una _?'), english: 'Is this a {}?', point: 'es.articles', also: [{ ...agreeing('¿Esto es un _?', '¿Esto es una _?') }] },
  'a-please': { ...agreeing('Un _, por favor', 'Una _, por favor'), point: 'es.articles' },
  'this-is-my': { text: 'Es mi _', point: 'es.possessive', also: [{ ...agreeing('Este es mi _', 'Esta es mi _') }] },
  'this-is-your': { text: '¿Es tu _?', english: 'Is this your {}?', kind: 'question', point: 'es.possessive', also: [{ ...agreeing('¿Este es tu _?', '¿Esta es tu _?') }, { text: '¿Es su _?', note: 'More formal' }] },
  'this-is-our': { ...agreeing('Es nuestro _', 'Es nuestra _'), point: 'es.possessive', also: [{ ...agreeing('Este es nuestro _', 'Esta es nuestra _') }] },
  'i-have-a': { ...agreeing('Tengo un _', 'Tengo una _'), point: 'es.tener' },
  'do-you-have': { ...agreeing('¿Tienes un _?', '¿Tienes una _?'), english: 'Do you have a {}?', slot: ['thing'], point: 'es.tener', also: [{ ...agreeing('¿Tiene un _?', '¿Tiene una _?'), note: 'More formal' }] },

  // At a café.
  'like': { ...agreeing('Me gusta el _', 'Me gusta la _'), slot: ['food', 'thing'], point: 'es.gustar' },
  'like-many': { ...agreeingMany('Me gustan mucho los _', 'Me gustan mucho las _'), point: 'es.gustar' },
  'dont-like': { ...agreeing('No me gusta el _', 'No me gusta la _'), slot: ['food', 'thing'], point: 'es.no' },
  'not-want-to': { text: 'No quiero _', point: 'es.no', withObject: { text: 'No quiero _lo' }, also: [loFirst('No quiero _', 'No lo quiero _')] },
  'its-not-the': { ...agreeing('No es el _', 'No es la _'), point: 'es.no' },
  'can-i-have': { ...agreeing('¿Me da el _, por favor?', '¿Me da la _, por favor?'), lesson: 'Use **¿me da...?** to ask politely for something. Word for word it means "do you give me?"\n\n> ¿**Me da** la cuenta, por favor? = Can I have the check, please?\n\nTo order something, use **un** or **una** in place of "the".\n\n> ¿Me da **un** café? = Can I have a coffee?\n\nIn a store, you can also start with **quisiera** (I\'d like).\n\n> **Quisiera** un café. = I\'d like a coffee.', also: [{ ...agreeing('Quisiera el _, por favor', 'Quisiera la _, por favor'), kind: 'statement' }, { ...agreeing('¿Me das el _, por favor?', '¿Me das la _, por favor?'), note: 'To a friend' }] },
  'want-to': { text: 'Quiero _', lesson: '**Quiero** means "I want to". The verb after it stays in the infinitive, its basic form.\n\n> **Quiero** comer. = I want to eat.\n\nTo talk about someone else, change **quiero**.\n\n> ¿**Quieres** comer? = Do you want to eat?\n> Ana **quiere** comer. = Ana wants to eat.\n> **Queremos** comer. = We want to eat.', withObject: { text: 'Quiero _lo' }, also: [loFirst('Quiero _', 'Lo quiero _')] },
  'can': { text: 'Puedo _', lesson: '**Puedo** means "I can". The verb after it stays in the infinitive, its basic form.\n\n> **Puedo** ayudar. = I can help.\n\nTo talk about someone else, change **puedo**.\n\n> ¿**Puedes** ayudar? = Can you help?\n> Ana **puede** ayudar. = Ana can help.\n> **Podemos** ayudar. = We can help.', withObject: { text: 'Puedo _lo' }, also: [loFirst('Puedo _', 'Lo puedo _'), { text: 'Sé _', withObject: { text: 'Sé _lo' }, only: LEARNED_SKILLS, note: 'For a skill you have learned' }] },

  // Food shopping.
  'two-of': { text: 'Dos _, por favor', form: 'plural', point: 'es.plural' },
  'five-of': { text: 'Cinco _, por favor', form: 'plural', point: 'es.plural' },
  'these-are': { text: 'Son _', form: 'plural', commonNouns: true, point: 'es.plural', also: [{ ...agreeing('Estos son _', 'Estas son _') }] },
  'there-is-a': { ...agreeing('Aquí hay un _', 'Aquí hay una _'), point: 'es.hay', also: [{ ...agreeing('Hay un _ aquí', 'Hay una _ aquí') }] },
  'there-is-no': { text: 'No hay _', nouns: ['mass'], point: 'es.hay' },
  'how-much': { ...agreeing('¿Cuánto cuesta el _?', '¿Cuánto cuesta la _?'), lesson: "**¿Cuánto cuesta?** asks the price of something.\n\n> ¿**Cuánto cuesta** el pan? = How much is the bread?\n> ¿**Cuánto cuesta** la leche? = How much is the milk?\n\nFor more than one thing, use **cuestan**.\n\n> ¿Cuánto **cuestan** los huevos? = How much are the eggs?\n\nAt a market, you'll also hear **¿a cuánto está?**\n\n> ¿**A cuánto está** el pan? = How much is the bread?", also: [{ ...agreeing('¿A cuánto está el _?', '¿A cuánto está la _?'), note: 'At a market' }] },
  'need': { ...agreeing('Necesito el _', 'Necesito la _'), lesson: '**Necesito** means "I need". What you need goes right after it.\n\n> **Necesito** la llave. = I need the key.\n> **Necesito** el dinero. = I need the money.\n\nIt\'s also for something you need to do. The verb stays in the infinitive, its basic form.\n\n> **Necesito** descansar. = I need to rest.' },

  // At home.
  'its-in': { ...agreeing('Está en el _', 'Está en la _'), point: 'es.estar' },
  'on-the-table': { ...agreeing('El _ está en la mesa', 'La _ está en la mesa'), point: 'es.estar' },
  'under-the-table': { ...agreeing('El _ está debajo de la mesa', 'La _ está debajo de la mesa'), point: 'es.estar' },
  'have-a-new': { ...agreeing('Tengo un _ nuevo', 'Tengo una _ nueva'), point: 'es.adjectives' },
  'the-is-new': { ...agreeing('El _ es nuevo', 'La _ es nueva'), point: 'es.adjectives' },

  // Days and time. Ya comí is "I already ate" and "I've already eaten" alike.
  'have-done': { text: 'Ya _', form: 'preterite · yo', point: 'es.preterite', withObject: { text: 'Ya lo _' }, also: [{ text: 'Ya he _', form: 'perfect · participle', withObject: { text: 'Ya lo he _' }, note: 'More common in Spain' }] },
  'didnt-yesterday': { text: 'Ayer no _', form: 'preterite · yo', point: 'es.preterite', withObject: { text: 'Ayer no lo _' } },
  'last': { ...agreeing('El _ pasado', 'La _ pasada'), commonNouns: undefined, lesson: '**Pasado** means "last", and goes after the noun. After a feminine noun, it\'s **pasada**.\n\n> el lunes **pasado** = last Monday\n> el año **pasado** = last year\n> la semana **pasada** = last week\n\nWith a day of the week, **el** does the work of "on".\n\n> **El** lunes trabajé. = I worked on Monday.' },
  'see-you': { text: 'Nos vemos el _', only: WEEKDAYS, lesson: '**Nos vemos** means "see you". Word for word it\'s "we see each other". A day of the week takes **el**, which does the work of "on".\n\n> **Nos vemos el** lunes. = See you on Monday.\n\nWith **mañana** (tomorrow), leave out **el**.\n\n> **Nos vemos** mañana. = See you tomorrow.', also: [{ text: 'Hasta el _' }] },

  // Around town.
  'go-to': { ...agreeing('Quiero ir al _', 'Quiero ir a la _'), point: 'es.al_del' },
  'drive-to': { ...agreeing('Voy en coche al _', 'Voy en coche a la _'), point: 'es.al_del' },
  'next-to': { ...agreeing('Está al lado del _', 'Está al lado de la _'), point: 'es.al_del' },
  'where-is': { ...agreeing('¿Dónde está el _?', '¿Dónde está la _?'), lesson: '**¿Dónde está?** asks where something is. For places, "is" is always **está**, never **es**.\n\n> ¿**Dónde está** el baño? = Where is the bathroom?\n> ¿**Dónde está** la estación? = Where is the station?\n\nFor more than one thing, use **están**.\n\n> ¿Dónde **están** las llaves? = Where are the keys?' },
  'get-to': { ...agreeing('¿Cómo llego al _?', '¿Cómo llego a la _?'), lesson: 'Use **¿cómo llego a?** to ask the way. Word for word it means "how do I arrive at?"\n\n> ¿**Cómo llego a** la estación? = How do I get to the station?\n\n**A** and **el** join into **al**.\n\n> ¿Cómo llego **al** museo? = How do I get to the museum?' },

  // Work.
  'i-am-doing': { text: 'Estoy _', form: 'progressive · gerund', point: 'es.progressive', withObject: { text: 'Lo estoy _' } },
  'still': { text: 'Todavía estoy _', form: 'progressive · gerund', point: 'es.progressive', withObject: { text: 'Todavía lo estoy _' } },
  'need-to': { text: 'Tengo que _', lesson: '**Tengo que** means "I have to" or "I need to". The verb after it stays in the infinitive, its basic form.\n\n> **Tengo que** trabajar. = I have to work.\n\nTo talk about someone else, change **tengo**. **Que** stays the same.\n\n> **Tienes que** trabajar. = You have to work.\n> Ana **tiene que** trabajar. = Ana has to work.\n> **Tenemos que** trabajar. = We have to work.', withObject: { text: 'Tengo que _lo' }, also: [{ text: 'Necesito _', withObject: { text: 'Necesito _lo' } }, loFirst('Tengo que _', 'Lo tengo que _')] },
  'work-at': { ...agreeing('Trabajo en un _', 'Trabajo en una _'), lesson: '**Trabajo en** says where you work.\n\n> **Trabajo en** un banco. = I work at a bank.\n> **Trabajo en** una escuela. = I work at a school.\n\nTo say what your job is, use **soy** with no word for "a".\n\n> **Soy** maestra. = I\'m a teacher. (a woman speaking)' },

  // Free time.
  'think-its': { ...agreeing('Creo que es el _', 'Creo que es la _'), point: 'es.creo_que' },
  'think-ill': { text: 'Creo que voy a _', point: 'es.creo_que', withObject: { text: 'Creo que voy a _lo' }, also: [loFirst('Creo que voy a _', 'Creo que lo voy a _'), { text: 'Creo que _', form: 'future · yo', withObject: { text: 'Creo que lo _' } }] },
  'going-to': { text: 'Voy a _', lesson: '**Voy a** means "I\'m going to", for something you\'re about to do or plan to do. The verb after it stays in the infinitive, its basic form.\n\n> **Voy a** comer. = I\'m going to eat.\n\nTo talk about someone else, change **voy**.\n\n> ¿**Vas a** comer? = Are you going to eat?\n> Ana **va a** comer. = Ana is going to eat.\n> **Vamos a** comer. = We\'re going to eat.', withObject: { text: 'Voy a _lo' }, also: [loFirst('Voy a _', 'Lo voy a _')] },
  'shall-we': { text: '¿Vamos a _?', lesson: 'Use **¿vamos a?** to suggest doing something together. The verb after it stays in the infinitive, its basic form.\n\n> ¿**Vamos a** comer? = Shall we eat?\n\nSaid as a statement, it means "let\'s" or "we\'re going to".\n\n> **Vamos a** comer. = Let\'s eat. / We\'re going to eat.', withObject: { text: '¿Vamos a _lo?' } },

  // Friends. A person who is the object takes a.
  'visit': { text: 'Voy a ver a mi _', english: "I'm going to see my {}.", point: 'es.personal_a' },
  'calling': { text: 'Estoy llamando a mi _', english: "I'm calling my {}.", point: 'es.personal_a' },
  'miss': { text: 'Extraño a mi _', english: 'I miss my {}.', point: 'es.personal_a' },
  'go-with': { text: 'Voy con mi _', english: "I'm going with my {}.", lesson: '**Voy con** says who you\'re going with. **Con** means "with".\n\n> Voy **con** mi hermana. = I\'m going with my sister.\n\n"With me" and "with you" are single words.\n\n> ¿Vienes **conmigo**? = Are you coming with me?\n> Voy **contigo**. = I\'m going with you.' },
  'live-with': { text: 'Vivo con mi _', english: 'I live with my {}.', lesson: '**Vivo con** says who you live with.\n\n> **Vivo con** mi novio. = I live with my boyfriend.\n\nTo say that you live alone, a man uses **solo** and a woman uses **sola**.\n\n> Vivo **solo**. = I live alone. (a man speaking)\n> Vivo **sola**. = I live alone. (a woman speaking)' },

  // Clothes.
  'take-this': { ...agreeing('Me llevo este _', 'Me llevo esta _'), point: 'es.demonstratives' },
  'how-much-that': { ...agreeing('¿Cuánto cuesta ese _?', '¿Cuánto cuesta esa _?'), point: 'es.demonstratives', also: [{ ...agreeing('¿Cuánto cuesta aquel _?', '¿Cuánto cuesta aquella _?'), note: 'For one over there' }, { ...agreeing('¿A cuánto está ese _?', '¿A cuánto está esa _?'), note: 'At a market' }] },
  'ill-take-it': { ...agreeing('¿El _? Me lo llevo', '¿La _? Me la llevo'), point: 'es.lo_la' },
  'dont-have-it': { ...agreeing('¿El _? No lo tengo', '¿La _? No la tengo'), point: 'es.lo_la' },
  'favorite': { ...agreeing('El _ es mi favorito', 'La _ es mi favorita'), lesson: 'Use this to say what you like best. For a masculine noun, use **favorito**. For a feminine one, use **favorita**.\n\n> **El** café es mi **favorito**. = Coffee is my favorite.\n> **La** sopa es mi **favorita**. = Soup is my favorite.\n\nOn this card, **el** or **la** is chosen for you.' },
  'too': { text: 'Es demasiado _', skip: NO_DEGREE, lesson: '**Demasiado** before an adjective means "too", as in "too expensive". It never changes, but the adjective does.\n\n> Es **demasiado** caro. = It\'s too expensive.\n> La chamarra es **demasiado** cara. = The jacket is too expensive.\n\nIn conversation, people often just use **muy** (very).\n\n> Es **muy** caro. = It\'s very expensive.', also: [{ text: 'Es muy _', note: 'In conversation' }] },

  // Weather.
  'its-today': { text: 'Hoy hace _', point: 'es.hace', names: [{ text: 'frío', english: 'cold' }, { text: 'calor', english: 'hot' }, { text: 'sol', english: 'sunny' }, { text: 'viento', english: 'windy' }] },
  'feel': { text: 'Tengo _', point: 'es.tener_frio', names: [{ text: 'frío', english: 'cold' }, { text: 'calor', english: 'hot' }, { text: 'hambre', english: 'hungry' }, { text: 'sed', english: 'thirsty' }, { text: 'sueño', english: 'sleepy' }] },
  'not-feeling': { text: 'No tengo _', point: 'es.tener_frio', names: [{ text: 'frío', english: 'cold' }, { text: 'calor', english: 'hot' }, { text: 'hambre', english: 'hungry' }, { text: 'sed', english: 'thirsty' }, { text: 'sueño', english: 'sleepy' }] },
  'so': { text: '¡Qué _!', lesson: "Use **¡qué...!** before an adjective to say how strongly you feel about something.\n\n> ¡**Qué** bonito! = It's so pretty!\n> ¡**Qué** caro! = It's so expensive!\n\nIt goes before a noun too.\n\n> ¡**Qué** frío! = It's so cold!\n> ¡**Qué** lástima! = What a shame!" },

  // A day in my life. Only a verb with me and te goes in.
  'i-early': { text: '_ temprano', form: 'present · yo', only: REFLEXIVE, point: 'es.reflexive' },
  'do-you-early': { text: '¿_ temprano?', form: 'present · tú', only: REFLEXIVE, point: 'es.reflexive', also: [{ text: '¿_ temprano?', form: 'present · él', note: 'More formal' }] },
  'dont-have-to': { text: 'No tienes que _', lesson: '**No tienes que** means "you don\'t have to". The verb after it stays in the infinitive, its basic form.\n\n> **No tienes que** esperar. = You don\'t have to wait.\n\nIt doesn\'t mean that something isn\'t allowed. For that, use **no puedes**.\n\n> **No puedes** esperar aquí. = You can\'t wait here.', withObject: { text: 'No tienes que _lo' }, also: [loFirst('No tienes que _', 'No lo tienes que _'), { text: 'No necesitas _', withObject: { text: 'No necesitas _lo' } }, { text: 'No tiene que _', impersonal: 'se', withObject: { text: 'No tiene que _lo' }, note: 'More formal' }] },

  // Cooking. A command not to do something is the subjunctive (No esperes).
  'please-do': { text: '_, por favor', slot: ['action', 'task'], form: 'imperative · tú', point: 'es.imperative', also: [{ text: '_, por favor', form: 'present subjunctive · él', impersonal: 'none', note: 'More formal' }] },
  'dont': { text: '¡No _!', slot: ['action', 'task'], form: 'present subjunctive · tú', point: 'es.imperative', withObject: { text: '¡No lo _!' }, also: [{ text: '¡No _!', form: 'present subjunctive · él', withObject: { text: '¡No lo _!' }, note: 'More formal' }] },
  'one-must': { text: 'Hay que _', impersonal: 'se', point: 'es.se_puede', withObject: { text: 'Hay que _lo' }, also: [{ text: 'Tienes que _', impersonal: undefined, withObject: { text: 'Tienes que _lo' }, note: 'To a friend' }, { text: 'Tiene que _', withObject: { text: 'Tiene que _lo' }, note: 'More formal' }] },
  'can-here': { text: 'Aquí se puede _', impersonal: 'none', point: 'es.se_puede', also: [{ text: 'Aquí puedes _', note: 'To a friend' }, { text: 'Aquí puede _', note: 'More formal' }] },
  'cant-here': { text: 'Aquí no se puede _', impersonal: 'none', point: 'es.se_puede', also: [{ text: 'Aquí no puedes _', note: 'To a friend' }, { text: 'Aquí no puede _', note: 'More formal' }] },
  'craving': { ...agreeing('Se me antoja un _', 'Se me antoja una _'), nouns: ['count'], english: "I'm craving a {}.", lesson: "Use **se me antoja** for something you feel like eating or drinking.\n\n> **Se me antoja** un taco. = I'm craving a taco.\n\nFor more than one thing, use **antojan**.\n\n> Se me **antojan** unos tacos. = I'm craving some tacos.\n\nThis is how people say it in Mexico. In Spain, use **me apetece**.\n\n> **Me apetece** un café. = I feel like a coffee.", also: [{ ...agreeing('Me apetece un _', 'Me apetece una _'), note: 'In Spain' }] },
  'allergic': { ...agreeingMany('Tengo alergia a los _', 'Tengo alergia a las _'), lesson: '**Tengo alergia a** means "I\'m allergic to". Word for word it\'s "I have an allergy to". The noun needs **el**, **la**, **los** or **las**.\n\n> Tengo alergia a **los** huevos. = I\'m allergic to eggs.\n> Tengo alergia a **la** leche. = I\'m allergic to milk.\n\nYou can also use **soy alérgico a**. A woman says **alérgica**.\n\n> Soy **alérgica** a la leche. = I\'m allergic to milk. (a woman speaking)', also: [{ ...agreeingMany('Soy alérgico a los _', 'Soy alérgico a las _'), speakers: { masculine: { text: 'Soy alérgico a los _' } } }, { ...agreeingMany('Soy alérgica a los _', 'Soy alérgica a las _'), speakers: { feminine: { text: 'Soy alérgica a los _' } } }] },

  // Getting around.
  'thanks-for-the': { ...agreeing('Gracias por el _', 'Gracias por la _'), point: 'es.por_para' },
  'thanks-for': { text: 'Gracias por _', point: 'es.por_para', withObject: { text: 'Gracias por _lo' } },
  'so-i-can': { text: 'Estoy ahorrando para _', point: 'es.por_para', withObject: { text: 'Estoy ahorrando para _lo' }, also: [{ text: 'Estoy ahorrando para poder _', withObject: { text: 'Estoy ahorrando para poder _lo' } }] },
  'how-long': { ...agreeing('¿Cuánto se tarda en llegar al _?', '¿Cuánto se tarda en llegar a la _?'), lesson: 'Use **¿cuánto se tarda en llegar a?** to ask how long a trip takes. **En llegar a** means "to get to".\n\n> ¿**Cuánto se tarda en llegar al** aeropuerto? = How long does it take to get to the airport?\n\nThe answer starts with **se tarda**.\n\n> **Se tarda** una hora. = It takes an hour.' },
  'dont-forget': { ...agreeing('No olvides el _', 'No olvides la _'), lesson: "Use **no olvides** to tell a friend not to forget something.\n\n> **No olvides** el boleto. = Don't forget the ticket.\n\nTo someone you call **usted**, use **no olvide**.\n\n> **No olvide** el boleto. = Don't forget the ticket.\n\nIt's also for something to do. The verb stays in the infinitive, its basic form.\n\n> No olvides **llamar**. = Don't forget to call.", also: [{ ...agreeing('No olvide el _', 'No olvide la _'), note: 'More formal' }] },
  'bus-goes-to': { ...agreeing('¿Este autobús va al _?', '¿Este autobús va a la _?'), lesson: 'Use **¿este autobús va a?** to check where a bus is going. **A** and **el** join into **al**.\n\n> ¿**Este autobús va al** centro? = Does this bus go downtown?\n\nFor the subway, ask about the line.\n\n> ¿**Esta línea** va al centro? = Does this line go downtown?' },

  // On vacation.
  'i-have': { text: 'He _', form: 'perfect · participle', point: 'es.present_perfect', withObject: { text: 'Lo he _' } },
  'ever': { text: '¿Alguna vez has _?', form: 'perfect · participle', point: 'es.present_perfect', withObject: { text: '¿Alguna vez lo has _?' }, also: [{ text: '¿Alguna vez ha _?', withObject: { text: '¿Alguna vez lo ha _?' }, note: 'More formal' }] },
  'most': { text: 'Es el más _', skip: [...NO_DEGREE, ...OWN_COMPARATIVE], point: 'es.superlative' },
  'like-most': { ...agreeing('Lo que más me gusta es el _', 'Lo que más me gusta es la _'), point: 'es.superlative' },
  'been-to': { text: '¿Has estado en _?', nouns: ['name'], lesson: "Use **¿has estado en?** to ask whether someone has ever been to a place.\n\n> ¿**Has estado en** Oaxaca? = Have you ever been to Oaxaca?\n\nAnswer with **he estado**, or with **nunca** (never).\n\n> Sí, **he estado** dos veces. = Yes, I've been twice.\n> No, **nunca**. = No, never.", also: [{ text: '¿Alguna vez has estado en _?' }, { text: '¿Ha estado en _?', note: 'More formal' }] },

  // Health.
  'hurts': { ...agreeing('Me duele el _', 'Me duele la _'), point: 'es.duele' },
  'hurt-many': { ...agreeingMany('Me duelen los _', 'Me duelen las _'), point: 'es.duele' },
  'since': { text: 'Desde el _', only: WEEKDAYS, lesson: '**Desde** means "since". A day of the week takes **el**.\n\n> **desde el** lunes = since Monday\n> **desde** ayer = since yesterday\n\nTo say how long, use **desde hace**.\n\n> Vivo aquí **desde hace** dos años. = I\'ve lived here for two years.' },
  'should': { text: 'Deberías _', lesson: 'Use **deberías** to give a friend advice. The verb after it stays in the infinitive, its basic form.\n\n> **Deberías** descansar. = You should rest.\n\n**Debes** is stronger.\n\n> **Debes** descansar. = You must rest.', withObject: { text: 'Deberías _lo' }, also: [loFirst('Deberías _', 'Lo deberías _'), { text: 'Debería _', impersonal: 'se', withObject: { text: 'Debería _lo' }, note: 'More formal' }, { text: 'Debes _', withObject: { text: 'Debes _lo' }, note: 'Stronger' }] },

  // Animals and nature.
  'that-i-like': { ...agreeing('El _ que me gusta', 'La _ que me gusta'), point: 'es.relative' },
  'afraid-of': { ...agreeingMany('Me dan miedo los _', 'Me dan miedo las _'), slot: ['thing'], lesson: '**Me dan miedo** means "I\'m afraid of". Word for word it\'s "they give me fear".\n\n> **Me dan miedo** las arañas. = I\'m afraid of spiders.\n\nFor one thing, use **me da miedo**.\n\n> **Me da miedo** el mar. = I\'m afraid of the sea.\n\nTo say only that you\'re afraid, use **tengo miedo**.\n\n> **Tengo miedo**. = I\'m afraid.', also: [{ ...agreeingMany('Tengo miedo de los _', 'Tengo miedo de las _') }, { ...agreeingMany('Tengo miedo a los _', 'Tengo miedo a las _') }] },
  'hate': { ...agreeingMany('Odio los _', 'Odio las _'), slot: ['food', 'thing'], lesson: '**Odio** means "I hate". When you mean something in general, it still needs **los** or **las**.\n\n> **Odio los** mosquitos. = I hate mosquitoes.\n> **Odio las** cebollas. = I hate onions.\n\nIt\'s a strong word. For something milder, use **no me gustan**.\n\n> **No me gustan** las cebollas. = I don\'t like onions.' },

  // Feelings. About a man, whose adjective is the word as the card has it.
  'very': { text: 'Está muy _', english: "He's very {}.", skip: NO_DEGREE, point: 'es.estar_feeling' },
  'why-are-you': { text: '¿Por qué está _?', english: 'Why is he {}?', point: 'es.estar_feeling' },
  'because-must': { text: 'Me quedo porque tengo que _', point: 'es.porque', withObject: { text: 'Me quedo porque tengo que _lo' }, also: [loFirst('Me quedo porque tengo que _', 'Me quedo porque lo tengo que _')] },
  'worried': { text: 'Me preocupo por mi _', english: "I'm worried about my {}.", lesson: '**Me preocupo por** means "I worry about" or "I\'m worried about".\n\n> **Me preocupo por** mi hijo. = I\'m worried about my son.\n\nTo say how you feel right now, a man uses **preocupado** and a woman uses **preocupada**.\n\n> Estoy **preocupado**. = I\'m worried. (a man speaking)\n> Estoy **preocupada**. = I\'m worried. (a woman speaking)', also: [{ text: 'Estoy preocupado por mi _', speakers: { masculine: { text: 'Estoy preocupado por mi _' }, feminine: { text: 'Estoy preocupada por mi _' } } }] },
  'proud-of': { text: 'Está orgulloso de su _', english: "He's proud of his {}.", lesson: '**Orgulloso de** means "proud of". Use **está** for "is".\n\n> Está **orgulloso de** su hija. = He\'s proud of his daughter.\n\nFor a woman, use **orgullosa**.\n\n> Está **orgullosa de** su hija. = She\'s proud of her daughter.\n\n**Su** can mean "his", "her" or "their". You can tell which from the conversation.' },

  // Describing people.
  'more': { text: 'Es más _ que yo', english: "He's {} than me.", skip: [...NO_DEGREE, ...OWN_COMPARATIVE], point: 'es.comparative' },
  'like-more': { ...agreeing('Me gusta más el _ que el café', 'Me gusta más la _ que el café'), skip: ['café'], point: 'es.comparative' },
  'not-very': { text: 'No es muy _', skip: NO_DEGREE, lesson: '**No es muy** means "it\'s not very". It\'s a softer way to say what something isn\'t.\n\n> **No es muy** caro. = It\'s not very expensive.\n> **No es muy** alto. = He\'s not very tall.\n\n**Muy** goes before an adjective. With a verb, use **mucho**.\n\n> No trabaja **mucho**. = He doesn\'t work much.' },
  'trust': { text: 'Confío en mi _', english: 'I trust my {}.', lesson: '**Confío en** means "I trust". You always need **en**, though English has no word for it.\n\n> **Confío en** mi amiga. = I trust my friend.\n> **Confío en** ti. = I trust you.' },

  // Telling a story.
  'used-to': { text: 'Antes _', form: 'imperfect · yo', point: 'es.imperfect', withObject: { text: 'Antes lo _' }, also: [{ text: '_', withObject: { text: 'Lo _' } }] },
  'while-i': { text: 'Alguien llamó mientras _', form: 'imperfect · yo', point: 'es.imperfect', withObject: { text: 'Alguien llamó mientras lo _' }, also: [{ text: 'Alguien llamó mientras estaba _', form: 'progressive · gerund', withObject: { text: 'Alguien llamó mientras lo estaba _' } }] },
  'i-had': { text: 'Había _', form: 'perfect · participle', point: 'es.pluperfect', withObject: { text: 'Lo había _' } },
  'just': { text: 'Acabo de _', lesson: '**Acabo de** means "I\'ve just", for something you did a moment ago. The verb after it stays in the infinitive, its basic form.\n\n> **Acabo de** llegar. = I\'ve just arrived.\n\nTo talk about someone else, change **acabo**.\n\n> ¿**Acabas de** llegar? = Have you just arrived?\n> Ana **acaba de** llegar. = Ana has just arrived.', withObject: { text: 'Acabo de _lo' }, also: [loFirst('Acabo de _', 'Lo acabo de _')] },
  'forgot-to': { text: 'Se me olvidó _', lesson: '**Se me olvidó** means "I forgot". The verb after it stays in the infinitive, its basic form.\n\n> **Se me olvidó** llamar. = I forgot to call.\n\nIt\'s also for something you can\'t remember.\n\n> **Se me olvidó** tu nombre. = I forgot your name.', withObject: { text: 'Se me olvidó _lo' }, also: [{ text: 'Olvidé _', withObject: { text: 'Olvidé _lo' } }] },

  // Celebrations.
  'want-you-to': { text: 'Quiero que _', form: 'present subjunctive · tú', point: 'es.present_subjunctive', withObject: { text: 'Quiero que lo _' }, also: [{ text: 'Quiero que _', form: 'present subjunctive · él', withObject: { text: 'Quiero que lo _' }, note: 'More formal' }] },
  'hope-you': { text: 'Espero que _', form: 'present subjunctive · tú', point: 'es.present_subjunctive', withObject: { text: 'Espero que lo _' }, also: [{ text: 'Ojalá _', withObject: { text: 'Ojalá lo _' } }, { text: 'Espero que _', form: 'present subjunctive · él', withObject: { text: 'Espero que lo _' }, note: 'More formal' }] },
  'wish-you': { text: 'Te deseo _', nouns: ['mass'], lesson: '**Te deseo** means "I wish you". There\'s no word for "the" or "a" before what you wish.\n\n> **Te deseo** suerte. = I wish you luck.\n> **Te deseo** mucho éxito. = I wish you lots of success.\n\nTo several people, use **les**.\n\n> **Les deseo** suerte. = I wish you all luck.', also: [{ text: 'Le deseo _', note: 'More formal' }, { text: 'Les deseo _', note: 'To several people' }] },

  // Plans and wishes.
  'will-do': { text: '_', form: 'future · yo', point: 'es.future', withObject: { text: 'Lo _' }, also: [{ text: 'Voy a _', form: null, withObject: { text: 'Voy a _lo' } }, { ...loFirst('Voy a _', 'Lo voy a _'), form: null }] },
  'wont': { text: 'No _', form: 'future · yo', point: 'es.future', later: true, withObject: { text: 'No lo _' }, also: [{ text: 'No voy a _', form: null, withObject: { text: 'No voy a _lo' } }, { ...loFirst('No voy a _', 'No lo voy a _'), form: null }] },
  'would': { text: '_', form: 'conditional · yo', point: 'es.conditional', withObject: { text: 'Lo _' } },
  'id-like-to': { text: 'Me gustaría _', point: 'es.conditional', withObject: { text: 'Me gustaría _lo' }, also: [{ text: 'Quisiera _', withObject: { text: 'Quisiera _lo' } }] },
  'if-time': { text: 'Si tienes tiempo, podemos _', point: 'es.si', withObject: { text: 'Si tienes tiempo, podemos _lo' }, also: [loFirst('Si tienes tiempo, podemos _', 'Si tienes tiempo, lo podemos _'), { text: 'Si tiene tiempo, podemos _', withObject: { text: 'Si tiene tiempo, podemos _lo' }, note: 'More formal' }] },
  'if-tell': { text: 'Si _, te aviso', form: 'present · yo', point: 'es.si', withObject: { text: 'Si lo _, te aviso' }, also: [{ text: 'Si _, te avisaré', withObject: { text: 'Si lo _, te avisaré' } }, { text: 'Si _, le aviso', withObject: { text: 'Si lo _, le aviso' }, note: 'More formal' }] },
  'planning': { text: 'Pienso _', lesson: '**Pienso** before another verb means "I\'m planning to". That verb stays in the infinitive, its basic form.\n\n> **Pienso** viajar. = I\'m planning to travel.\n\nOn its own, **pienso** means "I think". It\'s the verb after it that makes it a plan.', withObject: { text: 'Pienso _lo' }, also: [loFirst('Pienso _', 'Lo pienso _')] },

  // Learning Spanish.
  'could-you': { text: '¿Podrías _?', lesson: 'Use **¿podrías?** to ask a friend politely to do something. The verb after it stays in the infinitive, its basic form.\n\n> ¿**Podrías** repetir? = Could you repeat that?\n\nTo someone you call **usted**, use **podría**.\n\n> ¿**Podría** repetir? = Could you repeat that?', withObject: { text: '¿Podrías _lo?' }, also: [loFirst('¿Podrías _?', '¿Lo podrías _?'), { text: '¿Podría _?', impersonal: 'se', withObject: { text: '¿Podría _lo?' }, note: 'More formal' }] },
  'know-how': { text: 'Sé _', lesson: '**Sé** before a verb means "I know how to". There\'s no word for "how", and the verb stays in the infinitive, its basic form.\n\n> **Sé** nadar. = I know how to swim.\n\n**Puedo** is different: it says that you\'re able to right now.\n\n> Hoy **puedo** nadar. = I can swim today.\n\nWrite **sé** with an accent. **Se** without one is another word.', withObject: { text: 'Sé _lo' } },
  'what-means': { text: '¿Qué significa «_»?', lesson: '**¿Qué significa?** asks what a word means.\n\n> ¿**Qué significa** «chamba»? = What does "chamba" mean?\n\nTo ask how to say something, use **¿cómo se dice?**\n\n> ¿**Cómo se dice** «thank you» en español? = How do you say "thank you" in Spanish?' },
};
