/**
 * What each common Thai counting word counts, with its romanization. The card's Counting box
 * (`renderCard`) and the Counting tool's rule after a miss (`tools/thai/counting.ts`) both read it,
 * so the two say the same thing. A counting word not listed here is shown without a description.
 */
export interface ThaiCountingWord {
  roman: string;
  /** Completes "<word> counts ...". */
  counts: string;
}

/**
 * Under a word that is its own counting word (แบบ, เดือน, ครั้ง), whose "สองแบบ" shows no noun before the
 * number and would otherwise read as one left out.
 */
export const COUNTS_ITSELF = 'This word counts itself: the number goes right before it.';

export const THAI_COUNTING_WORDS: Record<string, ThaiCountingWord> = {
  ตัว: { roman: 'dtua', counts: 'animals, and tables, chairs and clothes' },
  คน: { roman: 'khon', counts: 'people' },
  เล่ม: { roman: 'lêm', counts: 'books and knives' },
  คัน: { roman: 'khan', counts: 'vehicles, umbrellas and spoons' },
  ใบ: { roman: 'bai', counts: 'containers, bags and cards' },
  ลูก: { roman: 'lûuk', counts: 'fruit and balls' },
  หลัง: { roman: 'lǎng', counts: 'houses and buildings' },
  ขวด: { roman: 'khùat', counts: 'bottles of something' },
  แก้ว: { roman: 'gâaeo', counts: 'glasses and cups of a drink' },
  แห่ง: { roman: 'hàeng', counts: 'places and institutions, such as hospitals, schools and banks' },
  อัน: { roman: 'an', counts: 'small things in general' },
  ชิ้น: { roman: 'chín', counts: 'pieces, such as food, cloth and work' },
  ที่: { roman: 'thîi', counts: 'places, seats and servings' },
  เรื่อง: { roman: 'rûeang', counts: 'stories, films and matters' },
  ครั้ง: { roman: 'khráng', counts: 'times, as in occasions' },
  ชุด: { roman: 'chút', counts: 'sets and outfits' },
  คู่: { roman: 'khûu', counts: 'pairs' },
  ฟอง: { roman: 'faawng', counts: 'eggs' },
  หวี: { roman: 'wǐi', counts: 'bunches of bananas' },
  ดอก: { roman: 'dàawk', counts: 'flowers and mushrooms' },
  ต้น: { roman: 'dtôn', counts: 'trees and plants' },
  ห้อง: { roman: 'hâwng', counts: 'rooms' },
  จาน: { roman: 'jaan', counts: 'plates of food' },
  ถ้วย: { roman: 'thûai', counts: 'bowls and small cups' },
  แผ่น: { roman: 'phàen', counts: 'flat things, such as sheets, discs and slices' },
  เม็ด: { roman: 'mét', counts: 'pills, seeds and beads' },
  ฉบับ: { roman: 'chà-bàp', counts: 'letters, documents and newspapers' },
  ข้อ: { roman: 'khâaw', counts: 'points and items on a list, such as questions, rules and goals' },
  อย่าง: { roman: 'yàang', counts: 'kinds and types' },
  ข้าง: { roman: 'khâang', counts: 'one of a pair, such as eyes, ears, hands, arms and legs' },
  เส้น: { roman: 'sên', counts: 'long thin things, such as hair, chains, belts and noodles' },
  ร้าน: { roman: 'ráan', counts: 'shops and restaurants' },
  เครื่อง: { roman: 'khrûeang', counts: 'machines and devices, such as phones, air conditioners and fans' },
  ผืน: { roman: 'phǔuen', counts: 'sheets of cloth, such as blankets and towels, and areas of land' },
  ดวง: { roman: 'duang', counts: 'lights, stars, the moon and hearts' },
  สาย: { roman: 'sǎai', counts: 'long winding things, such as roads, rivers and bus routes' },
  ก้อน: { roman: 'gâawn', counts: 'lumps, such as bread, butter, tofu and ice' },
  ชาม: { roman: 'chaam', counts: 'bowls of food, such as soup and noodles' },
  งาน: { roman: 'ngaan', counts: 'events, such as weddings, concerts and festivals' },
  เรือน: { roman: 'ruean', counts: 'clocks and watches' },
  บาน: { roman: 'baan', counts: 'doors, windows and mirrors' },
  ทาง: { roman: 'thaang', counts: 'ways in and out, such as entrances and exits' },
  ลำ: { roman: 'lam', counts: 'boats and airplanes' },
  ขบวน: { roman: 'khà-buan', counts: 'trains and processions' },
  ถุง: { roman: 'thǔng', counts: 'bags of something' },
  สัปดาห์: { roman: 'sàp-daa', counts: 'weeks' },
  ปี: { roman: 'bpii', counts: 'years' },
  วัน: { roman: 'wan', counts: 'days' },
  เดือน: { roman: 'duean', counts: 'months' },
  นาที: { roman: 'naa-thii', counts: 'minutes' },
  ชั่วโมง: { roman: 'chûa-moong', counts: 'hours' },
  บาท: { roman: 'bàat', counts: 'baht' },
  คำ: { roman: 'kham', counts: 'words and mouthfuls' },
  ชั้น: { roman: 'chán', counts: 'floors and levels of a building' },
  องค์: { roman: 'ong', counts: 'monks, royalty and sacred images' },
};
