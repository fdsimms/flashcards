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
    lesson: "**Je m'appelle** gives your name: **Je m'appelle Léa**. Word for word it is \"I call myself\".\n\nTo ask, say **Comment vous appelez-vous ?**, or **Tu t'appelles comment ?** to a child or someone your own age.\n\nThe names here are examples. Say your own too.",
    names: [{ text: 'Léa' }, { text: 'Lucas' }, { text: 'Camille' }, { text: 'Hugo' }, { text: 'Inès' }],
  },
  // A country has an article in French, which joins with de, so each name is given with its own.
  'im-from': {
    text: 'Je viens _',
    lesson: "**Je viens de** says where you are from, word for word \"I come from\": **Je viens de Paris**.\n\nA country has an article, and **de** joins with it. A feminine one takes **de** alone (**de France**), a masculine one **du** (**du Canada**), and one with a plural name **des** (**des États-Unis**). Before a vowel it is **d'** (**d'Angleterre**).\n\nTo ask, say **Vous venez d'où ?**",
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
  'can-i-have': { ...agreeing("Je peux avoir le _, s'il vous plaît ?", "Je peux avoir la _, s'il vous plaît ?"), lesson: "**Je peux avoir...?** politely asks for something: **Je peux avoir l'addition, s'il vous plaît ?**\n\nTo order, use **un** or **une**: **Je peux avoir un café ?** People also start with **Je voudrais**, \"I would like\", or simply name it: **Un café, s'il vous plaît**.", also: [{ ...agreeing("Est-ce que je peux avoir le _, s'il vous plaît ?", "Est-ce que je peux avoir la _, s'il vous plaît ?") }, { ...agreeing("Je voudrais le _, s'il vous plaît", "Je voudrais la _, s'il vous plaît"), kind: 'statement' }, { ...agreeing("Je peux avoir le _, s'il te plaît ?", "Je peux avoir la _, s'il te plaît ?"), note: 'To a friend' }] },
  'want-to': { text: 'Je voudrais _', lesson: '**Je voudrais** means "I would like", more polite than **je veux** ("I want"). The next verb stays in its infinitive (**Je voudrais manger**).', withObject: { text: 'Je voudrais le _' }, also: [{ text: 'Je veux _', withObject: { text: 'Je veux le _' }, note: 'More direct' }] },
  'can': { text: 'Je peux _', lesson: 'After **je peux**, the next verb stays in its infinitive (**Je peux aider**).\n\n**Pouvoir** changes with who is speaking: **tu peux**, **nous pouvons**.', withObject: { text: 'Je peux le _' }, also: [{ text: 'Je sais _', withObject: { text: 'Je sais le _' }, only: LEARNED_SKILLS, note: 'For a skill you have learned' }] },

  // Food shopping. Du and de la before what isn't counted, and pas de after not.
  'two-of': { text: "Deux _, s'il vous plaît", form: 'plural', point: 'fr.plural', also: [{ text: "Deux _, s'il te plaît", note: 'To a friend' }] },
  'five-of': { text: "Cinq _, s'il vous plaît", form: 'plural', point: 'fr.plural', also: [{ text: "Cinq _, s'il te plaît", note: 'To a friend' }] },
  'these-are': { ...many('Ce sont des _'), point: 'fr.plural' },
  'add-too': { ...agreeing('Je voudrais aussi du _', 'Je voudrais aussi de la _'), english: "I'd like some {} too.", nouns: ['mass'], point: 'fr.partitive', also: [{ ...agreeing('Moi aussi, je voudrais du _', 'Moi aussi, je voudrais de la _') }, { ...agreeing("J'aimerais aussi du _", "J'aimerais aussi de la _") }] },
  'i-have-no': { text: "Je n'ai pas de _", nouns: ['mass'], point: 'fr.partitive', also: [{ text: "J'ai pas de _", note: 'In conversation' }] },
  'there-is-a': { ...agreeing('Il y a un _ ici', 'Il y a une _ ici'), skip: ['campagne'], point: 'fr.il_y_a' },
  'there-is-no': { text: "Il n'y a pas de _", nouns: ['mass'], point: 'fr.il_y_a', also: [{ text: 'Il y a pas de _', note: 'In conversation' }] },
  'how-much': { ...agreeing('Combien coûte le _ ?', 'Combien coûte la _ ?'), lesson: "**Combien coûte...?** asks what one thing costs: **Combien coûte le pain ?**, **Combien coûte la salade ?**\n\nFor more than one, **coûte** becomes **coûtent**: **Combien coûtent les œufs ?** Pointing at something, people just say **C'est combien ?**", also: [{ ...agreeing("C'est combien, le _ ?", "C'est combien, la _ ?"), note: 'In conversation' }] },
  'need': { ...agreeing("J'ai besoin du _", "J'ai besoin de la _"), lesson: "**J'ai besoin de** is \"I need\", word for word \"I have need of\". **De** and **le** join into **du**: **J'ai besoin du livre**, but **J'ai besoin de la clé**.\n\nBefore a verb, it stays in its infinitive: **J'ai besoin de dormir**." },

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
  'last': { ...agreeing('Le _ dernier', 'La _ dernière'), only: ['mois', 'semaine', 'année', 'week-end', 'nuit', 'printemps', 'été', 'automne', 'hiver'], lesson: "**Dernier** (\"last\") comes after the word and matches it: **le mois dernier**, **la semaine dernière**.\n\nA day of the week has no article: **lundi dernier**. **Hier soir** is \"last night\" for the evening, and **la nuit dernière** for the night itself." },
  'see-you': { text: 'À _ !', only: WEEKDAYS, lesson: "**À** and a time is \"see you\": **À lundi !**, **À demain !**, **À ce soir !** There is no word for \"on\".\n\nWith no day in mind, say **À bientôt !**, \"See you soon\"." },

  // Around town. À and le join into au, and de and le into du.
  'go-to': { ...agreeing('Je veux aller au _', 'Je veux aller à la _'), skip: NOT_GONE_TO, point: 'fr.aller_a', also: [{ ...agreeing('Je voudrais aller au _', 'Je voudrais aller à la _'), note: 'More polite' }] },
  'drive-to': { ...agreeing('Je vais au _ en voiture', 'Je vais à la _ en voiture'), skip: NOT_GONE_TO, point: 'fr.aller_a' },
  'next-to': { ...agreeing("C'est à côté du _", "C'est à côté de la _"), point: 'fr.aller_a' },
  'where-is': { ...agreeing('Où est le _ ?', 'Où est la _ ?'), lesson: "**Où est...?** asks where something is: **Où est le musée ?**, **Où est la gare ?**\n\nFor more than one, it is **Où sont...?**: **Où sont les toilettes ?** In conversation, people also put **où** last: **Elle est où, la gare ?**", also: [{ ...agreeing('Il est où, le _ ?', 'Elle est où, la _ ?'), note: 'In conversation' }] },
  'get-to': { ...agreeing('Comment aller au _ ?', 'Comment aller à la _ ?'), skip: NOT_GONE_TO, lesson: "**Comment aller à...?** asks the way: **Comment aller à la gare ?** **À** and **le** join into **au**: **Comment aller au musée ?**\n\nTo stop someone in the street, begin politely: **Excusez-moi, pour aller à la gare, s'il vous plaît ?**", also: [{ ...agreeing("Pour aller au _, s'il vous plaît ?", "Pour aller à la _, s'il vous plaît ?"), note: 'To someone in the street' }] },

  // Work.
  'do-you-sir': { text: 'Est-ce que vous _, monsieur ?', form: 'present · vous', point: 'fr.est_ce_que', also: [{ text: 'Vous _, monsieur ?' }, { text: '_-vous, monsieur ?', note: 'Formal and written' }] },
  'do-you-maam': { text: 'Est-ce que vous _, madame ?', form: 'present · vous', point: 'fr.est_ce_que', also: [{ text: 'Vous _, madame ?' }, { text: '_-vous, madame ?', note: 'Formal and written' }] },
  'where-do-you': { text: 'Où est-ce que tu _ ?', form: 'present · tu', point: 'fr.est_ce_que', also: [{ text: 'Tu _ où ?', note: 'In conversation' }, { text: 'Où est-ce que vous _ ?', form: 'present · vous', note: 'More formal' }] },
  'need-to': { text: 'Je dois _', lesson: 'After **je dois**, the next verb stays in its infinitive (**Je dois partir**).\n\n**Devoir** changes with who is speaking: **tu dois**, **nous devons**.', withObject: { text: 'Je dois le _' }, also: [{ text: "J'ai besoin de _", withObject: { text: "J'ai besoin de le _" } }, { text: 'Il faut que je _', form: 'subjunctive · je', withObject: { text: 'Il faut que je le _' } }] },
  'work-at': { ...agreeing('Je travaille dans un _', 'Je travaille dans une _'), skip: [...NOT_INSIDE, 'poste'], lesson: "**Je travaille dans** says what kind of place you work in: **Je travaille dans un bureau**, **Je travaille dans une école**.\n\nTo say what you do, there is no word for \"a\": **Je suis professeur**. For the company itself, use **chez**: **Je travaille chez Renault**." },
  'right-now': { text: 'Je suis en train de _', lesson: "**Je suis en train de** says you are in the middle of something: **Je suis en train de manger**. The next verb stays in its infinitive, and **de** becomes **d'** before a vowel.\n\nThe present alone often says the same: **Je mange** is \"I eat\" and \"I'm eating\".", withObject: { text: 'Je suis en train de le _' }, also: [{ text: 'Je _', form: 'present · je', withObject: { text: 'Je le _' } }] },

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
  'go-with': { ...agreeing("J'y vais avec mon _", "J'y vais avec ma _"), english: "I'm going with my {}.", lesson: "**J'y vais** is \"I'm going\", and **avec** says who with: **J'y vais avec ma sœur**. French needs **y**, \"there\", when you don't name the place: **Je vais au parc**, but **J'y vais**.\n\n\"With me\" and \"with you\" are **avec moi** and **avec toi**." },
  'live-with': { ...agreeing("J'habite avec mon _", "J'habite avec ma _"), english: 'I live with my {}.', lesson: "**J'habite avec** says who you live with: **J'habite avec mon copain**.\n\nTo say you live alone, a man says **J'habite seul** and a woman **J'habite seule**." },
  'miss': { ...agreeing('Mon _ me manque', 'Ma _ me manque'), english: 'I miss my {}.', lesson: "**Manquer** turns the English around: the one you miss comes first. **Ma sœur me manque** is \"I miss my sister\", word for word \"my sister is missing to me\".\n\n**Tu me manques** is \"I miss you\". For more than one, it is **manquent**: **Mes amis me manquent**." },

  // Clothes.
  'take-this': { ...agreeing('Je prends ce _', 'Je prends cette _'), point: 'fr.demonstratives', also: [{ ...agreeing('Je vais prendre ce _', 'Je vais prendre cette _') }, { ...agreeing('Je prends ce _-ci', 'Je prends cette _-ci'), note: 'To tell two apart' }] },
  'how-much-that': { ...agreeing('Combien coûte ce _ ?', 'Combien coûte cette _ ?'), point: 'fr.demonstratives', also: [{ ...agreeing('Combien coûte ce _-là ?', 'Combien coûte cette _-là ?'), note: 'To tell two apart' }, { ...agreeing("C'est combien, ce _ ?", "C'est combien, cette _ ?"), note: 'In conversation' }] },
  'ill-take-it': { ...agreeing('Le _ ? Je le prends', 'La _ ? Je la prends'), point: 'fr.le_la', also: [{ ...agreeing('Le _ ? Je vais le prendre', 'La _ ? Je vais la prendre') }] },
  'dont-have-it': { ...agreeing("Le _ ? Je ne l'ai pas", "La _ ? Je ne l'ai pas"), point: 'fr.le_la', also: [{ ...agreeing("Le _ ? Je l'ai pas", "La _ ? Je l'ai pas"), note: 'In conversation' }] },
  'favorite': { ...agreeing('Le _ est mon préféré', 'La _ est ma préférée'), lesson: '**Mon** and **préféré** agree with the word: **Le café est mon préféré**, **La soupe est ma préférée**. The pattern picks **le** or **la** for the word you are practicing.' },
  'too': { text: "C'est trop _", skip: [...NO_DEGREE, ...OF_SOMEONE, 'mauvais'], lesson: "**Trop** before an adjective means \"too\": **C'est trop cher**. It stays the same whatever it describes.\n\nAfter **c'est**, the adjective is always masculine: **La robe ? C'est trop petit**. With the thing itself, it matches: **La robe est trop petite**." },

  // Weather.
  'its-today': { text: "Il fait _ aujourd'hui", point: 'fr.il_fait', names: [{ text: 'froid', english: 'cold' }, { text: 'chaud', english: 'hot' }, { text: 'beau', english: 'nice out' }, { text: 'frais', english: 'cool' }] },
  'feel': { text: "J'ai _", point: 'fr.avoir_froid', names: [{ text: 'froid', english: 'cold' }, { text: 'chaud', english: 'hot' }, { text: 'faim', english: 'hungry' }, { text: 'soif', english: 'thirsty' }, { text: 'sommeil', english: 'sleepy' }] },
  'not-feeling': { text: "Je n'ai pas _", point: 'fr.avoir_froid', names: [{ text: 'froid', english: 'cold' }, { text: 'chaud', english: 'hot' }, { text: 'faim', english: 'hungry' }, { text: 'soif', english: 'thirsty' }, { text: 'sommeil', english: 'sleepy' }], also: [{ text: "J'ai pas _", note: 'In conversation' }] },
  'so': { text: "C'est tellement _ !", skip: [...NO_DEGREE, ...OF_SOMEONE], lesson: "**Tellement** before an adjective is \"so\": **C'est tellement beau !**\n\nPeople also say **Comme c'est beau !**, \"How beautiful!\", and among friends **C'est trop beau !**, where **trop** is \"so\" rather than \"too\".", also: [{ text: "Comme c'est _ !" }, { text: "C'est trop _ !", note: 'Among friends' }] },

  // A day in my life. Only a verb with me and te goes in, and its form brings them.
  'i-early': { text: 'Je _ tôt', form: 'present · je', only: REFLEXIVE, point: 'fr.reflexive' },
  'do-you-early': { text: 'Tu _ tôt ?', form: 'present · tu', only: REFLEXIVE, point: 'fr.reflexive', also: [{ text: 'Est-ce que tu _ tôt ?' }, { text: 'Vous _ tôt ?', form: 'present · vous', note: 'More formal' }] },
  'dont-have-to': { text: "Tu n'as pas besoin de _", lesson: "**Tu n'as pas besoin de** is \"you don't have to\", word for word \"you don't have need of\". The next verb stays in its infinitive: **Tu n'as pas besoin d'attendre**.\n\n**Tu ne dois pas** is something else: it forbids, \"you must not\".", withObject: { text: "Tu n'as pas besoin de le _" }, also: [{ text: "T'as pas besoin de _", withObject: { text: "T'as pas besoin de le _" }, note: 'In conversation' }, politely("Vous n'avez pas besoin de _", "Vous n'avez pas besoin de le _")] },

  // Cooking. A reflexive's command changes its pronoun (lève-toi), so "don't" leaves those out.
  'please-do': { text: "_, s'il te plaît", slot: ['action', 'task'], form: 'imperative · tu', point: 'fr.imperative', withObject: { text: "_-le, s'il te plaît" }, also: [{ text: "_, s'il vous plaît", form: 'present · vous', impersonal: 'none', skip: OWN_COMMAND, withObject: { text: "_-le, s'il vous plaît" }, note: 'More formal' }] },
  'dont': { text: 'Ne _ pas !', slot: ['action', 'task'], form: 'imperative · tu', impersonal: 'none', point: 'fr.imperative', withObject: { text: 'Ne le _ pas !' }, also: [{ text: '_ pas !', withObject: { text: 'Le _ pas !' }, note: 'In conversation' }, { text: 'Ne _ pas !', form: 'present · vous', skip: OWN_COMMAND, withObject: { text: 'Ne le _ pas !' }, note: 'More formal' }] },
  'one-must': { text: 'Il faut _', impersonal: 'se', point: 'fr.il_faut', withObject: { text: 'Il faut le _' }, also: [{ text: 'Tu dois _', impersonal: undefined, withObject: { text: 'Tu dois le _' }, note: 'To a friend' }, { text: 'Il faut que tu _', form: 'subjunctive · tu', withObject: { text: 'Il faut que tu le _' }, note: 'To a friend' }, politely('Vous devez _', 'Vous devez le _')] },
  'can-here': { text: 'On peut _ ici', impersonal: 'se', point: 'fr.il_faut', also: [{ text: 'Tu peux _ ici', impersonal: undefined, note: 'To a friend' }, { text: 'Vous pouvez _ ici', impersonal: 'none', note: 'More formal' }] },
  'cant-here': { text: 'On ne peut pas _ ici', impersonal: 'se', point: 'fr.il_faut', also: [{ text: 'On peut pas _ ici', note: 'In conversation' }, { text: 'Tu ne peux pas _ ici', impersonal: undefined, note: 'To a friend' }, { text: 'Vous ne pouvez pas _ ici', impersonal: 'none', note: 'More formal' }] },
  'want-thing': { ...agreeing('Du _ ? Tu en veux ?', 'De la _ ? Tu en veux ?'), english: '{}? Do you want some?', slot: ['food'], nouns: ['mass'], point: 'fr.en', also: [{ ...agreeing('Du _ ? Est-ce que tu en veux ?', 'De la _ ? Est-ce que tu en veux ?') }, { ...agreeing('Du _ ? Vous en voulez ?', 'De la _ ? Vous en voulez ?'), note: 'More formal' }] },
  'dont-have': { ...agreeing("Du _ ? On n'en a pas", "De la _ ? On n'en a pas"), english: "{}? We don't have any.", slot: ['food'], nouns: ['mass'], point: 'fr.en', also: [{ ...agreeing("Du _ ? Nous n'en avons pas", "De la _ ? Nous n'en avons pas"), note: 'More formal' }] },
  'craving': { ...agreeing("J'ai envie d'un _", "J'ai envie d'une _"), nouns: ['count'], english: "I'm craving a {}.", lesson: "**J'ai envie de** says you feel like having something: **J'ai envie d'un croissant**. With something you don't count, **de** is enough: **J'ai envie de chocolat**.\n\nIt works with a verb too, in its infinitive: **J'ai envie de dormir**, \"I feel like sleeping\"." },
  'allergic': { ...many('Je suis allergique aux _'), skip: ['rhume'], lesson: "**Je suis allergique à** is \"I'm allergic to\", the same for a man and a woman. What you are allergic to takes its article, and **à** and **les** join into **aux**: **Je suis allergique aux noix**.\n\nFor something you don't count, it is **au** or **à la**: **Je suis allergique au lait**." },

  // Getting around.
  'thanks-for-the': { ...agreeing('Merci pour le _', 'Merci pour la _'), point: 'fr.pour' },
  'so-i-can': { text: "J'économise pour _", point: 'fr.pour', withObject: { text: "J'économise pour le _" }, also: [{ text: "J'économise pour pouvoir _", withObject: { text: "J'économise pour pouvoir le _" } }] },
  'how-long': { ...agreeing('Il faut combien de temps pour aller au _ ?', 'Il faut combien de temps pour aller à la _ ?'), skip: NOT_GONE_TO, lesson: "**Il faut combien de temps ?** asks how long something takes, and **pour aller à** adds where to: **Il faut combien de temps pour aller à l'aéroport ?**\n\nThe answer is **Il faut une heure**.", also: [{ ...agreeing("Combien de temps est-ce qu'il faut pour aller au _ ?", "Combien de temps est-ce qu'il faut pour aller à la _ ?") }] },
  'dont-forget': { ...agreeing("N'oublie pas le _", "N'oublie pas la _"), lesson: "**N'oublie pas** tells a friend not to forget something: **N'oublie pas le billet**. To someone you call **vous**, say **N'oubliez pas**.\n\nBefore a verb, add **de**: **N'oublie pas d'appeler**.", also: [{ ...agreeing('Oublie pas le _', 'Oublie pas la _'), note: 'In conversation' }, { ...agreeing("N'oubliez pas le _", "N'oubliez pas la _"), note: 'More formal' }] },
  'bus-goes-to': { ...agreeing('Ce bus va au _ ?', 'Ce bus va à la _ ?'), skip: NOT_GONE_TO, lesson: "**Ce bus va à...?** checks where a bus is going: **Ce bus va à la gare ?**\n\nOf a train, say **Ce train va à Lyon ?** A city has no article.", also: [{ ...agreeing('Est-ce que ce bus va au _ ?', 'Est-ce que ce bus va à la _ ?') }] },
  'risk': { text: 'Je risque de _', lesson: "After **je risque de**, the next verb stays in its infinitive. It says something could happen, usually something unwanted (**Je risque d'être en retard**).\n\n**De** becomes **d'** before a vowel.", withObject: { text: 'Je risque de le _' } },

  // On vacation. Only a verb whose past takes être goes in, and its participle takes an e for a woman.
  'he-has': { text: 'Il est déjà _', form: 'perfect · participle', only: ETRE_VERBS, skip: ['passer'], point: 'fr.passe_etre' },
  'she-has': { text: 'Elle est déjà _e', form: 'perfect · participle', only: ETRE_VERBS, skip: ['passer'], point: 'fr.passe_etre' },
  'most': { text: "C'est le plus _", skip: [...NO_DEGREE, ...OWN_COMPARATIVE], point: 'fr.superlative' },
  'like-most': { ...agreeing("Ce que j'aime le plus, c'est le _", "Ce que j'aime le plus, c'est la _"), point: 'fr.superlative' },
  // Which word is "to" depends on the place, so each comes with its own.
  'been-to': {
    text: 'Tu es déjà allé _ ?',
    lesson: "**Tu es déjà allé...?** asks a man whether he has ever been to a place: **Tu es déjà allé à Paris ?** To a woman, write **allée**, which sounds the same.\n\n\"To\" depends on the place: **à** for a city (**à Lyon**), **en** for a feminine country (**en Italie**), **au** for a masculine one (**au Canada**), **aux** for a plural (**aux États-Unis**).",
    names: [{ text: 'à Paris', english: 'Paris' }, { text: 'à Lyon', english: 'Lyon' }, { text: 'en Italie', english: 'Italy' }, { text: 'au Canada', english: 'Canada' }, { text: 'aux États-Unis', english: 'the United States' }],
    also: [{ text: 'Est-ce que tu es déjà allé _ ?' }, { text: 'Vous êtes déjà allé _ ?', note: 'More formal' }],
  },

  // Health.
  'hurts': { ...agreeing("J'ai mal au _", "J'ai mal à la _"), skip: ['corps', 'dent', 'cœur'], point: 'fr.avoir_mal' },
  'hurt-many': { ...many("J'ai mal aux _"), point: 'fr.avoir_mal' },
  // The present, since it is still going on.
  'since': { text: 'Depuis _', only: WEEKDAYS, point: 'fr.depuis' },
  'for-two-days': { text: 'Je _ depuis deux jours', form: 'present · je', point: 'fr.depuis', withObject: { text: 'Je le _ depuis deux jours' } },
  'should': { text: 'Tu devrais _', lesson: '**Tu devrais** means "you should", softer than **tu dois** ("you must"). The next verb stays in its infinitive (**Tu devrais dormir**).', withObject: { text: 'Tu devrais le _' }, also: [politely('Vous devriez _', 'Vous devriez le _')] },

  // Animals and nature.
  'that-i-like': { ...agreeing("Le _ que j'aime", "La _ que j'aime"), point: 'fr.relative' },
  'looking-for': { ...agreeing('Je cherche le _ qui est sur la table', 'Je cherche la _ qui est sur la table'), english: "I'm looking for the {} that's on the table.", slot: ['thing'], point: 'fr.relative' },
  'afraid-of': { ...many("J'ai peur des _"), slot: ['thing'], lesson: "**J'ai peur de** is \"I'm afraid of\", word for word \"I have fear of\". With more than one, **de** and **les** join into **des**: **J'ai peur des araignées**.\n\nFor one thing it is **du** or **de la**: **J'ai peur du noir**, \"I'm afraid of the dark\"." },
  'hate': { ...many('Je déteste les _'), slot: ['food', 'thing'], lesson: "**Je déteste** is \"I hate\". A thing in general takes its article: **Je déteste les moustiques**, **Je déteste les oignons**.\n\nIt is a strong word. For something milder, say **Je n'aime pas**." },

  // Feelings. About a man, whose adjective is the word as the card has it.
  'because-must': { text: 'Je reste parce que je dois _', point: 'fr.parce_que', withObject: { text: 'Je reste parce que je dois le _' }, also: [{ text: "Je reste parce qu'il faut que je _", form: 'subjunctive · je', withObject: { text: "Je reste parce qu'il faut que je le _" } }] },
  'because-its': { text: "Parce que c'est _", skip: OF_SOMEONE, point: 'fr.parce_que' },
  'not-anymore': { text: "Il n'est plus _", slot: ['quality', 'feeling'], skip: [...NO_DEGREE, ...OWN_COMPARATIVE, 'joli'], english: "He's not {} anymore.", point: 'fr.ne_plus' },
  'cant-manage': { text: 'Je ne peux plus _', point: 'fr.ne_plus', withObject: { text: 'Je ne peux plus le _' }, also: [{ text: 'Je peux plus _', withObject: { text: 'Je peux plus le _' }, note: 'In conversation' }] },
  'very': { text: 'Il est très _', english: "He's very {}.", skip: NO_DEGREE, lesson: "**Très** goes before the adjective: **Il est très content**. Of a woman, the adjective changes: **Elle est très contente**.\n\nWith a feeling that takes **avoir**, it is **très** as well: **J'ai très faim**, \"I'm very hungry\". With a verb, it is **beaucoup**: **Il travaille beaucoup**." },
  'worried': { ...agreeing("Je m'inquiète pour mon _", "Je m'inquiète pour ma _"), english: "I'm worried about my {}.", lesson: "**S'inquiéter pour** is \"to worry about\", and it takes **me** when you are the one worrying: **Je m'inquiète pour mon fils**.\n\nTo tell someone not to worry, say **Ne t'inquiète pas**, or among friends just **T'inquiète**.", also: [{ ...agreeing('Je suis inquiet pour mon _', 'Je suis inquiet pour ma _'), speakers: { masculine: { text: 'Je suis inquiet pour mon _' } } }, { ...agreeing('Je suis inquiète pour mon _', 'Je suis inquiète pour ma _'), speakers: { feminine: { text: 'Je suis inquiète pour mon _' } } }] },
  'proud-of': { ...agreeing('Il est fier de son _', 'Il est fier de sa _'), english: "He's proud of his {}.", lesson: "**Fier de** is \"proud of\": **Il est fier de sa fille**. For a woman, it is **fière**: **Elle est fière de son fils**.\n\n**Son** and **sa** match the word after them, not whose it is, so **sa fille** is \"his daughter\" and \"her daughter\"." },

  // Describing people.
  'more': { text: 'Il est plus _ que moi', english: "He's {} than me.", skip: [...NO_DEGREE, ...OWN_COMPARATIVE, 'joli'], point: 'fr.comparative' },
  'like-more': { ...agreeing("J'aime plus le _ que le café", "J'aime plus la _ que le café"), skip: ['café'], point: 'fr.comparative' },
  'not-very': { text: "Ce n'est pas très _", skip: [...NO_DEGREE, ...OF_SOMEONE], lesson: "**Ce n'est pas très** is a softer way to say something isn't: **Ce n'est pas très loin**. After **ce n'est pas**, the adjective is always masculine.\n\nOf a person, say **il** or **elle**: **Il n'est pas très grand**, **Elle n'est pas très grande**. In conversation the **ne** is often dropped: **C'est pas très cher**.", also: [{ text: "C'est pas très _", note: 'In conversation' }] },
  'trust': { ...agreeing('Je fais confiance à mon _', 'Je fais confiance à ma _'), english: 'I trust my {}.', lesson: "**Faire confiance à** is \"to trust\", and it always takes **à**: **Je fais confiance à mon amie**.\n\n\"I trust you\" is **Je te fais confiance**." },

  // Telling a story.
  'used-to': { text: 'Avant, je _', form: 'imperfect · je', point: 'fr.imperfect', withObject: { text: 'Avant, je le _' }, also: [{ text: 'Je _', withObject: { text: 'Je le _' } }] },
  'he-used-to': { text: 'Il _', form: 'imperfect · il', point: 'fr.imperfect', withObject: { text: 'Il le _' }, also: [{ text: 'Avant, il _', withObject: { text: 'Avant, il le _' } }] },
  'while-i': { text: "Quelqu'un a appelé pendant que je _", form: 'imperfect · je', point: 'fr.imperfect', withObject: { text: "Quelqu'un a appelé pendant que je le _" }, also: [{ text: "Quelqu'un a appelé pendant que j'étais en train de _", form: null, withObject: { text: "Quelqu'un a appelé pendant que j'étais en train de le _" } }] },
  'just': { text: 'Je viens de _', skip: ['venir'], lesson: 'After **je viens de**, the next verb stays in its infinitive (**Je viens d\'arriver**). It says something happened a moment ago.\n\nOnly **venir** changes with who is speaking: **tu viens de**, **nous venons de**.', withObject: { text: 'Je viens de le _' } },
  'forgot-to': { text: "J'ai oublié de _", lesson: "**J'ai oublié de** is \"I forgot to\", and the next verb stays in its infinitive: **J'ai oublié d'appeler**.\n\nFor a thing, leave out **de**: **J'ai oublié mon sac**.", withObject: { text: "J'ai oublié de le _" } },

  // Celebrations.
  'want-you-to': { text: 'Je veux que tu _', form: 'subjunctive · tu', point: 'fr.subjunctive', withObject: { text: 'Je veux que tu le _' }, also: [{ text: 'Je voudrais que tu _', withObject: { text: 'Je voudrais que tu le _' }, note: 'More polite' }, { text: 'Je veux que vous _', form: 'subjunctive · vous', withObject: { text: 'Je veux que vous le _' }, note: 'More formal' }] },
  'want-him-to': { text: "Je veux qu'il _", form: 'subjunctive · il', point: 'fr.subjunctive', withObject: { text: "Je veux qu'il le _" }, also: [{ text: "Je voudrais qu'il _", withObject: { text: "Je voudrais qu'il le _" }, note: 'More polite' }] },
  'wish-you': { text: 'Je te souhaite beaucoup de _', english: 'I wish you lots of {}.', nouns: ['mass'], lesson: "**Je te souhaite** wishes someone something: **Je te souhaite beaucoup de bonheur**. After **beaucoup**, it is always **de**, or **d'** before a vowel.\n\nTo someone you call **vous**, or to several people, say **Je vous souhaite**.", also: [{ text: 'Je vous souhaite beaucoup de _', note: 'More formal' }] },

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
  'planning': { text: 'Je compte _', skip: ['compter'], lesson: 'After **je compte**, the next verb stays in its infinitive (**Je compte partir**). It is like "I\'m planning to" in English.\n\nOnly **compter** changes with who is speaking: **tu comptes**, **nous comptons**.', withObject: { text: 'Je compte le _' } },
  'might': { text: 'Je pourrais _', lesson: '**Je pourrais** means "I could" or "I might". The next verb stays in its infinitive (**Je pourrais partir**).\n\n**Pouvoir** changes with who is speaking: **tu pourrais**, **nous pourrions**.', withObject: { text: 'Je pourrais le _' } },

  // Learning French.
  'could-you': { text: 'Tu pourrais _ ?', skip: ['déménager'], lesson: "**Tu pourrais...?** politely asks a friend to do something, and the next verb stays in its infinitive: **Tu pourrais répéter ?**\n\nTo someone you call **vous**, say **Vous pourriez...?**", withObject: { text: 'Tu pourrais le _ ?' }, also: [{ text: 'Est-ce que tu pourrais _ ?', withObject: { text: 'Est-ce que tu pourrais le _ ?' } }, politely('Vous pourriez _ ?', 'Vous pourriez le _ ?')] },
  'know-how': { text: 'Je sais _', lesson: "**Savoir** and an infinitive is \"to know how to\", with no word for \"how\": **Je sais nager**, \"I know how to swim\".\n\n**Je peux nager** says that you are able to right now.", withObject: { text: 'Je sais le _' } },
  'what-means': { text: 'Que veut dire « _ » ?', commonNouns: true, lesson: "**Que veut dire...?** asks what a word means, word for word \"what does it want to say?\": **Que veut dire « truc » ?** In conversation, people say **Ça veut dire quoi, « truc » ?**\n\nTo ask how to say something, use **Comment on dit...?**: **Comment on dit « thank you » en français ?**", also: [{ text: 'Ça veut dire quoi, « _ » ?', note: 'In conversation' }, { text: "Qu'est-ce que ça veut dire, « _ » ?" }] },
};
