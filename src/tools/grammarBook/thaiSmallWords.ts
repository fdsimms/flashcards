import type { EnglishWays, SmallWord } from './types';

/**
 * The Thai words that do several jobs, told apart by where they sit. Each use has its line and the page about it, so a
 * word looked up shows all of them, and `hereIs` (smallWords.ts) can say which one a sentence has. The meanings are the
 * catalog's (server/reader/.../grammar_points.json).
 */
export const THAI_SMALL_WORDS: readonly SmallWord[] = [
  {
    word: 'ได้', means: 'can; to get; got to', pages: ['th.book.dai', 'th.got_to'],
    uses: [
      { key: 'can', where: 'After the verb', means: 'can', text: 'ไปได้', english: 'I can go.', page: 'th.book.dai' },
      { key: 'cant', where: 'After the verb and ไม่', means: "can't", text: 'ไปไม่ได้', english: "I can't go.", page: 'th.book.dai' },
      { key: 'got', where: 'Before the verb', means: 'got to', text: 'ได้ไปทะเล', english: 'I got to go to the beach.', page: 'th.got_to' },
      { key: 'didnt', where: 'After ไม่, before the verb', means: "didn't", text: 'ไม่ได้ไป', english: "I didn't go.", page: 'th.got_to' },
      { key: 'notyet', where: 'After ยังไม่', means: 'not yet', text: 'ยังไม่ได้กิน', english: "I haven't eaten yet.", page: 'th.not_yet' },
      { key: 'get', where: 'Before a thing', means: 'get', text: 'ได้ของขวัญ', english: 'I got a gift.', page: 'th.book.dai' },
      { key: 'either', where: 'After ก็', means: 'either is fine', text: 'กาแฟก็ได้', english: 'Coffee is fine.', page: 'th.either' },
      { key: 'yes', where: 'On its own', means: 'yes, sure', text: 'ได้ครับ', english: 'Sure.', page: 'th.book.dai' },
    ],
  },
  {
    word: 'แล้ว', means: 'already; now; and then', pages: ['th.already'],
    uses: [
      { key: 'done', where: 'After the verb', means: 'already', text: 'กินแล้ว', english: "I've eaten.", page: 'th.already' },
      { key: 'changed', where: 'Ending the sentence', means: "it's so now, and wasn't before", text: 'ฝนตกแล้ว', english: "It's raining now.", page: 'th.already' },
      { key: 'nomore', where: 'Ending a sentence with ไม่', means: 'not anymore', text: 'ไม่ไปแล้ว', english: "I'm not going anymore.", page: 'th.already' },
      { key: 'then', where: 'Between two actions', means: 'and then', text: 'อาบน้ำแล้วไปนอน', english: 'Shower and then go to bed.', page: 'th.already' },
      { key: 'for', where: 'After มา and a length of time', means: 'for', text: 'รอมาสองวันแล้ว', english: "I've been waiting for two days.", page: 'th.duration' },
      { key: 'last', where: 'After a time and ที่', means: 'last', text: 'ปีที่แล้ว', english: 'last year', page: 'th.book.dates' },
      { key: 'and', where: 'Starting the sentence', means: 'and', text: 'แล้วคุณล่ะ', english: 'And you?', page: 'th.already' },
    ],
  },
  {
    word: 'ให้', means: 'to give; for; to let', pages: ['th.give'],
    uses: [
      { key: 'give', where: 'On its own', means: 'give', text: 'ให้ของขวัญแม่', english: 'Give Mom a present.', page: 'th.give' },
      { key: 'for', where: 'After a verb', means: 'for someone', text: 'ซื้อให้', english: "I'll buy it for you.", page: 'th.give' },
      { key: 'let', where: 'Before a person and a verb', means: 'let, or have them do it', text: 'ให้เขาไป', english: 'Let him go.', page: 'th.give' },
      { key: 'make', where: 'After ทำ', means: 'make someone feel', text: 'ทำให้เครียด', english: 'It stresses me out.', page: 'th.make_feel' },
      { key: 'wish', where: 'After ขอ', means: 'a wish, or a request', text: 'ขอให้โชคดี', english: 'Good luck.', page: 'th.wish' },
    ],
  },
  {
    word: 'เป็น', means: 'to be; to know how to', pages: ['th.to_be', 'th.know_how'],
    uses: [
      { key: 'is', where: 'Before a noun', means: 'is', text: 'เขาเป็นครู', english: "He's a teacher.", page: 'th.to_be' },
      { key: 'skill', where: 'After a verb', means: 'know how to', text: 'ว่ายน้ำเป็น', english: 'I can swim.', page: 'th.know_how' },
      { key: 'ill', where: 'Before an illness', means: 'has', text: 'เป็นหวัด', english: 'I have a cold.', page: 'th.book.be' },
    ],
  },
  {
    word: 'ไหม', means: 'makes a question', pages: ['th.yes_no'],
    uses: [
      { key: 'yesno', where: 'Ending the sentence', means: 'yes or no?', text: 'ไปไหม', english: 'Are you going?', page: 'th.yes_no' },
      { key: 'tag', where: 'After ใช่', means: 'right?', text: 'คุณเป็นครูใช่ไหม', english: "You're a teacher, right?", page: 'th.tag_question' },
      { key: 'possible', where: 'After ได้', means: 'is it possible?', text: 'ไปได้ไหม', english: 'Can I go?', page: 'th.book.dai' },
      { key: 'shall', where: 'After กัน', means: 'shall we?', text: 'ไปดูหนังกันไหม', english: 'Shall we go see a movie?', page: 'th.together' },
    ],
  },
  {
    word: 'อยู่', means: 'to be somewhere; in the middle of', pages: ['th.location', 'th.ongoing'],
    uses: [
      { key: 'place', where: 'Before a place', means: 'is there, or lives there', text: 'แม่อยู่บ้าน', english: 'Mom is at home.', page: 'th.location' },
      { key: 'ongoing', where: 'After the verb', means: 'in the middle of it', text: 'ทำงานอยู่', english: "I'm working.", page: 'th.ongoing' },
      { key: 'still', where: 'Ending a sentence with ยัง', means: 'still', text: 'ยังหิวอยู่', english: "I'm still hungry.", page: 'th.not_yet' },
    ],
  },
  {
    word: 'ไป', means: 'to go; away; too', pages: ['th.go_come'],
    uses: [
      { key: 'go', where: 'Before a place, or on its own', means: 'go', text: 'ไปตลาด', english: 'Go to the market.', page: 'th.go_come' },
      { key: 'goand', where: 'Before another verb', means: 'go and do it', text: 'ไปซื้อของ', english: 'Go shopping.', page: 'th.book.verbs' },
      { key: 'away', where: 'After another verb', means: 'away from here', text: 'เอาไป', english: 'Take it with you.', page: 'th.go_come' },
      { key: 'too', where: 'After a describing word', means: 'too', text: 'แพงไป', english: "It's a bit too expensive.", page: 'th.too' },
    ],
  },
  {
    word: 'มา', means: 'to come; this way; for', pages: ['th.go_come', 'th.duration'],
    uses: [
      { key: 'come', where: 'On its own', means: 'come', text: 'มาไหม', english: 'Are you coming?', page: 'th.go_come' },
      { key: 'here', where: 'After another verb', means: 'toward here', text: 'เอาน้ำมา', english: 'Bring some water.', page: 'th.go_come' },
      { key: 'for', where: 'After a verb, before a length of time', means: 'for', text: 'ทำงานมาสามปี', english: "I've been working for three years.", page: 'th.duration' },
    ],
  },
  {
    word: 'ที่', means: 'at; that, which, who; -th', pages: ['th.relative'],
    uses: [
      { key: 'at', where: 'Before a place', means: 'at', text: 'กินที่ร้าน', english: 'Eat at the shop.', page: 'th.question_words' },
      { key: 'that', where: 'After a noun, before what you say about it', means: 'that, which or who', text: 'ร้านที่ชอบ', english: 'the store I like', page: 'th.relative' },
      { key: 'nth', where: 'Before a number', means: 'second, third', text: 'ครั้งที่สอง', english: 'the second time', page: 'th.book.numbers' },
      { key: 'here', where: 'Before นี่ or นั่น', means: 'here, there', text: 'ที่นี่', english: 'here', page: 'th.this_that' },
    ],
  },
  {
    word: 'ยัง', means: 'still; not yet', pages: ['th.not_yet'],
    uses: [
      { key: 'notyet', where: 'Before ไม่', means: 'not yet', text: 'ฝนยังไม่ตก', english: "It hasn't rained yet.", page: 'th.not_yet' },
      { key: 'still', where: 'Before anything else', means: 'still', text: 'ยังหิวอยู่', english: "I'm still hungry.", page: 'th.not_yet' },
      { key: 'yet', where: 'After หรือ', means: 'yet?', text: 'กินข้าวหรือยัง', english: 'Have you eaten yet?', page: 'th.yes_no' },
      { key: 'alone', where: 'On its own', means: 'not yet', text: 'ยังครับ', english: 'Not yet.', page: 'th.not_yet' },
    ],
  },
  {
    word: 'ก็', means: 'then; so; too', pages: ['th.book.gaw', 'th.either'],
    uses: [
      { key: 'either', where: 'Before ได้', means: 'either is fine', text: 'กาแฟก็ได้', english: 'Coffee is fine.', page: 'th.either' },
      { key: 'then', where: 'After ถ้า, starting the result', means: 'then', text: 'ถ้าว่าง ก็มาได้', english: "If you're free, you can come.", page: 'th.if' },
      { key: 'so', where: 'Before เลย', means: 'so', text: 'ฝนตก ก็เลยไม่ไป', english: "It rained, so I didn't go.", page: 'th.because' },
      { key: 'also', where: 'With เหมือนกัน', means: 'too', text: 'ผมก็ชอบเหมือนกัน', english: 'I like it too.', page: 'th.together' },
    ],
  },
];

