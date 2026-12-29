import type { AlsoSaid, FramePattern } from '../frames';

/*
 * French's frames (src/tools/frames.ts), in France's everyday French, by the unit of the course that teaches them
 * (src/tools/courses/french.ts). After a helper (a modal or a short phrase) the slot takes the verb as its headword, which is
 * its infinitive, with a reflexive's pronoun put in for the person (reflexive.ts). A grammar point's own sentences (`point`,
 * grammarCards.ts) may ask for a form of the word (`form`), read from the note's Forms field as Forms practice reads it, or for
 * a noun's plural (src/core/plural.ts). The article and the possessive follow the word (`genders`), and they, au, du, je and ne
 * change before a vowel (elision.ts), so a pattern is written with the plain ones. Only que isn't handled there: write "qu'il".
 * Hand-written, and not checked against a live source: a native speaker's look is worth more than the tests here.
 */

/** A sentence whose words agree with a masculine or a feminine noun, listed by its masculine. Never before a name (la France). */
const agreeing = (m: string, f: string): Pick<FramePattern, 'text' | 'genders' | 'commonNouns'> => ({ text: m, commonNouns: true, genders: { m: { text: m }, f: { text: f } } });

/** A sentence that says more than one, which is the same for both: the noun's plural goes in. */
const many = (text: string): Pick<FramePattern, 'text' | 'commonNouns' | 'form' | 'inflect'> => ({ text, commonNouns: true, form: 'plural', inflect: 'plural' });

/**
 * The same said to someone called vous, with an infinitive after the helper verb. Not of a verb with se, which would take vous (Vous
 * devriez vous lever): reflexive.ts puts in te for every "you".
 */
const politely = (text: string, object: string): Pick<AlsoSaid, 'text' | 'withObject' | 'impersonal' | 'note'> => ({ text, withObject: { text: object }, impersonal: 'none', note: 'More formal' });

/** French verbs whose passé composé takes être (il est allé), so "Il a ___" doesn't fit them. */
const ETRE_VERBS = ['aller', 'venir', 'arriver', 'partir', 'entrer', 'sortir', 'monter', 'descendre', 'naître', 'mourir', 'rester', 'tomber', 'retourner', 'rentrer', 'revenir', 'devenir', 'passer'];

const WEEKDAYS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

/** The verbs of a morning and an evening said with me and te. */
const REFLEXIVE = ['se lever', 'se réveiller', 'se coucher', 'se doucher', "s'habiller", "s'endormir", 'se laver'];

/** Places French doesn't go to with à and le: à la maison is "home", à la place "instead", en ville "to the city", and the rest take sur or dans. */
const NOT_GONE_TO = ['maison', 'ville', 'place', 'pièce', 'chambre', 'coin', 'rue', 'chemin', 'île'];
/** Places something is sur or à in French, never dans. */
const NOT_INSIDE = ['marché', 'place', 'coin', 'rue', 'chemin', 'plage', 'île', 'montagne', 'campagne', 'arrêt', 'quai', 'sortie'];

/** What someone can do because they learned to, which French says with je sais (Je sais nager), not only je peux. */
const LEARNED_SKILLS = ['nager', 'conduire', 'cuisiner', 'danser', 'chanter', 'lire', 'écrire', 'skier'];
/** Verbs whose command to someone called vous isn't their present (soyez, not êtes). */
const OWN_COMMAND = ['être', 'avoir', 'savoir', 'vouloir'];
/** Things that are made, which can be neuf as well as nouveau: never a dog or a park. */
const MADE_THINGS = ['voiture', 'vélo', 'téléphone', 'ordinateur', 'télé', 'frigo', 'table', 'chaise', 'lit', 'canapé', 'lampe', 'chemise', 't-shirt', 'pull', 'pantalon', 'robe', 'jupe', 'veste', 'manteau', 'chapeau', 'sac', 'valise', 'parapluie', 'guitare', 'couteau', 'casserole', 'poêle'];

/** Words that already say "very", so there is no more or less of them. */
const NO_DEGREE = ['excellent', 'parfait', 'horrible', 'incroyable', 'délicieux', 'magnifique'];
/** Said with a word of their own instead of plus: meilleur, pire. */
const OWN_COMPARATIVE = ['bon', 'mauvais'];
/** Said of someone with il or elle, never with c'est: "C'est timide" is about nobody. */
const OF_SOMEONE = ['jeune', 'âgé', 'timide', 'patient', 'paresseux'];

