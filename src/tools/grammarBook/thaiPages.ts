import { contrastSetsFor } from '../contrasts';
import type { OwnPage } from './types';

/**
 * The Thai grammar book's own pages: the grammar with no point in the catalog. Written once, in the catalog's style (short,
 * plain, `**words in Thai**`), for the owner to read through. What a tool can vouch for (a letter's class, a syllable's
 * tone, a time, a date, a number) is held to it by tests/tools/grammarBook/thaiPages.test.ts.
 */
const WRITTEN: readonly OwnPage[] = [
  {
    id: 'th.book.consonants',
    name: 'Consonants and their classes',
    note: 'Low, middle and high, and why it matters',
    explanation: `Every consonant is in one of three classes. The names have nothing to do with how a letter sounds: the class is one of the things that decides a syllable's tone.

| Class | Letters in everyday words |
| Middle | ก จ ด ต บ ป อ |
| High | ข ฉ ถ ผ ฝ ศ ษ ส ห |
| Low | ค ง ช ซ ญ ณ ท ธ น พ ฟ ภ ม ย ร ล ว ฮ |

You'll meet the other ten letters far less. Learn the middle and high ones, and every letter left is low.

## Why it matters

The same tone mark says a different tone on each class:

| Class | No mark | With -่ | With -้ |
| Middle | ดี (mid) | ป่า (low) | ป้า (falling) |
| High | ขา (rising) | ข่าว (low) | ข้าว (falling) |
| Low | มา (mid) | แม่ (falling) | ม้า (high) |

## Letters that borrow a class

A silent **ห** in front of a low-class letter makes it high: **หมา**, "dog", has a rising tone, and **มา**, "come", has a mid one.

Four words, all common ones, start with a silent **อ**, which makes ย middle class: **อย่า** (don't), **อยู่** (to be somewhere), **อย่าง** (a kind) and **อยาก** (to want).

## At the end of a syllable

Many letters are said another way when they end a syllable:

| Said like | Letters | Example |
| k | ก ข ค | สุข |
| t | จ ช ซ ด ต ถ ท ธ ศ ษ ส | รถ |
| p | บ ป พ ฟ ภ | ภาพ |
| n | ญ ณ น ร ล | อาหาร |`,
    related: ['th.book.tones', 'th.book.vowels'],
    practice: { tool: 'script', params: { mode: 'consonants', language: 'th' }, label: 'Practice the consonants' },
  },
  {
    id: 'th.book.vowels',
    name: 'Vowels',
    note: "Long and short, and where they're written",
    explanation: `A vowel is said after its consonant, wherever it's written: after it, above it, below it, before it or on both sides.

| Where it's written | With ก | In a word |
| after | กา | มา |
| above | กี | ดี |
| below | กู | ดู |
| before | ไก | ไป |
| on both sides | เกา | เขา |

## Long and short

Most vowels come in pairs, and the length can change the word: **เข้า**, "to enter", is short, and **ข้าว**, "rice", is long.

| Short | Long | The long one is like |
| กะ | กา | a, as in "father" |
| กิ | กี | ee, as in "see" |
| กึ | กือ | "oo", said with the lips spread |
| กุ | กู | oo, as in "moon" |
| เกะ | เก | ay, as in "say", held steady |
| แกะ | แก | a, as in "cat", held longer |
| โกะ | โก | o, as in "go", held steady |
| เกาะ | กอ | aw, as in "saw" |

## A different shape with a letter after it

Some vowels are written another way when a consonant closes the syllable:

| On its own | With น after | In a word |
| กะ | กัน | วัน |
| เกะ | เก็น | เด็ก |
| แกะ | แก็น | แข็ง |
| เกอ | เกิน | เดิน |
| กัว | กวน | สวน |
| กือ | กืน | คืน |

## No vowel written

Two consonants with nothing between them have a short "o": **คน**, "person", is khon. In a longer word, a first consonant on its own has a short "a": **ตลาด**, "market", is dtà-làat.`,
    related: ['th.book.consonants', 'th.book.tones'],
    practice: { tool: 'script', params: { mode: 'vowels', language: 'th' }, label: 'Practice the vowels' },
  },
  {
    id: 'th.book.tones',
    name: 'Working out the tone',
    note: 'From the class, the vowel and the mark',
    explanation: `Thai has five tones: mid, low, falling, high and rising. The spelling tells you which one to use.

Start with the class of the first consonant, then look for a tone mark.

## With a tone mark

| Class | With -่ | With -้ |
| Middle | low | falling |
| High | low | falling |
| Low | falling | high |

Two more marks are only on middle-class letters. **-๊** is always high and **-๋** is always rising: **โต๊ะ**, **จ๋า**.

## With no tone mark

Look at how the syllable ends. It's **live** if it ends in a long vowel or in m, n, ng, y or w. It's **dead** if it ends in k, p or t, or in a short vowel.

| Class | Live | Dead and short | Dead and long |
| Middle | mid | low | low |
| High | rising | low | low |
| Low | mid | high | falling |

The short vowels **-ำ**, **ไ-**, **ใ-** and **เ-า** count as live.

## Worked out

| Word | Class | What decides it | Tone |
| บ้าน | middle | the mark -้ | falling |
| สาม | high | live | rising |
| รัก | low | dead and short | high |
| มาก | low | dead and long | falling |
| หมา | high, from ห | live | rising |

## Said another way

A few of the most common words are written with a rising tone and usually said with a high one: **เขา** (he, she), **ฉัน** (I) and **ไหม** (the question word), which is why ไหม is often written **มั้ย**.`,
    related: ['th.book.consonants', 'th.book.vowels'],
    practice: { tool: 'script', params: { mode: 'tone', language: 'th' }, label: 'Practice the tones' },
  },
  {
    id: 'th.book.sounds',
    name: 'Sounds',
    note: "The ones English doesn't have",
    explanation: '',
    screen: 'sounds',
  },
  {
    id: 'th.book.word-order',
    name: 'Word order',
    note: 'What goes where, and what comes after a noun',
    explanation: `A plain sentence goes in the same order as an English one: who, the verb, then what. **แม่ดื่มกาแฟ** is "Mom drinks coffee", word for word.

## After a noun

What describes a noun comes after it, not before.

| Thai | Word for word | English |
| บ้าน**ใหญ่** | house big | a big house |
| บ้าน**ฉัน** | house I | my house |
| บ้านหลัง**นี้** | house, classifier, this | this house |
| ร้าน**ที่ชอบ** | store that like | the store I like |

With several, the describing word comes first, then the number and the classifier, then "this": **เสื้อสีแดงสองตัวนี้**, "these two red shirts".

Nouns never change. **หมา** is "a dog", "the dog" or "dogs", and there's no word for "a" or "the".

## Time and place

A time goes at the start or the end: **พรุ่งนี้ผมไปทะเล** and **ผมไปทะเลพรุ่งนี้** both mean "I'm going to the beach tomorrow".

A place goes after the verb: **กินข้าวที่ร้าน**, "eat at the shop".

## How, and how much

These go after the verb too: **พูดช้าๆ**, "speak slowly"; **ชอบมาก**, "I like it a lot".

## What stays put

A question keeps the order of its answer: **เขาอยู่ที่ไหน**, "where is he?", and **เขาอยู่ที่บ้าน**, "he's at home".

What you're talking about can come first, to make a point of it: **อันนี้ผมไม่เอา**, "this one, I don't want".`,
    related: ['th.book.describing', 'th.classifiers', 'th.question_words'],
  },
  {
    id: 'th.book.left-out',
    name: 'What gets left out',
    note: "I, you and it, when it's clear",
    explanation: `When it's clear who or what you mean, Thai leaves the word out. That's normal, not lazy: a word for "I" or "you" in every sentence sounds heavy.

| Thai | Word for word | English |
| กินข้าวหรือยัง | eat rice or yet | Have you eaten yet? |
| กินแล้ว | eat already | I've eaten. |
| ชอบไหม | like? | Do you like it? |
| ชอบ | like | Yes, I do. |

## Other words with no match

| Thai | English | Left out |
| ร้อน | It's hot. | "is" |
| ไปตลาด | go to the market | "to" |
| อยากไป | want to go | "to" |

Once it's clear what you're counting, the noun goes too: **ขอสองแก้ว**, "two, please", for two coffees.

## When to say it

Say who when it changes, or to set two people apart: **ผมไป เขาไม่ไป**, "I'm going, and he isn't".

Leaving a word out isn't rude. The polite ending is what makes a sentence polite: **ไปครับ**, "yes, I'm going".`,
    related: ['th.book.pronouns', 'th.particles'],
  },
  {
    id: 'th.book.verbs',
    name: 'Verbs in a row',
    note: 'Two or three verbs with nothing between',
    explanation: `Thai puts verbs side by side, with no "to", "and" or "-ing" between them.

| Thai | Word for word | English |
| ไปซื้อของ | go buy things | go shopping |
| อยากดูหนัง | want watch movie | want to see a movie |
| ชอบอ่านหนังสือ | like read book | like reading |
| นั่งรถไปทำงาน | sit car go work | ride to work |
| เดินไปโรงเรียน | walk go school | walk to school |

Actions go in the order they happen: first you sit in the car, then you go.

**ไป** and **มา** after another verb say which way: **เอาไป**, "take it (away)"; **เอามา**, "bring it (here)".

## Trying, and managing

A second verb can say how the first one turned out. **ไม่** goes between them, before the verb that didn't happen:

| It worked | It didn't | English |
| หาเจอ | หา**ไม่**เจอ | find, can't find |
| มองเห็น | มอง**ไม่**เห็น | can see, can't see |
| นอนหลับ | นอน**ไม่**หลับ | sleep, can't sleep |
| กินได้ | กิน**ไม่**ได้ | can eat, can't eat |

Anywhere else, **ไม่** goes before the first verb: **ไม่อยากไป**, "I don't want to go".`,
    related: ['th.go_come', 'th.negation', 'th.book.dai'],
  },
  {
    id: 'th.book.pronouns',
    name: 'I, you, he, she',
    note: 'Which word to use, and with whom',
    explanation: `The word for "I" or "you" goes by who's talking, and to whom. It never changes its form: **ผม** is "I", "me" and, after a noun, "my".

## I

| Word | Who says it |
| **ผม** | a man, politely |
| **ฉัน** | a woman, with people she knows |
| **ดิฉัน** | a woman, formally |
| **เรา** | anyone, with friends |
| **หนู** | a child or a younger woman |

**เรา** is also "we". **หนู** is for talking to someone older. In songs, **ฉัน** is "I" for everyone.

## You

| Word | Said to |
| **คุณ** | someone you don't know well |
| **พี่** | someone a little older than you |
| **น้อง** | someone younger |
| **เธอ** | a close friend |

Thai often uses a name, a job or a family word where English has "you", or even "I": **พี่กินไหม**, "do you want some?", to someone a little older.

## He, she, it, they

| Word | For |
| **เขา** | he, she or they |
| **เธอ** | she, mostly in writing |
| **ท่าน** | someone highly respected |
| **มัน** | a thing or an animal |

**มัน** is rude for a person.

**พวก** in front makes it a group: **พวกเรา**, "we"; **พวกเขา**, "they".

If you're not sure which to use, leave it out, or use **คุณ** or the person's name.`,
    related: ['th.book.left-out', 'th.particles', 'th.possessive'],
  },
  {
    id: 'th.book.describing',
    name: 'Describing words',
    note: 'After the noun, with no "is"',
    explanation: `A describing word comes after its noun, and it needs no word for "is". **บ้านใหญ่** is both "a big house" and "the house is big": the rest of what's said tells you which.

It works like a verb, so **ไม่** goes in front of it and **ไหม** after it: **ไม่แพง**, "it's not expensive"; **แพงไหม**, "is it expensive?" **เป็น** never goes before it.

| Thai | English |
| ร้อน | It's hot. |
| ไม่ร้อน | It's not hot. |
| ร้อนไหม | Is it hot? |

## Saying how much

| Thai | English |
| ร้อน**มาก** | very hot |
| ร้อน**จัง** | so hot! |
| ร้อน**นิดหน่อย** | a little hot |
| **ไม่ค่อย**ร้อน | not very hot |
| ร้อน**เกินไป** | too hot |
| ร้อน**กว่า** | hotter |
| ร้อน**ที่สุด** | the hottest |

## Colors, and words with น่า

A color has **สี** before it: **เสื้อสีแดง**, "a red shirt".

**น่า** before a verb makes a describing word: **น่ารัก**, "cute" (รัก is "to love"); **น่ากลัว**, "scary" (กลัว is "to be afraid").

## How something is done

After a verb, the same word says how: **ขับเร็ว**, "drive fast". Said twice, it's often gentler: **พูดช้าๆ**, "speak slowly".`,
    related: ['th.book.word-order', 'th.so', 'th.comparison'],
  },
  {
    id: 'th.book.tenses',
    name: 'No tenses',
    note: 'How a sentence says when',
    explanation: `A Thai verb never changes. **กิน** is "eat", "ate", "eating" and "eaten". What says when is a time word, or a small word beside the verb, or only what you're talking about.

| Thai | English |
| **เมื่อวาน**กินส้มตำ | I ate som tam yesterday. |
| กิน**แล้ว** | I've eaten. |
| **ยังไม่**กิน | I haven't eaten yet. |
| **ไม่ได้**กิน | I didn't eat. |
| **กำลัง**กิน | I'm eating. |
| **จะ**กิน | I'm going to eat. |
| **กำลังจะ**กิน | I'm about to eat. |
| **เคย**กิน | I've eaten it before. |

Once it's clear when, you don't have to say it again: a story about yesterday needs เมื่อวาน once.

## Time words

| Thai | English |
| ตอนนี้ | now |
| เมื่อกี้ | just now, a moment ago |
| เดี๋ยว | in a moment |
| วันนี้ | today |
| เมื่อวาน | yesterday |
| พรุ่งนี้ | tomorrow |

**เดี๋ยว** goes first: **เดี๋ยวโทรกลับ**, "I'll call back in a moment".`,
    related: ['th.already', 'th.future', 'th.ongoing', 'th.got_to'],
  },
  {
    id: 'th.book.dai',
    name: 'ได้',
    note: 'Can, got to, get: all its uses on one page',
    explanation: '',
    shows: 'dai',
    related: ['th.got_to', 'th.know_how', 'th.manage', 'th.either'],
    practice: { tool: 'grammar', params: { points: JSON.stringify(['th.got_to', 'th.know_how', 'th.manage']) }, label: 'Practice ได้, เป็น and ไหว' },
  },
  {
    id: 'th.book.numbers',
    name: 'Numbers',
    note: 'One to a million',
    explanation: `| Number | Thai | Said |
| 0 | ศูนย์ | sǔun |
| 1 | หนึ่ง | nùeng |
| 2 | สอง | sǎawng |
| 3 | สาม | sǎam |
| 4 | สี่ | sìi |
| 5 | ห้า | hâa |
| 6 | หก | hòk |
| 7 | เจ็ด | jèt |
| 8 | แปด | bpàaet |
| 9 | เก้า | gâo |
| 10 | สิบ | sìp |

## Up to 99

Say the tens, then the rest. Two things are irregular: a 1 at the end is **เอ็ด**, and 20 is **ยี่สิบ**.

| Number | Thai |
| 11 | สิบ**เอ็ด** |
| 12 | สิบสอง |
| 20 | **ยี่**สิบ |
| 21 | **ยี่**สิบ**เอ็ด** |
| 30 | สามสิบ |
| 45 | สี่สิบห้า |

## Bigger numbers

| Number | Thai |
| 100 | หนึ่งร้อย |
| 1,000 | หนึ่งพัน |
| 10,000 | หนึ่งหมื่น |
| 100,000 | หนึ่งแสน |
| 1,000,000 | หนึ่งล้าน |

Ten thousand has a word of its own, so 20,000 is "two ten-thousands": **สองหมื่น**. 2,500 is **สองพันห้าร้อย**.

## With a noun

Counting things takes a classifier after the number: **แมวสามตัว**, "three cats". Money doesn't: **สามสิบบาท**, "thirty baht".

Half is **ครึ่ง**: **สองปีครึ่ง**, "two and a half years"; **ครึ่งชั่วโมง**, "half an hour".

**ที่** before a number puts things in order: **ครั้งที่สอง**, "the second time".

Thai has digits of its own, on banknotes and some signs: ๐ ๑ ๒ ๓ ๔ ๕ ๖ ๗ ๘ ๙.`,
    related: ['th.classifiers', 'th.book.time', 'th.book.dates'],
    practice: { tool: 'numbers', params: { language: 'th' }, label: 'Practice numbers' },
  },
  {
    id: 'th.book.time',
    name: 'Telling the time',
    note: 'The six-hour clock',
    explanation: `Everyday Thai counts the hours in parts of the day, and starts again from one in the afternoon, in the evening and at night. So 8 in the evening is "two": **สองทุ่ม**.

| Hours | Example | Time |
| 1 to 5 AM | **ตี**สอง | 2:00 AM |
| 6 to 11 AM | เก้า**โมงเช้า** | 9:00 AM |
| noon | **เที่ยง** | 12:00 PM |
| 1 PM | **บ่ายโมง** | 1:00 PM |
| 2 and 3 PM | **บ่าย**สาม**โมง** | 3:00 PM |
| 4 to 6 PM | ห้า**โมงเย็น** | 5:00 PM |
| 7 to 11 PM | สอง**ทุ่ม** | 8:00 PM |
| midnight | **เที่ยงคืน** | 12:00 AM |

The words in bold stay the same through those hours, and the number goes beside them.

4 in the afternoon is also **บ่ายสี่โมง**.

## Past the hour

Half past is **ครึ่ง**, and other minutes are the number and **นาที**.

| Time | Thai |
| 8:30 PM | สองทุ่ม**ครึ่ง** |
| 8:15 PM | สองทุ่มสิบห้า**นาที** |
| 9:30 AM | เก้าโมง**ครึ่ง** |

## Asking, and saying when

**กี่โมงแล้ว** is "what time is it?"

"At" a time is **ตอน**: **เจอกันตอนหกโมงเย็น**, "see you at six". People often leave it out.

## On timetables and the news

The formal clock counts to 24 with **นาฬิกา**: 7 PM is **สิบเก้านาฬิกา**. It's written with **น.** after it: 19.00 น.

Some people, often older ones, count the morning from 6 too, so **สามโมงเช้า** is 9 AM.`,
    related: ['th.book.numbers', 'th.when'],
    practice: { tool: 'time', params: { language: 'th' }, label: 'Practice telling the time' },
  },
  {
    id: 'th.book.dates',
    name: 'Days and dates',
    note: 'Days, months and the Thai year',
    explanation: `## Days of the week

Each one has **วัน**, "day", in front.

| Day | Thai | Said |
| Monday | วันจันทร์ | wan jan |
| Tuesday | วันอังคาร | wan ang-khaan |
| Wednesday | วันพุธ | wan phút |
| Thursday | วันพฤหัสบดี | wan phá-rúe-hàt-sà-baaw-dii |
| Friday | วันศุกร์ | wan sùk |
| Saturday | วันเสาร์ | wan sǎo |
| Sunday | วันอาทิตย์ | wan aa-thít |

In conversation Thursday is **วันพฤหัส**.

## Months

The ending tells you how long the month is: **-คม** has 31 days, **-ยน** has 30, and February has **-พันธ์** to itself.

| Month | Thai |
| January | มกรา**คม** |
| February | กุมภา**พันธ์** |
| March | มีนา**คม** |
| April | เมษา**ยน** |
| May | พฤษภา**คม** |
| June | มิถุนา**ยน** |
| July | กรกฎา**คม** |
| August | สิงหา**คม** |
| September | กันยา**ยน** |
| October | ตุลา**คม** |
| November | พฤศจิกา**ยน** |
| December | ธันวา**คม** |

People often leave the ending off when they talk: **มกรา**, **เมษา**.

## A whole date

The day, **ที่** and the number, the month, then the year: **วันพฤหัสบดีที่ 12 พฤศจิกายน 2569**.

The Thai year counts from the Buddha's death, so it's 543 ahead: 2026 is **2569**, or **พ.ศ. 2569**.

## Asking, and other days

| Thai | English |
| วันนี้วันอะไร | What day is it today? |
| วันนี้วันที่เท่าไหร่ | What's the date today? |
| มะรืนนี้ | the day after tomorrow |
| อาทิตย์หน้า | next week |
| เดือนที่แล้ว | last month |

**หน้า** after a time is "next", and **ที่แล้ว** is "last".`,
    related: ['th.book.numbers', 'th.book.time', 'th.since'],
    practice: { tool: 'dates', params: { language: 'th' }, label: 'Practice dates' },
  },
];