/** English words with more than one way into Thai. A word with a single one is found by its page's name and keywords. */
export const THAI_WAYS: readonly EnglishWays[] = [
  {
    says: ['can', 'could', "can't", 'able to'], note: 'All three go after the verb.',
    rows: [
      { word: 'ได้', when: 'Able to, or allowed to', text: 'พรุ่งนี้ไปได้', english: 'I can go tomorrow.', page: 'th.book.dai' },
      { word: 'เป็น', when: "A skill you've learned", text: 'ว่ายน้ำเป็น', english: 'I can swim.', page: 'th.know_how' },
      { word: 'ไหว', when: 'Having the strength for it', text: 'เดินไหว', english: 'I can manage the walk.', page: 'th.manage' },
    ],
  },
  {
    says: ['is', 'am', 'are', 'be', 'to be'], note: 'Before a describing word there is none: ร้อน is "it\'s hot".',
    rows: [
      { word: 'เป็น', when: 'A kind of person or thing', text: 'เขาเป็นครู', english: "He's a teacher.", page: 'th.to_be' },
      { word: 'คือ', when: 'Exactly which one', text: 'นี่คือบ้านฉัน', english: 'This is my house.', page: 'th.to_be' },
      { word: 'อยู่', when: 'Somewhere', text: 'แม่อยู่บ้าน', english: 'Mom is at home.', page: 'th.location' },
    ],
  },
  {
    says: ['not', "don't", "isn't", 'no'],
    rows: [
      { word: 'ไม่', when: 'Before a verb or a describing word', text: 'ไม่ไป', english: "I'm not going.", page: 'th.negation' },
      { word: 'ไม่ใช่', when: 'Before a noun', text: 'ไม่ใช่ครู', english: "I'm not a teacher.", page: 'th.negation' },
      { word: 'ไม่ได้', when: "Something you didn't do", text: 'ไม่ได้ไป', english: "I didn't go.", page: 'th.got_to' },
      { word: 'ยังไม่', when: 'Not yet', text: 'ฝนยังไม่ตก', english: "It hasn't rained yet.", page: 'th.not_yet' },
    ],
  },
  {
    says: ['want', 'want to'],
    rows: [
      { word: 'อยาก', when: 'To do something', text: 'อยากไปทะเล', english: 'I want to go to the beach.', page: 'th.want' },
      { word: 'อยากได้', when: 'A thing', text: 'อยากได้เสื้อตัวนี้', english: 'I want this shirt.', page: 'th.want' },
      { word: 'ต้องการ', when: 'A thing, formally or in writing', text: 'ต้องการน้ำ', english: 'I need water.', page: 'th.book.want' },
    ],
  },
  {
    says: ['know', 'know how to'],
    rows: [
      { word: 'รู้', when: 'A fact', text: 'ถ้ารู้ จะบอก', english: "If I find out, I'll tell you.", page: 'th.book.ruu' },
      { word: 'รู้จัก', when: 'A person or a place', text: 'รู้จักเขาไหม', english: 'Do you know him?', page: 'th.book.ruu' },
      { word: 'เป็น', when: 'How to do something', text: 'ขับรถเป็น', english: 'I know how to drive.', page: 'th.know_how' },
    ],
  },
  {
    says: ['and'],
    rows: [
      { word: 'กับ', when: 'Between two people or things', text: 'ข้าวกับไข่', english: 'rice and egg', page: 'th.with' },
      { word: 'และ', when: 'In a list, or in writing', text: 'เขาฉลาดและใจดี', english: "She's smart and kind.", page: 'th.book.and' },
      { word: 'แล้ว', when: 'And then', text: 'อาบน้ำแล้วไปนอน', english: 'Shower and then go to bed.', page: 'th.already' },
    ],
  },
  {
    says: ['for'],
    rows: [
      { word: 'ให้', when: 'Doing it for someone', text: 'ซื้อให้', english: "I'll buy it for you.", page: 'th.give' },
      { word: 'มา...แล้ว', when: 'How long, up to now', text: 'รอมาสองวันแล้ว', english: "I've been waiting for two days.", page: 'th.duration' },
    ],
  },
  {
    says: ['too', 'also', 'as well'],
    rows: [
      { word: 'เกินไป', when: 'More than you want', text: 'เล็กเกินไป', english: "It's too small.", page: 'th.too' },
      { word: 'ก็...เหมือนกัน', when: 'Also', text: 'ผมก็ชอบเหมือนกัน', english: 'I like it too.', page: 'th.together' },
    ],
  },
  {
    says: ['get', 'got', 'got to'],
    rows: [
      { word: 'ได้', when: 'Before a thing: to be given it', text: 'ได้ของขวัญ', english: 'I got a gift.', page: 'th.book.dai' },
      { word: 'ได้', when: 'Before a verb: to have the chance', text: 'ได้ไปทะเล', english: 'I got to go to the beach.', page: 'th.got_to' },
      { word: 'โดน', when: 'Something unwelcome done to you', text: 'โดนขโมย', english: 'I got robbed.', page: 'th.passive' },
    ],
  },
  {
    says: ['let', 'make'],
    rows: [
      { word: 'ให้', when: 'Letting or having someone do it', text: 'ให้เขาไป', english: 'Let him go.', page: 'th.give' },
      { word: 'ทำให้', when: 'Causing a feeling or a result', text: 'ทำให้เครียด', english: 'It stresses me out.', page: 'th.make_feel' },
    ],
  },
  {
    says: ['when'],
    rows: [
      { word: 'ตอนที่', when: 'At the time something happened', text: 'ตอนที่ไปเชียงใหม่ ฝนตกทุกวัน', english: 'When I went to Chiang Mai, it rained every day.', page: 'th.when' },
      { word: 'เมื่อไหร่', when: 'Asking when', text: 'จะไปเมื่อไหร่', english: 'When are you going?', page: 'th.question_words' },
    ],
  },
];
