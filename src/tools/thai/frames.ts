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
  'go-to': { text: 'อยากไป_', lesson: '**อยากไป** means "want to go". It\'s two words, **อยาก** (want to) and **ไป** (go), and the place comes right after them.\n\n> **อยากไป**ตลาด = I want to go to the market.\n\nThai has no spaces between words.', roman: 'yàak bpai _', also: [{ text: 'อยากจะไป_', roman: 'yàak jà bpai _' }] },
  'where-is': { text: '_อยู่ที่ไหน', lesson: 'Use **อยู่ที่ไหน** to ask where something is. Say the thing first.\n\n> ห้องน้ำ**อยู่ที่ไหน** = Where is the restroom?', roman: '_ yùu thîi-nǎi' },
  'do-you-have': { text: 'มี_ไหม', lesson: '**มี** means "have". Add **ไหม** at the end, and it\'s a yes or no question.\n\n> มีน้ำ = We have water.\n> **มี**น้ำ**ไหม** = Do you have any water?', roman: 'mii _ mǎi', also: [{ text: 'มี_หรือเปล่า', roman: 'mii _ rǔue-bplàao' }] },
  // A request, not a question, so a woman ends it with ค่ะ: ขอน้ำหน่อยค่ะ.
  'can-i-have': { text: 'ขอ_หน่อย', lesson: 'Use **ขอ** to ask for something. **หน่อย** at the end makes it softer.\n\n> **ขอ**น้ำ**หน่อย** = Can I have some water?', roman: 'khǎaw _ nàwi', kind: 'statement', also: [{ text: 'ขอ_', roman: 'khǎaw _' }] },
  'how-much': { text: '_เท่าไหร่', lesson: '**เท่าไหร่** means "how much". It goes at the end, where the answer would be.\n\n> กาแฟ**เท่าไหร่** = How much is the coffee?', roman: '_ thâo-rài' },
  'looking-for': { text: 'หา_อยู่', lesson: '**หา** means "look for". Add **อยู่** at the end to show that you\'re doing it now.\n\n> **หา**ห้องน้ำ**อยู่** = I\'m looking for the restroom.', roman: 'hǎa _ yùu', also: [{ text: 'กำลังหา_อยู่', roman: 'gam-lang hǎa _ yùu' }, { text: 'กำลังหา_', roman: 'gam-lang hǎa _' }] },
  'need': { text: 'อยากได้_', lesson: '**อยากได้** means "want", for a thing you\'d like to get. It\'s two words, **อยาก** (want to) and **ได้** (get).\n\n> **อยากได้**กาแฟ = I want a coffee.', roman: 'yàak dâai _', english: 'I want the {}.', also: [{ text: 'ต้องการ_', roman: 'dtâwng-gaan _', note: 'More formal' }] },
  'like': { text: 'ชอบ_', lesson: '**ชอบ** means "like". What you like comes right after it.\n\n> **ชอบ**กาแฟ = I like coffee.', roman: 'châawp _' },
  'favorite': { text: 'ชอบ_ที่สุด', lesson: 'Use **ที่สุด** (the most) with **ชอบ** (like) to say what you like best. It goes at the end.\n\n> ชอบกาแฟ = I like coffee.\n> **ชอบ**กาแฟ**ที่สุด** = Coffee is my favorite.', roman: 'châawp _ thîi-sùt', also: [{ text: 'ชอบ_มากที่สุด', roman: 'châawp _ mâak thîi-sùt' }] },
  'get-to': { text: 'ไป_ยังไง', lesson: 'Use **ไป...ยังไง** to ask the way. **ไป** means "go", and **ยังไง** (how) goes at the end.\n\n> **ไป**สถานี**ยังไง** = How do I get to the station?', roman: 'bpai _ yang-ngai' },
  // Thai helps with an action, not a thing, so the slot takes a verb (รอ, เปิด, ดู) and English asks "Can you ___ for me?"
  // A request is not a question in Thai, so a woman ends it with ค่ะ, not คะ. Tag a word `eng::open_it` for a prompt that reads "Can you open it for me?".
  'help': { text: 'ช่วย_หน่อย', lesson: '**ช่วย** means "help". Use it to ask someone to do something for you. **หน่อย** at the end makes it softer.\n\n> **ช่วย**เปิดประตู**หน่อย** = Can you open the door for me?', roman: 'chûai _ nàwi', english: 'Can you {} for me?', slot: ['action'], kind: 'statement', verb: true, also: [{ text: 'ช่วย_', roman: 'chûai _' }, { text: '_หน่อยได้ไหม', roman: '_ nàwi dâai mǎi', kind: 'question' }] },
  // From the owner's own phrase notes (ไม่ใส่, แพ้ยา, กี่โมง, ลดหน่อยได้ไหม, อะไรบ้าง, แบบไหน, ไม่มี, อย่าลืม, ไม่...แล้ว, ไปหา, เป็นห่วง,
  // คิดถึง) and learner sources. ไม่ ... แล้ว and แพ้ were checked on 29 November 2026: "no longer hot" is ไม่ร้อนแล้ว, and
  // "allergic to peanuts" is แพ้ถั่ว.
  // "Don't put it in", which is said of food: ไม่ใส่โทรศัพท์ isn't "No phone, please".
  'without': { text: 'ไม่ใส่_', slot: ['food'], lesson: 'Use **ไม่ใส่** when you order food without something in it. **ไม่** means "not", and **ใส่** means "put in".\n\n> **ไม่ใส่**น้ำตาล = No sugar, please.', roman: 'mâi sài _' },
  'allergic': { text: 'แพ้_', lesson: '**แพ้** means "be allergic to". The food or thing comes right after it.\n\n> **แพ้**ถั่ว = I\'m allergic to nuts.', roman: 'pháae _' },
  'what-kinds': { text: 'มี_อะไรบ้าง', lesson: 'Use **อะไรบ้าง** when you expect more than one thing in the answer. It goes at the end.\n\n> **มี**ผลไม้**อะไรบ้าง** = What kinds of fruit do you have?', roman: 'mii _ à-rai bâang' },
  'what-kind': { text: '_แบบไหน', lesson: '**แบบไหน** means "what kind". It goes after the noun.\n\n> กาแฟ**แบบไหน** = What kind of coffee is it?', roman: '_ bàaep nǎi' },
  'dont-have': { text: 'ไม่มี_', lesson: '**ไม่** means "not", and goes before **มี** (have).\n\n> มีน้ำแข็ง = We have ice.\n> **ไม่มี**น้ำแข็ง = We don\'t have any ice.', roman: 'mâi mii _' },
  'dont-forget': { text: 'อย่าลืม_', lesson: '**อย่าลืม** means "don\'t forget". **อย่า** is for telling someone not to do something, and **ลืม** means "forget".\n\n> **อย่าลืม**กุญแจ = Don\'t forget the key.', roman: 'yàa luuem _' },
  'opens': { text: '_เปิดกี่โมง', lesson: '**กี่โมง** means "what time". Put it after **เปิด** (open) to ask when a place opens.\n\n> ร้าน**เปิดกี่โมง** = What time does the store open?', roman: '_ bpə̀ət gìi moong' },
  'closes': { text: '_ปิดกี่โมง', lesson: '**กี่โมง** means "what time". Put it after **ปิด** (close) to ask when a place closes.\n\n> ร้าน**ปิดกี่โมง** = What time does the store close?', roman: '_ bpìt gìi moong' },
  // A request with ได้ไหม is a question, so a woman ends it with คะ. Your deck has ลดหน่อยได้ไหม and พูดอีกครั้งได้ไหม.
  'could-you': { text: '_หน่อยได้ไหม', lesson: 'Use **หน่อยได้ไหม** at the end to ask someone politely to do something. **หน่อย** makes it softer, and **ได้ไหม** asks "can you?"\n\n> เปิดประตู**หน่อยได้ไหม** = Could you open the door?', roman: '_ nàwi dâai mǎi', also: [{ text: '_ได้ไหม', roman: '_ dâai mǎi' }, { text: 'ช่วย_หน่อย', roman: 'chûai _ nàwi', kind: 'statement' }] },
  'is-it': { text: '_ไหม', roman: '_ mǎi', point: 'th.yes_no', also: [{ text: '_หรือเปล่า', roman: '_ rǔue-bplàao' }] },
  'not-anymore': { text: 'ไม่_แล้ว', lesson: "Use **ไม่...แล้ว** for something that used to be true and isn't now. **ไม่** goes before the adjective, and **แล้ว** goes after it.\n\n> ร้อน = It's hot.\n> **ไม่**ร้อน**แล้ว** = It's not hot anymore.", roman: 'mâi _ láaeo' },
  'visit': { text: 'ไปหา_', lesson: '**ไปหา** means "go to see" a person.\n\n> **ไปหา**เพื่อน = I\'m going to see a friend.\n\nFor a place, use only **ไป** (go).\n\n> **ไป**ตลาด = I\'m going to the market.', roman: 'bpai hǎa _', also: [{ text: 'จะไปหา_', roman: 'jà bpai hǎa _' }] },
  'worried': { text: 'เป็นห่วง_', lesson: "Use **เป็นห่วง** when you're worried about a person you care for.\n\n> **เป็นห่วง**แม่ = I'm worried about Mom.", roman: 'bpen hùang _' },
  'miss': { text: 'คิดถึง_', lesson: '**คิดถึง** means "miss", for a person or a place. It can also mean "think of".\n\n> **คิดถึง**บ้าน = I miss home.\n> **คิดถึง**แม่ = I miss Mom.', roman: 'khít-thǔeng _' },
  // "Last year" is ปีที่แล้ว (ครั้งที่แล้ว is "last time"). The word in the slot is any unit of time you know.
  'last': { text: '_ที่แล้ว', lesson: '**ที่แล้ว** means "last". It goes after the week, month or year.\n\n> สัปดาห์**ที่แล้ว** = last week\n> ปี**ที่แล้ว** = last year', roman: '_ thîi láaeo' },
  // กินข้าวหรือยัง, ถึงหรือยัง. The English asks it as "Have you eaten yet?" from the verb (englishVerbs.ts).
  'done-yet': { text: '_หรือยัง', lesson: 'Use **หรือยัง** at the end to ask whether something has happened yet.\n\n> กินข้าว**หรือยัง** = Have you eaten yet?', roman: '_ rǔue-yang' },
  // The slot is only an example word: what is drilled is the question, and any word fits it.
  'call-in-thai': { text: 'ภาษาไทยเรียก_ว่าอะไร', lesson: 'Use this to ask for the Thai word for something. **ภาษาไทย** means "Thai", **เรียก** means "call", and **ว่าอะไร** asks "what?"\n\n> **ภาษาไทยเรียก**โต๊ะ**ว่าอะไร** = What do you call a table in Thai?', roman: 'phaa-sǎa-thai rîak _ wâa à-rai', also: [{ text: '_ภาษาไทยเรียกว่าอะไร', roman: '_ phaa-sǎa-thai rîak wâa à-rai' }] },
  // Grammar words. Verb slots (a bare verb after the word), in everyday polite speech: ได้ after the verb is "can", ต้อง before it is "must".
  'just': { text: 'เพิ่ง_', lesson: '**เพิ่ง** before a verb means "just", for something that happened a moment ago.\n\n> **เพิ่ง**มา = I\'ve just come.', roman: 'phə̂ng _' },
  'almost': { text: 'เกือบ_', lesson: '**เกือบ** before a verb means "almost".\n\n> **เกือบ**ลืม = I almost forgot.', roman: 'gùeap _' },
  'dont': { text: 'อย่า_', lesson: "**อย่า** before a verb tells someone not to do something.\n\n> **อย่า**ไป = Don't go.", roman: 'yàa _' },
  'going-to': { text: 'จะ_', roman: 'jà _', point: 'th.future' },
  'planning': { text: 'ว่าจะ_', lesson: "**ว่าจะ** before a verb says what you're planning to do.\n\n> **ว่าจะ**ไป = I'm planning to go.", roman: 'wâa jà _' },
  // "I can remember" is จำได้, not จำได้ได้.
  'can': { text: '_ได้', lesson: '**ได้** means "can". It goes after the verb, not before it.\n\n> ไป**ได้** = I can go.', roman: '_ dâai', skip: ['จำได้'], also: [{ text: '_เป็น', roman: '_ bpen', only: ['ว่ายน้ำ', 'ขับรถ', 'ทำอาหาร'], note: 'For a skill you have learned' }] },
  'need-to': { text: 'ต้อง_', roman: 'dtâwng _', point: 'th.must' },
  'might': { text: 'อาจจะ_', lesson: '**อาจจะ** before a verb means "might".\n\n> **อาจจะ**ไป = I might go.', roman: 'àat jà _' },
  'risk': { text: 'เสี่ยงที่จะ_', lesson: 'Use **เสี่ยงที่จะ** before a verb for something bad that could happen to you.\n\n> **เสี่ยงที่จะ**ตกงาน = I risk losing my job.', roman: 'sìang thîi jà _' },
  'also': { text: '_เหมือนกัน', lesson: '**เหมือนกัน** at the end means "too".\n\n> ไป = I\'m going.\n> ไป**เหมือนกัน** = I\'m going too.', roman: '_ mǔean-gan' },
  'myself': { text: '_เอง', lesson: "**เอง** after a verb says that you do something yourself.\n\n> ทำ**เอง** = I'll do it myself.", roman: '_ eeng', also: [{ text: 'จะ_เอง', roman: 'jà _ eeng' }] },
  'right-now': { text: 'กำลัง_อยู่', roman: 'gam-lang _ yùu', point: 'th.ongoing', also: [{ text: 'กำลัง_', roman: 'gam-lang _' }, { text: '_อยู่', roman: '_ yùu' }] },
  'still': { text: 'ยัง_อยู่', lesson: "Use **ยัง...อยู่** to say that something is still going on. The verb goes in the middle.\n\n> **ยัง**ทำ**อยู่** = I'm still doing it.", roman: 'yang _ yùu' },
  'more': { text: '_กว่า', roman: '_ gwàa', point: 'th.comparison' },
  'most': { text: '_ที่สุด', roman: '_ thîi-sùt', point: 'th.superlative' },
  'before': { text: 'เคย_', roman: 'khəəi _', point: 'th.ever' },
  'want-to': { text: 'อยาก_', lesson: '**อยาก** before a verb means "want to".\n\n> **อยาก**ไป = I want to go.', roman: 'yàak _', also: [{ text: 'อยากจะ_', roman: 'yàak jà _' }] },
  'should': { text: 'ควร_', lesson: '**ควร** before a verb means "should".\n\n> **ควร**ไป = You should go.', roman: 'khuan _' },
  'please-do': { text: 'เชิญ_', lesson: 'Use **เชิญ** to invite someone politely to do something.\n\n> **เชิญ**นั่ง = Please sit down.', roman: 'chəən _', also: [{ text: 'ช่วย_หน่อย', roman: 'chûai _ nàwi', note: 'Asking for help' }] },
  'add-too': { text: 'ขอ_ด้วย', lesson: '**ด้วย** at the end means "too". Use it with **ขอ** to add something to your order.\n\n> **ขอ**น้ำ**ด้วย** = I\'d like some water too.', roman: 'khǎaw _ dûai' },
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
  'proud-of': { text: 'ภูมิใจใน_', lesson: '**ภูมิใจใน** means "proud of". Word for word it\'s "proud in".\n\n> **ภูมิใจใน**ลูก = I\'m proud of my child.', roman: 'phuum-jai nai _' },
  'angry-at': { text: 'โกรธ_', lesson: '**โกรธ** means "be angry at". The person comes right after it, with no word for "at".\n\n> **โกรธ**เขา = I\'m angry at him.', roman: 'gròot _' },
  'jealous-of': { text: 'อิจฉา_', lesson: '**อิจฉา** means "be jealous of". The person comes right after it, with no word for "of".\n\n> **อิจฉา**เพื่อน = I\'m jealous of my friend.', roman: 'ìt-chǎa _' },
  'trust': { text: 'ไว้ใจ_', lesson: '**ไว้ใจ** means "trust". The person comes right after it.\n\n> **ไว้ใจ**เขา = I trust him.', roman: 'wái-jai _' },
  'sorry-for': { text: 'สงสาร_', lesson: '**สงสาร** means "feel sorry for". The person or animal comes right after it.\n\n> **สงสาร**แมว = I feel sorry for the cat.', roman: 'sǒng-sǎan _' },
  'annoyed-by': { text: 'รำคาญ_', lesson: '**รำคาญ** means "be annoyed by". What bothers you comes right after it.\n\n> **รำคาญ**เสียง = I\'m annoyed by the noise.', roman: 'ram-khaan _' },
  'afraid-of': { text: 'กลัว_', lesson: '**กลัว** means "be afraid of". What scares you comes right after it, with no word for "of".\n\n> **กลัว**ผี = I\'m afraid of ghosts.', roman: 'glua _' },
  'hate': { text: 'เกลียด_', lesson: '**เกลียด** means "hate". What you hate comes right after it.\n\n> **เกลียด**ฝน = I hate rain.\n\nIt\'s a strong word. For something milder, use **ไม่ชอบ**.\n\n> **ไม่ชอบ**ฝน = I don\'t like rain.', roman: 'glìat _' },
  'dont-like': { text: 'ไม่ชอบ_', lesson: '**ไม่** means "not". It goes before **ชอบ** (like).\n\n> ชอบกาแฟ = I like coffee.\n> **ไม่ชอบ**กาแฟ = I don\'t like coffee.', roman: 'mâi châawp _' },
  'sick-of': { text: 'เบื่อ_', lesson: '**เบื่อ** means "be bored of" or "be sick of". The thing comes right after it.\n\n> **เบื่อ**งาน = I\'m sick of work.', roman: 'bùea _' },
  'interested-in': { text: 'สนใจ_', lesson: '**สนใจ** means "be interested in". The thing comes right after it, with no word for "in".\n\n> **สนใจ**ดนตรี = I\'m interested in music.', roman: 'sǒn-jai _' },
  // ติดกาแฟ, ติดเกม: "stuck on" it.
  'hooked-on': { text: 'ติด_', lesson: '**ติด** means "stick to". Use it for something you can\'t stop doing or having.\n\n> **ติด**เกม = I\'m hooked on games.', roman: 'dtìt _' },
  'accustomed-to': { text: 'ชินกับ_', lesson: '**ชินกับ** means "be used to". It\'s two words, **ชิน** (used to) and **กับ** (with).\n\n> **ชินกับ**อากาศ = I\'m used to the weather.', roman: 'chin gàp _' },
  // กิน is said of a drink as well in everyday speech (กินน้ำ).
  'craving': { text: 'อยากกิน_', lesson: "Use **อยากกิน** (want to eat) for something you're craving. The food comes right after it.\n\n> **อยากกิน**ส้มตำ = I'm craving papaya salad.", roman: 'yàak gin _' },
  // "Don't dare to": the everyday way to say fear holds you back.
  'afraid-to': { text: 'ไม่กล้า_', lesson: '**ไม่กล้า** before a verb says that you\'re afraid to do something. **กล้า** means "dare", and **ไม่** means "not".\n\n> **ไม่กล้า**ไป = I\'m afraid to go.', roman: 'mâi glâa _' },
  'afraid-ill': { text: 'กลัวจะ_', lesson: 'Use **กลัวจะ** before a verb for something bad you\'re afraid will happen to you. **กลัว** means "afraid", and **จะ** means "will".\n\n> **กลัวจะ**ตก = I\'m afraid I\'ll fall.', roman: 'glua jà _' },
  'too-lazy': { text: 'ขี้เกียจ_', lesson: '**ขี้เกียจ** means "lazy". Before a verb, it means "too lazy to".\n\n> **ขี้เกียจ**ไป = I\'m too lazy to go.', roman: 'khîi-gìat _' },
  // As in the deck's ยินดีที่ได้รู้จัก: ที่ได้ before the verb is "that I got to".
  'glad-to': { text: 'ดีใจที่ได้_', lesson: '**ดีใจที่ได้** before a verb says that you\'re glad you got to do something. **ดีใจ** means "glad", and **ที่** joins it to the reason.\n\n> **ดีใจที่ได้**มา = I\'m glad I got to come.', roman: 'dii-jai thîi dâai _' },
  // Thai gives a first name or a nickname, and leaves out "my" and "I" as the other frames do.
  'my-name-is': { text: 'ชื่อ_', lesson: 'Use **ชื่อ** to say your name. There\'s no word for "my" or "is".\n\n> **ชื่อ**สมชาย = My name is Somchai.\n\nThe names here are examples. Say your own too.', roman: 'chûue _', names: [{ text: 'มาลี', roman: 'maa-lii', english: 'Mali' }, { text: 'สมชาย', roman: 'sǒm-chaai', english: 'Somchai' }, { text: 'นิด', roman: 'nít', english: 'Nit' }, { text: 'อารี', roman: 'aa-rii', english: 'Aree' }, { text: 'วิชัย', roman: 'wí-chai', english: 'Wichai' }] },
  'im-from': { text: 'มาจาก_', lesson: '**มาจาก** means "come from". The place comes right after it.\n\n> **มาจาก**อเมริกา = I\'m from America.', roman: 'maa jàak _' },
  'thanks-for': { text: 'ขอบคุณที่_', lesson: 'Use **ขอบคุณที่** before a verb to thank someone for doing something.\n\n> **ขอบคุณที่**ช่วย = Thank you for helping.', roman: 'khàawp-khun thîi _' },
  'thanks-for-the': { text: 'ขอบคุณสำหรับ_', lesson: 'Use **ขอบคุณสำหรับ** before a noun to thank someone for a thing.\n\n> **ขอบคุณสำหรับ**ของขวัญ = Thank you for the gift.', roman: 'khàawp-khun sǎm-ràp _' },
  // ขอให้มีความสุข, "I wish you happiness".
  'wish-you': { text: 'ขอให้มี_', lesson: 'Use **ขอให้มี** to wish someone something good. **ขอให้** starts a wish, and **มี** means "have".\n\n> **ขอให้มี**ความสุข = I wish you happiness.', roman: 'khǎaw hâi mii _' },
  // A feeling word is said bare, with no "to be": เหนื่อยมาก, ไม่หิวแล้ว, and เผ็ดนิดหน่อย in the deck for "a little".
  'feel': { text: 'รู้สึก_', lesson: '**รู้สึก** before an adjective means "feel".\n\n> **รู้สึก**เหนื่อย = I feel tired.', roman: 'rúu-sùek _' },
  'very': { text: '_มาก', lesson: '**มาก** means "very". It goes after the adjective, not before it.\n\n> ร้อน = I\'m hot.\n> ร้อน**มาก** = I\'m very hot.', roman: '_ mâak' },
  'a-little': { text: '_นิดหน่อย', lesson: '**นิดหน่อย** means "a little". It goes after the adjective, not before it.\n\n> ร้อน = I\'m hot.\n> ร้อน**นิดหน่อย** = I\'m a little hot.', roman: '_ nít-nàwi' },
  'not-feeling': { text: 'ไม่_', lesson: '**ไม่** before an adjective means "not".\n\n> หิว = I\'m hungry.\n> **ไม่**หิว = I\'m not hungry.', roman: 'mâi _' },
  'no-longer': { text: 'ไม่_แล้ว', lesson: "Use **ไม่...แล้ว** for a feeling you had before and don't have now. **ไม่** goes before the adjective, and **แล้ว** goes after it.\n\n> หิว = I'm hungry.\n> **ไม่**หิว**แล้ว** = I'm not hungry anymore.", roman: 'mâi _ láaeo' },
  'starting-to': { text: 'เริ่ม_แล้ว', lesson: 'Use **เริ่ม...แล้ว** for a feeling that has just started. **เริ่ม** means "start", and the adjective goes in the middle.\n\n> **เริ่ม**หิว**แล้ว** = I\'m starting to feel hungry.', roman: 'rə̂əm _ láaeo' },
  'you-look': { text: 'ดู_', lesson: '**ดู** before an adjective means "look", as in "you look happy".\n\n> **ดู**เหนื่อย = You look tired.', roman: 'duu _' },
  'are-you': { text: '_ไหม', lesson: 'Add **ไหม** at the end to ask a yes or no question. There\'s no word for "are" or "you".\n\n> เหนื่อย = I\'m tired.\n> เหนื่อย**ไหม** = Are you tired?', roman: '_ mǎi', also: [{ text: '_หรือเปล่า', roman: '_ rǔue-bplàao' }] },
  'still-feeling': { text: 'ยัง_อยู่ไหม', lesson: 'Use **ยัง...อยู่ไหม** to ask whether someone still feels the same. The adjective goes in the middle.\n\n> **ยัง**หิว**อยู่ไหม** = Are you still hungry?', roman: 'yang _ yùu mǎi', also: [{ text: 'ยัง_อยู่หรือเปล่า', roman: 'yang _ yùu rǔue-bplàao' }] },
  'why-are-you': { text: 'ทำไม_', lesson: '**ทำไม** means "why". It goes first.\n\n> **ทำไม**โกรธ = Why are you angry?', roman: 'tham-mai _' },
  // ใช้เวลา is "it takes (time)": ไปสนามบินใช้เวลากี่นาที, "how many minutes does it take to get to the airport?"
  'how-long': { text: 'ไป_ใช้เวลากี่นาที', commonNouns: true, lesson: 'Use **ใช้เวลากี่นาที** to ask how many minutes a trip takes. **ใช้เวลา** means "take time", and **กี่นาที** means "how many minutes".\n\n> ไปสถานี**ใช้เวลากี่นาที** = How long does it take to get to the station?', roman: 'bpai _ chái wee-laa gìi naa-thii' },
  'been-to': { text: 'เคยไป_ไหม', lesson: 'Use **เคยไป...ไหม** to ask whether someone has ever been to a place. **เคย** before a verb means "have ever".\n\n> **เคยไป**เชียงใหม่**ไหม** = Have you ever been to Chiang Mai?\n> **เคยไป** = Yes, I\'ve been there.', roman: 'khəəi bpai _ mǎi', also: [{ text: 'เคยไป_หรือเปล่า', roman: 'khəəi bpai _ rǔue-bplàao' }] },
  'work-at': { text: 'ทำงานที่_', lesson: '**ทำงานที่** says where you work. **ทำงาน** means "work", and **ที่** means "at".\n\n> **ทำงานที่**โรงเรียน = I work at a school.', roman: 'tham-ngaan thîi _' },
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
  'live-with': { text: 'อยู่กับ_', lesson: '**อยู่กับ** says who you live with. **อยู่** means "live", and **กับ** means "with".\n\n> **อยู่กับ**แม่ = I live with my mom.', roman: 'yùu gàp _' },
  'see-you': { text: 'เจอกัน_', lesson: '**เจอกัน** means "see you". The day comes right after it, with no word for "on".\n\n> **เจอกัน**วันจันทร์ = See you on Monday.\n> **เจอกัน**พรุ่งนี้ = See you tomorrow.', roman: 'jəə-gan _' },
  // The usual way to tell a taxi driver where to: ไปสยามครับ.
  'take-me-to': { text: 'ไป_', lesson: 'In a taxi, **ไป** (go) and the name of the place are enough. The polite word at the end does the work of "please".\n\n> **ไป**สนามบิน = To the airport, please.', roman: 'bpai _' },
  'bus-goes-to': { text: 'คันนี้ไป_ไหม', lesson: 'Use **คันนี้ไป...ไหม** to check where a bus is going. **คัน** is the word for counting vehicles, so **คันนี้** means "this one".\n\n> **คันนี้ไป**สถานี**ไหม** = Does this bus go to the station?', roman: 'khan níi bpai _ mǎi', also: [{ text: 'คันนี้ไป_หรือเปล่า', roman: 'khan níi bpai _ rǔue-bplàao' }] },
  'do-you-often': { text: '_บ่อยไหม', lesson: '**บ่อย** means "often". It goes after the verb, and **ไหม** makes it a question.\n\n> ว่ายน้ำ**บ่อยไหม** = Do you swim often?', roman: '_ bàawi mǎi', also: [{ text: '_บ่อยหรือเปล่า', roman: '_ bàawi rǔue-bplàao' }] },
  'cant-eat': { text: 'กิน_ไม่ได้', lesson: '**กิน...ไม่ได้** means "can\'t eat". The food goes in the middle.\n\n> **กิน**กุ้ง**ไม่ได้** = I can\'t eat shrimp.', roman: 'gin _ mâi dâai' },
  // What aches (ปวด, a dull pain from inside), so not what is only ever sore on the outside, like the mouth or the nose (เจ็บ).
  'hurts': { text: 'ปวด_', lesson: '**ปวด** means "ache". The part of the body comes right after it, with no word for "my".\n\n> **ปวด**หัว = My head hurts.\n\nFor a sharp pain or a wound, use **เจ็บ**.\n\n> **เจ็บ**คอ = My throat is sore.', roman: 'bpùat _', only: ['หัว', 'ท้อง', 'ฟัน', 'หลัง', 'ขา', 'แขน', 'คอ', 'ตา', 'หู', 'มือ', 'เท้า', 'เข่า', 'ไหล่', 'นิ้ว', 'นิ้วมือ', 'นิ้วเท้า', 'ข้อมือ', 'ข้อเท้า', 'สะโพก', 'เอว', 'กล้ามเนื้อ'] },
  'what-means': { text: 'คำว่า_แปลว่าอะไร', lesson: 'Use **แปลว่าอะไร** to ask what a word means. **คำว่า** (the word) goes before the word you\'re asking about.\n\n> **คำว่า**รัก**แปลว่าอะไร** = What does "รัก" mean?', roman: 'kham wâa _ bplaae-wâa à-rai', also: [{ text: '_แปลว่าอะไร', roman: '_ bplaae-wâa à-rai' }] },
  // Asking what's allowed, needed or possible, and how.
  'can-i-here': { text: '_ที่นี่ได้ไหม', lesson: 'Use **ที่นี่ได้ไหม** to ask whether you\'re allowed to do something here. **ที่นี่** means "here", and **ได้ไหม** asks "can I?"\n\n> จอด**ที่นี่ได้ไหม** = Can I park here?', roman: '_ thîi-nîi dâai mǎi' },
  'cannot': { text: '_ไม่ได้', lesson: '**ไม่ได้** after a verb means "can\'t".\n\n> ไป**ไม่ได้** = I can\'t go.\n\nBefore a verb, it means "didn\'t".\n\n> **ไม่ได้**ไป = I didn\'t go.', roman: '_ mâi dâai', also: [{ text: '_ไม่เป็น', roman: '_ mâi bpen', only: ['ว่ายน้ำ', 'ขับรถ', 'ทำอาหาร'], note: 'For a skill you have learned' }] },
  'dont-have-to': { text: 'ไม่ต้อง_', lesson: '**ไม่ต้อง** before a verb means "don\'t have to". **ต้อง** means "have to", and **ไม่** means "not".\n\n> **ต้อง**รอ = You have to wait.\n> **ไม่ต้อง**รอ = You don\'t have to wait.', roman: 'mâi dtâwng _' },
  'do-i-have-to': { text: 'ต้อง_ไหม', lesson: '**ต้อง** before a verb means "have to". Add **ไหม** at the end to make it a question.\n\n> ต้องรอ = I have to wait.\n> **ต้อง**รอ**ไหม** = Do I have to wait?', roman: 'dtâwng _ mǎi', also: [{ text: 'ต้อง_หรือเปล่า', roman: 'dtâwng _ rǔue-bplàao' }] },
  'how-do-i': { text: '_ยังไง', lesson: '**ยังไง** means "how". It goes at the end, after the verb.\n\n> เปิด**ยังไง** = How do I open it?', roman: '_ yang-ngai' },
  'probably': { text: 'น่าจะ_', lesson: '**น่าจะ** means "probably". It goes before the adjective.\n\n> แพง = It\'s expensive.\n> **น่าจะ**แพง = It\'s probably expensive.', roman: 'nâa jà _', also: [{ text: 'คง_', roman: 'khong _' }, { text: 'คงจะ_', roman: 'khong jà _' }] },
  'not-at-all': { text: 'ไม่_เลย', lesson: 'Use **ไม่...เลย** to say "not at all". The adjective goes in the middle.\n\n> **ไม่**แพง = It\'s not expensive.\n> **ไม่**แพง**เลย** = It\'s not expensive at all.', roman: 'mâi _ ləəi' },
  'one-thats': { text: 'มี_กว่านี้ไหม', lesson: 'Use **มี...กว่านี้ไหม** in a store to ask for one that\'s cheaper, bigger and so on. **กว่านี้** means "more than this".\n\n> **มี**ถูก**กว่านี้ไหม** = Do you have one that\'s cheaper?\n> **มี**ใหญ่**กว่านี้ไหม** = Do you have one that\'s bigger?', roman: 'mii _ gwàa níi mǎi', also: [{ text: 'มี_กว่านี้หรือเปล่า', roman: 'mii _ gwàa níi rǔue-bplàao' }] },
  'out-of': { text: '_หมดแล้ว', lesson: "**หมดแล้ว** says that there's none left. Say the thing first.\n\n> น้ำ**หมดแล้ว** = We're out of water.", roman: '_ mòt láaeo' },
  // A request, not a question, so a woman ends it with ค่ะ.
  'borrow': { text: 'ขอยืม_หน่อย', lesson: 'Use **ขอยืม** to ask whether you can borrow something. **ยืม** means "borrow", and **หน่อย** at the end makes it softer.\n\n> **ขอยืม**ปากกา**หน่อย** = Can I borrow the pen?', roman: 'khǎaw yuuem _ nàwi', kind: 'statement', also: [{ text: 'ขอยืม_', roman: 'khǎaw yuuem _' }] },
  'recommend': { text: 'มี_แนะนำไหม', lesson: '**แนะนำ** means "recommend". Word for word the question is "do you have a restaurant to recommend?"\n\n> **มี**ร้านอาหาร**แนะนำไหม** = Can you recommend a restaurant?', roman: 'mii _ náe-nam mǎi', also: [{ text: 'มี_แนะนำหรือเปล่า', roman: 'mii _ náe-nam rǔue-bplàao' }] },
  'waiting-for': { text: 'รอ_อยู่', lesson: '**รอ** means "wait for". Add **อยู่** at the end to show that you\'re doing it now.\n\n> **รอ**เพื่อน**อยู่** = I\'m waiting for a friend.', roman: 'raaw _ yùu', also: [{ text: 'กำลังรอ_อยู่', roman: 'gam-lang raaw _ yùu' }, { text: 'กำลังรอ_', roman: 'gam-lang raaw _' }] },
  'what-doing': { text: '_ทำอะไรอยู่', lesson: 'Use **ทำอะไรอยู่** to ask what someone is doing. **ทำอะไร** means "do what", and **อยู่** shows that it\'s happening now.\n\n> แม่**ทำอะไรอยู่** = What is Mom doing?', roman: '_ tham à-rai yùu', also: [{ text: '_กำลังทำอะไรอยู่', roman: '_ gam-lang tham à-rai yùu' }, { text: '_กำลังทำอะไร', roman: '_ gam-lang tham à-rai' }] },
  // Small words that are hard to learn alone, each in the sentence it's most often heard in.
  'forgot-to': { text: 'ลืม_', lesson: '**ลืม** before a verb means "forget to".\n\n> **ลืม**กินข้าว = I forgot to eat.', roman: 'luuem _' },
  // "Go ahead and remember it" is จำได้เลย, not จำได้ได้เลย.
  'go-ahead': { text: '_ได้เลย', lesson: 'Use **ได้เลย** after a verb to tell someone to go ahead.\n\n> นั่ง**ได้เลย** = Go ahead and sit down.', roman: '_ dâai ləəi', skip: ['จำได้'] },
  'first-then-go': { text: '_ก่อนแล้วค่อยไป', lesson: 'Use this for something you\'ll do before you go. **ก่อน** means "first", and **แล้วค่อย** means "and only then".\n\n> กิน**ก่อนแล้วค่อยไป** = I\'ll eat first, then go.', roman: '_ gàawn láaeo khâwi bpai', also: [{ text: 'จะ_ก่อนแล้วค่อยไป', roman: 'jà _ gàawn láaeo khâwi bpai' }] },
  'again': { text: '_อีกครั้งได้ไหม', lesson: '**อีกครั้ง** means "one more time". It goes after the verb, and **ได้ไหม** makes it a request.\n\n> พูด**อีกครั้งได้ไหม** = Could you say that again?', roman: '_ ìik khráng dâai mǎi' },
  'every-day': { text: '_ทุกวัน', lesson: '**ทุกวัน** means "every day". It goes after the verb.\n\n> ทำงาน**ทุกวัน** = I work every day.', roman: '_ thúk-wan' },
  'before-bed': { text: '_ก่อนนอน', lesson: '**ก่อน** before a verb means "before", and **นอน** means "go to bed".\n\n> อ่าน**ก่อนนอน** = I read before bed.', roman: '_ gàawn naawn' },
  'ready-to': { text: 'พร้อมจะ_หรือยัง', lesson: 'Use **พร้อมจะ...หรือยัง** to ask whether someone is ready to do something. **พร้อม** means "ready", and **หรือยัง** asks "yet?"\n\n> **พร้อมจะ**ไป**หรือยัง** = Are you ready to go?', roman: 'phráawm jà _ rǔue-yang' },
  'refuses-to': { text: 'เขาไม่ยอม_', lesson: '**ไม่ยอม** before a verb means "refuse to". **ยอม** means "agree to", and **ไม่** means "not".\n\n> เขา**ไม่ยอม**นอน = He refuses to go to bed.', roman: 'khǎo mâi yaawm _' },
  'didnt-mean-to': { text: 'ไม่ได้ตั้งใจจะ_', lesson: '**ไม่ได้ตั้งใจจะ** before a verb says that you did something by accident. **ตั้งใจ** means "mean to", and **ไม่ได้** means "didn\'t".\n\n> **ไม่ได้ตั้งใจจะ**ลืม = I didn\'t mean to forget.', roman: 'mâi dâai dtâng-jai jà _' },
  'tired-because': { text: 'เหนื่อยเพราะ_', lesson: '**เพราะ** means "because". The reason comes right after it.\n\n> เหนื่อย**เพราะ**ทำงาน = I\'m tired because I work.', roman: 'nùeai phráw _', also: [{ text: 'เหนื่อยเพราะว่า_', roman: 'nùeai phráw-wâa _' }] },
  'cant-go-because': { text: 'ไปไม่ได้เพราะต้อง_', lesson: '**เพราะต้อง** means "because I have to". The verb comes right after it.\n\n> ไปไม่ได้**เพราะต้อง**ทำงาน = I can\'t go because I have to work.', roman: 'bpai mâi dâai phráw dtâwng _', also: [{ text: 'ไปไม่ได้เพราะว่าต้อง_', roman: 'bpai mâi dâai phráw-wâa dtâwng _' }] },
};

/** The endings of the Thai polite-ending setting (Settings, Audio lessons): a man's ครับ on everything, a woman's คะ on a question and ค่ะ on a statement. */
export const THAI_ENDINGS: Record<Particle, { statement: Ending; question: Ending }> = {
  khrap: { statement: { text: 'ครับ', roman: 'khráp' }, question: { text: 'ครับ', roman: 'khráp' } },
  kha: { statement: { text: 'ค่ะ', roman: 'khâ' }, question: { text: 'คะ', roman: 'khá' } },
};
