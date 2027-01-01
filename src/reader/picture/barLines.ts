// What to say to someone met at the bar (meeting.ts), in each language: ways to ask for what there's to find out, how to tell
// the friend each of them with a gap for the thing itself, which is the learner's to remember, and how to ask for it again.
// Someone older is asked the way a stranger their age is. What's said to somebody met before is regularLines.ts's. Pure, so it's tested.
import type { Language } from '../api';
import type { Particle } from '../lessons';
import type { Evening } from './meeting';
import { saysNew, stillSo, type Who } from './regularLines';
import { polite, type SayLine } from './stallLines';
import { asBefore, isChanged, LIKES, PEOPLE, type Changing, type Fact, type LikeKind, type Meeting } from './strangers';

type Ask = 'name' | 'call' | 'from' | 'here' | 'work' | 'near' | 'free' | `loves_${Exclude<LikeKind, 'scary'>}` | 'any' | `hates_${LikeKind}`;
/** One line, or two where someone older is spoken to another way. */
type Line = string | readonly [line: string, older: string];
interface Lines {
  ask: Record<Ask, Line>;
  again: Record<Fact, Line>;
  /** Said to the friend: `who` is their name, or a word for them while the learner hasn't asked it. `many`: what's liked is several. */
  tell: Record<Fact, (who: string, many: boolean, named: boolean) => string>;
}

const ENGLISH: Record<Ask, string> = {
  name: "What's your name?", call: 'What should I call you?', from: 'Where are you from?', here: 'Are you from here?', work: 'What do you do?', near: 'Do you work around here?',
  free: 'What do you like to do in your free time?', loves_do: 'Do you have a hobby?', loves_food: 'What do you like to eat?', loves_drink: 'What do you like to drink?', loves_thing: 'What do you like most?',
  any: "Is there anything you don't like?", hates_do: "What don't you like doing?", hates_food: "Is there anything you don't eat?", hates_drink: "Is there anything you don't drink?", hates_scary: 'What are you afraid of?', hates_thing: "What can't you stand?",
};
const AGAIN: Record<Fact, string> = {
  name: "Sorry, what's your name again?", from: 'Sorry, where are you from again?', work: 'Sorry, what do you do again?', loves: 'Sorry, what is it you like again?', hates: "Sorry, what is it you don't like again?",
};
const TELL: Lines['tell'] = { name: () => 'This is…', from: (who) => `${who} is from…`, work: (who) => `${who} is…`, loves: (who) => `${who} likes…`, hates: (who) => `${who} doesn't like…` };