/** Each Which word fits set as a page's name and note, and the points beside it. A set with no line here has no page: book.test.ts fails on one. */
const CONTRAST_PAGES: Readonly<Record<string, { name: string; note: string; related?: readonly string[] }>> = {
  'th-be': { name: 'เป็น, คือ or อยู่ (is)', note: 'A kind of, exactly, or somewhere', related: ['th.to_be', 'th.location'] },
  'th-ruu': { name: 'รู้ or รู้จัก (to know)', note: 'A fact, or a person or place' },
  'th-see': { name: 'ดู or เห็น (to look, to see)', note: 'On purpose, or not' },
  'th-hear': { name: 'ฟัง or ได้ยิน (to listen, to hear)', note: 'On purpose, or not' },
  'th-tell': { name: 'พูด or บอก (to speak, to tell)', note: 'A language, or a person', related: ['th.think_that'] },
  'th-want': { name: 'อยาก, ต้อง or ต้องการ (want, must, need)', note: 'What comes after each', related: ['th.want', 'th.must'] },
  'th-and': { name: 'กับ or และ (and)', note: 'Between nouns, or between clauses', related: ['th.with'] },
  'th-gaw': { name: 'ก็, เลย or แล้ว (then, so, already)', note: 'Where each one goes', related: ['th.because', 'th.if', 'th.already'] },
  'th-jon': { name: 'จน or จนกว่า (until)', note: "Did happen, or hasn't yet" },
  'th-cold': { name: 'หนาว or เย็น (cold)', note: 'The weather, or a drink' },
  'th-kha': { name: 'คะ or ค่ะ', note: 'A question, or a statement', related: ['th.particles'] },
};

const contrastId = (setId: string) => `th.book.${setId.replace(/^th-/, '')}`;

/** A page for each of Thai's Which word fits sets, in the sets' order. */
const CONTRASTS: readonly OwnPage[] = contrastSetsFor('th').flatMap((set) => {
  const page = CONTRAST_PAGES[set.id];
  return page ? [{
    id: contrastId(set.id), name: page.name, note: page.note, explanation: '', related: page.related, contrast: set.id,
    practice: { tool: 'mixups' as const, params: { mode: 'sentence', language: 'th' }, label: 'Practice in a sentence' },
  }] : [];
});

export const THAI_PAGES: readonly OwnPage[] = [...WRITTEN, ...CONTRASTS];
/** The Easily mixed up chapter, the pairs met most first (the order above). */
export const THAI_CONTRAST_PAGES: readonly string[] = Object.keys(CONTRAST_PAGES).map(contrastId);
