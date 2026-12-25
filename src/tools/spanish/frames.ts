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

const WEEKDAYS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

/** The verbs of a morning and an evening said with me and te. */
const REFLEXIVE = ['levantarse', 'despertarse', 'acostarse', 'bañarse', 'vestirse', 'dormirse', 'irse'];

/** Words that already say "very", so there is no more or less of them. */
const NO_DEGREE = ['excelente', 'perfecto', 'horrible', 'increíble', 'delicioso'];

export const SPANISH_FRAMES: Readonly<Record<string, FramePattern>> = {
  // Hello.
  'my-name-is': {
    text: 'Me llamo _',
    lesson: '**Me llamo** gives your name: **Me llamo Ana**. Word for word it is "I call myself".\n\nTo ask, say **¿Cómo se llama?**, or **¿Cómo te llamas?** to a child or someone your own age.\n\nThe names here are examples. Say your own too.',
    names: [{ text: 'Ana' }, { text: 'Carlos' }, { text: 'Lucía' }, { text: 'Miguel' }, { text: 'Sofía' }],
  },
  'im-from': { text: 'Soy de _', lesson: '**Soy de** says where you are from: **Soy de Canadá**. **Soy** is "I am", and **de** is "from".\n\nThe name of a country usually has no article. **Estados Unidos** is said without one too: **Soy de Estados Unidos**.\n\nTo ask, say **¿De dónde es?**' },
  'are-you': { text: '¿Eres de _?', english: 'Are you from {}?', slot: ['place'], point: 'es.ser' },
  // Jobs that are the same for a man and a woman, so the sentence is right whoever says it.
  'i-am-a': { text: 'Soy _', point: 'es.ser', names: [{ text: 'estudiante', english: 'student', noun: 'count' }, { text: 'artista', english: 'artist', noun: 'count' }, { text: 'dentista', english: 'dentist', noun: 'count' }, { text: 'periodista', english: 'journalist', noun: 'count' }] },
  'also': { text: 'Yo también _', form: 'present · yo', point: 'es.present', withObject: { text: 'Yo también lo _' } },
  'do-you-often': { text: '¿_ mucho?', english: 'Do you {} a lot?', form: 'present · tú', point: 'es.present', withObject: { text: '¿Lo _ mucho?' } },
  // The English says who you're speaking to, which is what picks usted or tú.
  'do-you-stranger': { text: 'Disculpe, ¿usted _?', form: 'present · él', point: 'es.usted' },
  'do-you-friend': { text: 'Hola, ¿tú _?', form: 'present · tú', point: 'es.usted' },

  // Family.
  'this-is': { ...agreeing('Es el _', 'Es la _'), english: "It's the {}.", point: 'es.articles' },
  'is-this': { ...agreeing('¿Es un _?', '¿Es una _?'), english: 'Is this a {}?', point: 'es.articles' },
  'a-please': { ...agreeing('Un _, por favor', 'Una _, por favor'), point: 'es.articles' },
  'this-is-my': { text: 'Es mi _', point: 'es.possessive' },
  'this-is-your': { text: '¿Es tu _?', english: 'Is this your {}?', kind: 'question', point: 'es.possessive' },
  'this-is-our': { ...agreeing('Es nuestro _', 'Es nuestra _'), point: 'es.possessive' },
  'i-have-a': { ...agreeing('Tengo un _', 'Tengo una _'), point: 'es.tener' },
  'do-you-have': { ...agreeing('¿Tienes un _?', '¿Tienes una _?'), english: 'Do you have a {}?', slot: ['thing'], point: 'es.tener' },

  // At a café.
  'like': { ...agreeing('Me gusta el _', 'Me gusta la _'), slot: ['food', 'thing'], point: 'es.gustar' },
  'like-many': { ...agreeingMany('Me gustan mucho los _', 'Me gustan mucho las _'), point: 'es.gustar' },
  'dont-like': { ...agreeing('No me gusta el _', 'No me gusta la _'), slot: ['food', 'thing'], point: 'es.no' },
  'not-want-to': { text: 'No quiero _', point: 'es.no', withObject: { text: 'No quiero _lo' } },
  'its-not-the': { ...agreeing('No es el _', 'No es la _'), point: 'es.no' },
  'can-i-have': { ...agreeing('¿Me da el _, por favor?', '¿Me da la _, por favor?'), lesson: '**¿Me da...?** politely asks for something, word for word "do you give me?": **¿Me da la cuenta, por favor?**\n\nTo order, use **un** or **una**: **¿Me da un café?** In a shop, people also start with **Quisiera**, "I would like".' },
  'want-to': { text: 'Quiero _', lesson: 'After **quiero**, the next verb stays in its infinitive (**Quiero comer**).\n\n**Querer** changes its stem with who is speaking: **quieres**, **quiere**, **queremos**.', withObject: { text: 'Quiero _lo' } },
  'can': { text: 'Puedo _', lesson: 'After **puedo**, the next verb stays in its infinitive (**Puedo ayudar**).\n\n**Poder** changes its stem with who is speaking: **puedes**, **puede**, **podemos**.', withObject: { text: 'Puedo _lo' } },

  // Food shopping.
  'two-of': { text: 'Dos _, por favor', form: 'plural', point: 'es.plural' },
  'five-of': { text: 'Cinco _, por favor', form: 'plural', point: 'es.plural' },
  'these-are': { text: 'Son _', form: 'plural', commonNouns: true, point: 'es.plural' },
  'there-is-a': { ...agreeing('Aquí hay un _', 'Aquí hay una _'), point: 'es.hay' },
  'there-is-no': { text: 'No hay _', nouns: ['mass'], point: 'es.hay' },
  'how-much': { ...agreeing('¿Cuánto cuesta el _?', '¿Cuánto cuesta la _?'), lesson: '**¿Cuánto cuesta?** asks what one thing costs: **¿Cuánto cuesta el pan?**, **¿Cuánto cuesta la leche?**\n\nFor more than one, **cuesta** becomes **cuestan**: **¿Cuánto cuestan los huevos?** At a market, people also ask **¿A cuánto está?**' },
  'need': { ...agreeing('Necesito el _', 'Necesito la _'), lesson: '**Necesito** is "I need", and what you need follows it: **Necesito la llave**, **Necesito el dinero**.\n\nBefore a verb, it stays in its infinitive: **Necesito descansar**.' },

  // At home.
  'its-in': { ...agreeing('Está en el _', 'Está en la _'), point: 'es.estar' },
  'on-the-table': { ...agreeing('El _ está en la mesa', 'La _ está en la mesa'), point: 'es.estar' },
  'under-the-table': { ...agreeing('El _ está debajo de la mesa', 'La _ está debajo de la mesa'), point: 'es.estar' },
  'have-a-new': { ...agreeing('Tengo un _ nuevo', 'Tengo una _ nueva'), point: 'es.adjectives' },
  'the-is-new': { ...agreeing('El _ es nuevo', 'La _ es nueva'), point: 'es.adjectives' },

  // Days and time. Ya comí is "I already ate" and "I've already eaten" alike.
  'have-done': { text: 'Ya _', form: 'preterite · yo', point: 'es.preterite', withObject: { text: 'Ya lo _' } },
  'didnt-yesterday': { text: 'Ayer no _', form: 'preterite · yo', point: 'es.preterite', withObject: { text: 'Ayer no lo _' } },
  'last': { ...agreeing('El _ pasado', 'La _ pasada'), commonNouns: undefined, lesson: '**Pasado** ("last") comes after the word and matches it: **el lunes pasado**, **el año pasado**, **la semana pasada**.\n\nWith a day, there is no word for "on": **El lunes trabajé**, "I worked on Monday".' },
  'see-you': { text: 'Nos vemos el _', only: WEEKDAYS, lesson: '**Nos vemos** is "see you", word for word "we see each other". A day of the week takes **el**, with no word for "on": **Nos vemos el lunes**.\n\n**Mañana** has no **el**: **Nos vemos mañana**.' },

  // Around town.
  'go-to': { ...agreeing('Quiero ir al _', 'Quiero ir a la _'), point: 'es.al_del' },
  'drive-to': { ...agreeing('Voy en coche al _', 'Voy en coche a la _'), point: 'es.al_del' },
  'next-to': { ...agreeing('Está al lado del _', 'Está al lado de la _'), point: 'es.al_del' },
  'where-is': { ...agreeing('¿Dónde está el _?', '¿Dónde está la _?'), lesson: '**¿Dónde está?** asks where something is: **¿Dónde está el baño?**, **¿Dónde está la estación?** It is always **estar** for a place, never **ser**.\n\nFor more than one, say **¿Dónde están?**: **¿Dónde están las llaves?**' },
  'get-to': { ...agreeing('¿Cómo llego al _?', '¿Cómo llego a la _?'), lesson: '**¿Cómo llego a...?** asks the way, word for word "how do I arrive at?". **A** and **el** join into **al**: **¿Cómo llego al museo?**, but **¿Cómo llego a la estación?**' },

  // Work.
  'i-am-doing': { text: 'Estoy _', form: 'progressive · gerund', point: 'es.progressive', withObject: { text: 'Lo estoy _' } },
  'still': { text: 'Todavía estoy _', form: 'progressive · gerund', point: 'es.progressive', withObject: { text: 'Todavía lo estoy _' } },
  'need-to': { text: 'Tengo que _', lesson: 'After **tengo que**, the next verb stays in its infinitive (**Tengo que irme**). The **que** never changes.\n\n**Tener** changes with who is speaking: **tienes que**, **tiene que**, **tenemos que**.', withObject: { text: 'Tengo que _lo' } },
  'work-at': { ...agreeing('Trabajo en un _', 'Trabajo en una _'), lesson: '**Trabajo en** says where you work: **Trabajo en un banco**, **Trabajo en una escuela**.\n\nTo say what you do, use **ser** with no article: **Soy maestra**.' },

  // Free time.
  'think-its': { ...agreeing('Creo que es el _', 'Creo que es la _'), point: 'es.creo_que' },
  'think-ill': { text: 'Creo que voy a _', point: 'es.creo_que', withObject: { text: 'Creo que voy a _lo' } },
  'going-to': { text: 'Voy a _', lesson: 'After **voy a**, the next verb stays in its infinitive (**Voy a comer**). It is like "I\'m going to" in English.\n\nOnly **ir** changes with who is speaking: **vas a**, **va a**, **vamos a**.', withObject: { text: 'Voy a _lo' } },
  'shall-we': { text: '¿Vamos a _?', lesson: '**¿Vamos a...?** suggests doing something together: **¿Vamos a comer?**, "Shall we eat?". The verb after it stays in its infinitive.\n\nWithout the question, **Vamos a comer** is "Let\'s eat" or "We\'re going to eat".', withObject: { text: '¿Vamos a _lo?' } },

  // Friends. A person who is the object takes a.
  'visit': { text: 'Voy a ver a mi _', english: "I'm going to see my {}.", point: 'es.personal_a' },
  'calling': { text: 'Estoy llamando a mi _', english: "I'm calling my {}.", point: 'es.personal_a' },
  'miss': { text: 'Extraño a mi _', english: 'I miss my {}.', point: 'es.personal_a' },
  'go-with': { text: 'Voy con mi _', english: "I'm going with my {}.", lesson: '**Con** is "with": **Voy con mi hermana**.\n\n"With me" and "with you" are words of their own: **conmigo**, **contigo**. **¿Vienes conmigo?**, "Are you coming with me?"' },
  'live-with': { text: 'Vivo con mi _', english: 'I live with my {}.', lesson: '**Vivo con** says who you live with: **Vivo con mi novio**.\n\nTo say you live alone, a man says **Vivo solo** and a woman **Vivo sola**.' },

  // Clothes.
  'take-this': { ...agreeing('Me llevo este _', 'Me llevo esta _'), point: 'es.demonstratives' },
  'how-much-that': { ...agreeing('¿Cuánto cuesta ese _?', '¿Cuánto cuesta esa _?'), point: 'es.demonstratives' },
  'ill-take-it': { ...agreeing('¿El _? Me lo llevo', '¿La _? Me la llevo'), point: 'es.lo_la' },
  'dont-have-it': { ...agreeing('¿El _? No lo tengo', '¿La _? No la tengo'), point: 'es.lo_la' },
  'favorite': { ...agreeing('El _ es mi favorito', 'La _ es mi favorita'), lesson: '**Favorito** and the article agree with the word: **El café es mi favorito**, **La sopa es mi favorita**. The pattern picks **el** or **la** for the word you are practicing.' },
  'too': { text: 'Es demasiado _', skip: NO_DEGREE, lesson: '**Demasiado** before an adjective means "too": **Es demasiado caro**. It stays the same whatever it describes.\n\nThe adjective changes for a feminine thing: **La chamarra es demasiado cara**. In conversation, people also just say **Es muy caro**.' },

  // Weather.
  'its-today': { text: 'Hoy hace _', point: 'es.hace', names: [{ text: 'frío', english: 'cold' }, { text: 'calor', english: 'hot' }, { text: 'sol', english: 'sunny' }, { text: 'viento', english: 'windy' }] },
  'feel': { text: 'Tengo _', point: 'es.tener_frio', names: [{ text: 'frío', english: 'cold' }, { text: 'calor', english: 'hot' }, { text: 'hambre', english: 'hungry' }, { text: 'sed', english: 'thirsty' }, { text: 'sueño', english: 'sleepy' }] },
  'not-feeling': { text: 'No tengo _', point: 'es.tener_frio', names: [{ text: 'frío', english: 'cold' }, { text: 'calor', english: 'hot' }, { text: 'hambre', english: 'hungry' }, { text: 'sed', english: 'thirsty' }, { text: 'sueño', english: 'sleepy' }] },
  'so': { text: '¡Qué _!', lesson: '**¡Qué...!** before an adjective is "how...!" or "it\'s so...!": **¡Qué bonito!**, **¡Qué caro!**\n\nIt goes before a noun too: **¡Qué frío!**, "It\'s so cold!", **¡Qué lástima!**, "What a shame!"' },

  // A day in my life. Only a verb with me and te goes in.
  'i-early': { text: '_ temprano', form: 'present · yo', only: REFLEXIVE, point: 'es.reflexive' },
  'do-you-early': { text: '¿_ temprano?', form: 'present · tú', only: REFLEXIVE, point: 'es.reflexive' },
  'dont-have-to': { text: 'No tienes que _', lesson: '**No tienes que** is "you don\'t have to", and the next verb stays in its infinitive: **No tienes que esperar**.\n\nIt doesn\'t forbid anything. To tell someone not to, say **No puedes** or a command: **No esperes**.', withObject: { text: 'No tienes que _lo' } },

  // Cooking. A command not to do something is the subjunctive (No esperes).
  'please-do': { text: '_, por favor', slot: ['action', 'task'], form: 'imperative · tú', point: 'es.imperative' },
  'dont': { text: '¡No _!', slot: ['action', 'task'], form: 'present subjunctive · tú', point: 'es.imperative', withObject: { text: '¡No lo _!' } },
  'one-must': { text: 'Hay que _', impersonal: 'se', point: 'es.se_puede', withObject: { text: 'Hay que _lo' } },
  'can-here': { text: 'Aquí se puede _', impersonal: 'none', point: 'es.se_puede' },
  'cant-here': { text: 'Aquí no se puede _', impersonal: 'none', point: 'es.se_puede' },
  'craving': { ...agreeing('Se me antoja un _', 'Se me antoja una _'), nouns: ['count'], english: "I'm craving a {}.", lesson: '**Se me antoja** is Mexico\'s way to say you feel like having something: **Se me antoja un taco**. Word for word, the food "appeals to me", so for more than one it is **Se me antojan**: **Se me antojan unos tacos**.\n\nIn Spain, people say **Me apetece**.' },
  'allergic': { ...agreeingMany('Tengo alergia a los _', 'Tengo alergia a las _'), lesson: '**Tengo alergia a** is "I\'m allergic to", word for word "I have an allergy to". What you are allergic to takes its article: **Tengo alergia a los huevos**, **Tengo alergia a la leche**.\n\nYou can also say **Soy alérgico a** (a man) or **Soy alérgica a** (a woman).' },

  // Getting around.
  'thanks-for-the': { ...agreeing('Gracias por el _', 'Gracias por la _'), point: 'es.por_para' },
  'thanks-for': { text: 'Gracias por _', point: 'es.por_para', withObject: { text: 'Gracias por _lo' } },
  'so-i-can': { text: 'Estoy ahorrando para _', point: 'es.por_para', withObject: { text: 'Estoy ahorrando para _lo' } },
  'how-long': { ...agreeing('¿Cuánto se tarda en llegar al _?', '¿Cuánto se tarda en llegar a la _?'), lesson: '**¿Cuánto se tarda?** asks how long something takes, and **en llegar a** adds where to: **¿Cuánto se tarda en llegar al aeropuerto?**\n\nThe answer is **Se tarda una hora**.' },
  'dont-forget': { ...agreeing('No olvides el _', 'No olvides la _'), lesson: '**No olvides** tells a friend not to forget something: **No olvides el boleto**. To someone you call **usted**, say **No olvide**.\n\nA verb after it stays in its infinitive: **No olvides llamar**.' },
  'bus-goes-to': { ...agreeing('¿Este autobús va al _?', '¿Este autobús va a la _?'), lesson: '**¿Este autobús va a...?** checks where a bus is going: **¿Este autobús va al centro?**\n\nOf a subway line, say **¿Esta línea va al centro?**' },

  // On vacation.
  'i-have': { text: 'He _', form: 'perfect · participle', point: 'es.present_perfect', withObject: { text: 'Lo he _' } },
  'ever': { text: '¿Alguna vez has _?', form: 'perfect · participle', point: 'es.present_perfect', withObject: { text: '¿Alguna vez lo has _?' } },
  'most': { text: 'Es el más _', skip: NO_DEGREE, point: 'es.superlative' },
  'like-most': { ...agreeing('Lo que más me gusta es el _', 'Lo que más me gusta es la _'), point: 'es.superlative' },
  'been-to': { text: '¿Has estado en _?', nouns: ['name'], lesson: '**¿Has estado en...?** asks whether someone has ever been to a place: **¿Has estado en Oaxaca?** It is **estar** for being in a place.\n\nTo answer, say **Sí, he estado dos veces** or **No, nunca**.' },

  // Health.
  'hurts': { ...agreeing('Me duele el _', 'Me duele la _'), point: 'es.duele' },
  'hurt-many': { ...agreeingMany('Me duelen los _', 'Me duelen las _'), point: 'es.duele' },
  'since': { text: 'Desde el _', only: WEEKDAYS, lesson: '**Desde** says since when. A day of the week takes **el**: **Desde el lunes**. **Ayer** has no article: **Desde ayer**.\n\nFor how long, say **desde hace**: **desde hace dos días**, "for two days".' },
  'should': { text: 'Deberías _', lesson: '**Deberías** is a polite "you should", softer than **debes**. The next verb stays in its infinitive (**Deberías descansar**).', withObject: { text: 'Deberías _lo' } },

  // Animals and nature.
  'that-i-like': { ...agreeing('El _ que me gusta', 'La _ que me gusta'), point: 'es.relative' },
  'afraid-of': { ...agreeingMany('Me dan miedo los _', 'Me dan miedo las _'), slot: ['thing'], lesson: '**Me dan miedo** is "I\'m afraid of", word for word "they give me fear": **Me dan miedo las arañas**.\n\nFor one thing it is **Me da miedo**: **Me da miedo el mar**. You can also say **Tengo miedo**, "I\'m afraid".' },
  'hate': { ...agreeingMany('Odio los _', 'Odio las _'), slot: ['food', 'thing'], lesson: '**Odio** is "I hate". A thing in general takes its article: **Odio los mosquitos**, **Odio las cebollas**.\n\nIt is a strong word. For something milder, say **No me gustan**.' },

  // Feelings. About a man, whose adjective is the word as the card has it.
  'very': { text: 'Está muy _', english: "He's very {}.", skip: NO_DEGREE, point: 'es.estar_feeling' },
  'why-are-you': { text: '¿Por qué está _?', english: 'Why is he {}?', point: 'es.estar_feeling' },
  'because-must': { text: 'Me quedo porque tengo que _', point: 'es.porque', withObject: { text: 'Me quedo porque tengo que _lo' } },
  'worried': { text: 'Me preocupo por mi _', english: "I'm worried about my {}.", lesson: '**Preocuparse por** is "to worry about", and it takes **me** when you are the one worrying: **Me preocupo por mi hijo**.\n\nTo say how you feel right now, a man says **Estoy preocupado** and a woman **Estoy preocupada**.' },
  'proud-of': { text: 'Está orgulloso de su _', english: "He's proud of his {}.", lesson: '**Orgulloso de** is "proud of", with **estar**: **Está orgulloso de su hija**. For a woman, it is **orgullosa**.\n\n**Su** is "his", "her", "their" and the polite "your", so who it is comes from the conversation.' },

  // Describing people.
  'more': { text: 'Es más _ que yo', english: "He's {} than me.", skip: NO_DEGREE, point: 'es.comparative' },
  'like-more': { ...agreeing('Me gusta más el _ que el café', 'Me gusta más la _ que el café'), skip: ['café'], point: 'es.comparative' },
  'not-very': { text: 'No es muy _', skip: NO_DEGREE, lesson: '**No es muy** is a softer way to say something isn\'t: **No es muy alto**, "It\'s not very tall" or "He\'s not very tall".\n\n**Muy** goes before an adjective. Before a verb or on its own, it is **mucho**: **No trabaja mucho**.' },
  'trust': { text: 'Confío en mi _', english: 'I trust my {}.', lesson: '**Confiar en** is "to trust", and it always takes **en**: **Confío en mi amiga**.\n\nWith you, it is **Confío en ti**.' },

  // Telling a story.
  'used-to': { text: 'Antes _', form: 'imperfect · yo', point: 'es.imperfect', withObject: { text: 'Antes lo _' } },
  'while-i': { text: 'Alguien llamó mientras _', form: 'imperfect · yo', point: 'es.imperfect', withObject: { text: 'Alguien llamó mientras lo _' } },
  'i-had': { text: 'Había _', form: 'perfect · participle', point: 'es.pluperfect', withObject: { text: 'Lo había _' } },
  'just': { text: 'Acabo de _', lesson: 'After **acabo de**, the next verb stays in its infinitive (**Acabo de llegar**).\n\nOnly **acabar** changes with who is speaking: **acabas de**, **acaba de**.', withObject: { text: 'Acabo de _lo' } },
  'forgot-to': { text: 'Se me olvidó _', lesson: '**Se me olvidó** is "I forgot", word for word "it got forgotten on me", which is how people usually say it: **Se me olvidó llamar**.\n\nFor something you left or can\'t remember, it is the same: **Se me olvidó tu nombre**.', withObject: { text: 'Se me olvidó _lo' } },

  // Celebrations.
  'want-you-to': { text: 'Quiero que _', form: 'present subjunctive · tú', point: 'es.present_subjunctive', withObject: { text: 'Quiero que lo _' } },
  'hope-you': { text: 'Espero que _', form: 'present subjunctive · tú', point: 'es.present_subjunctive', withObject: { text: 'Espero que lo _' } },
  'wish-you': { text: 'Te deseo _', nouns: ['mass'], lesson: '**Te deseo** wishes someone something, with no article: **Te deseo suerte**, **Te deseo mucho éxito**.\n\nTo several people, say **Les deseo**.' },

  // Plans and wishes.
  'will-do': { text: '_', form: 'future · yo', point: 'es.future', withObject: { text: 'Lo _' } },
  'wont': { text: 'No _', form: 'future · yo', point: 'es.future', later: true, withObject: { text: 'No lo _' } },
  'would': { text: '_', form: 'conditional · yo', point: 'es.conditional', withObject: { text: 'Lo _' } },
  'id-like-to': { text: 'Me gustaría _', point: 'es.conditional', withObject: { text: 'Me gustaría _lo' } },
  'if-time': { text: 'Si tienes tiempo, podemos _', point: 'es.si', withObject: { text: 'Si tienes tiempo, podemos _lo' } },
  'if-tell': { text: 'Si _, te aviso', form: 'present · yo', point: 'es.si', withObject: { text: 'Si lo _, te aviso' } },
  'planning': { text: 'Pienso _', lesson: 'After **pienso**, the next verb stays in its infinitive (**Pienso viajar**). **Pensar** also means to think, so the infinitive after it is what makes it a plan.', withObject: { text: 'Pienso _lo' } },

  // Learning Spanish.
  'could-you': { text: '¿Podrías _?', lesson: '**¿Podrías?** politely asks a friend to do something, and the next verb stays in its infinitive: **¿Podrías repetir?**\n\nTo someone you call **usted**, say **¿Podría?**', withObject: { text: '¿Podrías _lo?' } },
  'know-how': { text: 'Sé _', lesson: '**Saber** and an infinitive is "to know how to", with no word for "how": **Sé nadar**, "I know how to swim".\n\n**Puedo nadar** says that you are able to right now. **Sé** has an accent, and **se** without one is another word.', withObject: { text: 'Sé _lo' } },
  'what-means': { text: '¿Qué significa «_»?', lesson: '**¿Qué significa?** asks what a word means: **¿Qué significa «chamba»?**\n\nTo ask how to say something, use **¿Cómo se dice?**: **¿Cómo se dice «thank you» en español?**' },
};
