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
  'go-to': { text: 'อยากไป_', lesson: '**อยาก** means "want to" and **ไป** means "go". Thai has no spaces between words: **อยากไปตลาด**.', roman: 'yàak bpai _', also: [{ text: 'อยากจะไป_', roman: 'yàak jà bpai _' }] },
  'where-is': { text: '_อยู่ที่ไหน', lesson: '**อยู่ที่ไหน** asks where something is. The thing comes first: **ห้องน้ำอยู่ที่ไหน**.', roman: '_ yùu thîi-nǎi' },
  'do-you-have': { text: 'มี_ไหม', lesson: '**ไหม** at the end turns a sentence into a yes or no question: **มีน้ำไหม**.', roman: 'mii _ mǎi', also: [{ text: 'มี_หรือเปล่า', roman: 'mii _ rǔue-bplàao' }] },
  // A request, not a question, so a woman ends it with ค่ะ: ขอน้ำหน่อยค่ะ.
  'can-i-have': { text: 'ขอ_หน่อย', lesson: '**ขอ** means "may I have". **หน่อย** at the end softens the request: **ขอน้ำหน่อย**.', roman: 'khǎaw _ nàwi', kind: 'statement', also: [{ text: 'ขอ_', roman: 'khǎaw _' }] },
  'how-much': { text: '_เท่าไหร่', lesson: '**เท่าไหร่** means "how much". It stays at the end, where the answer would go: **กาแฟเท่าไหร่**.', roman: '_ thâo-rài' },
  'looking-for': { text: 'หา_อยู่', lesson: '**หา** means "look for". **อยู่** after it shows it is going on now: **หาห้องน้ำอยู่**.', roman: 'hǎa _ yùu', also: [{ text: 'กำลังหา_อยู่', roman: 'gam-lang hǎa _ yùu' }, { text: 'กำลังหา_', roman: 'gam-lang hǎa _' }] },
  'need': { text: 'อยากได้_', lesson: '**อยากได้** means "want to get". **อยาก** is "want" and **ได้** is "get": **อยากได้กาแฟ**.', roman: 'yàak dâai _', english: 'I want the {}.', also: [{ text: 'ต้องการ_', roman: 'dtâwng-gaan _', note: 'More formal' }] },
  'like': { text: 'ชอบ_', lesson: '**ชอบ** means "like". The thing comes right after it, with no extra word: **ชอบกาแฟ**.', roman: 'châawp _' },
  'favorite': { text: 'ชอบ_ที่สุด', lesson: '**ที่สุด** means "the most": **ชอบกาแฟที่สุด**.', roman: 'châawp _ thîi-sùt', also: [{ text: 'ชอบ_มากที่สุด', roman: 'châawp _ mâak thîi-sùt' }] },
  'get-to': { text: 'ไป_ยังไง', lesson: '**ยังไง** means "how". **ไป...ยังไง** asks how to get somewhere: **ไปสถานียังไง**.', roman: 'bpai _ yang-ngai' },
  // Thai helps with an action, not a thing, so the slot takes a verb (รอ, เปิด, ดู) and English asks "Can you ___ for me?"
  // A request is not a question in Thai, so a woman ends it with ค่ะ, not คะ. Tag a word `eng::open_it` for a prompt that reads "Can you open it for me?".
  'help': { text: 'ช่วย_หน่อย', lesson: '**ช่วย** means "help". **หน่อย** softens the request: **ช่วยเปิดประตูหน่อย**.', roman: 'chûai _ nàwi', english: 'Can you {} for me?', slot: ['action'], kind: 'statement', verb: true, also: [{ text: 'ช่วย_', roman: 'chûai _' }, { text: '_หน่อยได้ไหม', roman: '_ nàwi dâai mǎi', kind: 'question' }] },
  // From the owner's own phrase notes (ไม่ใส่, แพ้ยา, กี่โมง, ลดหน่อยได้ไหม, อะไรบ้าง, แบบไหน, ไม่มี, อย่าลืม, ไม่...แล้ว, ไปหา, เป็นห่วง,
  // คิดถึง) and learner sources. ไม่ ... แล้ว and แพ้ were checked on 29 November 2026: "no longer hot" is ไม่ร้อนแล้ว, and
  // "allergic to peanuts" is แพ้ถั่ว.
  // "Don't put it in", which is said of food: ไม่ใส่โทรศัพท์ isn't "No phone, please".
  'without': { text: 'ไม่ใส่_', slot: ['food'], lesson: '**ไม่** means "not" and **ใส่** means "put in": **ไม่ใส่น้ำตาล**.', roman: 'mâi sài _' },
  'allergic': { text: 'แพ้_', lesson: '**แพ้** means "be allergic to". The thing comes right after it: **แพ้ถั่ว**.', roman: 'pháae _' },
  'what-kinds': { text: 'มี_อะไรบ้าง', lesson: '**อะไรบ้าง** asks for a list, so the answer is several things: **มีผลไม้อะไรบ้าง**.', roman: 'mii _ à-rai bâang' },
  'what-kind': { text: '_แบบไหน', lesson: '**แบบไหน** means "what kind". **ไหน** means "which": **กาแฟแบบไหน**.', roman: '_ bàaep nǎi' },
  'dont-have': { text: 'ไม่มี_', lesson: '**ไม่** means "not" and **มี** means "have": **ไม่มีน้ำแข็ง**.', roman: 'mâi mii _' },
  'dont-forget': { text: 'อย่าลืม_', lesson: '**อย่า** means "don\'t" when you tell someone not to do something. **ลืม** means "forget": **อย่าลืมกุญแจ**.', roman: 'yàa luuem _' },
  'opens': { text: '_เปิดกี่โมง', lesson: '**กี่โมง** means "what time". **เปิดกี่โมง** asks when something opens: **ร้านเปิดกี่โมง**.', roman: '_ bpə̀ət gìi moong' },
  'closes': { text: '_ปิดกี่โมง', lesson: '**ปิด** means "close" and **กี่โมง** means "what time": **ร้านปิดกี่โมง**.', roman: '_ bpìt gìi moong' },
  // A request with ได้ไหม is a question, so a woman ends it with คะ. Your deck has ลดหน่อยได้ไหม and พูดอีกครั้งได้ไหม.
  'could-you': { text: '_หน่อยได้ไหม', lesson: '**หน่อย** softens a request. **ได้ไหม** asks whether it is possible: **เปิดประตูหน่อยได้ไหม**.', roman: '_ nàwi dâai mǎi', also: [{ text: '_ได้ไหม', roman: '_ dâai mǎi' }, { text: 'ช่วย_หน่อย', roman: 'chûai _ nàwi', kind: 'statement' }] },
  'is-it': { text: '_ไหม', roman: '_ mǎi', point: 'th.yes_no', also: [{ text: '_หรือเปล่า', roman: '_ rǔue-bplàao' }] },
  'not-anymore': { text: 'ไม่_แล้ว', lesson: '**ไม่...แล้ว** means "not anymore". **แล้ว** marks that things have changed: **ไม่ร้อนแล้ว**.', roman: 'mâi _ láaeo' },
  'visit': { text: 'ไปหา_', lesson: '**ไปหา** means "go to see someone". For a place, use **ไป** alone: **ไปหาเพื่อน**.', roman: 'bpai hǎa _', also: [{ text: 'จะไปหา_', roman: 'jà bpai hǎa _' }] },
  'worried': { text: 'เป็นห่วง_', lesson: '**เป็นห่วง** means "worry about" in the sense of caring for someone: **เป็นห่วงแม่**.', roman: 'bpen hùang _' },
  'miss': { text: 'คิดถึง_', lesson: '**คิดถึง** means "miss". It also means "think of": **คิดถึงบ้าน**.', roman: 'khít-thǔeng _' },
  // "Last year" is ปีที่แล้ว (ครั้งที่แล้ว is "last time"). The word in the slot is any unit of time you know.
  'last': { text: '_ที่แล้ว', lesson: '**ที่แล้ว** after a time word means "last": **สัปดาห์ที่แล้ว**.', roman: '_ thîi láaeo' },
  // กินข้าวหรือยัง, ถึงหรือยัง. The English asks it as "Have you eaten yet?" from the verb (englishVerbs.ts).
  'done-yet': { text: '_หรือยัง', lesson: '**หรือยัง** asks "yet?": **กินข้าวหรือยัง**.', roman: '_ rǔue-yang' },
  // The slot is only an example word: what is drilled is the question, and any word fits it.
  'call-in-thai': { text: 'ภาษาไทยเรียก_ว่าอะไร', lesson: '**ภาษาไทยเรียก...ว่าอะไร** asks for the Thai word for something: **ภาษาไทยเรียกโต๊ะว่าอะไร**.', roman: 'phaa-sǎa-thai rîak _ wâa à-rai', also: [{ text: '_ภาษาไทยเรียกว่าอะไร', roman: '_ phaa-sǎa-thai rîak wâa à-rai' }] },
  // Grammar words. Verb slots (a bare verb after the word), in everyday polite speech: ได้ after the verb is "can", ต้อง before it is "must".
  'just': { text: 'เพิ่ง_', lesson: '**เพิ่ง** before a verb means "just did": **เพิ่งมา**.', roman: 'phə̂ng _' },
  'almost': { text: 'เกือบ_', lesson: '**เกือบ** before a verb means "almost": **เกือบลืม**.', roman: 'gùeap _' },
  'dont': { text: 'อย่า_', lesson: '**อย่า** before a verb means "don\'t": **อย่าไป**.', roman: 'yàa _' },
  'going-to': { text: 'จะ_', roman: 'jà _', point: 'th.future' },
  'planning': { text: 'ว่าจะ_', lesson: '**ว่าจะ** before a verb means "plan to": **ว่าจะไป**.', roman: 'wâa jà _' },
  // "I can remember" is จำได้, not จำได้ได้.
  'can': { text: '_ได้', lesson: '**ได้** after a verb means "can": **ไปได้**.', roman: '_ dâai', skip: ['จำได้'], also: [{ text: '_เป็น', roman: '_ bpen', only: ['ว่ายน้ำ', 'ขับรถ', 'ทำอาหาร'], note: 'For a skill you have learned' }] },
  'need-to': { text: 'ต้อง_', roman: 'dtâwng _', point: 'th.must' },
  'might': { text: 'อาจจะ_', lesson: '**อาจจะ** before a verb means "might": **อาจจะไป**.', roman: 'àat jà _' },
  'risk': { text: 'เสี่ยงที่จะ_', lesson: '**เสี่ยงที่จะ** before a verb means "risk doing" or "be likely to, and it would be bad": **เสี่ยงที่จะสาย**.', roman: 'sìang thîi jà _' },
  'also': { text: '_เหมือนกัน', lesson: '**เหมือนกัน** at the end means "too" or "the same": **ไปเหมือนกัน**.', roman: '_ mǔean-gan' },
  'myself': { text: '_เอง', lesson: '**เอง** after a verb means "by oneself": **ทำเอง**.', roman: '_ eeng', also: [{ text: 'จะ_เอง', roman: 'jà _ eeng' }] },
  'right-now': { text: 'กำลัง_อยู่', roman: 'gam-lang _ yùu', point: 'th.ongoing', also: [{ text: 'กำลัง_', roman: 'gam-lang _' }, { text: '_อยู่', roman: '_ yùu' }] },
  'still': { text: 'ยัง_อยู่', lesson: '**ยัง...อยู่** means "still": **ยังทำอยู่**.', roman: 'yang _ yùu' },
  'more': { text: '_กว่า', roman: '_ gwàa', point: 'th.comparison' },
  'most': { text: '_ที่สุด', roman: '_ thîi-sùt', point: 'th.superlative' },
  'before': { text: 'เคย_', roman: 'khəəi _', point: 'th.ever' },
  'want-to': { text: 'อยาก_', lesson: '**อยาก** before a verb means "want to": **อยากไป**.', roman: 'yàak _', also: [{ text: 'อยากจะ_', roman: 'yàak jà _' }] },
  'should': { text: 'ควร_', lesson: '**ควร** before a verb means "should": **ควรไป**.', roman: 'khuan _' },
  'please-do': { text: 'เชิญ_', lesson: '**เชิญ** is a polite invitation: **เชิญนั่ง** means "please sit".', roman: 'chəən _', also: [{ text: 'ช่วย_หน่อย', roman: 'chûai _ nàwi', note: 'Asking for help' }] },
  'add-too': { text: 'ขอ_ด้วย', lesson: '**ด้วย** at the end means "too" or "also": **ขอน้ำด้วย**.', roman: 'khǎaw _ dûai' },
  // A grammar point's own sentences (`point`, grammarCards.ts): the point's card in Review asks them, and they get no frames card.
  'have-done': { text: '_แล้ว', roman: '_ láaeo', point: 'th.already' },
  'ever': { text: 'เคย_ไหม', roman: 'khəəi _ mǎi', point: 'th.ever', later: true, also: [{ text: 'เคย_หรือเปล่า', roman: 'khəəi _ rǔue-bplàao' }] },
  'or-not': { text: '_หรือเปล่า', roman: '_ rǔue-bplàao', point: 'th.yes_no' },
  // Two clauses with one slot: the second half is fixed, so only the condition changes.
  'if-tell': { text: 'ถ้า_ จะบอก', roman: 'thâa _ jà bàawk', point: 'th.if', also: [{ text: 'ถ้า_ ก็จะบอก', roman: 'thâa _ gâw jà bàawk' }] },
  // The usual short answer to ทำไม: a reason on its own.
  'because-its': { text: 'เพราะมัน_', roman: 'phráw man _', point: 'th.because', also: [{ text: 'เพราะว่ามัน_', roman: 'phráw-wâa man _' }, { text: 'เพราะ_', roman: 'phráw _' }] },
  // Feelings. Each is the feeling word with its object straight after it, as in the deck's own เป็นห่วง and คิดถึง;
  // ภูมิใจ takes ใน and ชิน takes กับ. Hand-written from standard usage and not checked against a live source.
  'proud-of': { text: 'ภูมิใจใน_', lesson: '**ภูมิใจ** means "proud" and **ใน** means "in": **ภูมิใจในลูก**.', roman: 'phuum-jai nai _' },
  'angry-at': { text: 'โกรธ_', lesson: '**โกรธ** means "angry at". The person comes right after it, with no extra word: **โกรธเขา**.', roman: 'gròot _' },
  'jealous-of': { text: 'อิจฉา_', lesson: '**อิจฉา** means "jealous of". The person comes right after it: **อิจฉาเพื่อน**.', roman: 'ìt-chǎa _' },
  'trust': { text: 'ไว้ใจ_', lesson: '**ไว้ใจ** means "trust". The person comes right after it: **ไว้ใจเขา**.', roman: 'wái-jai _' },
  'sorry-for': { text: 'สงสาร_', lesson: '**สงสาร** means "feel sorry for". The one you pity comes right after it: **สงสารแมว**.', roman: 'sǒng-sǎan _' },
  'annoyed-by': { text: 'รำคาญ_', lesson: '**รำคาญ** means "be annoyed by". The cause comes right after it: **รำคาญเสียง**.', roman: 'ram-khaan _' },
  'afraid-of': { text: 'กลัว_', lesson: '**กลัว** means "afraid of". The thing comes right after it: **กลัวผี**.', roman: 'glua _' },
  'hate': { text: 'เกลียด_', lesson: '**เกลียด** means "hate". The thing comes right after it: **เกลียดฝน**.', roman: 'glìat _' },
  'dont-like': { text: 'ไม่ชอบ_', lesson: '**ไม่** before a word makes it negative: **ไม่ชอบกาแฟ**.', roman: 'mâi châawp _' },
  'sick-of': { text: 'เบื่อ_', lesson: '**เบื่อ** means "bored of" or "sick of". The thing comes right after it: **เบื่องาน**.', roman: 'bùea _' },
  'interested-in': { text: 'สนใจ_', lesson: '**สนใจ** means "be interested in". The thing comes right after it: **สนใจดนตรี**.', roman: 'sǒn-jai _' },
  // ติดกาแฟ, ติดเกม: "stuck on" it.
  'hooked-on': { text: 'ติด_', lesson: '**ติด** means "stick to". It is how Thai says "hooked on": **ติดเกม**.', roman: 'dtìt _' },
  'accustomed-to': { text: 'ชินกับ_', lesson: '**ชิน** means "be used to" and **กับ** means "with": **ชินกับอากาศ**.', roman: 'chin gàp _' },
  // กิน is said of a drink as well in everyday speech (กินน้ำ).
  'craving': { text: 'อยากกิน_', lesson: '**อยากกิน** means "want to eat", which is how Thai says "craving". The food comes after: **อยากกินส้มตำ**.', roman: 'yàak gin _' },
  // "Don't dare to": the everyday way to say fear holds you back.
  'afraid-to': { text: 'ไม่กล้า_', lesson: '**กล้า** means "dare", so **ไม่กล้า** means "dare not": **ไม่กล้าไป**.', roman: 'mâi glâa _' },
  'afraid-ill': { text: 'กลัวจะ_', lesson: '**กลัว** means "afraid". **จะ** marks what might happen: **กลัวจะตก**.', roman: 'glua jà _' },
  'too-lazy': { text: 'ขี้เกียจ_', lesson: '**ขี้เกียจ** means "lazy" and goes before the verb: **ขี้เกียจไป**.', roman: 'khîi-gìat _' },
  // As in the deck's ยินดีที่ได้รู้จัก: ที่ได้ before the verb is "that I got to".
  'glad-to': { text: 'ดีใจที่ได้_', lesson: '**ที่** links the feeling to its reason. **ดีใจที่ได้** means "glad to have got to": **ดีใจที่ได้มา**.', roman: 'dii-jai thîi dâai _' },
  // Thai gives a first name or a nickname, and leaves out "my" and "I" as the other frames do.
  'my-name-is': { text: 'ชื่อ_', lesson: '**ชื่อ** means "name" and also "to be called": **ชื่อสมชาย**. Thai leaves out "my" when it is clear.\n\nThe names here are examples. Say your own too.', roman: 'chûue _', names: [{ text: 'มาลี', roman: 'maa-lii', english: 'Mali' }, { text: 'สมชาย', roman: 'sǒm-chaai', english: 'Somchai' }, { text: 'นิด', roman: 'nít', english: 'Nit' }, { text: 'อารี', roman: 'aa-rii', english: 'Aree' }, { text: 'วิชัย', roman: 'wí-chai', english: 'Wichai' }] },
  'im-from': { text: 'มาจาก_', lesson: '**มาจาก** means "come from". The place comes right after it: **มาจากอเมริกา**.', roman: 'maa jàak _' },
  'thanks-for': { text: 'ขอบคุณที่_', lesson: '**ขอบคุณที่** followed by a verb thanks someone for doing something: **ขอบคุณที่ช่วย**.', roman: 'khàawp-khun thîi _' },
  'thanks-for-the': { text: 'ขอบคุณสำหรับ_', lesson: '**ขอบคุณสำหรับ** followed by a noun thanks someone for a thing: **ขอบคุณสำหรับของขวัญ**.', roman: 'khàawp-khun sǎm-ràp _' },
  // ขอให้มีความสุข, "I wish you happiness".
  'wish-you': { text: 'ขอให้มี_', lesson: '**ขอให้** begins a wish: **ขอให้มีความสุข** means "may you be happy".', roman: 'khǎaw hâi mii _' },
  // A feeling word is said bare, with no "to be": เหนื่อยมาก, ไม่หิวแล้ว, and เผ็ดนิดหน่อย in the deck for "a little".
  'feel': { text: 'รู้สึก_', lesson: '**รู้สึก** followed by a describing word means "feel": **รู้สึกเหนื่อย**.', roman: 'rúu-sùek _' },
  'very': { text: '_มาก', lesson: '**มาก** goes after the describing word, not before: **ร้อนมาก**.', roman: '_ mâak' },
  'a-little': { text: '_นิดหน่อย', lesson: '**นิดหน่อย** goes after the describing word: **ร้อนนิดหน่อย**.', roman: '_ nít-nàwi' },
  'not-feeling': { text: 'ไม่_', lesson: '**ไม่** before a describing word makes it negative: **ไม่หิว**.', roman: 'mâi _' },
  'no-longer': { text: 'ไม่_แล้ว', lesson: '**ไม่...แล้ว** means "not anymore". **แล้ว** marks that things have changed: **ไม่หิวแล้ว**.', roman: 'mâi _ láaeo' },
  'starting-to': { text: 'เริ่ม_แล้ว', lesson: '**เริ่ม...แล้ว** means "starting to": **เริ่มหิวแล้ว**.', roman: 'rə̂əm _ láaeo' },
  'you-look': { text: 'ดู_', lesson: '**ดู** before a describing word means "look": **ดูเหนื่อย**.', roman: 'duu _' },
  'are-you': { text: '_ไหม', lesson: '**ไหม** at the end turns a sentence into a yes or no question: **เหนื่อยไหม**.', roman: '_ mǎi', also: [{ text: '_หรือเปล่า', roman: '_ rǔue-bplàao' }] },
  'still-feeling': { text: 'ยัง_อยู่ไหม', lesson: '**ยัง...อยู่ไหม** asks "still?": **ยังหิวอยู่ไหม**.', roman: 'yang _ yùu mǎi', also: [{ text: 'ยัง_อยู่หรือเปล่า', roman: 'yang _ yùu rǔue-bplàao' }] },
  'why-are-you': { text: 'ทำไม_', lesson: '**ทำไม** means "why" and comes first: **ทำไมโกรธ**.', roman: 'tham-mai _' },
  // ใช้เวลา is "it takes (time)": ไปสนามบินใช้เวลากี่นาที, "how many minutes does it take to get to the airport?"
  'how-long': { text: 'ไป_ใช้เวลากี่นาที', commonNouns: true, lesson: '**ใช้เวลา** means "take time". **กี่นาที** asks how many minutes: **ไปสถานีใช้เวลากี่นาที**.', roman: 'bpai _ chái wee-laa gìi naa-thii' },
  'been-to': { text: 'เคยไป_ไหม', lesson: '**เคย** before a verb means "have ever": **เคยไป**. **ไหม** at the end makes it a question.', roman: 'khəəi bpai _ mǎi', also: [{ text: 'เคยไป_หรือเปล่า', roman: 'khəəi bpai _ rǔue-bplàao' }] },
  'work-at': { text: 'ทำงานที่_', lesson: '**ทำงาน** means "work" and **ที่** means "at": **ทำงานที่โรงเรียน**.', roman: 'tham-ngaan thîi _' },
  // The course's grammar points (src/tools/courses/thai.ts), each said only in its own card, in the order the course teaches them.
  // Hand-written from standard usage and learner sources; a Thai speaker's check is worth more than the tests here.
  // นะ softens what it ends: ไปนะ, "I'm off, okay?". The polite ending still goes after it (กินนะครับ), and a woman's is คะ there, as after a question: ไปนะคะ.
  'okay-then': { text: '_นะ', roman: '_ ná', kind: 'question', point: 'th.particles', also: [{ text: 'จะ_นะ', roman: 'jà _ ná' }] },
  'i-am-a': { text: 'เป็น_', roman: 'bpen _', point: 'th.to_be' },
  'this-is': { text: 'นี่คือ_', roman: 'nîi khuue _', point: 'th.to_be' },
  'i-have-a': { text: 'มี_', roman: 'mii _', point: 'th.have' },
  'i-have-no': { text: 'ไม่มี_', roman: 'mâi mii _', point: 'th.have', later: true },
  'whose': { text: '_ของใคร', roman: '_ khǎawng khrai', point: 'th.possessive' },
  'go-with': { text: 'ไปกับ_', roman: 'bpai gàp _', point: 'th.with', also: [{ text: 'จะไปกับ_', roman: 'jà bpai gàp _' }] },
  'id-like-to': { text: 'อยากจะ_', roman: 'yàak jà _', point: 'th.want', also: [{ text: 'อยาก_', roman: 'yàak _' }] },
  // A thing takes อยากได้, a verb อยาก.
  'want-thing': { text: 'อยากได้_ไหม', roman: 'yàak dâai _ mǎi', point: 'th.want', also: [{ text: 'อยากได้_หรือเปล่า', roman: 'yàak dâai _ rǔue-bplàao' }, { text: 'ต้องการ_ไหม', roman: 'dtâwng-gaan _ mǎi', note: 'More formal' }] },
  'not-want-to': { text: 'ไม่อยาก_', roman: 'mâi yàak _', point: 'th.want', later: true, also: [{ text: 'ไม่อยากจะ_', roman: 'mâi yàak jà _' }] },
  // ไม่ใช่ before a noun, ไม่ before a verb or an adjective.
  'its-not-the': { text: 'ไม่ใช่_', roman: 'mâi châi _', point: 'th.negation' },
  'its-not': { text: 'ไม่_', roman: 'mâi _', point: 'th.negation' },
  'is-fine': { text: '_ก็ได้', roman: '_ gâw dâai', point: 'th.either' },
  // The noun, the number, then its classifier: กาแฟสองแก้ว.
  'two-of': { text: 'ขอ_', roman: 'khǎaw _', kind: 'statement', counted: { text: 'สอง', roman: 'sǎawng' }, point: 'th.classifiers', also: [{ text: 'เอา_', roman: 'ao _' }] },
  'its-in': { text: 'อยู่ใน_', roman: 'yùu nai _', point: 'th.location' },
  'on-the-table': { text: '_อยู่บนโต๊ะ', roman: '_ yùu bon dtó', point: 'th.location' },
  'under-the-table': { text: '_อยู่ใต้โต๊ะ', roman: '_ yùu dtâi dtó', point: 'th.location' },
  // A country or a city has no front or back to stand at.
  'next-to': { text: 'อยู่ข้าง_', roman: 'yùu khâang _', commonNouns: true, point: 'th.beside' },
  'in-front-of': { text: 'อยู่หน้า_', roman: 'yùu nâa _', commonNouns: true, point: 'th.beside' },
  'behind': { text: 'อยู่หลัง_', roman: 'yùu lǎng _', commonNouns: true, point: 'th.beside' },
  'what-will': { text: 'จะ_อะไร', roman: 'jà _ à-rai', point: 'th.question_words' },
  'when-will': { text: 'จะ_เมื่อไหร่', roman: 'jà _ mûea-rài', point: 'th.question_words' },
  'where-do-you': { text: '_ที่ไหน', roman: '_ thîi-nǎi', point: 'th.question_words', also: [{ text: '_ไหน', roman: '_ nǎi', only: ['ไป'] }] },
  'bring': { text: 'เอา_มา', roman: 'ao _ maa', point: 'th.go_come' },
  'take-away': { text: 'เอา_ไป', roman: 'ao _ bpai', point: 'th.go_come' },
  'isnt-it': { text: '_ใช่ไหม', roman: '_ châi mǎi', point: 'th.tag_question' },
  'about-to': { text: 'กำลังจะ_', roman: 'gam-lang jà _', point: 'th.about_to', also: [{ text: 'กำลังจะ_แล้ว', roman: 'gam-lang jà _ láaeo' }] },
  // ตั้งแต่วันจันทร์, but ตั้งแต่อาทิตย์ที่แล้ว: "since last week" says "last" in Thai too.
  'since': { text: 'ตั้งแต่_', roman: 'dtâng-dtàae _', last: { text: 'ตั้งแต่_ที่แล้ว', roman: 'dtâng-dtàae _ thîi láaeo' }, point: 'th.since' },
  'know-how': { text: '_เป็น', roman: '_ bpen', point: 'th.know_how' },
  'know-how-q': { text: '_เป็นไหม', roman: '_ bpen mǎi', point: 'th.know_how', also: [{ text: '_เป็นหรือเปล่า', roman: '_ bpen rǔue-bplàao' }] },
  'shall-we': { text: '_กันไหม', roman: '_ gan mǎi', point: 'th.together' },
  'lets': { text: '_กันเถอะ', roman: '_ gan thə̀', point: 'th.together', also: [{ text: '_กัน', roman: '_ gan' }] },
  'not-very': { text: 'ไม่ค่อย_', roman: 'mâi khâawi _', point: 'th.not_very' },
  // The classifier and นี้ or นั้น after the noun: เสื้อตัวนี้, "this shirt".
  'take-this': { text: 'เอา_', roman: 'ao _', counted: { text: 'นี้', roman: 'níi', last: true }, point: 'th.this_that', also: [{ text: 'จะเอา_', roman: 'jà ao _' }] },
  'how-much-that': { text: '_เท่าไหร่', roman: '_ thâo-rài', counted: { text: 'นั้น', roman: 'nán', last: true }, point: 'th.this_that' },
  'how-much-over-there': { text: '_เท่าไหร่', roman: '_ thâo-rài', counted: { text: 'โน้น', roman: 'nóon', last: true }, point: 'th.this_that' },
  'too': { text: '_เกินไป', roman: '_ gəən bpai', point: 'th.too', also: [{ text: '_ไป', roman: '_ bpai' }] },
  'so': { text: '_จัง', roman: '_ jang', point: 'th.so', also: [{ text: '_จังเลย', roman: '_ jang ləəi' }] },
  'not-yet': { text: 'ยังไม่ได้_', roman: 'yang mâi dâai _', point: 'th.not_yet', also: [{ text: 'ยังไม่_', roman: 'yang mâi _' }] },
  'first': { text: '_ก่อน', roman: '_ gàawn', point: 'th.first', also: [{ text: 'จะ_ก่อน', roman: 'jà _ gàawn' }] },
  // A request, not a question, so a woman ends it with ค่ะ.
  'pass-me': { text: 'เอา_ให้หน่อย', roman: 'ao _ hâi nàwi', kind: 'statement', point: 'th.give', also: [{ text: 'ขอ_หน่อย', roman: 'khǎaw _ nàwi' }] },
  'for-you': { text: '_ให้', roman: '_ hâi', point: 'th.give', also: [{ text: 'จะ_ให้', roman: 'jà _ hâi' }] },
  // "Try looking at it" is only ลองดู, not ลองดูดู.
  'try-it': { text: 'ลอง_ดู', roman: 'laawng _ duu', skip: ['ดู'], point: 'th.try', also: [{ text: 'ลอง_', roman: 'laawng _' }, { text: '_ดู', roman: '_ duu' }] },
  'got-to': { text: 'ได้_', roman: 'dâai _', point: 'th.got_to' },
  'did-not': { text: 'ไม่ได้_', roman: 'mâi dâai _', point: 'th.got_to', later: true },
  'for-two-days': { text: '_มาสองวันแล้ว', roman: '_ maa sǎawng wan láaeo', point: 'th.duration' },
  'can-manage': { text: '_ไหวไหม', roman: '_ wǎi mǎi', point: 'th.manage', also: [{ text: '_ไหวหรือเปล่า', roman: '_ wǎi rǔue-bplàao' }] },
  'cant-manage': { text: '_ไม่ไหว', roman: '_ mâi wǎi', point: 'th.manage', later: true, also: [{ text: '_ไม่ไหวแล้ว', roman: '_ mâi wǎi láaeo' }] },
  'that-i-like': { text: '_ที่ชอบ', roman: '_ thîi châawp', point: 'th.relative' },
  'makes-me-happy': { text: '_ทำให้มีความสุข', roman: '_ tham-hâi mii khwaam-sùk', point: 'th.make_feel' },
  'think-ill': { text: 'คิดว่าจะ_', roman: 'khít wâa jà _', point: 'th.think_that' },
  // ขอให้ ... ให้สนุก, "may it be fun": ขอให้เที่ยวให้สนุก, "have a fun trip".
  'have-fun': { text: 'ขอให้_ให้สนุก', roman: 'khǎaw hâi _ hâi sà-nùk', point: 'th.wish' },
  // A quality said twice and หน่อย: ช้าๆหน่อย, "slower, please".
  'x-please': { text: '_หน่อย', roman: '_ nàwi', doubled: true, point: 'th.repeat' },
  'finished-doing': { text: '_เสร็จแล้ว', roman: '_ sèt láaeo', point: 'th.finish' },
  // โดน is for something unwelcome done to you: โดนขโมย, "I got robbed".
  'got': { text: 'โดน_', roman: 'doon _', point: 'th.passive', also: [{ text: 'ถูก_', roman: 'thùuk _', note: 'More formal' }] },
  'while-i': { text: 'ตอนที่_ มีคนโทรมา', roman: 'dtaawn thîi _ mii khon thoo maa', point: 'th.when', also: [{ text: 'ตอนที่กำลัง_ มีคนโทรมา', roman: 'dtaawn thîi gam-lang _ mii khon thoo maa' }] },
  // Everyday sentences the course's units promise and had no practice for. Hand-written from standard usage. ไป_ to a driver and
  // แล้วค่อย were checked against learner sources on 25 December 2026; the rest wait for a Thai speaker's check.
  'live-with': { text: 'อยู่กับ_', lesson: '**อยู่** means "live" or "be at", and **กับ** means "with": **อยู่กับแม่**.', roman: 'yùu gàp _' },
  'see-you': { text: 'เจอกัน_', lesson: '**เจอกัน** means "see you", from **เจอ** ("meet") and **กัน** ("each other"). The day comes after it, with no word for "on": **เจอกันวันจันทร์**.', roman: 'jəə-gan _' },
  // The usual way to tell a taxi driver where to: ไปสยามครับ.
  'take-me-to': { text: 'ไป_', lesson: 'To a taxi driver, **ไป** ("go") and the place is enough: **ไปสนามบิน**. A polite ending does the work of "please".', roman: 'bpai _' },
  'bus-goes-to': { text: 'คันนี้ไป_ไหม', lesson: '**คัน** is the counter for vehicles, so **คันนี้** means "this one" when you point at a bus: **คันนี้ไปสถานีไหม**.', roman: 'khan níi bpai _ mǎi', also: [{ text: 'คันนี้ไป_หรือเปล่า', roman: 'khan níi bpai _ rǔue-bplàao' }] },
  'do-you-often': { text: '_บ่อยไหม', lesson: '**บ่อย** means "often" and comes after what you do: **ว่ายน้ำบ่อยไหม**.', roman: '_ bàawi mǎi', also: [{ text: '_บ่อยหรือเปล่า', roman: '_ bàawi rǔue-bplàao' }] },
  'cant-eat': { text: 'กิน_ไม่ได้', lesson: '**ไม่ได้** at the end means "can\'t". The food goes between it and **กิน** ("eat"): **กินกุ้งไม่ได้**.', roman: 'gin _ mâi dâai' },
  // What aches (ปวด, a dull pain from inside), so not what is only ever sore on the outside, like the mouth or the nose (เจ็บ).
  'hurts': { text: 'ปวด_', lesson: '**ปวด** means "ache". The part of the body comes right after it, with no word for "my": **ปวดหัว**.\n\n**เจ็บ** is for a sharp pain or a wound: **เจ็บคอ** is a sore throat.', roman: 'bpùat _', only: ['หัว', 'ท้อง', 'ฟัน', 'หลัง', 'ขา', 'แขน', 'คอ', 'ตา', 'หู', 'มือ', 'เท้า', 'เข่า', 'ไหล่', 'นิ้ว', 'นิ้วมือ', 'นิ้วเท้า', 'ข้อมือ', 'ข้อเท้า', 'สะโพก', 'เอว', 'กล้ามเนื้อ'] },
  'what-means': { text: 'คำว่า_แปลว่าอะไร', lesson: '**คำว่า** means "the word" and comes before the word you ask about. **แปลว่าอะไร** means "what does it mean": **คำว่ารักแปลว่าอะไร**.', roman: 'kham wâa _ bplaae-wâa à-rai', also: [{ text: '_แปลว่าอะไร', roman: '_ bplaae-wâa à-rai' }] },
  // Asking what's allowed, needed or possible, and how.
  'can-i-here': { text: '_ที่นี่ได้ไหม', lesson: '**ที่นี่** means "here" and **ได้ไหม** asks whether you may: **จอดที่นี่ได้ไหม**.', roman: '_ thîi-nîi dâai mǎi' },
  'cannot': { text: '_ไม่ได้', lesson: '**ไม่ได้** after a verb means "can\'t": **ไปไม่ได้**. Before a verb it means "didn\'t": **ไม่ได้ไป**.', roman: '_ mâi dâai', also: [{ text: '_ไม่เป็น', roman: '_ mâi bpen', only: ['ว่ายน้ำ', 'ขับรถ', 'ทำอาหาร'], note: 'For a skill you have learned' }] },
  'dont-have-to': { text: 'ไม่ต้อง_', lesson: '**ต้อง** means "have to", so **ไม่ต้อง** means "don\'t have to": **ไม่ต้องรอ**.', roman: 'mâi dtâwng _' },
  'do-i-have-to': { text: 'ต้อง_ไหม', lesson: '**ต้อง** means "have to". **ไหม** at the end makes it a question: **ต้องรอไหม**.', roman: 'dtâwng _ mǎi', also: [{ text: 'ต้อง_หรือเปล่า', roman: 'dtâwng _ rǔue-bplàao' }] },
  'how-do-i': { text: '_ยังไง', lesson: '**ยังไง** means "how" and stays at the end: **เปิดยังไง**.', roman: '_ yang-ngai' },
  'probably': { text: 'น่าจะ_', lesson: '**น่าจะ** before a describing word means "probably": **น่าจะแพง**.', roman: 'nâa jà _', also: [{ text: 'คง_', roman: 'khong _' }, { text: 'คงจะ_', roman: 'khong jà _' }] },
  'not-at-all': { text: 'ไม่_เลย', lesson: '**เลย** after a negative means "at all": **ไม่แพงเลย**. On its own it means "so".', roman: 'mâi _ ləəi' },
  'one-thats': { text: 'มี_กว่านี้ไหม', lesson: '**กว่านี้** means "more than this", for asking in a shop: **มีถูกกว่านี้ไหม**, "do you have a cheaper one?".', roman: 'mii _ gwàa níi mǎi', also: [{ text: 'มี_กว่านี้หรือเปล่า', roman: 'mii _ gwàa níi rǔue-bplàao' }] },
  'out-of': { text: '_หมดแล้ว', lesson: '**หมด** means "used up". What has run out comes first: **น้ำหมดแล้ว**.', roman: '_ mòt láaeo' },
  // A request, not a question, so a woman ends it with ค่ะ.
  'borrow': { text: 'ขอยืม_หน่อย', lesson: '**ยืม** means "borrow". **ขอ** and **หน่อย** make it a polite request: **ขอยืมปากกาหน่อย**.', roman: 'khǎaw yuuem _ nàwi', kind: 'statement', also: [{ text: 'ขอยืม_', roman: 'khǎaw yuuem _' }] },
  'recommend': { text: 'มี_แนะนำไหม', lesson: '**แนะนำ** means "recommend". Thai asks "do you have one to recommend?": **มีร้านแนะนำไหม**.', roman: 'mii _ náe-nam mǎi', also: [{ text: 'มี_แนะนำหรือเปล่า', roman: 'mii _ náe-nam rǔue-bplàao' }] },
  'waiting-for': { text: 'รอ_อยู่', lesson: '**รอ** means "wait for". **อยู่** at the end shows it is going on now: **รอเพื่อนอยู่**.', roman: 'raaw _ yùu', also: [{ text: 'กำลังรอ_อยู่', roman: 'gam-lang raaw _ yùu' }, { text: 'กำลังรอ_', roman: 'gam-lang raaw _' }] },
  'what-doing': { text: '_ทำอะไรอยู่', lesson: '**ทำอะไร** means "do what" and **อยู่** shows it is going on now: **แม่ทำอะไรอยู่**.', roman: '_ tham à-rai yùu', also: [{ text: '_กำลังทำอะไรอยู่', roman: '_ gam-lang tham à-rai yùu' }, { text: '_กำลังทำอะไร', roman: '_ gam-lang tham à-rai' }] },
  // Small words that are hard to learn alone, each in the sentence it's most often heard in.
  'forgot-to': { text: 'ลืม_', lesson: '**ลืม** before a verb means "forget to": **ลืมกินข้าว**.', roman: 'luuem _' },
  // "Go ahead and remember it" is จำได้เลย, not จำได้ได้เลย.
  'go-ahead': { text: '_ได้เลย', lesson: '**ได้เลย** after a verb tells someone to go ahead: **นั่งได้เลย**.', roman: '_ dâai ləəi', skip: ['จำได้'] },
  'first-then-go': { text: '_ก่อนแล้วค่อยไป', lesson: '**ก่อน** means "first". **แล้วค่อย** means "and only then": **กินก่อนแล้วค่อยไป**.', roman: '_ gàawn láaeo khâwi bpai', also: [{ text: 'จะ_ก่อนแล้วค่อยไป', roman: 'jà _ gàawn láaeo khâwi bpai' }] },
  'again': { text: '_อีกครั้งได้ไหม', lesson: '**อีกครั้ง** means "one more time": **พูดอีกครั้งได้ไหม**.', roman: '_ ìik khráng dâai mǎi' },
  'every-day': { text: '_ทุกวัน', lesson: '**ทุก** means "every" and **วัน** means "day". It comes after the verb: **ทำงานทุกวัน**.', roman: '_ thúk-wan' },
  'before-bed': { text: '_ก่อนนอน', lesson: '**ก่อน** before a verb means "before", and **นอน** is "go to bed": **อ่านก่อนนอน**.', roman: '_ gàawn naawn' },
  'ready-to': { text: 'พร้อมจะ_หรือยัง', lesson: '**พร้อม** means "ready". **หรือยัง** asks "yet?": **พร้อมจะไปหรือยัง**.', roman: 'phráawm jà _ rǔue-yang' },
  'refuses-to': { text: 'เขาไม่ยอม_', lesson: '**ยอม** means "be willing to", so **ไม่ยอม** means "refuse to": **เขาไม่ยอมนอน**.', roman: 'khǎo mâi yaawm _' },
  'didnt-mean-to': { text: 'ไม่ได้ตั้งใจจะ_', lesson: '**ตั้งใจ** means "mean to". **ไม่ได้** before it means "didn\'t": **ไม่ได้ตั้งใจจะลืม**.', roman: 'mâi dâai dtâng-jai jà _' },
  'tired-because': { text: 'เหนื่อยเพราะ_', lesson: '**เพราะ** means "because". The reason comes after it: **เหนื่อยเพราะทำงาน**.', roman: 'nùeai phráw _', also: [{ text: 'เหนื่อยเพราะว่า_', roman: 'nùeai phráw-wâa _' }] },
  'cant-go-because': { text: 'ไปไม่ได้เพราะต้อง_', lesson: '**เพราะต้อง** means "because I have to": **ไปไม่ได้เพราะต้องทำงาน**.', roman: 'bpai mâi dâai phráw dtâwng _', also: [{ text: 'ไปไม่ได้เพราะว่าต้อง_', roman: 'bpai mâi dâai phráw-wâa dtâwng _' }] },
};

/** The endings of the Thai polite-ending setting (Settings, Audio lessons): a man's ครับ on everything, a woman's คะ on a question and ค่ะ on a statement. */
export const THAI_ENDINGS: Record<Particle, { statement: Ending; question: Ending }> = {
  khrap: { statement: { text: 'ครับ', roman: 'khráp' }, question: { text: 'ครับ', roman: 'khráp' } },
  kha: { statement: { text: 'ค่ะ', roman: 'khâ' }, question: { text: 'คะ', roman: 'khá' } },
};