const SAID: Record<Exclude<Language, 'en'>, Lines> = {
  // Each line's polite ending: `!` a statement's, `?` a question's.
  th: {
    ask: {
      name: 'คุณชื่ออะไร?', call: 'เรียกคุณว่าอะไรดี?', from: 'คุณเป็นคนที่ไหน?', here: 'คุณเป็นคนที่นี่หรือเปล่า?', work: 'คุณทำงานอะไร?', near: 'คุณทำงานแถวนี้หรือเปล่า?',
      free: 'เวลาว่างชอบทำอะไร?', loves_do: 'มีงานอดิเรกไหม?', loves_food: 'ชอบกินอะไร?', loves_drink: 'ชอบดื่มอะไร?', loves_thing: 'ชอบอะไรที่สุด?',
      any: 'มีอะไรที่ไม่ชอบไหม?', hates_do: 'ไม่ชอบทำอะไร?', hates_food: 'มีอะไรที่ไม่กินไหม?', hates_drink: 'มีอะไรที่ไม่ดื่มไหม?', hates_scary: 'คุณกลัวอะไร?', hates_thing: 'ทนอะไรไม่ได้?',
    },
    again: { name: 'ขอโทษ! ชื่ออะไรนะ?', from: 'ขอโทษ! เป็นคนที่ไหนนะ?', work: 'ขอโทษ! ทำงานอะไรนะ?', loves: 'ขอโทษ! ชอบอะไรนะ?', hates: 'ขอโทษ! ไม่ชอบอะไรนะ?' },
    tell: { name: () => 'นี่…!', from: (who) => `${who}เป็นคน…!`, work: (who) => `${who}เป็น…!`, loves: (who) => `${who}ชอบ…!`, hates: (who) => `${who}ไม่ชอบ…!` },
  },
  es: {
    ask: {
      name: ['¿Cómo te llamas?', '¿Cómo se llama?'], call: ['¿Cómo quieres que te llame?', '¿Cómo quiere que le llame?'], from: ['¿De dónde eres?', '¿De dónde es?'], here: ['¿Eres de aquí?', '¿Es de aquí?'], work: ['¿A qué te dedicas?', '¿A qué se dedica?'], near: ['¿Trabajas por aquí?', '¿Trabaja por aquí?'],
      free: ['¿Qué te gusta hacer en tu tiempo libre?', '¿Qué le gusta hacer en su tiempo libre?'], loves_do: ['¿Tienes algún pasatiempo?', '¿Tiene algún pasatiempo?'], loves_food: ['¿Qué te gusta comer?', '¿Qué le gusta comer?'], loves_drink: ['¿Qué te gusta tomar?', '¿Qué le gusta tomar?'], loves_thing: ['¿Qué es lo que más te gusta?', '¿Qué es lo que más le gusta?'],
      any: ['¿Hay algo que no te guste?', '¿Hay algo que no le guste?'], hates_do: ['¿Qué no te gusta hacer?', '¿Qué no le gusta hacer?'], hates_food: ['¿Hay algo que no comas?', '¿Hay algo que no coma?'], hates_drink: ['¿Hay algo que no tomes?', '¿Hay algo que no tome?'], hates_scary: ['¿A qué le tienes miedo?', '¿A qué le tiene miedo?'], hates_thing: ['¿Qué es lo que no soportas?', '¿Qué es lo que no soporta?'],
    },
    again: { name: ['Perdón, ¿cómo te llamabas?', 'Perdón, ¿cómo se llamaba?'], from: ['Perdón, ¿de dónde eras?', 'Perdón, ¿de dónde era?'], work: ['Perdón, ¿a qué te dedicabas?', 'Perdón, ¿a qué se dedicaba?'], loves: ['Perdón, ¿qué era lo que te gustaba?', 'Perdón, ¿qué era lo que le gustaba?'], hates: ['Perdón, ¿qué era lo que no te gustaba?', 'Perdón, ¿qué era lo que no le gustaba?'] },
    tell: { name: () => 'Te presento a…', from: (who) => `${who} es de…`, work: (who) => `${who} es…`, loves: (who, many, named) => `A ${named ? who : who.toLowerCase()} le ${many ? 'gustan' : 'gusta'}…`, hates: (who, many, named) => `A ${named ? who : who.toLowerCase()} no le ${many ? 'gustan' : 'gusta'}…` },
  },
  fr: {
    ask: {
      name: ['Comment tu t’appelles ?', 'Comment vous vous appelez ?'], call: ['Comment je peux t’appeler ?', 'Comment je peux vous appeler ?'], from: ['Tu viens d’où ?', 'Vous venez d’où ?'], here: ['Tu es d’ici ?', 'Vous êtes d’ici ?'], work: ['Tu fais quoi dans la vie ?', 'Vous faites quoi dans la vie ?'], near: ['Tu travailles dans le coin ?', 'Vous travaillez dans le coin ?'],
      free: ['Qu’est-ce que tu aimes faire quand tu as du temps libre ?', 'Qu’est-ce que vous aimez faire quand vous avez du temps libre ?'], loves_do: ['Tu as un passe-temps ?', 'Vous avez un passe-temps ?'], loves_food: ['Qu’est-ce que tu aimes manger ?', 'Qu’est-ce que vous aimez manger ?'], loves_drink: ['Qu’est-ce que tu aimes boire ?', 'Qu’est-ce que vous aimez boire ?'], loves_thing: ['Qu’est-ce que tu aimes le plus ?', 'Qu’est-ce que vous aimez le plus ?'],
      any: ['Il y a quelque chose que tu n’aimes pas ?', 'Il y a quelque chose que vous n’aimez pas ?'], hates_do: ['Qu’est-ce que tu n’aimes pas faire ?', 'Qu’est-ce que vous n’aimez pas faire ?'], hates_food: ['Il y a quelque chose que tu ne manges pas ?', 'Il y a quelque chose que vous ne mangez pas ?'], hates_drink: ['Il y a quelque chose que tu ne bois pas ?', 'Il y a quelque chose que vous ne buvez pas ?'], hates_scary: ['Tu as peur de quoi ?', 'Vous avez peur de quoi ?'], hates_thing: ['Qu’est-ce que tu ne supportes pas ?', 'Qu’est-ce que vous ne supportez pas ?'],
    },
    again: { name: ['Pardon, tu t’appelles comment, déjà ?', 'Pardon, vous vous appelez comment, déjà ?'], from: ['Pardon, tu viens d’où, déjà ?', 'Pardon, vous venez d’où, déjà ?'], work: ['Pardon, tu fais quoi dans la vie, déjà ?', 'Pardon, vous faites quoi dans la vie, déjà ?'], loves: ['Pardon, qu’est-ce que tu aimes, déjà ?', 'Pardon, qu’est-ce que vous aimez, déjà ?'], hates: ['Pardon, qu’est-ce que tu n’aimes pas, déjà ?', 'Pardon, qu’est-ce que vous n’aimez pas, déjà ?'] },
    tell: { name: () => 'Je te présente…', from: (who) => `${who} vient de…`, work: (who) => `${who} est…`, loves: (who) => `${who} aime…`, hates: (who) => `${who} n’aime pas…` },
  },
  de: {
    ask: {
      name: ['Wie heißt du?', 'Wie heißen Sie?'], call: ['Wie soll ich dich nennen?', 'Wie soll ich Sie nennen?'], from: ['Woher kommst du?', 'Woher kommen Sie?'], here: ['Bist du von hier?', 'Sind Sie von hier?'], work: ['Was machst du beruflich?', 'Was machen Sie beruflich?'], near: ['Arbeitest du hier in der Nähe?', 'Arbeiten Sie hier in der Nähe?'],
      free: ['Was machst du gern in deiner Freizeit?', 'Was machen Sie gern in Ihrer Freizeit?'], loves_do: ['Hast du ein Hobby?', 'Haben Sie ein Hobby?'], loves_food: ['Was isst du gern?', 'Was essen Sie gern?'], loves_drink: ['Was trinkst du gern?', 'Was trinken Sie gern?'], loves_thing: ['Was magst du am liebsten?', 'Was mögen Sie am liebsten?'],
      any: ['Gibt es etwas, das du nicht magst?', 'Gibt es etwas, das Sie nicht mögen?'], hates_do: ['Was machst du nicht gern?', 'Was machen Sie nicht gern?'], hates_food: ['Gibt es etwas, das du nicht isst?', 'Gibt es etwas, das Sie nicht essen?'], hates_drink: ['Gibt es etwas, das du nicht trinkst?', 'Gibt es etwas, das Sie nicht trinken?'], hates_scary: ['Wovor hast du Angst?', 'Wovor haben Sie Angst?'], hates_thing: ['Was kannst du nicht ausstehen?', 'Was können Sie nicht ausstehen?'],
    },
    again: { name: ['Entschuldigung, wie heißt du noch mal?', 'Entschuldigung, wie heißen Sie noch mal?'], from: ['Entschuldigung, woher kommst du noch mal?', 'Entschuldigung, woher kommen Sie noch mal?'], work: ['Entschuldigung, was machst du noch mal beruflich?', 'Entschuldigung, was machen Sie noch mal beruflich?'], loves: ['Entschuldigung, was magst du noch mal?', 'Entschuldigung, was mögen Sie noch mal?'], hates: ['Entschuldigung, was magst du noch mal nicht?', 'Entschuldigung, was mögen Sie noch mal nicht?'] },
    tell: { name: () => 'Das ist…', from: (who) => `${who} kommt aus…`, work: (who) => `${who} ist…`, loves: (who) => `${who} mag…`, hates: (who) => `${who} mag … nicht.` },
  },
  ru: {
    ask: {
      name: ['Как тебя зовут?', 'Как вас зовут?'], call: ['Как мне тебя называть?', 'Как мне вас называть?'], from: ['Откуда ты?', 'Откуда вы?'], here: ['Ты отсюда?', 'Вы отсюда?'], work: ['Кем ты работаешь?', 'Кем вы работаете?'], near: ['Ты работаешь где-то рядом?', 'Вы работаете где-то рядом?'],
      free: ['Что ты любишь делать в свободное время?', 'Что вы любите делать в свободное время?'], loves_do: ['У тебя есть хобби?', 'У вас есть хобби?'], loves_food: ['Что ты любишь есть?', 'Что вы любите есть?'], loves_drink: ['Что ты любишь пить?', 'Что вы любите пить?'], loves_thing: ['Что ты любишь больше всего?', 'Что вы любите больше всего?'],
      any: ['Есть что-то, что ты не любишь?', 'Есть что-то, что вы не любите?'], hates_do: ['Что ты не любишь делать?', 'Что вы не любите делать?'], hates_food: ['Есть что-то, чего ты не ешь?', 'Есть что-то, чего вы не едите?'], hates_drink: ['Есть что-то, чего ты не пьёшь?', 'Есть что-то, чего вы не пьёте?'], hates_scary: ['Чего ты боишься?', 'Чего вы боитесь?'], hates_thing: ['Что ты терпеть не можешь?', 'Что вы терпеть не можете?'],
    },
    again: { name: ['Извини, напомни, как тебя зовут?', 'Извините, напомните, как вас зовут?'], from: ['Извини, напомни, откуда ты?', 'Извините, напомните, откуда вы?'], work: ['Извини, напомни, кем ты работаешь?', 'Извините, напомните, кем вы работаете?'], loves: ['Извини, напомни, что ты любишь?', 'Извините, напомните, что вы любите?'], hates: ['Извини, напомни, что ты не любишь?', 'Извините, напомните, что вы не любите?'] },
    tell: { name: () => 'Это…', from: (who) => `${who} из…`, work: (who) => `${who} работает…`, loves: (who) => `${who} любит…`, hates: (who) => `${who} не любит…` },
  },
  el: {
    ask: {
      name: ['Πώς σε λένε;', 'Πώς σας λένε;'], call: ['Πώς να σε φωνάζω;', 'Πώς να σας φωνάζω;'], from: ['Από πού είσαι;', 'Από πού είστε;'], here: ['Είσαι από εδώ;', 'Είστε από εδώ;'], work: ['Τι δουλειά κάνεις;', 'Τι δουλειά κάνετε;'], near: ['Δουλεύεις εδώ κοντά;', 'Δουλεύετε εδώ κοντά;'],
      free: ['Τι σου αρέσει να κάνεις στον ελεύθερο χρόνο σου;', 'Τι σας αρέσει να κάνετε στον ελεύθερο χρόνο σας;'], loves_do: ['Έχεις κάποιο χόμπι;', 'Έχετε κάποιο χόμπι;'], loves_food: ['Τι σου αρέσει να τρως;', 'Τι σας αρέσει να τρώτε;'], loves_drink: ['Τι σου αρέσει να πίνεις;', 'Τι σας αρέσει να πίνετε;'], loves_thing: ['Τι σου αρέσει πιο πολύ;', 'Τι σας αρέσει πιο πολύ;'],
      any: ['Υπάρχει κάτι που δεν σου αρέσει;', 'Υπάρχει κάτι που δεν σας αρέσει;'], hates_do: ['Τι δεν σου αρέσει να κάνεις;', 'Τι δεν σας αρέσει να κάνετε;'], hates_food: ['Υπάρχει κάτι που δεν τρως;', 'Υπάρχει κάτι που δεν τρώτε;'], hates_drink: ['Υπάρχει κάτι που δεν πίνεις;', 'Υπάρχει κάτι που δεν πίνετε;'], hates_scary: ['Τι φοβάσαι;', 'Τι φοβάστε;'], hates_thing: ['Τι δεν αντέχεις;', 'Τι δεν αντέχετε;'],
    },
    again: { name: ['Συγγνώμη, πώς είπες ότι σε λένε;', 'Συγγνώμη, πώς είπατε ότι σας λένε;'], from: ['Συγγνώμη, από πού είπες ότι είσαι;', 'Συγγνώμη, από πού είπατε ότι είστε;'], work: ['Συγγνώμη, τι δουλειά είπες ότι κάνεις;', 'Συγγνώμη, τι δουλειά είπατε ότι κάνετε;'], loves: ['Συγγνώμη, τι είπες ότι σου αρέσει;', 'Συγγνώμη, τι είπατε ότι σας αρέσει;'], hates: ['Συγγνώμη, τι είπες ότι δεν σου αρέσει;', 'Συγγνώμη, τι είπατε ότι δεν σας αρέσει;'] },
    // Everyone met in Greek is a man (NAMES, strangers.ts), whose name drops its last letter after "στον".
    tell: { name: () => 'Αυτός είναι ο…', from: (who, _many, named) => (named ? `Ο ${who} είναι από…` : 'Είναι από…'), work: (who, _many, named) => (named ? `Ο ${who} είναι…` : 'Είναι…'), loves: (who, many, named) => `${named ? `Στον ${who.slice(0, -1)}` : 'Του'} ${many ? 'αρέσουν' : 'αρέσει'}…`, hates: (who, many, named) => `${named ? `Στον ${who.slice(0, -1)} δεν` : 'Δεν του'} ${many ? 'αρέσουν' : 'αρέσει'}…` },
  },
  // "Pan" in the older person's line becomes "pani" for a woman (`toOlder`).
  pl: {
    ask: {
      name: ['Jak masz na imię?', 'Jak ma pan na imię?'], call: ['Jak mam do ciebie mówić?', 'Jak mam do pana mówić?'], from: ['Skąd jesteś?', 'Skąd pan jest?'], here: ['Jesteś stąd?', 'Jest pan stąd?'], work: ['Czym się zajmujesz?', 'Czym się pan zajmuje?'], near: ['Pracujesz gdzieś w okolicy?', 'Pracuje pan gdzieś w okolicy?'],
      free: ['Co lubisz robić w wolnym czasie?', 'Co lubi pan robić w wolnym czasie?'], loves_do: ['Masz jakieś hobby?', 'Ma pan jakieś hobby?'], loves_food: ['Co lubisz jeść?', 'Co lubi pan jeść?'], loves_drink: ['Co lubisz pić?', 'Co lubi pan pić?'], loves_thing: ['Co lubisz najbardziej?', 'Co lubi pan najbardziej?'],
      any: ['Jest coś, czego nie lubisz?', 'Jest coś, czego pan nie lubi?'], hates_do: ['Czego nie lubisz robić?', 'Czego nie lubi pan robić?'], hates_food: ['Jest coś, czego nie jesz?', 'Jest coś, czego pan nie je?'], hates_drink: ['Jest coś, czego nie pijesz?', 'Jest coś, czego pan nie pije?'], hates_scary: ['Czego się boisz?', 'Czego się pan boi?'], hates_thing: ['Czego nie znosisz?', 'Czego pan nie znosi?'],
    },
    again: { name: ['Przepraszam, możesz powtórzyć, jak masz na imię?', 'Przepraszam, może pan powtórzyć, jak ma pan na imię?'], from: ['Przepraszam, możesz powtórzyć, skąd jesteś?', 'Przepraszam, może pan powtórzyć, skąd pan jest?'], work: ['Przepraszam, możesz powtórzyć, czym się zajmujesz?', 'Przepraszam, może pan powtórzyć, czym się pan zajmuje?'], loves: ['Przepraszam, możesz powtórzyć, co lubisz?', 'Przepraszam, może pan powtórzyć, co pan lubi?'], hates: ['Przepraszam, możesz powtórzyć, czego nie lubisz?', 'Przepraszam, może pan powtórzyć, czego pan nie lubi?'] },
    tell: { name: () => 'To jest…', from: (who) => `${who} jest z…`, work: (who) => `${who} jest…`, loves: (who) => `${who} lubi…`, hates: (who) => `${who} nie lubi…` },
  },
  nb: {
    ask: {
      name: 'Hva heter du?', call: 'Hva skal jeg kalle deg?', from: 'Hvor kommer du fra?', here: 'Er du herfra?', work: 'Hva jobber du med?', near: 'Jobber du i nærheten?',
      free: 'Hva liker du å gjøre på fritiden?', loves_do: 'Har du en hobby?', loves_food: 'Hva liker du å spise?', loves_drink: 'Hva liker du å drikke?', loves_thing: 'Hva liker du best?',
      any: 'Er det noe du ikke liker?', hates_do: 'Hva liker du ikke å gjøre?', hates_food: 'Er det noe du ikke spiser?', hates_drink: 'Er det noe du ikke drikker?', hates_scary: 'Hva er du redd for?', hates_thing: 'Hva er det verste du vet?',
    },
    again: { name: 'Unnskyld, hva var det du het igjen?', from: 'Unnskyld, hvor var det du kom fra igjen?', work: 'Unnskyld, hva var det du jobbet med igjen?', loves: 'Unnskyld, hva var det du likte igjen?', hates: 'Unnskyld, hva var det du ikke likte igjen?' },
    tell: { name: () => 'Dette er…', from: (who) => `${who} kommer fra…`, work: (who) => `${who} er…`, loves: (who) => `${who} liker…`, hates: (who) => `${who} liker ikke…` },
  },
  ja: {
    ask: {
      name: 'お名前は何ですか。', call: '何とお呼びすればいいですか。', from: 'ご出身はどちらですか。', here: '地元の方ですか。', work: 'お仕事は何ですか。', near: 'この近くで働いているんですか。',
      free: '暇なとき、何をするのが好きですか。', loves_do: '何か趣味はありますか。', loves_food: 'どんな食べ物が好きですか。', loves_drink: 'どんな飲み物が好きですか。', loves_thing: '何がいちばん好きですか。',
      any: '苦手なものはありますか。', hates_do: '何をするのが嫌いですか。', hates_food: '食べないものはありますか。', hates_drink: '飲まないものはありますか。', hates_scary: '何が怖いですか。', hates_thing: '何がいちばん嫌いですか。',
    },
    again: { name: 'すみません、お名前は何でしたっけ。', from: 'すみません、ご出身はどちらでしたっけ。', work: 'すみません、お仕事は何でしたっけ。', loves: 'すみません、何が好きなんでしたっけ。', hates: 'すみません、何が苦手なんでしたっけ。' },
    tell: { name: () => 'こちらは…です。', from: (who) => `${who}は…の出身です。`, work: (who) => `${who}は…です。`, loves: (who) => `${who}は…が好きです。`, hates: (who) => `${who}は…が苦手です。` },
  },
};
/** A word for them while their name isn't known, for a woman and for a man. */
const THEM: Record<Language, readonly [female: string, male: string]> = { th: ['เขา', 'เขา'], es: ['Ella', 'Él'], fr: ['Elle', 'Il'], de: ['Sie', 'Er'], ru: ['Она', 'Он'], el: ['Αυτή', 'Αυτός'], en: ['She', 'He'], ja: ['この人', 'この人'], nb: ['Hun', 'Han'], pl: ['Ona', 'On'] };