export const FRENCH_FRAMES: Readonly<Record<string, FramePattern>> = {
  // Hello.
  'my-name-is': {
    text: "Je m'appelle _",
    lesson: 'Use **je m\'appelle** to say your name. Word for word it means "I call myself".\n\n> **Je m\'appelle** Léa. = My name is Léa.\n\nTo ask someone\'s name politely, use **vous**. To a child or someone your own age, use **tu**.\n\n> Comment **vous appelez-vous** ? = What\'s your name?\n> **Tu t\'appelles** comment ? = What\'s your name?\n\nThe names here are examples. Say your own too.',
    names: [{ text: 'Léa' }, { text: 'Lucas' }, { text: 'Camille' }, { text: 'Hugo' }, { text: 'Inès' }],
  },
  // A country has an article in French, which joins with de, so each name is given with its own.
  'im-from': {
    text: 'Je viens _',
    lesson: 'Use **je viens de** to say where you\'re from. Word for word it means "I come from".\n\n> Je viens **de** Paris. = I\'m from Paris.\n\nWith a country, **de** depends on its gender.\n\n> Je viens **de** France. = I\'m from France. (feminine)\n> Je viens **du** Canada. = I\'m from Canada. (masculine)\n> Je viens **des** États-Unis. = I\'m from the United States. (plural)\n> Je viens **d\'**Angleterre. = I\'m from England. (before a vowel)\n\nTo ask, put **d\'où** (from where) last.\n\n> Vous venez **d\'où** ? = Where are you from?',
    names: [{ text: 'de France', english: 'France' }, { text: 'du Canada', english: 'Canada' }, { text: 'des États-Unis', english: 'the United States' }, { text: "d'Angleterre", english: 'England' }, { text: 'de Belgique', english: 'Belgium' }, { text: 'du Mexique', english: 'Mexico' }],
  },
  'are-you': { text: 'Vous êtes de _ ?', english: 'Are you from {}?', point: 'fr.etre', names: [{ text: 'Paris' }, { text: 'Lyon' }, { text: 'Londres', english: 'London' }, { text: 'Genève', english: 'Geneva' }, { text: 'Montréal', english: 'Montreal' }], also: [{ text: 'Vous venez de _ ?' }, { text: 'Est-ce que vous êtes de _ ?' }, { text: 'Tu es de _ ?', note: 'To a friend' }] },
  // Jobs that are the same for a man and a woman, so the sentence is right whoever says it.
  'i-am-a': { text: 'Je suis _', point: 'fr.etre', names: [{ text: 'artiste', english: 'artist', noun: 'count' }, { text: 'dentiste', english: 'dentist', noun: 'count' }, { text: 'journaliste', english: 'journalist', noun: 'count' }, { text: 'architecte', english: 'architect', noun: 'count' }] },
  'also': { text: 'Moi aussi, je _', form: 'present · je', point: 'fr.present', withObject: { text: 'Moi aussi, je le _' }, also: [{ text: 'Je _ aussi', withObject: { text: 'Je le _ aussi' } }] },
  'do-you-often': { text: 'Tu _ beaucoup ?', english: 'Do you {} a lot?', form: 'present · tu', point: 'fr.present', also: [{ text: 'Est-ce que tu _ beaucoup ?' }, { text: 'Vous _ beaucoup ?', form: 'present · vous', note: 'More formal' }] },
  // The English says who you're speaking to, which is what picks vous or tu.
  'do-you-stranger': { text: 'Excusez-moi, vous _ ?', form: 'present · vous', point: 'fr.tu_vous', also: [{ text: 'Excusez-moi, est-ce que vous _ ?' }, { text: 'Excusez-moi, _-vous ?', note: 'Formal and written' }] },
  'do-you-friend': { text: 'Salut, tu _ ?', form: 'present · tu', point: 'fr.tu_vous', also: [{ text: 'Salut, est-ce que tu _ ?' }] },

  // Family.
  'this-is': { ...agreeing("C'est le _", "C'est la _"), english: "It's the {}.", point: 'fr.articles' },
  'is-this': { ...agreeing("C'est un _ ?", "C'est une _ ?"), english: 'Is this a {}?', point: 'fr.articles', also: [{ ...agreeing("Est-ce que c'est un _ ?", "Est-ce que c'est une _ ?") }] },
  'a-please': { ...agreeing("Un _, s'il vous plaît", "Une _, s'il vous plaît"), point: 'fr.articles', also: [{ ...agreeing("Un _, s'il te plaît", "Une _, s'il te plaît"), note: 'To a friend' }] },
  'this-is-my': { ...agreeing("C'est mon _", "C'est ma _"), point: 'fr.possessive' },
  'this-is-your': { ...agreeing("C'est ton _ ?", "C'est ta _ ?"), english: 'Is this your {}?', kind: 'question', point: 'fr.possessive', also: [{ ...agreeing("Est-ce que c'est ton _ ?", "Est-ce que c'est ta _ ?") }, { text: "C'est votre _ ?", note: 'More formal' }] },
  'this-is-our': { ...agreeing("C'est notre _", "C'est notre _"), point: 'fr.possessive' },
  'i-have-a': { ...agreeing("J'ai un _", "J'ai une _"), point: 'fr.avoir' },
  'do-you-have': { ...agreeing('Tu as un _ ?', 'Tu as une _ ?'), english: 'Do you have a {}?', slot: ['thing'], point: 'fr.avoir', also: [{ ...agreeing('Est-ce que tu as un _ ?', 'Est-ce que tu as une _ ?') }, { ...agreeing("T'as un _ ?", "T'as une _ ?"), note: 'In conversation' }, { ...agreeing('Vous avez un _ ?', 'Vous avez une _ ?'), note: 'More formal' }] },

  // At a café.
  'like': { ...agreeing("J'aime le _", "J'aime la _"), slot: ['food', 'thing'], point: 'fr.aimer' },
  'like-many': { ...many("J'aime beaucoup les _"), point: 'fr.aimer' },
  'dont-like': { ...agreeing("Je n'aime pas le _", "Je n'aime pas la _"), slot: ['food', 'thing'], point: 'fr.ne_pas', also: [{ ...agreeing("J'aime pas le _", "J'aime pas la _"), note: 'In conversation' }] },
  'not-want-to': { text: 'Je ne veux pas _', point: 'fr.ne_pas', withObject: { text: 'Je ne veux pas le _' }, also: [{ text: 'Je veux pas _', withObject: { text: 'Je veux pas le _' }, note: 'In conversation' }] },
  'its-not-the': { ...agreeing("Ce n'est pas le _", "Ce n'est pas la _"), point: 'fr.ne_pas', also: [{ ...agreeing("C'est pas le _", "C'est pas la _"), note: 'In conversation' }] },
  'can-i-have': { ...agreeing("Je peux avoir le _, s'il vous plaît ?", "Je peux avoir la _, s'il vous plaît ?"), lesson: 'Use **je peux avoir...?** to ask politely for something.\n\n> **Je peux avoir** l\'addition, s\'il vous plaît ? = Can I have the check, please?\n\nTo order something, use **un** or **une** in place of "the".\n\n> Je peux avoir **un** café ? = Can I have a coffee?\n\nYou can also start with **je voudrais** (I\'d like), or only say what you want.\n\n> **Je voudrais** un café. = I\'d like a coffee.\n> Un café, s\'il vous plaît. = A coffee, please.', also: [{ ...agreeing("Est-ce que je peux avoir le _, s'il vous plaît ?", "Est-ce que je peux avoir la _, s'il vous plaît ?") }, { ...agreeing("Je voudrais le _, s'il vous plaît", "Je voudrais la _, s'il vous plaît"), kind: 'statement' }, { ...agreeing("Je peux avoir le _, s'il te plaît ?", "Je peux avoir la _, s'il te plaît ?"), note: 'To a friend' }] },
  'want-to': { text: 'Je voudrais _', lesson: "Use **je voudrais** to say what you'd like to do. The verb after it stays in the infinitive, its basic form.\n\n> **Je voudrais** manger. = I'd like to eat.\n\n**Je veux** (I want) means the same, but it's less polite.\n\n> **Je veux** manger. = I want to eat.", withObject: { text: 'Je voudrais le _' }, also: [{ text: 'Je veux _', withObject: { text: 'Je veux le _' }, note: 'More direct' }] },
  'can': { text: 'Je peux _', lesson: '**Je peux** means "I can". The verb after it stays in the infinitive, its basic form.\n\n> Je **peux** aider. = I can help.\n\nTo talk about someone else, change **peux**.\n\n> Tu **peux** aider ? = Can you help?\n> Elle **peut** aider. = She can help.\n> Nous **pouvons** aider. = We can help.', withObject: { text: 'Je peux le _' }, also: [{ text: 'Je sais _', withObject: { text: 'Je sais le _' }, only: LEARNED_SKILLS, note: 'For a skill you have learned' }] },

  // Food shopping. Du and de la before what isn't counted, and pas de after not.
  'two-of': { text: "Deux _, s'il vous plaît", form: 'plural', point: 'fr.plural', also: [{ text: "Deux _, s'il te plaît", note: 'To a friend' }] },
  'five-of': { text: "Cinq _, s'il vous plaît", form: 'plural', point: 'fr.plural', also: [{ text: "Cinq _, s'il te plaît", note: 'To a friend' }] },
  'these-are': { ...many('Ce sont des _'), point: 'fr.plural' },
  'add-too': { ...agreeing('Je voudrais aussi du _', 'Je voudrais aussi de la _'), english: "I'd like some {} too.", nouns: ['mass'], point: 'fr.partitive', also: [{ ...agreeing('Moi aussi, je voudrais du _', 'Moi aussi, je voudrais de la _') }, { ...agreeing("J'aimerais aussi du _", "J'aimerais aussi de la _") }] },
  'i-have-no': { text: "Je n'ai pas de _", nouns: ['mass'], point: 'fr.partitive', also: [{ text: "J'ai pas de _", note: 'In conversation' }] },
  'there-is-a': { ...agreeing('Il y a un _ ici', 'Il y a une _ ici'), skip: ['campagne'], point: 'fr.il_y_a' },
  'there-is-no': { text: "Il n'y a pas de _", nouns: ['mass'], point: 'fr.il_y_a', also: [{ text: 'Il y a pas de _', note: 'In conversation' }] },
  'how-much': { ...agreeing('Combien coûte le _ ?', 'Combien coûte la _ ?'), lesson: "**Combien coûte...?** asks the price of something.\n\n> **Combien coûte** le pain ? = How much is the bread?\n> **Combien coûte** la salade ? = How much is the salad?\n\nFor more than one thing, use **coûtent**.\n\n> Combien **coûtent** les œufs ? = How much are the eggs?\n\nIf you're pointing at something, this is enough.\n\n> **C'est combien** ? = How much is it?", also: [{ ...agreeing("C'est combien, le _ ?", "C'est combien, la _ ?"), note: 'In conversation' }] },
  'need': { ...agreeing("J'ai besoin du _", "J'ai besoin de la _"), lesson: '**J\'ai besoin de** means "I need". Word for word it\'s "I have need of".\n\n> J\'ai besoin **de** la clé. = I need the key.\n\n**De** and **le** join into **du**.\n\n> J\'ai besoin **du** livre. = I need the book.\n\nIt\'s also for something you need to do. The verb stays in the infinitive, its basic form.\n\n> J\'ai besoin **de dormir**. = I need to sleep.' },

  // At home.
  'its-in': { ...agreeing("C'est dans le _", "C'est dans la _"), skip: NOT_INSIDE, point: 'fr.dans_sur' },
  'on-the-table': { ...agreeing('Le _ est sur la table', 'La _ est sur la table'), point: 'fr.dans_sur' },
  'under-the-table': { ...agreeing('Le _ est sous la table', 'La _ est sous la table'), point: 'fr.dans_sur' },
  'have-a-new': { ...agreeing("J'ai un nouveau _", "J'ai une nouvelle _"), point: 'fr.adjectives', also: [{ ...agreeing("J'ai un _ neuf", "J'ai une _ neuve"), only: MADE_THINGS, note: 'Just made, never used' }] },
  'the-is-new': { ...agreeing('Le _ est nouveau', 'La _ est nouvelle'), point: 'fr.adjectives', also: [{ ...agreeing('Le _ est neuf', 'La _ est neuve'), only: MADE_THINGS, note: 'Just made, never used' }] },

  // Days and time. J'ai déjà mangé is "I already ate" and "I've already eaten" alike.
  'have-done': { text: "J'ai déjà _", form: 'perfect · participle', skip: ETRE_VERBS, point: 'fr.passe_compose', withObject: { text: "Je l'ai déjà _" } },
  'didnt-yesterday': { text: "Je n'ai pas _ hier", form: 'perfect · participle', skip: ETRE_VERBS, point: 'fr.passe_compose', withObject: { text: "Je ne l'ai pas _ hier" }, also: [{ text: "J'ai pas _ hier", withObject: { text: "Je l'ai pas _ hier" }, note: 'In conversation' }] },
  'he-did': { text: 'Il a _', form: 'perfect · participle', skip: ETRE_VERBS, point: 'fr.passe_compose', withObject: { text: "Il l'a _" } },
  'last': { ...agreeing('Le _ dernier', 'La _ dernière'), only: ['mois', 'semaine', 'année', 'week-end', 'nuit', 'printemps', 'été', 'automne', 'hiver'], lesson: '**Dernier** means "last", and goes after the noun. After a feminine noun, it\'s **dernière**.\n\n> le mois **dernier** = last month\n> la semaine **dernière** = last week\n\nA day of the week has no word for "the".\n\n> lundi **dernier** = last Monday\n\nThere are two ways to say "last night".\n\n> **hier soir** = last night, in the evening\n> **la nuit dernière** = last night, while people sleep' },
  'see-you': { text: 'À _ !', only: WEEKDAYS, lesson: '**À** with a day or a time means "see you". There\'s no word for "on".\n\n> **À** lundi ! = See you on Monday!\n> **À** demain ! = See you tomorrow!\n> **À** ce soir ! = See you tonight!\n\nIf you don\'t know when, use **à bientôt**.\n\n> **À bientôt** ! = See you soon!' },

  // Around town. À and le join into au, and de and le into du.
  'go-to': { ...agreeing('Je veux aller au _', 'Je veux aller à la _'), skip: NOT_GONE_TO, point: 'fr.aller_a', also: [{ ...agreeing('Je voudrais aller au _', 'Je voudrais aller à la _'), note: 'More polite' }] },
  'drive-to': { ...agreeing('Je vais au _ en voiture', 'Je vais à la _ en voiture'), skip: NOT_GONE_TO, point: 'fr.aller_a' },
  'next-to': { ...agreeing("C'est à côté du _", "C'est à côté de la _"), point: 'fr.aller_a' },
  'where-is': { ...agreeing('Où est le _ ?', 'Où est la _ ?'), lesson: "**Où est...?** asks where something is.\n\n> **Où est** le musée ? = Where is the museum?\n> **Où est** la gare ? = Where is the train station?\n\nFor more than one thing, use **sont**.\n\n> Où **sont** les toilettes ? = Where are the restrooms?\n\nIn conversation, people often put **où** at the end of the question.\n\n> Elle est **où**, la gare ? = Where's the train station?", also: [{ ...agreeing('Il est où, le _ ?', 'Elle est où, la _ ?'), note: 'In conversation' }] },
  'get-to': { ...agreeing('Comment aller au _ ?', 'Comment aller à la _ ?'), skip: NOT_GONE_TO, lesson: 'Use **comment aller à...?** to ask the way.\n\n> Comment aller **à** la gare ? = How do I get to the train station?\n\n**À** and **le** join into **au**.\n\n> Comment aller **au** musée ? = How do I get to the museum?\n\nIf you stop someone on the street, start politely.\n\n> **Excusez-moi, pour aller** à la gare ? = Excuse me, how do I get to the train station?', also: [{ ...agreeing("Pour aller au _, s'il vous plaît ?", "Pour aller à la _, s'il vous plaît ?"), note: 'To someone in the street' }] },

  // Work.
  'do-you-sir': { text: 'Est-ce que vous _, monsieur ?', form: 'present · vous', point: 'fr.est_ce_que', also: [{ text: 'Vous _, monsieur ?' }, { text: '_-vous, monsieur ?', note: 'Formal and written' }] },
  'do-you-maam': { text: 'Est-ce que vous _, madame ?', form: 'present · vous', point: 'fr.est_ce_que', also: [{ text: 'Vous _, madame ?' }, { text: '_-vous, madame ?', note: 'Formal and written' }] },
  'where-do-you': { text: 'Où est-ce que tu _ ?', form: 'present · tu', point: 'fr.est_ce_que', also: [{ text: 'Tu _ où ?', note: 'In conversation' }, { text: 'Où est-ce que vous _ ?', form: 'present · vous', note: 'More formal' }] },
  'need-to': { text: 'Je dois _', lesson: '**Je dois** means "I have to" or "I need to". The verb after it stays in the infinitive, its basic form.\n\n> Je **dois** partir. = I have to leave.\n\nTo talk about someone else, change **dois**.\n\n> Tu **dois** partir. = You have to leave.\n> Elle **doit** partir. = She has to leave.\n> Nous **devons** partir. = We have to leave.', withObject: { text: 'Je dois le _' }, also: [{ text: "J'ai besoin de _", withObject: { text: "J'ai besoin de le _" } }, { text: 'Il faut que je _', form: 'subjunctive · je', withObject: { text: 'Il faut que je le _' } }] },
  'work-at': { ...agreeing('Je travaille dans un _', 'Je travaille dans une _'), skip: [...NOT_INSIDE, 'poste'], lesson: '**Je travaille dans** says what kind of place you work in.\n\n> Je travaille **dans** un bureau. = I work in an office.\n> Je travaille **dans** une école. = I work at a school.\n\nWith the name of a company, use **chez**.\n\n> Je travaille **chez** Renault. = I work at Renault.\n\nTo say what your job is, leave out the word for "a".\n\n> **Je suis** professeur. = I\'m a teacher.' },
  'right-now': { text: 'Je suis en train de _', lesson: "Use **je suis en train de** to say that you're in the middle of something. The verb after it stays in the infinitive, its basic form.\n\n> **Je suis en train de** manger. = I'm eating right now.\n\nBefore a vowel, **de** becomes **d'**.\n\n> Je suis en train **d'**écrire. = I'm writing right now.\n\nOften the present is enough.\n\n> **Je mange**. = I eat. / I'm eating.", withObject: { text: 'Je suis en train de le _' }, also: [{ text: 'Je _', form: 'present · je', withObject: { text: 'Je le _' } }] },

  // Free time.
  'going-to': { text: 'Je vais _', point: 'fr.near_future', withObject: { text: 'Je vais le _' } },
  'when-will': { text: 'Quand est-ce que tu vas _ ?', point: 'fr.near_future', withObject: { text: 'Quand est-ce que tu vas le _ ?' }, also: [{ text: 'Tu vas _ quand ?', withObject: { text: 'Tu vas le _ quand ?' }, note: 'In conversation' }, politely('Quand est-ce que vous allez _ ?', 'Quand est-ce que vous allez le _ ?')] },
  // On is "we" with the verb of il, and proposes something as a question.
  'shall-we': { text: 'On _ ?', form: 'present · il', point: 'fr.on', withObject: { text: 'On le _ ?' }, also: [{ text: "Est-ce qu'on _ ?", withObject: { text: "Est-ce qu'on le _ ?" } }] },
  'walk-every-day': { ...agreeing('On va au _ tous les jours', 'On va à la _ tous les jours'), skip: NOT_GONE_TO, english: 'We go to the {} every day.', point: 'fr.on', also: [{ ...agreeing('Nous allons au _ tous les jours', 'Nous allons à la _ tous les jours'), note: 'More formal' }] },
  'think-its': { ...agreeing("Je pense que c'est le _", "Je pense que c'est la _"), point: 'fr.je_pense_que', also: [{ ...agreeing("Je crois que c'est le _", "Je crois que c'est la _"), note: 'A little less sure' }] },
  'think-ill': { text: 'Je pense que je vais _', point: 'fr.je_pense_que', withObject: { text: 'Je pense que je vais le _' }, also: [{ text: 'Je pense que je _', form: 'future · je', withObject: { text: 'Je pense que je le _' } }, { text: 'Je crois que je vais _', withObject: { text: 'Je crois que je vais le _' }, note: 'A little less sure' }] },

  // Friends.
  'visit': { ...agreeing('Je vais chez mon _', 'Je vais chez ma _'), english: "I'm going to my {}'s place.", point: 'fr.chez' },
  'go-with': { ...agreeing("J'y vais avec mon _", "J'y vais avec ma _"), english: "I'm going with my {}.", lesson: '**J\'y vais** means "I\'m going", and **avec** (with) says who with.\n\n> J\'y vais **avec** ma sœur. = I\'m going with my sister.\n> Tu viens **avec moi** ? = Are you coming with me?\n\n**Y** means "there". French needs it when you don\'t name the place.\n\n> Je vais au parc. = I\'m going to the park.\n> J\'**y** vais. = I\'m going.' },
  'live-with': { ...agreeing("J'habite avec mon _", "J'habite avec ma _"), english: 'I live with my {}.', lesson: "**J'habite avec** says who you live with.\n\n> **J'habite avec** mon copain. = I live with my boyfriend.\n\nTo say that you live alone, a man uses **seul** and a woman uses **seule**.\n\n> J'habite **seul**. = I live alone. (a man speaking)\n> J'habite **seule**. = I live alone. (a woman speaking)" },
  'miss': { ...agreeing('Mon _ me manque', 'Ma _ me manque'), english: 'I miss my {}.', lesson: 'French says this the other way around: the person you miss comes first. Word for word it\'s "my sister is missing to me".\n\n> Ma sœur **me manque**. = I miss my sister.\n\nFor more than one person, use **manquent**.\n\n> Mes amis me **manquent**. = I miss my friends.\n\n"I miss you" starts with **tu**.\n\n> **Tu me manques**. = I miss you.' },

  // Clothes.
  'take-this': { ...agreeing('Je prends ce _', 'Je prends cette _'), point: 'fr.demonstratives', also: [{ ...agreeing('Je vais prendre ce _', 'Je vais prendre cette _') }, { ...agreeing('Je prends ce _-ci', 'Je prends cette _-ci'), note: 'To tell two apart' }] },
  'how-much-that': { ...agreeing('Combien coûte ce _ ?', 'Combien coûte cette _ ?'), point: 'fr.demonstratives', also: [{ ...agreeing('Combien coûte ce _-là ?', 'Combien coûte cette _-là ?'), note: 'To tell two apart' }, { ...agreeing("C'est combien, ce _ ?", "C'est combien, cette _ ?"), note: 'In conversation' }] },
  'ill-take-it': { ...agreeing('Le _ ? Je le prends', 'La _ ? Je la prends'), point: 'fr.le_la', also: [{ ...agreeing('Le _ ? Je vais le prendre', 'La _ ? Je vais la prendre') }] },
  'dont-have-it': { ...agreeing("Le _ ? Je ne l'ai pas", "La _ ? Je ne l'ai pas"), point: 'fr.le_la', also: [{ ...agreeing("Le _ ? Je l'ai pas", "La _ ? Je l'ai pas"), note: 'In conversation' }] },
  'favorite': { ...agreeing('Le _ est mon préféré', 'La _ est ma préférée'), lesson: "Use this to say what you like best. With a masculine noun, it's **mon préféré**. With a feminine one, it's **ma préférée**.\n\n> **Le** café est **mon préféré**. = Coffee is my favorite.\n> **La** soupe est **ma préférée**. = Soup is my favorite.\n\nOn this card, **le** or **la** is chosen for you." },
  'too': { text: "C'est trop _", skip: [...NO_DEGREE, ...OF_SOMEONE, 'mauvais'], lesson: '**Trop** before an adjective means "too", as in "too expensive".\n\n> C\'est **trop** cher. = It\'s too expensive.\n\nAfter **c\'est**, the adjective is always masculine. If you name the thing, the adjective matches it.\n\n> C\'est trop **petit**. = It\'s too small.\n> La robe est trop **petite**. = The dress is too small.' },

  // Weather.
  'its-today': { text: "Il fait _ aujourd'hui", point: 'fr.il_fait', names: [{ text: 'froid', english: 'cold' }, { text: 'chaud', english: 'hot' }, { text: 'beau', english: 'nice out' }, { text: 'frais', english: 'cool' }] },
  'feel': { text: "J'ai _", point: 'fr.avoir_froid', names: [{ text: 'froid', english: 'cold' }, { text: 'chaud', english: 'hot' }, { text: 'faim', english: 'hungry' }, { text: 'soif', english: 'thirsty' }, { text: 'sommeil', english: 'sleepy' }] },
  'not-feeling': { text: "Je n'ai pas _", point: 'fr.avoir_froid', names: [{ text: 'froid', english: 'cold' }, { text: 'chaud', english: 'hot' }, { text: 'faim', english: 'hungry' }, { text: 'soif', english: 'thirsty' }, { text: 'sommeil', english: 'sleepy' }], also: [{ text: "J'ai pas _", note: 'In conversation' }] },
  'so': { text: "C'est tellement _ !", skip: [...NO_DEGREE, ...OF_SOMEONE], lesson: '**Tellement** before an adjective means "so".\n\n> C\'est **tellement** beau ! = It\'s so beautiful!\n\nYou can also start with **comme**.\n\n> **Comme** c\'est beau ! = How beautiful!\n\nAmong friends, people use **trop**. Here it means "so", not "too".\n\n> C\'est **trop** beau ! = It\'s so beautiful!', also: [{ text: "Comme c'est _ !" }, { text: "C'est trop _ !", note: 'Among friends' }] },

  // A day in my life. Only a verb with me and te goes in, and its form brings them.
  'i-early': { text: 'Je _ tôt', form: 'present · je', only: REFLEXIVE, point: 'fr.reflexive' },
  'do-you-early': { text: 'Tu _ tôt ?', form: 'present · tu', only: REFLEXIVE, point: 'fr.reflexive', also: [{ text: 'Est-ce que tu _ tôt ?' }, { text: 'Vous _ tôt ?', form: 'present · vous', note: 'More formal' }] },
  'dont-have-to': { text: "Tu n'as pas besoin de _", lesson: '**Tu n\'as pas besoin de** means "you don\'t have to". The verb after it stays in the infinitive, its basic form.\n\n> **Tu n\'as pas besoin de** venir. = You don\'t have to come.\n> Tu n\'as pas besoin **d\'**attendre. = You don\'t have to wait.\n\n**Tu ne dois pas** is different: it says that something isn\'t allowed.\n\n> **Tu ne dois pas** fumer ici. = You must not smoke here.', withObject: { text: "Tu n'as pas besoin de le _" }, also: [{ text: "T'as pas besoin de _", withObject: { text: "T'as pas besoin de le _" }, note: 'In conversation' }, politely("Vous n'avez pas besoin de _", "Vous n'avez pas besoin de le _")] },

  // Cooking. A reflexive's command changes its pronoun (lève-toi), so "don't" leaves those out.
  'please-do': { text: "_, s'il te plaît", slot: ['action', 'task'], form: 'imperative · tu', point: 'fr.imperative', withObject: { text: "_-le, s'il te plaît" }, also: [{ text: "_, s'il vous plaît", form: 'present · vous', impersonal: 'none', skip: OWN_COMMAND, withObject: { text: "_-le, s'il vous plaît" }, note: 'More formal' }] },
  'dont': { text: 'Ne _ pas !', slot: ['action', 'task'], form: 'imperative · tu', impersonal: 'none', point: 'fr.imperative', withObject: { text: 'Ne le _ pas !' }, also: [{ text: '_ pas !', withObject: { text: 'Le _ pas !' }, note: 'In conversation' }, { text: 'Ne _ pas !', form: 'present · vous', skip: OWN_COMMAND, withObject: { text: 'Ne le _ pas !' }, note: 'More formal' }] },
  'one-must': { text: 'Il faut _', impersonal: 'se', point: 'fr.il_faut', withObject: { text: 'Il faut le _' }, also: [{ text: 'Tu dois _', impersonal: undefined, withObject: { text: 'Tu dois le _' }, note: 'To a friend' }, { text: 'Il faut que tu _', form: 'subjunctive · tu', withObject: { text: 'Il faut que tu le _' }, note: 'To a friend' }, politely('Vous devez _', 'Vous devez le _')] },
  'can-here': { text: 'On peut _ ici', impersonal: 'se', point: 'fr.il_faut', also: [{ text: 'Tu peux _ ici', impersonal: undefined, note: 'To a friend' }, { text: 'Vous pouvez _ ici', impersonal: 'none', note: 'More formal' }] },
  'cant-here': { text: 'On ne peut pas _ ici', impersonal: 'se', point: 'fr.il_faut', also: [{ text: 'On peut pas _ ici', note: 'In conversation' }, { text: 'Tu ne peux pas _ ici', impersonal: undefined, note: 'To a friend' }, { text: 'Vous ne pouvez pas _ ici', impersonal: 'none', note: 'More formal' }] },
  'want-thing': { ...agreeing('Du _ ? Tu en veux ?', 'De la _ ? Tu en veux ?'), english: '{}? Do you want some?', slot: ['food'], nouns: ['mass'], point: 'fr.en', also: [{ ...agreeing('Du _ ? Est-ce que tu en veux ?', 'De la _ ? Est-ce que tu en veux ?') }, { ...agreeing('Du _ ? Vous en voulez ?', 'De la _ ? Vous en voulez ?'), note: 'More formal' }] },
  'dont-have': { ...agreeing("Du _ ? On n'en a pas", "De la _ ? On n'en a pas"), english: "{}? We don't have any.", slot: ['food'], nouns: ['mass'], point: 'fr.en', also: [{ ...agreeing("Du _ ? Nous n'en avons pas", "De la _ ? Nous n'en avons pas"), note: 'More formal' }] },
  'craving': { ...agreeing("J'ai envie d'un _", "J'ai envie d'une _"), nouns: ['count'], english: "I'm craving a {}.", lesson: "Use **j'ai envie de** for something you feel like eating or drinking.\n\n> **J'ai envie d'**un croissant. = I'm craving a croissant.\n\nIf it's something you don't count, leave out **un** or **une**.\n\n> **J'ai envie de** chocolat. = I'm craving chocolate.\n\nIt's also for something you feel like doing. The verb stays in the infinitive, its basic form.\n\n> **J'ai envie de** dormir. = I feel like sleeping." },
  'allergic': { ...many('Je suis allergique aux _'), skip: ['rhume'], lesson: '**Je suis allergique à** means "I\'m allergic to". A man and a woman say it the same way. **À** and **les** join into **aux**.\n\n> Je suis allergique **aux** noix. = I\'m allergic to nuts.\n\nFor something you don\'t count, use **au** or **à la**.\n\n> Je suis allergique **au** lait. = I\'m allergic to milk.' },

  // Getting around.
  'thanks-for-the': { ...agreeing('Merci pour le _', 'Merci pour la _'), point: 'fr.pour' },
  'so-i-can': { text: "J'économise pour _", point: 'fr.pour', withObject: { text: "J'économise pour le _" }, also: [{ text: "J'économise pour pouvoir _", withObject: { text: "J'économise pour pouvoir le _" } }] },
  'how-long': { ...agreeing('Il faut combien de temps pour aller au _ ?', 'Il faut combien de temps pour aller à la _ ?'), skip: NOT_GONE_TO, lesson: "Use **il faut combien de temps pour aller à...?** to ask how long a trip takes.\n\n> **Il faut combien de temps pour aller à** l'aéroport ? = How long does it take to get to the airport?\n\nThe answer starts with **il faut**.\n\n> **Il faut** une heure. = It takes an hour.", also: [{ ...agreeing("Combien de temps est-ce qu'il faut pour aller au _ ?", "Combien de temps est-ce qu'il faut pour aller à la _ ?") }] },
  'dont-forget': { ...agreeing("N'oublie pas le _", "N'oublie pas la _"), lesson: "Use **n'oublie pas** to tell a friend not to forget something.\n\n> **N'oublie pas** le billet. = Don't forget the ticket.\n\nTo someone you call **vous**, use **n'oubliez pas**.\n\n> **N'oubliez pas** le billet. = Don't forget the ticket.\n\nBefore a verb, add **de**, or **d'** before a vowel.\n\n> N'oublie pas **d'**appeler. = Don't forget to call.", also: [{ ...agreeing('Oublie pas le _', 'Oublie pas la _'), note: 'In conversation' }, { ...agreeing("N'oubliez pas le _", "N'oubliez pas la _"), note: 'More formal' }] },
  'bus-goes-to': { ...agreeing('Ce bus va au _ ?', 'Ce bus va à la _ ?'), skip: NOT_GONE_TO, lesson: 'Use **ce bus va à...?** to check where a bus is going.\n\n> **Ce bus va à** la gare ? = Does this bus go to the train station?\n\nFor a train, use **ce train**. The name of a city has no word for "the".\n\n> **Ce train** va à Lyon ? = Does this train go to Lyon?', also: [{ ...agreeing('Est-ce que ce bus va au _ ?', 'Est-ce que ce bus va à la _ ?') }] },
  'risk': { text: 'Je risque de _', lesson: "Use **je risque de** for something that could happen to you, usually something bad. The verb after it stays in the infinitive, its basic form.\n\n> **Je risque de** perdre. = I might lose.\n\nBefore a vowel, **de** becomes **d'**.\n\n> Je risque **d'**être en retard. = I might be late.", withObject: { text: 'Je risque de le _' } },

  // On vacation. Only a verb whose past takes être goes in, and its participle takes an e for a woman.
  'he-has': { text: 'Il est déjà _', form: 'perfect · participle', only: ETRE_VERBS, skip: ['passer'], point: 'fr.passe_etre' },
  'she-has': { text: 'Elle est déjà _e', form: 'perfect · participle', only: ETRE_VERBS, skip: ['passer'], point: 'fr.passe_etre' },
  'most': { text: "C'est le plus _", skip: [...NO_DEGREE, ...OWN_COMPARATIVE], point: 'fr.superlative' },
  'like-most': { ...agreeing("Ce que j'aime le plus, c'est le _", "Ce que j'aime le plus, c'est la _"), point: 'fr.superlative' },
  // Which word is "to" depends on the place, so each comes with its own.
  'been-to': {
    text: 'Tu es déjà allé _ ?',
    lesson: 'Use this to ask a friend whether they have ever been to a place. For a woman, write **allée**. It sounds the same.\n\n> Tu es déjà **allé** à Paris ? = Have you ever been to Paris?\n> Tu es déjà **allée** à Paris ? = Have you ever been to Paris?\n\nThe word for "to" depends on the place.\n\n> **à** Lyon = to Lyon (a city)\n> **en** Italie = to Italy (a feminine country)\n> **au** Canada = to Canada (a masculine country)\n> **aux** États-Unis = to the United States (plural)',
    names: [{ text: 'à Paris', english: 'Paris' }, { text: 'à Lyon', english: 'Lyon' }, { text: 'en Italie', english: 'Italy' }, { text: 'au Canada', english: 'Canada' }, { text: 'aux États-Unis', english: 'the United States' }],
    also: [{ text: 'Est-ce que tu es déjà allé _ ?' }, { text: 'Vous êtes déjà allé _ ?', note: 'More formal' }],
  },

  // Health.
  'hurts': { ...agreeing("J'ai mal au _", "J'ai mal à la _"), skip: ['corps', 'dent', 'cœur'], point: 'fr.avoir_mal' },
  'hurt-many': { ...many("J'ai mal aux _"), point: 'fr.avoir_mal' },
  // The present, since it is still going on.
  'since': { text: 'Depuis _', only: WEEKDAYS, point: 'fr.depuis' },
  'for-two-days': { text: 'Je _ depuis deux jours', form: 'present · je', point: 'fr.depuis', withObject: { text: 'Je le _ depuis deux jours' } },
  'should': { text: 'Tu devrais _', lesson: 'Use **tu devrais** to give a friend advice. The verb after it stays in the infinitive, its basic form.\n\n> **Tu devrais** dormir. = You should sleep.\n\n**Tu dois** is stronger.\n\n> **Tu dois** dormir. = You must sleep.', withObject: { text: 'Tu devrais le _' }, also: [politely('Vous devriez _', 'Vous devriez le _')] },

  // Animals and nature.
  'that-i-like': { ...agreeing("Le _ que j'aime", "La _ que j'aime"), point: 'fr.relative' },
  'looking-for': { ...agreeing('Je cherche le _ qui est sur la table', 'Je cherche la _ qui est sur la table'), english: "I'm looking for the {} that's on the table.", slot: ['thing'], point: 'fr.relative' },
  'afraid-of': { ...many("J'ai peur des _"), slot: ['thing'], lesson: '**J\'ai peur de** means "I\'m afraid of". Word for word it\'s "I have fear of". **De** and **les** join into **des**.\n\n> J\'ai peur **des** araignées. = I\'m afraid of spiders.\n\nFor one thing, use **du** or **de la**.\n\n> J\'ai peur **du** noir. = I\'m afraid of the dark.' },
  'hate': { ...many('Je déteste les _'), slot: ['food', 'thing'], lesson: '**Je déteste** means "I hate". When you mean something in general, it still needs **les**.\n\n> **Je déteste les** moustiques. = I hate mosquitoes.\n> **Je déteste les** oignons. = I hate onions.\n\nIt\'s a strong word. For something milder, use **je n\'aime pas**.\n\n> **Je n\'aime pas** les oignons. = I don\'t like onions.' },

  // Feelings. About a man, whose adjective is the word as the card has it.
  'because-must': { text: 'Je reste parce que je dois _', point: 'fr.parce_que', withObject: { text: 'Je reste parce que je dois le _' }, also: [{ text: "Je reste parce qu'il faut que je _", form: 'subjunctive · je', withObject: { text: "Je reste parce qu'il faut que je le _" } }] },
  'because-its': { text: "Parce que c'est _", skip: OF_SOMEONE, point: 'fr.parce_que' },
  'not-anymore': { text: "Il n'est plus _", slot: ['quality', 'feeling'], skip: [...NO_DEGREE, ...OWN_COMPARATIVE, 'joli'], english: "He's not {} anymore.", point: 'fr.ne_plus' },
  'cant-manage': { text: 'Je ne peux plus _', point: 'fr.ne_plus', withObject: { text: 'Je ne peux plus le _' }, also: [{ text: 'Je peux plus _', withObject: { text: 'Je peux plus le _' }, note: 'In conversation' }] },
  'very': { text: 'Il est très _', english: "He's very {}.", skip: NO_DEGREE, lesson: '**Très** before an adjective means "very".\n\n> Il est **très** content. = He\'s very happy.\n\nFor a woman, the adjective changes.\n\n> Elle est très **contente**. = She\'s very happy.\n\n**J\'ai faim** (I\'m hungry) takes **très** too.\n\n> J\'ai **très** faim. = I\'m very hungry.\n\nWith a verb, use **beaucoup**.\n\n> Il travaille **beaucoup**. = He works a lot.' },
  'worried': { ...agreeing("Je m'inquiète pour mon _", "Je m'inquiète pour ma _"), english: "I'm worried about my {}.", lesson: '**Je m\'inquiète pour** means "I\'m worried about".\n\n> **Je m\'inquiète pour** mon fils. = I\'m worried about my son.\n\nTo tell a friend not to worry, use **ne t\'inquiète pas**. People often leave out **ne** and **pas**.\n\n> **Ne t\'inquiète pas**. = Don\'t worry.\n> **T\'inquiète**. = Don\'t worry.', also: [{ ...agreeing('Je suis inquiet pour mon _', 'Je suis inquiet pour ma _'), speakers: { masculine: { text: 'Je suis inquiet pour mon _' } } }, { ...agreeing('Je suis inquiète pour mon _', 'Je suis inquiète pour ma _'), speakers: { feminine: { text: 'Je suis inquiète pour mon _' } } }] },
  'proud-of': { ...agreeing('Il est fier de son _', 'Il est fier de sa _'), english: "He's proud of his {}.", lesson: '**Fier de** means "proud of".\n\n> Il est **fier de** son fils. = He\'s proud of his son.\n\nFor a woman, use **fière**.\n\n> Elle est **fière de** son fils. = She\'s proud of her son.\n\n**Son** and **sa** match the noun after them, so they don\'t say whether you mean "his" or "her".\n\n> **sa** fille = his daughter / her daughter' },

  // Describing people.
  'more': { text: 'Il est plus _ que moi', english: "He's {} than me.", skip: [...NO_DEGREE, ...OWN_COMPARATIVE, 'joli'], point: 'fr.comparative' },
  'like-more': { ...agreeing("J'aime plus le _ que le café", "J'aime plus la _ que le café"), skip: ['café'], point: 'fr.comparative' },
  'not-very': { text: "Ce n'est pas très _", skip: [...NO_DEGREE, ...OF_SOMEONE], lesson: '**Ce n\'est pas très** means "it\'s not very". It\'s a softer way to say what something isn\'t.\n\n> **Ce n\'est pas très** loin. = It\'s not very far.\n\nFor a person, use **il** or **elle**.\n\n> **Il** n\'est pas très grand. = He\'s not very tall.\n> **Elle** n\'est pas très grande. = She\'s not very tall.\n\nIn conversation, people often leave out **ne**.\n\n> **C\'est pas** très cher. = It\'s not very expensive.', also: [{ text: "C'est pas très _", note: 'In conversation' }] },
  'trust': { ...agreeing('Je fais confiance à mon _', 'Je fais confiance à ma _'), english: 'I trust my {}.', lesson: '**Je fais confiance à** means "I trust". You always need **à**, though English has no word for it.\n\n> **Je fais confiance à** mon amie. = I trust my friend.\n\nTo say "I trust you", put **te** before the verb.\n\n> Je **te** fais confiance. = I trust you.' },

  // Telling a story.
  'used-to': { text: 'Avant, je _', form: 'imperfect · je', point: 'fr.imperfect', withObject: { text: 'Avant, je le _' }, also: [{ text: 'Je _', withObject: { text: 'Je le _' } }] },
  'he-used-to': { text: 'Il _', form: 'imperfect · il', point: 'fr.imperfect', withObject: { text: 'Il le _' }, also: [{ text: 'Avant, il _', withObject: { text: 'Avant, il le _' } }] },
  'while-i': { text: "Quelqu'un a appelé pendant que je _", form: 'imperfect · je', point: 'fr.imperfect', withObject: { text: "Quelqu'un a appelé pendant que je le _" }, also: [{ text: "Quelqu'un a appelé pendant que j'étais en train de _", form: null, withObject: { text: "Quelqu'un a appelé pendant que j'étais en train de le _" } }] },
  'just': { text: 'Je viens de _', skip: ['venir'], lesson: "Use **je viens de** for something you did a moment ago. The verb after it stays in the infinitive, its basic form.\n\n> **Je viens de** manger. = I've just eaten.\n> Je viens **d'**arriver. = I've just arrived.\n\nTo talk about someone else, change **viens**.\n\n> Elle **vient de** manger. = She's just eaten.\n> Nous **venons de** manger. = We've just eaten.", withObject: { text: 'Je viens de le _' } },
  'forgot-to': { text: "J'ai oublié de _", lesson: '**J\'ai oublié de** means "I forgot to". The verb after it stays in the infinitive, its basic form.\n\n> **J\'ai oublié de** payer. = I forgot to pay.\n> J\'ai oublié **d\'**appeler. = I forgot to call.\n\nFor a thing you forgot, leave out **de**.\n\n> **J\'ai oublié** mon sac. = I forgot my bag.', withObject: { text: "J'ai oublié de le _" } },

  // Celebrations.
  'want-you-to': { text: 'Je veux que tu _', form: 'subjunctive · tu', point: 'fr.subjunctive', withObject: { text: 'Je veux que tu le _' }, also: [{ text: 'Je voudrais que tu _', withObject: { text: 'Je voudrais que tu le _' }, note: 'More polite' }, { text: 'Je veux que vous _', form: 'subjunctive · vous', withObject: { text: 'Je veux que vous le _' }, note: 'More formal' }] },
  'want-him-to': { text: "Je veux qu'il _", form: 'subjunctive · il', point: 'fr.subjunctive', withObject: { text: "Je veux qu'il le _" }, also: [{ text: "Je voudrais qu'il _", withObject: { text: "Je voudrais qu'il le _" }, note: 'More polite' }] },
  'wish-you': { text: 'Je te souhaite beaucoup de _', english: 'I wish you lots of {}.', nouns: ['mass'], lesson: '**Je te souhaite** means "I wish you". After **beaucoup**, use **de**, or **d\'** before a vowel.\n\n> **Je te souhaite** beaucoup **de** bonheur. = I wish you lots of happiness.\n\nTo several people, or to someone you call **vous**, use **vous**.\n\n> Je **vous** souhaite beaucoup de bonheur. = I wish you lots of happiness.', also: [{ text: 'Je vous souhaite beaucoup de _', note: 'More formal' }] },

  // Plans and wishes.
  'will-do': { text: 'Je _', form: 'future · je', point: 'fr.future', withObject: { text: 'Je le _' }, also: [{ text: 'Je vais _', form: null, withObject: { text: 'Je vais le _' } }] },
  'he-will': { text: 'Il _', form: 'future · il', point: 'fr.future', withObject: { text: 'Il le _' }, also: [{ text: 'Il va _', form: null, withObject: { text: 'Il va le _' } }] },
  'wont': { text: 'Je ne _ pas', form: 'future · je', point: 'fr.future', later: true, withObject: { text: 'Je ne le _ pas' }, also: [{ text: 'Je ne vais pas _', form: null, withObject: { text: 'Je ne vais pas le _' } }, { text: 'Je _ pas', withObject: { text: 'Je le _ pas' }, note: 'In conversation' }] },
  'would': { text: 'Je _', form: 'conditional · je', point: 'fr.conditional', withObject: { text: 'Je le _' } },
  'he-would-do': { text: 'Il _', form: 'conditional · il', point: 'fr.conditional', withObject: { text: 'Il le _' } },
  'id-like-to': { text: "J'aimerais _", point: 'fr.conditional', withObject: { text: "J'aimerais le _" }, also: [{ text: 'Je voudrais _', withObject: { text: 'Je voudrais le _' } }] },
  // On takes se, whoever "we" is.
  'if-time': { text: 'Si tu as le temps, on peut _', impersonal: 'se', point: 'fr.si', withObject: { text: 'Si tu as le temps, on peut le _' }, also: [{ text: 'Si vous avez le temps, on peut _', withObject: { text: 'Si vous avez le temps, on peut le _' }, note: 'More formal' }] },
  'if-tell': { text: 'Si je _, je te préviens', form: 'present · je', point: 'fr.si', withObject: { text: 'Si je le _, je te préviens' }, also: [{ text: 'Si je _, je te préviendrai', withObject: { text: 'Si je le _, je te préviendrai' } }, { text: 'Si je _, je vous préviens', withObject: { text: 'Si je le _, je vous préviens' }, note: 'More formal' }] },
  'planning': { text: 'Je compte _', skip: ['compter'], lesson: '**Je compte** before a verb means "I\'m planning to". The verb after it stays in the infinitive, its basic form.\n\n> Je **compte** partir. = I\'m planning to leave.\n\nTo talk about someone else, change **compte**. The infinitive of this verb is **compter**.\n\n> Tu **comptes** partir ? = Are you planning to leave?\n> Nous **comptons** partir. = We\'re planning to leave.', withObject: { text: 'Je compte le _' } },
  'might': { text: 'Je pourrais _', lesson: '**Je pourrais** means "I might" or "I could". The verb after it stays in the infinitive, its basic form.\n\n> Je **pourrais** partir. = I might leave.\n\nTo talk about someone else, change **pourrais**.\n\n> Elle **pourrait** partir. = She might leave.\n> Nous **pourrions** partir. = We might leave.', withObject: { text: 'Je pourrais le _' } },

  // Learning French.
  'could-you': { text: 'Tu pourrais _ ?', skip: ['déménager'], lesson: 'Use **tu pourrais...?** to ask a friend politely to do something. The verb after it stays in the infinitive, its basic form.\n\n> **Tu pourrais** répéter ? = Could you repeat that?\n\nTo someone you call **vous**, use **vous pourriez**.\n\n> **Vous pourriez** répéter ? = Could you repeat that?', withObject: { text: 'Tu pourrais le _ ?' }, also: [{ text: 'Est-ce que tu pourrais _ ?', withObject: { text: 'Est-ce que tu pourrais le _ ?' } }, politely('Vous pourriez _ ?', 'Vous pourriez le _ ?')] },
  'know-how': { text: 'Je sais _', lesson: '**Je sais** before a verb means "I know how to". There\'s no word for "how", and the verb stays in the infinitive, its basic form.\n\n> **Je sais** nager. = I know how to swim.\n\n**Je peux** is different: it says that you\'re able to right now.\n\n> Aujourd\'hui, **je peux** nager. = I can swim today.', withObject: { text: 'Je sais le _' } },
  'what-means': { text: 'Que veut dire « _ » ?', commonNouns: true, lesson: '**Que veut dire...?** asks what a word means. Word for word it\'s "what does it want to say?"\n\n> **Que veut dire** « truc » ? = What does "truc" mean?\n\nIn conversation, people usually ask it this way.\n\n> **Ça veut dire quoi**, « truc » ? = What does "truc" mean?\n\nTo ask how to say something, use **comment on dit**.\n\n> **Comment on dit** « thank you » en français ? = How do you say "thank you" in French?', also: [{ text: 'Ça veut dire quoi, « _ » ?', note: 'In conversation' }, { text: "Qu'est-ce que ça veut dire, « _ » ?" }] },
};
