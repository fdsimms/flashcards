import type { TalkQuestion } from '../../src/tools/unitTalk';

/** A Listening card's question and a Replying card's, as the server writes them (server/reader's unit_cards.py). */
export const LISTENING: TalkQuestion & { kind: 'listening' } = {
  kind: 'listening', unit: 'th-family',
  talk: {
    context: 'Ton is showing Nok a photo.',
    people: [{ name: 'Nok', gender: 'female', voice: 'th-TH-PremwadeeNeural' }, { name: 'Ton', gender: 'male', voice: 'th-TH-NiwatNeural' }],
    lines: [
      { speaker: 0, text: 'นี่ใครคะ', english: "Who's this?" },
      { speaker: 1, text: 'พี่สาวครับ เขาอยู่กับแม่', english: 'My older sister. She lives with our mom.' },
    ],
    question: "Who does Ton's sister live with?", choices: ['Her husband', 'Her mom', 'Nobody, she lives alone'], answer: 1, line: 1, why: 'She lives with her mom.',
  },
};

export const REPLYING: TalkQuestion & { kind: 'replying' } = {
  kind: 'replying', unit: 'th-family',
  opener: {
    who: 'Auntie Wan', gender: 'female', voice: 'th-TH-PremwadeeNeural', place: 'At her noodle shop', text: 'อยู่กับใครคะ', english: 'Who do you live with?',
    example: 'อยู่กับแฟน', example_english: 'I live with my partner.', reply: 'อ๋อ อยู่กับแฟน ดีจังค่ะ', reply_english: 'Oh, with your partner. How nice.',
  },
};