/** The older person's line for a woman, where it's written for a man: only Polish says which. */
const toOlder = (line: string, { gender }: Meeting): string => (gender === 'female' ? line.replace(/\bpana?\b/g, 'pani') : line);
const isOlder = (m: Meeting): boolean => 'older' in PEOPLE[m.face];

/** What can be said of a fact: to the stranger to find it out, to the friend to tell it (`tell`), and to the stranger again (`again`). */
export function barLines(m: Meeting, particle: Particle) {
  const { language } = m, said = language === 'en' ? null : SAID[language];
  const as = (line: Line, english: string): SayLine => {
    const one = typeof line === 'string' ? line : isOlder(m) ? toOlder(line[1], m) : line[0];
    return { line: language === 'th' ? polite(one, particle) : one, english };
  };
  const asked = (id: Ask): SayLine => as(said?.ask[id] ?? ENGLISH[id], ENGLISH[id]);
  const many = (of: Meeting, fact: Fact) => (fact === 'loves' || fact === 'hates') && !!LIKES[of[fact]].many;
  /** Them as a line says them: by name once it's known. */
  const who = (named: boolean): { said: Who; english: string } => {
    const at = m.gender === 'female' ? 0 : 1, name = language === 'ja' ? `${m.spelled}さん` : m.spelled, them = THEM[language][at];
    return { said: named ? { first: name, inside: name, named } : { first: them, inside: them.toLowerCase(), named }, english: named ? m.name : THEM.en[at] };
  };
  return {
    /** Two ways to ask: one for anyone, and one that gets there sooner for what it is. */
    ask: (fact: Fact): SayLine[] => {
      const loves = LIKES[m.loves].kind, hates = LIKES[m.hates].kind;
      return ({ name: ['name', 'call'], from: ['from', 'here'], work: ['work', 'near'], loves: ['free', `loves_${loves === 'scary' ? 'thing' : loves}`], hates: ['any', `hates_${hates}`] } satisfies Record<Fact, Ask[]>)[fact].map((id) => asked(id as Ask));
    },
    again: (fact: Fact): SayLine => as(said?.again[fact] ?? AGAIN[fact], AGAIN[fact]),
    tell: (fact: Fact, { known }: Pick<Evening, 'known'>): SayLine => {
      const named = known.has('name'), them = who(named), several = many(m, fact), english = TELL[fact](them.english, several, named);
      return said ? as(said.tell[fact](them.said.first, several, named), english) : { line: english, english };
    },
    /** To somebody met before: whether it's as the learner remembers it, which they fill in. */
    still: (fact: Fact): SayLine => { const { line, english } = stillSo(language, fact, many(asBefore(m), fact)); return as(line, english); },
    /** What's different now, told to the friend. */
    news: (fact: Changing, { known }: Pick<Evening, 'known'>): SayLine[] => { const them = who(known.has('name')); return saysNew(language, fact, them.said, them.english, { now: many(m, fact), then: many(asBefore(m), fact) }).map(({ line, english }) => as(line, english)); },
  };
}

/**
 * What a tap on an empty bubble offers: ways to ask for it, or with the friend there, the start of saying it, then how to ask the
 * stranger for it. Of somebody met before, it's the start of a guess at how it was and how to ask for it again, never what it was.
 */
export function waysToSay(m: Meeting, fact: Fact, now: Evening, particle: Particle): { lines: SayLine[]; ask?: SayLine } {
  const lines = barLines(m, particle);
  if (m.back && !now.here) return { lines: [lines.still(fact), lines.again(fact)] };
  if (isChanged(m, fact)) return { lines: lines.news(fact as Changing, now), ask: lines.again(fact) };
  if (!now.here) return { lines: lines.ask(fact) };
  return { lines: [lines.tell(fact, now)], ask: now.known.has(fact) ? lines.again(fact) : lines.ask(fact)[0] };
}
