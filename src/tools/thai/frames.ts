import type { Particle } from '../../reader/lessons';
import type { Ending, FramePattern } from '../frames';

/*
 * Thai's frames (src/tools/frames.ts): everyday polite speech, no formal register, and no pronoun,
 * since Thai drops it and which one to say depends on who is talking. Romanized in the deck's own
 * system (the Omnilanguage note guide: aa long, ue, ae/aae, aw/aaw, ə; a final ย as i, a final ว as o or u).
 * Hand-written; a Thai speaker's check is worth more than the tests here. Checked against learner
 * sources on 29 November 2026: ต้องการ is the formal or written "need" (so "need" is อยากได้, the
 * everyday "I want [the thing]", and says "I want" in English), and a request is ช่วย + a verb + หน่อย
 * with the polite ending after it (ช่วยถือกระเป๋าหน่อยครับ). Those sources did not confirm ช่วย ... หน่อยได้ไหม,
 * so "help" does not use ได้ไหม.
 */
export const THAI_FRAMES: Readonly<Record<string, FramePattern>> = {
  'go-to': { text: 'อยากไป_', roman: 'yàak bpai _' },
  'where-is': { text: '_อยู่ที่ไหน', roman: '_ yùu thîi-nǎi' },
  'do-you-have': { text: 'มี_ไหม', roman: 'mii _ mǎi' },
  // A request, not a question, so a woman ends it with ค่ะ: ขอน้ำหน่อยค่ะ.
  'can-i-have': { text: 'ขอ_หน่อย', roman: 'khǎaw _ nàwi', kind: 'statement' },
  'how-much': { text: '_เท่าไหร่', roman: '_ thâo-rài' },
  'looking-for': { text: 'หา_อยู่', roman: 'hǎa _ yùu' },
  'need': { text: 'อยากได้_', roman: 'yàak dâai _', english: 'I want the {}.' },
  'like': { text: 'ชอบ_', roman: 'châawp _' },
  'favorite': { text: 'ชอบ_ที่สุด', roman: 'châawp _ thîi-sùt' },
  'get-to': { text: 'ไป_ยังไง', roman: 'bpai _ yang-ngai' },
  // Thai helps with an action, not a thing, so the slot takes a verb (รอ, เปิด, ดู) and English asks "Can you ___ for me?"
  // A request is not a question in Thai, so a woman ends it with ค่ะ, not คะ. Tag a word `eng::open_it` for a prompt that reads "Can you open it for me?".
  'help': { text: 'ช่วย_หน่อย', roman: 'chûai _ nàwi', english: 'Can you {} for me?', slot: ['action'], kind: 'statement', verb: true },
  // From the owner's own phrase notes (ไม่ใส่, แพ้ยา, กี่โมง, ลดหน่อยได้ไหม, อะไรบ้าง, แบบไหน, ไม่มี, อย่าลืม, ไม่...แล้ว, ไปหา, เป็นห่วง,
  // คิดถึง) and learner sources. ไม่ ... แล้ว and แพ้ were checked on 29 November 2026: "no longer hot" is ไม่ร้อนแล้ว, and
  // "allergic to peanuts" is แพ้ถั่ว.
  'without': { text: 'ไม่ใส่_', roman: 'mâi sài _' },
  'allergic': { text: 'แพ้_', roman: 'pháae _' },
  'what-kinds': { text: 'มี_อะไรบ้าง', roman: 'mii _ à-rai bâang' },
  'what-kind': { text: '_แบบไหน', roman: '_ bàaep nǎi' },
  'dont-have': { text: 'ไม่มี_', roman: 'mâi mii _' },
  'dont-forget': { text: 'อย่าลืม_', roman: 'yàa luuem _' },
  'opens': { text: '_เปิดกี่โมง', roman: '_ bpə̀ət gìi moong' },
  'closes': { text: '_ปิดกี่โมง', roman: '_ bpìt gìi moong' },
  // A request with ได้ไหม is a question, so a woman ends it with คะ. Your deck has ลดหน่อยได้ไหม and พูดอีกครั้งได้ไหม.
  'could-you': { text: '_หน่อยได้ไหม', roman: '_ nàwi dâai mǎi' },
  'is-it': { text: '_ไหม', roman: '_ mǎi', point: 'th.yes_no' },
  'not-anymore': { text: 'ไม่_แล้ว', roman: 'mâi _ láaeo' },
  'visit': { text: 'ไปหา_', roman: 'bpai hǎa _' },
  'worried': { text: 'เป็นห่วง_', roman: 'bpen hùang _' },
  'miss': { text: 'คิดถึง_', roman: 'khít-thǔeng _' },
  // "Last year" is ปีที่แล้ว (ครั้งที่แล้ว is "last time"). The word in the slot is any unit of time you know.
  'last': { text: '_ที่แล้ว', roman: '_ thîi láaeo' },
  // กินข้าวหรือยัง, ถึงหรือยัง. The English asks it as "Have you eaten yet?" from the verb (englishVerbs.ts).
  'done-yet': { text: '_หรือยัง', roman: '_ rǔue-yang' },
  // The slot is only an example word: what is drilled is the question, and any word fits it.
  'call-in-thai': { text: 'ภาษาไทยเรียก_ว่าอะไร', roman: 'phaa-sǎa-thai rîiak _ wâa à-rai' },
  // Grammar words. Verb slots (a bare verb after the word), in everyday polite speech: ได้ after the verb is "can", ต้อง before it is "must".
  'just': { text: 'เพิ่ง_', roman: 'phə̂ng _' },
  'almost': { text: 'เกือบ_', roman: 'gùeap _' },
  'dont': { text: 'อย่า_', roman: 'yàa _' },
  'going-to': { text: 'จะ_', roman: 'jà _', point: 'th.future' },
  'planning': { text: 'ว่าจะ_', roman: 'wâa jà _' },
  'can': { text: '_ได้', roman: '_ dâai' },
  'need-to': { text: 'ต้อง_', roman: 'dtâwng _', point: 'th.must' },
  'might': { text: 'อาจจะ_', roman: 'àat jà _' },
  'also': { text: '_เหมือนกัน', roman: '_ mǔean-gan' },
  'myself': { text: '_เอง', roman: '_ eeng' },
  'right-now': { text: 'กำลัง_อยู่', roman: 'gam-lang _ yùu', point: 'th.ongoing' },
  'still': { text: 'ยัง_อยู่', roman: 'yang _ yùu' },
  'more': { text: '_กว่า', roman: '_ gwàa', point: 'th.comparison' },
  'most': { text: '_ที่สุด', roman: '_ thîi-sùt', point: 'th.superlative' },
  'before': { text: 'เคย_', roman: 'khəəi _', point: 'th.ever' },
  'want-to': { text: 'อยาก_', roman: 'yàak _' },
  'should': { text: 'ควร_', roman: 'khuan _' },
  'please-do': { text: 'เชิญ_', roman: 'chəən _' },
  'add-too': { text: 'ขอ_ด้วย', roman: 'khǎaw _ dûai' },
  // A grammar point's own sentences (`point`, grammarCards.ts): the point's card in Review asks them, and they get no frames card.
  'have-done': { text: '_แล้ว', roman: '_ láaeo', point: 'th.already' },
  'ever': { text: 'เคย_ไหม', roman: 'khəəi _ mǎi', point: 'th.ever', later: true },
  'or-not': { text: '_หรือเปล่า', roman: '_ rǔue-plàao', point: 'th.yes_no' },
  // Two clauses with one slot: the second half is fixed, so only the condition changes.
  'if-tell': { text: 'ถ้า_ จะบอก', roman: 'thâa _ jà bàwk', point: 'th.if' },
  // The usual short answer to ทำไม: a reason on its own.
  'because-its': { text: 'เพราะมัน_', roman: 'phráw man _', point: 'th.because' },
  // Feelings. Each is the feeling word with its object straight after it, as in the deck's own เป็นห่วง and คิดถึง;
  // ภูมิใจ takes ใน and ชิน takes กับ. Hand-written from standard usage and not checked against a live source.
  'proud-of': { text: 'ภูมิใจใน_', roman: 'phuum-jai nai _' },
  'angry-at': { text: 'โกรธ_', roman: 'gròot _' },
  'jealous-of': { text: 'อิจฉา_', roman: 'ìt-chǎa _' },
  'trust': { text: 'ไว้ใจ_', roman: 'wái-jai _' },
  'sorry-for': { text: 'สงสาร_', roman: 'sǒng-sǎan _' },
  'annoyed-by': { text: 'รำคาญ_', roman: 'ram-khaan _' },
  'afraid-of': { text: 'กลัว_', roman: 'glua _' },
  'hate': { text: 'เกลียด_', roman: 'glìat _' },
  'dont-like': { text: 'ไม่ชอบ_', roman: 'mâi châawp _' },
  'sick-of': { text: 'เบื่อ_', roman: 'bùea _' },
  'interested-in': { text: 'สนใจ_', roman: 'sǒn-jai _' },
  // ติดกาแฟ, ติดเกม: "stuck on" it.
  'hooked-on': { text: 'ติด_', roman: 'dtìt _' },
  'accustomed-to': { text: 'ชินกับ_', roman: 'chin gàp _' },
  // กิน is said of a drink as well in everyday speech (กินน้ำ).
  'craving': { text: 'อยากกิน_', roman: 'yàak gin _' },
  // "Don't dare to": the everyday way to say fear holds you back.
  'afraid-to': { text: 'ไม่กล้า_', roman: 'mâi glâa _' },
  'afraid-ill': { text: 'กลัวจะ_', roman: 'glua jà _' },
  'too-lazy': { text: 'ขี้เกียจ_', roman: 'khîi-gìat _' },
  // As in the deck's ยินดีที่ได้รู้จัก: ที่ได้ before the verb is "that I got to".
  'glad-to': { text: 'ดีใจที่ได้_', roman: 'dii-jai thîi dâai _' },
  'thanks-for': { text: 'ขอบคุณที่_', roman: 'khàawp-khun thîi _' },
  // A feeling word is said bare, with no "to be": เหนื่อยมาก, ไม่หิวแล้ว, and เผ็ดนิดหน่อย in the deck for "a little".
  'feel': { text: 'รู้สึก_', roman: 'rúu-sùek _' },
  'very': { text: '_มาก', roman: '_ mâak' },
  'a-little': { text: '_นิดหน่อย', roman: '_ nít-nàwi' },
  'not-feeling': { text: 'ไม่_', roman: 'mâi _' },
  'no-longer': { text: 'ไม่_แล้ว', roman: 'mâi _ láaeo' },
  'starting-to': { text: 'เริ่ม_แล้ว', roman: 'rə̂əm _ láaeo' },
  'you-look': { text: 'ดู_', roman: 'duu _' },
  'are-you': { text: '_ไหม', roman: '_ mǎi' },
  'still-feeling': { text: 'ยัง_อยู่ไหม', roman: 'yang _ yùu mǎi' },
  'why-are-you': { text: 'ทำไม_', roman: 'tham-mai _' },
};

/** The endings of the Thai polite-ending setting (Settings, Audio lessons): a man's ครับ on everything, a woman's คะ on a question and ค่ะ on a statement. */
export const THAI_ENDINGS: Record<Particle, { statement: Ending; question: Ending }> = {
  khrap: { statement: { text: 'ครับ', roman: 'khráp' }, question: { text: 'ครับ', roman: 'khráp' } },
  kha: { statement: { text: 'ค่ะ', roman: 'khâ' }, question: { text: 'คะ', roman: 'khá' } },
};
