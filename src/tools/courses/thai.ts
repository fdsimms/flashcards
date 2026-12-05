import type { CourseUnit } from '../courses';

/**
 * Thai, A1 and A2: Franki's own course (docs/grammar.md, "A course for each language"), written once and checked by the
 * owner. Planned goal first: each unit has one thing the learner can do by its end (the comment above it). Its points are
 * the grammar that goal first needs, from one list of what A2 Thai calls for (46 points, each taught once), so a unit has
 * as many as its goal does. Its words were picked by how often Thai uses them (the reader's th_common.txt), then by
 * what the scene needs, rather than to a fixed count. A point is one the catalog has with a card (a Thai frame pattern
 * naming it), in the catalog's level order, and a frame one Thai says with no point (tests/tools/courses.test.ts holds
 * all three). Numbers, prices, the time and dates are practiced with the Practice tools beside the market and time units.
 */
export const THAI_COURSE: readonly CourseUnit[] = [
  // A1
  {
    // Goal: Greet someone politely, say who you are and where you're from, and ask yes-or-no questions.
    id: 'th-hello',
    title: 'Hello',
    level: 'A1',
    scene: 'Meeting someone for the first time',
    points: ['th.particles', 'th.to_be', 'th.yes_no'],
    frames: ['are-you', 'thanks-for'],
    words: [
      ['สวัสดี', 'hello; goodbye'], ['ขอบคุณ', 'thank you'], ['ขอโทษ', 'sorry; excuse me'],
      ['ไม่เป็นไร', "never mind; you're welcome"], ['ครับ', 'polite ending (said by a man)'],
      ['ค่ะ', 'polite ending (said by a woman)'], ['ใช่', "yes; that's right"], ['ไม่', 'no; not'],
      ['ชื่อ', 'name; to be called'], ['อะไร', 'what'], ['ใคร', 'who'], ['คุณ', 'you'], ['ผม', 'I (said by a man)'],
      ['ฉัน', 'I'], ['เขา', 'he; she; they'], ['เป็น', 'to be'], ['ยินดีที่ได้รู้จัก', 'nice to meet you'],
      ['สบายดี', 'well; fine'], ['มาจาก', 'to come from'], ['ประเทศ', 'country'], ['เธอ', 'you; she'],
      ['เรา', 'we; I (casual)'], ['ดี', 'good'], ['ไทย', 'Thai'], ['อังกฤษ', 'English; England'], ['ที่นี่', 'here'],
      ['รู้จัก', 'to know (someone)'], ['ยินดี', 'glad; pleased'], ['ทุกคน', 'everyone'], ['เจอกัน', 'see you'],
    ],
  },
  {
    // Goal: Say who is in your family, who you live with, and whose things are whose.
    id: 'th-family',
    title: 'Family',
    level: 'A1',
    scene: 'Showing a friend photos of your family',
    points: ['th.have', 'th.possessive', 'th.with'],
    frames: ['visit'],
    words: [
      ['ครอบครัว', 'family'], ['พ่อ', 'father; dad'], ['แม่', 'mother; mom'], ['พี่', 'older brother or sister'],
      ['น้อง', 'younger brother or sister'], ['พี่ชาย', 'older brother'], ['พี่สาว', 'older sister'],
      ['น้องชาย', 'younger brother'], ['น้องสาว', 'younger sister'], ['ลูก', 'child (son or daughter)'],
      ['สามี', 'husband'], ['ภรรยา', 'wife'], ['แฟน', 'boyfriend; girlfriend'], ['ปู่', "grandfather (father's father)"],
      ['ย่า', "grandmother (father's mother)"], ['ตา', "grandfather (mother's father)"],
      ['ยาย', "grandmother (mother's mother)"], ['มี', 'to have; there is'], ['ของ', 'of; belonging to'],
      ['อายุ', 'age; years old'], ['คน', 'person; counter for people'], ['เด็ก', 'child; kid'], ['ผู้หญิง', 'woman'],
      ['ผู้ชาย', 'man'], ['แต่งงาน', 'to get married'], ['พ่อแม่', 'parents'], ['ลูกชาย', 'son'], ['ลูกสาว', 'daughter'],
      ['ป้า', 'aunt (older than your parent)'], ['ลุง', 'uncle (older than your parent)'], ['รัก', 'to love'],
      ['คนเดียว', 'alone; by yourself'], ['โต', 'to grow up; big'],
    ],
  },
  {
    // Goal: Order food at a stall, say what you want and don't want, and leave the choice to them.
    id: 'th-street-food',
    title: 'Street food',
    level: 'A1',
    scene: 'Ordering noodles at a street stall',
    points: ['th.want', 'th.negation', 'th.either'],
    frames: ['can-i-have', 'without', 'add-too'],
    words: [
      ['ก๋วยเตี๋ยว', 'noodle soup'], ['ข้าว', 'rice'], ['ข้าวผัด', 'fried rice'], ['ไก่', 'chicken'], ['หมู', 'pork'],
      ['เนื้อ', 'beef'], ['กุ้ง', 'shrimp'], ['ไข่', 'egg'], ['น้ำ', 'water'], ['น้ำแข็ง', 'ice'], ['เผ็ด', 'spicy'],
      ['อร่อย', 'delicious'], ['กิน', 'to eat'], ['ดื่ม', 'to drink'], ['เอา', 'to want; to take'], ['จาน', 'plate'],
      ['ชาม', 'bowl'], ['ช้อน', 'spoon'], ['ส้อม', 'fork'], ['ตะเกียบ', 'chopsticks'], ['ใส่', 'to put in'],
      ['อาหาร', 'food'], ['ขอ', 'to ask for'], ['พอ', 'enough'], ['เพิ่ม', 'to add more'], ['สั่ง', 'to order'],
      ['จ่าย', 'to pay'], ['ชา', 'tea'], ['กาแฟ', 'coffee'], ['น้ำเปล่า', 'plain water'],
    ],
  },
  {
    // Goal: Buy things in the right quantities, ask prices and bargain a little.
    id: 'th-market',
    title: 'At the market',
    level: 'A1',
    scene: 'Buying fruit at a market',
    points: ['th.classifiers'],
    frames: ['how-much', 'do-you-have'],
    words: [
      ['ตลาด', 'market'], ['ซื้อ', 'to buy'], ['ขาย', 'to sell'], ['ราคา', 'price'], ['บาท', 'baht'], ['แพง', 'expensive'],
      ['ถูก', 'cheap'], ['ลด', 'to lower (a price)'], ['กิโล', 'kilo'], ['ผลไม้', 'fruit'], ['มะม่วง', 'mango'],
      ['กล้วย', 'banana'], ['ส้ม', 'orange'], ['หนึ่ง', 'one'], ['สอง', 'two'], ['สาม', 'three'], ['สี่', 'four'],
      ['ห้า', 'five'], ['สิบ', 'ten'], ['ร้อย', 'hundred'], ['เท่าไหร่', 'how much'],
      ['ใบ', 'counter for fruit, bags, cards'], ['ชิ้น', 'piece'], ['อัน', 'counter for small things'],
      ['แก้ว', 'glass; counter for drinks'], ['พัน', 'thousand'], ['หมื่น', 'ten thousand'], ['แสน', 'hundred thousand'],
      ['ล้าน', 'million'], ['เยอะ', 'a lot'], ['น้อย', 'few; little'], ['เลือก', 'to choose'], ['เหลือ', 'to be left over'],
    ],
  },
  {
    // Goal: Say where things are in your home and what people are doing right now.
    id: 'th-home',
    title: 'At home',
    level: 'A1',
    scene: 'Showing a guest around your apartment',
    points: ['th.ongoing', 'th.location'],
    frames: ['looking-for', 'help'],
    words: [
      ['บ้าน', 'house; home'], ['ห้อง', 'room'], ['ห้องนอน', 'bedroom'], ['ห้องน้ำ', 'bathroom'], ['ห้องครัว', 'kitchen'],
      ['ประตู', 'door'], ['หน้าต่าง', 'window'], ['โต๊ะ', 'table'], ['เก้าอี้', 'chair'], ['เตียง', 'bed'],
      ['ตู้เย็น', 'refrigerator'], ['แอร์', 'air conditioner'], ['พัดลม', 'fan'], ['ทีวี', 'TV'],
      ['นอน', 'to sleep; to lie down'], ['นั่ง', 'to sit'], ['ทำ', 'to do; to make'], ['ดู', 'to watch; to look'],
      ['อยู่', 'to be at; to live'], ['เปิด', 'to open; to turn on'], ['ปิด', 'to close; to turn off'], ['บน', 'on; up'],
      ['ใต้', 'under'], ['ข้างนอก', 'outside'], ['วาง', 'to put down'], ['เก็บ', 'to keep; to put away'],
      ['ทิ้ง', 'to throw away'], ['ไฟ', 'light; fire'], ['พื้น', 'floor'], ['ยืน', 'to stand'],
    ],
  },
  {
    // Goal: Make plans: say what you'll do, on which day and at what time, and ask when.
    id: 'th-time',
    title: 'Days and time',
    level: 'A1',
    scene: 'Making plans with a friend for the week',
    points: ['th.future', 'th.question_words'],
    frames: ['last', 'opens'],
    words: [
      ['วัน', 'day'], ['วันนี้', 'today'], ['พรุ่งนี้', 'tomorrow'], ['เมื่อวาน', 'yesterday'], ['อาทิตย์', 'week'],
      ['วันจันทร์', 'Monday'], ['วันอังคาร', 'Tuesday'], ['วันพุธ', 'Wednesday'], ['วันพฤหัสบดี', 'Thursday'],
      ['วันศุกร์', 'Friday'], ['วันเสาร์', 'Saturday'], ['วันอาทิตย์', 'Sunday'], ['ตอนเช้า', 'in the morning'],
      ['ตอนเย็น', 'in the evening'], ['กลางคืน', 'night'], ['เวลา', 'time'], ['ว่าง', 'free; not busy'], ['ยุ่ง', 'busy'],
      ['ไป', 'to go'], ['มา', 'to come'], ['ตอนนี้', 'now'], ['เดี๋ยว', 'in a moment'], ['ครั้ง', 'time (occasion)'],
      ['เดือน', 'month'], ['ปี', 'year'], ['นาน', 'a long time'], ['คืนนี้', 'tonight'], ['เมื่อไหร่', 'when'],
      ['ครึ่ง', 'half'],
    ],
  },
  {
    // Goal: Ask the way, follow directions, and check you've understood.
    id: 'th-town',
    title: 'Around town',
    level: 'A1',
    scene: 'Asking the way to the train station',
    points: ['th.go_come', 'th.tag_question'],
    frames: ['where-is', 'get-to', 'go-to'],
    words: [
      ['ที่ไหน', 'where'], ['ตรงไป', 'go straight'], ['เลี้ยวซ้าย', 'turn left'], ['เลี้ยวขวา', 'turn right'],
      ['ซ้าย', 'left'], ['ขวา', 'right'], ['ใกล้', 'near'], ['ไกล', 'far'], ['ถนน', 'road; street'], ['ซอย', 'side street'],
      ['สถานี', 'station'], ['ร้าน', 'shop'], ['โรงแรม', 'hotel'], ['โรงพยาบาล', 'hospital'], ['วัด', 'temple'],
      ['ห้าง', 'shopping mall'], ['ข้าง', 'beside'], ['ตรงข้าม', 'opposite'], ['ถึง', 'to arrive; to reach'],
      ['หา', 'to look for'], ['ทาง', 'way; route'], ['ตรง', 'straight; exactly'], ['เข้า', 'to enter'],
      ['ออก', 'to go out; to exit'], ['ผ่าน', 'to pass'], ['เมือง', 'city; town'], ['ที่นั่น', 'there'],
      ['ตรงนี้', 'right here'], ['สถานที่', 'place'], ['แถว', 'area; around'],
    ],
  },
  {
    // Goal: Take a taxi or train: say where to, how long it takes, and that you're nearly there.
    id: 'th-transport',
    title: 'Getting around',
    level: 'A1',
    scene: 'Taking a taxi to the airport',
    points: ['th.already', 'th.about_to'],
    frames: ['how-long', 'dont-forget'],
    words: [
      ['รถ', 'car; vehicle'], ['รถแท็กซี่', 'taxi'], ['รถเมล์', 'bus'], ['รถไฟ', 'train'], ['รถไฟฟ้า', 'Skytrain'],
      ['มอเตอร์ไซค์', 'motorbike'], ['เครื่องบิน', 'airplane'], ['สนามบิน', 'airport'], ['ตั๋ว', 'ticket'],
      ['ขึ้น', 'to get on; to go up'], ['ลง', 'to get off; to go down'], ['จอด', 'to park; to stop'], ['ขับ', 'to drive'],
      ['เร็ว', 'fast'], ['ช้า', 'slow'], ['รถติด', 'traffic jam'], ['กี่', 'how many'], ['นาที', 'minute'],
      ['ชั่วโมง', 'hour'], ['เดิน', 'to walk'], ['กลับ', 'to go back; to return'], ['พา', 'to take (someone)'],
      ['รีบ', 'to hurry'], ['เรือ', 'boat'], ['บิน', 'to fly'],
    ],
  },
  {
    // Goal: Say what you do, where, since when, and what you know how to do.
    id: 'th-work',
    title: 'Work',
    level: 'A1',
    scene: 'Talking about your job at a party',
    points: ['th.know_how', 'th.since'],
    frames: ['can', 'work-at', 'interested-in'],
    words: [
      ['งาน', 'work; job'], ['ทำงาน', 'to work'], ['บริษัท', 'company'], ['ออฟฟิศ', 'office'], ['เจ้านาย', 'boss'],
      ['เพื่อนร่วมงาน', 'coworker'], ['ครู', 'teacher'], ['หมอ', 'doctor'], ['พยาบาล', 'nurse'],
      ['ตำรวจ', 'police officer'], ['คนขับ', 'driver'], ['นักเรียน', 'student'], ['เงิน', 'money'], ['เงินเดือน', 'salary'],
      ['ประชุม', 'meeting; to have a meeting'], ['เหนื่อย', 'tired'], ['ชอบ', 'to like'], ['เก่ง', 'good at; skilled'],
      ['ภาษาอังกฤษ', 'English (the language)'], ['ใช้', 'to use'], ['ปัญหา', 'problem'], ['พยายาม', 'to try hard'],
      ['สำคัญ', 'important'], ['หัวหน้า', 'boss; head'], ['สอน', 'to teach'], ['อาชีพ', 'occupation'], ['ประจำ', 'regular'],
    ],
  },
  {
    // Goal: Say what you like doing and how often, and suggest doing something together.
    id: 'th-free-time',
    title: 'Free time',
    level: 'A1',
    scene: 'Planning the weekend with a friend',
    points: ['th.together', 'th.not_very'],
    frames: ['like', 'want-to'],
    words: [
      ['ว่ายน้ำ', 'to swim'], ['วิ่ง', 'to run'], ['เล่น', 'to play'], ['ฟุตบอล', 'soccer'], ['เพลง', 'song; music'],
      ['ร้องเพลง', 'to sing'], ['ฟัง', 'to listen'], ['หนัง', 'movie'], ['อ่าน', 'to read'], ['หนังสือ', 'book'],
      ['เที่ยว', 'to go out; to travel for fun'], ['ทะเล', 'sea; the beach'], ['ภูเขา', 'mountain'],
      ['สวน', 'park; garden'], ['เพื่อน', 'friend'], ['ด้วยกัน', 'together'], ['สนุก', 'fun'], ['เบื่อ', 'bored'],
      ['นวด', 'massage; to massage'], ['ถ่ายรูป', 'to take photos'], ['เต้น', 'to dance'], ['ชวน', 'to invite'],
      ['ข่าว', 'news'], ['ดนตรี', 'music'],
    ],
  },
  {
    // Goal: Shop for clothes: point to this one or that one, say what's wrong with it, and choose.
    id: 'th-clothes',
    title: 'Clothes and colors',
    level: 'A1',
    scene: 'Buying a shirt at a night market',
    points: ['th.this_that', 'th.too'],
    frames: ['favorite', 'what-kind', 'could-you'],
    words: [
      ['เสื้อ', 'shirt; top'], ['กางเกง', 'pants'], ['กระโปรง', 'skirt'], ['รองเท้า', 'shoes'], ['หมวก', 'hat'],
      ['ชุด', 'outfit; set'], ['ลอง', 'to try'], ['ใหญ่', 'big'], ['เล็ก', 'small'], ['สวย', 'beautiful'], ['สี', 'color'],
      ['แดง', 'red'], ['ดำ', 'black'], ['ขาว', 'white'], ['เขียว', 'green'], ['เหลือง', 'yellow'], ['ชมพู', 'pink'],
      ['ตัว', 'counter for clothes and animals'], ['ไซส์', 'size'], ['แบบ', 'style; kind'], ['ใหม่', 'new'],
      ['เก่า', 'old (things)'], ['ยาว', 'long'], ['สั้น', 'short'], ['พอดี', 'to fit; just right'], ['ขนาด', 'size'],
      ['ผ้า', 'cloth'],
    ],
  },
  {
    // Goal: Talk about the weather, how it feels, and whether the rain has started yet.
    id: 'th-weather',
    title: 'Weather and seasons',
    level: 'A1',
    scene: 'Talking about the rain before a trip',
    points: ['th.so', 'th.not_yet'],
    frames: ['starting-to', 'not-anymore'],
    words: [
      ['อากาศ', 'weather; air'], ['ร้อน', 'hot'], ['หนาว', 'cold'], ['เย็น', 'cool'], ['ฝน', 'rain'], ['ฝนตก', 'to rain'],
      ['แดด', 'sunshine'], ['ฟ้า', 'sky'], ['เมฆ', 'cloud'], ['ลม', 'wind'], ['ร่ม', 'umbrella'],
      ['หน้าร้อน', 'hot season'], ['หน้าฝน', 'rainy season'], ['หน้าหนาว', 'cool season'], ['องศา', 'degree'],
      ['เปียก', 'wet'], ['แห้ง', 'dry'], ['มาก', 'very; a lot'], ['นิดหน่อย', 'a little'], ['ตก', 'to fall'],
      ['หนัก', 'heavy'], ['แรง', 'strong'],
    ],
  },
  // A2
  {
    // Goal: Describe your day in order and what you have to do.
    id: 'th-routine',
    title: 'A day in my life',
    level: 'A2',
    scene: 'Telling a new friend about your weekday',
    points: ['th.must', 'th.first'],
    frames: ['planning', 'still'],
    words: [
      ['ตื่น', 'to wake up'], ['ตื่นนอน', 'to get up'], ['อาบน้ำ', 'to shower'], ['แปรงฟัน', 'to brush your teeth'],
      ['แต่งตัว', 'to get dressed'], ['อาหารเช้า', 'breakfast'], ['อาหารกลางวัน', 'lunch'], ['อาหารเย็น', 'dinner'],
      ['ออกจากบ้าน', 'to leave home'], ['กลับบ้าน', 'to go home'], ['ทุกวัน', 'every day'], ['เสมอ', 'always'],
      ['บ่อย', 'often'], ['ไม่ค่อย', 'not often; not very'], ['ก่อน', 'before'], ['หลัง', 'after; back'],
      ['แล้วก็', 'and then'], ['เช้า', 'morning; early'], ['สาย', 'late (in the morning)'], ['โมง', "o'clock"],
      ['เริ่ม', 'to start'], ['หยุด', 'to stop'], ['มัก', 'usually'], ['ปกติ', 'normally'],
      ['ตลอด', 'all the time; throughout'], ['หลับ', 'to fall asleep'], ['เตรียม', 'to prepare'], ['บางที', 'sometimes'],
      ['หลังจาก', 'after'],
    ],
  },
  {
    // Goal: Cook with someone: ask for things, try the taste, and say what you can't eat.
    id: 'th-cooking',
    title: 'Cooking',
    level: 'A2',
    scene: 'Cooking pad kra pao with a Thai friend',
    points: ['th.give', 'th.try'],
    frames: ['allergic', 'what-kinds', 'craving'],
    words: [
      ['ทำอาหาร', 'to cook'], ['ผัด', 'to stir-fry'], ['ทอด', 'to deep-fry'], ['ต้ม', 'to boil'], ['ย่าง', 'to grill'],
      ['หั่น', 'to slice'], ['กระทะ', 'wok; pan'], ['หม้อ', 'pot'], ['น้ำปลา', 'fish sauce'], ['น้ำตาล', 'sugar'],
      ['เกลือ', 'salt'], ['พริก', 'chili'], ['กระเทียม', 'garlic'], ['หอม', 'shallot; fragrant'], ['ผัก', 'vegetables'],
      ['กะเพรา', 'holy basil'], ['มะนาว', 'lime'], ['เปรี้ยว', 'sour'], ['หวาน', 'sweet'], ['เค็ม', 'salty'],
      ['น้ำมัน', 'oil'], ['ชิม', 'to taste'], ['กลิ่น', 'smell'], ['ตัด', 'to cut'], ['ล้าง', 'to wash'],
      ['รสชาติ', 'flavor'], ['ถือ', 'to hold'],
    ],
  },
  {
    // Goal: Talk about trips: where you've been and what you got to do.
    id: 'th-vacation',
    title: 'On vacation',
    level: 'A2',
    scene: 'Checking in at a hotel on an island',
    points: ['th.ever', 'th.got_to'],
    frames: ['glad-to', 'please-do'],
    words: [
      ['เกาะ', 'island'], ['ห้องพัก', 'hotel room'], ['จอง', 'to book'], ['เช็คอิน', 'to check in'], ['กุญแจ', 'key'],
      ['กระเป๋า', 'bag'], ['หนังสือเดินทาง', 'passport'], ['นักท่องเที่ยว', 'tourist'], ['ต่างประเทศ', 'abroad'],
      ['สระว่ายน้ำ', 'swimming pool'], ['ชายหาด', 'beach'], ['วันหยุด', 'holiday; day off'], ['พัก', 'to stay; to rest'],
      ['คืน', 'night (of a stay)'], ['เดินทาง', 'to travel'], ['แผนที่', 'map'], ['ไกด์', 'guide'],
      ['ประทับใจ', 'impressed'], ['วิว', 'view'], ['จังหวัด', 'province'], ['กรุงเทพ', 'Bangkok'],
      ['ที่พัก', 'place to stay'],
    ],
  },
  {
    // Goal: Say what hurts, for how long, and whether you can manage.
    id: 'th-health',
    title: 'Health and the body',
    level: 'A2',
    scene: 'Telling a pharmacist what hurts',
    points: ['th.duration', 'th.manage'],
    frames: ['should', 'feel', 'a-little'],
    words: [
      ['ป่วย', 'sick'], ['เจ็บ', 'to hurt; sore'], ['ปวด', 'to ache'], ['ปวดหัว', 'headache'], ['ปวดท้อง', 'stomachache'],
      ['ไข้', 'fever'], ['ไอ', 'to cough'], ['เป็นหวัด', 'to have a cold'], ['ยา', 'medicine'], ['ร้านขายยา', 'pharmacy'],
      ['หัว', 'head'], ['ท้อง', 'stomach'], ['ฟัน', 'tooth'], ['ขา', 'leg'], ['แขน', 'arm'], ['มือ', 'hand'],
      ['คอ', 'neck; throat'], ['ร่างกาย', 'body'], ['พักผ่อน', 'to rest'], ['หาย', 'to get better; to disappear'],
      ['กินยา', 'to take medicine'], ['อาการ', 'symptom'], ['โรค', 'disease'], ['ตรวจ', 'to examine; to check'],
      ['รักษา', 'to treat; to cure'], ['เลือด', 'blood'], ['หัวใจ', 'heart'], ['ปาก', 'mouth'],
    ],
  },
  {
    // Goal: Describe animals and places, saying which one you mean.
    id: 'th-nature',
    title: 'Animals and nature',
    level: 'A2',
    scene: 'A walk in a national park',
    points: ['th.relative'],
    frames: ['afraid-of', 'hate'],
    words: [
      ['สัตว์', 'animal'], ['หมา', 'dog'], ['แมว', 'cat'], ['นก', 'bird'], ['ปลา', 'fish'], ['ช้าง', 'elephant'],
      ['ลิง', 'monkey'], ['งู', 'snake'], ['ยุง', 'mosquito'], ['ต้นไม้', 'tree'], ['ดอกไม้', 'flower'], ['ป่า', 'forest'],
      ['แม่น้ำ', 'river'], ['น้ำตก', 'waterfall'], ['ธรรมชาติ', 'nature; natural'], ['ดิน', 'soil; earth'], ['หิน', 'rock'],
      ['ใบไม้', 'leaf'], ['ไม้', 'wood'], ['ดาว', 'star'], ['อันตราย', 'dangerous'], ['ระวัง', 'to be careful'],
      ['เลี้ยง', 'to raise (an animal); to treat (someone)'], ['มอง', 'to look at'],
    ],
  },
  {
    // Goal: Say how you feel and what made you feel that way.
    id: 'th-feelings',
    title: 'Feelings',
    level: 'A2',
    scene: 'Talking with a friend after a hard week',
    points: ['th.make_feel'],
    frames: ['miss', 'worried', 'sick-of'],
    words: [
      ['รู้สึก', 'to feel'], ['ดีใจ', 'glad'], ['เสียใจ', 'sad; sorry'], ['มีความสุข', 'happy'], ['เครียด', 'stressed'],
      ['กังวล', 'worried; anxious'], ['โกรธ', 'angry'], ['กลัว', 'to be afraid'], ['เหงา', 'lonely'],
      ['ตื่นเต้น', 'excited'], ['ผิดหวัง', 'disappointed'], ['สบายใจ', 'at ease'], ['อาย', 'embarrassed; shy'],
      ['หัวเราะ', 'to laugh'], ['ร้องไห้', 'to cry'], ['ใจ', 'heart; mind'], ['เป็นห่วง', 'to worry about (someone)'],
      ['คิดถึง', 'to miss'], ['กอด', 'to hug'], ['ความรู้สึก', 'feeling'], ['อารมณ์', 'mood'], ['เชื่อ', 'to believe'],
      ['สงสัย', 'to wonder; to suspect'], ['แย่', 'bad; awful'], ['บ้า', 'crazy'], ['เกลียด', 'to hate'],
    ],
  },
  {
    // Goal: Describe and compare people: taller, kinder, the funniest.
    id: 'th-people',
    title: 'Describing people',
    level: 'A2',
    scene: 'Describing a friend you want someone to meet',
    points: ['th.comparison', 'th.superlative'],
    frames: ['you-look', 'very'],
    words: [
      ['สูง', 'tall; high'], ['เตี้ย', 'short (people)'], ['อ้วน', 'fat'], ['ผอม', 'thin'], ['หล่อ', 'handsome'],
      ['น่ารัก', 'cute'], ['แก่', 'old (people)'], ['หนุ่ม', 'young (a man)'], ['ใจดี', 'kind'], ['ตลก', 'funny'],
      ['ขี้อาย', 'shy'], ['ฉลาด', 'smart'], ['ขยัน', 'hard-working'], ['ขี้เกียจ', 'lazy'], ['นิสัย', 'personality'],
      ['หน้าตา', 'looks'], ['เหมือน', 'like; similar to'], ['ใส่แว่น', 'to wear glasses'], ['ยิ้ม', 'to smile'],
      ['คุย', 'to chat'], ['เงียบ', 'quiet'], ['สาว', 'young woman'], ['โง่', 'stupid'], ['ผู้ใหญ่', 'adult'],
    ],
  },
  {
    // Goal: Talk about plans and hopes: what you think you'll do, and what you'd do if.
    id: 'th-plans',
    title: 'Plans and wishes',
    level: 'A2',
    scene: 'Talking about what you would do with a year off',
    points: ['th.if', 'th.think_that'],
    frames: ['might', 'myself'],
    words: [
      ['อยาก', 'to want to'], ['ความฝัน', 'dream'], ['แผน', 'plan'], ['อนาคต', 'future'], ['ปีหน้า', 'next year'],
      ['สักวัน', 'someday'], ['เก็บเงิน', 'to save money; to collect payment'], ['เรียน', 'to study'],
      ['ย้าย', 'to move (house)'], ['ลาออก', 'to quit (a job)'], ['เปลี่ยน', 'to change'], ['ตัดสินใจ', 'to decide'],
      ['ประสบการณ์', 'experience'], ['โอกาส', 'chance'], ['โลก', 'world'], ['ทั่วโลก', 'all over the world'],
      ['ทำตาม', 'to follow (a dream, advice)'], ['คิด', 'to think'], ['ฝัน', 'to dream'], ['เป้าหมาย', 'goal'],
      ['ตั้งใจ', 'to intend; to set your mind on'], ['คง', 'probably'], ['น่าจะ', 'should; likely'], ['หวัง', 'to hope'],
      ['เลิก', 'to quit; to stop'], ['แน่ใจ', 'sure'], ['แน่นอน', 'certainly'],
    ],
  },
  {
    // Goal: Join in a festival: give wishes, say thank you, know what people do.
    id: 'th-festivals',
    title: 'Festivals',
    level: 'A2',
    scene: 'Songkran with a Thai family',
    points: ['th.wish'],
    frames: ['dont', 'proud-of'],
    words: [
      ['เทศกาล', 'festival'], ['สงกรานต์', 'Songkran'], ['ลอยกระทง', 'Loy Krathong'], ['ปีใหม่', 'New Year'],
      ['สาดน้ำ', 'to splash water'], ['ทำบุญ', 'to make merit'], ['พระ', 'monk'], ['ตักบาตร', 'to give alms'],
      ['ไหว้', 'to wai'], ['ฉลอง', 'to celebrate'], ['ของขวัญ', 'gift'], ['อวยพร', 'to give blessings'],
      ['ขอให้', 'may (in a wish)'], ['โชคดี', 'good luck; lucky'], ['ญาติ', 'relatives'],
      ['ต่างจังหวัด', 'upcountry; the provinces'], ['บ้านเกิด', 'hometown'], ['ประเพณี', 'tradition'],
      ['สนุกสนาน', 'festive; lots of fun'], ['ศาสนา', 'religion'], ['วัฒนธรรม', 'culture'],
      ['ขอบใจ', 'thanks (to someone younger)'],
    ],
  },
  {
    // Goal: Manage a conversation in Thai: ask what a word means, ask people to slow down.
    id: 'th-learning',
    title: 'Learning Thai',
    level: 'A2',
    scene: 'Your first Thai class',
    points: ['th.repeat'],
    frames: ['call-in-thai', 'accustomed-to'],
    words: [
      ['ภาษาไทย', 'Thai (the language)'], ['พูด', 'to speak'], ['เข้าใจ', 'to understand'], ['รู้', 'to know'],
      ['จำ', 'to remember'], ['ลืม', 'to forget'], ['ถาม', 'to ask'], ['ตอบ', 'to answer'], ['ฝึก', 'to practice'],
      ['ช้าๆ', 'slowly'], ['อีกครั้ง', 'again'], ['แปลว่า', 'to mean'], ['คำ', 'word'], ['ประโยค', 'sentence'],
      ['วรรณยุกต์', 'tone; tone mark'], ['ตัวอักษร', 'letter (of the alphabet)'], ['เขียน', 'to write'],
      ['การบ้าน', 'homework'], ['สอบ', 'to take a test'], ['ยาก', 'difficult'], ['ง่าย', 'easy'], ['ภาษา', 'language'],
      ['แปล', 'to translate'], ['หมายถึง', 'to mean'], ['เรียก', 'to call'], ['คำถาม', 'question'], ['คำตอบ', 'answer'],
      ['อธิบาย', 'to explain'], ['ความหมาย', 'meaning'], ['ได้ยิน', 'to hear'], ['เรียนรู้', 'to learn'],
    ],
  },
  {
    // Goal: Get things done: post, bank, phone, repairs, and say when they're finished.
    id: 'th-errands',
    title: 'Errands',
    level: 'A2',
    scene: 'Sending a parcel at the post office',
    points: ['th.finish'],
    frames: ['done-yet', 'closes'],
    words: [
      ['ไปรษณีย์', 'post office; mail'], ['ส่ง', 'to send'], ['พัสดุ', 'parcel'], ['จดหมาย', 'letter'],
      ['ที่อยู่', 'address'], ['เบอร์โทร', 'phone number'], ['โทร', 'to call'], ['มือถือ', 'cell phone'],
      ['ซิม', 'SIM card'], ['โอนเงิน', 'to transfer money'], ['บัตร', 'card'], ['กดเงิน', 'to withdraw cash'],
      ['ร้านซักผ้า', 'laundromat'], ['ซักผ้า', 'to do laundry'], ['ซ่อม', 'to fix'], ['ตัดผม', 'to get a haircut'],
      ['รอ', 'to wait'], ['คิว', 'line; turn'], ['เสร็จ', 'finished; done'], ['ธนาคาร', 'bank'], ['โทรศัพท์', 'telephone'],
      ['ติดต่อ', 'to contact'], ['รับ', 'to receive; to pick up'], ['เอกสาร', 'document'], ['แก้ไข', 'to fix; to correct'],
      ['ช่าง', 'mechanic; technician'], ['เต็ม', 'full'],
    ],
  },
  {
    // Goal: Tell what happened: when, why, and what happened to you.
    id: 'th-story',
    title: 'Telling a story',
    level: 'A2',
    scene: 'Telling friends what happened on your trip',
    points: ['th.because', 'th.passive', 'th.when'],
    frames: ['just', 'almost'],
    words: [
      ['เรื่อง', 'story; matter'], ['เล่า', 'to tell (a story)'], ['เกิดขึ้น', 'to happen'], ['ตอนแรก', 'at first'],
      ['ต่อมา', 'later; after that'], ['สุดท้าย', 'finally; last'], ['เจอ', 'to meet; to find'], ['หลงทาง', 'to get lost'],
      ['ทำหาย', 'to lose (something)'], ['ช่วย', 'to help'], ['ตกใจ', 'startled'], ['โชคร้าย', 'bad luck; unlucky'],
      ['จำได้', 'to remember'], ['แปลก', 'strange'], ['จริง', 'true; really'], ['เลย', 'so; at all'], ['เมื่อ', 'when'],
      ['ระหว่าง', 'during'], ['เกิด', 'to happen; to be born'], ['เห็น', 'to see'], ['บอก', 'to tell'],
      ['ตอนนั้น', 'at that time'], ['จากนั้น', 'after that'], ['ทันที', 'immediately'], ['หนี', 'to run away'],
      ['ขโมย', 'to steal; thief'], ['จับ', 'to catch'], ['ผิด', 'wrong'],
    ],
  },
];
