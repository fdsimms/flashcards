import type { CourseUnit } from '../courses';

/**
 * Polish, A1 and A2: Franki's own course (docs/grammar.md, "A course for each language"), written once and checked by the
 * owner. Planned goal first, as Thai's is: each unit has one thing the learner can do by its end (the comment above it).
 * Its points are the grammar that goal first needs, so a unit has as many as its goal does. Its words were picked by how
 * often Polish uses them (the reader's frequency list), then by what the scene needs, rather than to a fixed count; most
 * are in the deck already, and the rest are offered first in Suggested words. A point is one the catalog has with a card
 * (a Polish frame pattern naming it), in the catalog's level order, and a frame one Polish says with no point
 * (tests/tools/courses.test.ts holds all three). Numbers, prices, the time and dates are practiced with the Practice
 * tools a unit lists (`tools`).
 */
export const POLISH_COURSE: readonly CourseUnit[] = [
  // A1
  {
    // Goal: Greet people, say your name and where you're from, and ask yes-or-no questions, politely to a stranger.
    id: 'pl-hello',
    title: 'Hello',
    level: 'A1',
    scene: 'Meeting someone for the first time',
    tools: [{ tool: 'sounds' }, { tool: 'hearing' }],
    points: ['pl.present', 'pl.czy', 'pl.formal'],
    frames: ['thanks-for-the'],
    words: [
      ['cześć', 'hi; bye'], ['dzień dobry', 'good morning; hello'], ['dobry wieczór', 'good evening'],
      ['do widzenia', 'goodbye'], ['proszę', 'please; here you are'], ['dziękuję', 'thank you'],
      ['przepraszam', 'excuse me; sorry'], ['miło mi', 'nice to meet you'], ['jak się masz?', 'how are you?'],
      ['tak', 'yes'], ['nie', 'no; not'], ['być', 'to be'], ['nazywać się', 'to be called'], ['imię', 'first name'],
      ['skąd', 'where from'], ['z', 'from; with'], ['pan', 'sir; you (to a man, politely)'],
      ['pani', 'madam; you (to a woman, politely)'], ['mówić', 'to speak; to say'], ['polski', 'Polish'],
      ['angielski', 'English'], ['kto', 'who'], ['co', 'what'], ['jak', 'how'], ['dobrze', 'well; fine'],
      ['też', 'too; also'], ['i', 'and'], ['a', 'and; whereas'], ['ale', 'but'],
    ],
  },
  {
    // Goal: Say who is in your family, how old they are, and whose is whose, and call to them.
    id: 'pl-family',
    title: 'Family',
    level: 'A1',
    scene: 'Showing a friend photos of your family',
    tools: [{ tool: 'cases' }],
    points: ['pl.possessive', 'pl.vocative'],
    words: [
      ['rodzina', 'family'], ['mama', 'mom'], ['tata', 'dad'], ['rodzice', 'parents'], ['siostra', 'sister'],
      ['brat', 'brother'], ['babcia', 'grandma'], ['dziadek', 'grandpa'], ['syn', 'son'], ['córka', 'daughter'],
      ['żona', 'wife'], ['mąż', 'husband'], ['dziecko', 'child'], ['ciocia', 'aunt'], ['wujek', 'uncle'],
      ['mieć', 'to have'], ['mój', 'my'], ['twój', 'your'], ['jego', 'his'], ['jej', 'her'], ['nasz', 'our'],
      ['kochać', 'to love'], ['zdjęcie', 'photo'], ['razem', 'together'], ['starszy', 'older'],
      ['młodszy', 'younger'], ['ile masz lat?', 'how old are you?'],
    ],
  },
  {
    // Goal: Order food and drink, ask for what you'd like, and pay.
    id: 'pl-cafe',
    title: 'At a café',
    level: 'A1',
    scene: 'Ordering coffee and cake at a café',
    tools: [{ tool: 'money' }, { tool: 'numbers' }],
    points: ['pl.accusative'],
    frames: ['want-to', 'can', 'add-too'],
    words: [
      ['kawa', 'coffee'], ['herbata', 'tea'], ['woda', 'water'], ['sok', 'juice'], ['mleko', 'milk'],
      ['piwo', 'beer'], ['wino', 'wine'], ['ciasto', 'cake'], ['kanapka', 'sandwich'], ['cukier', 'sugar'],
      ['kawiarnia', 'café'], ['restauracja', 'restaurant'], ['kelner', 'waiter'], ['jeść', 'to eat'],
      ['pić', 'to drink'], ['chcieć', 'to want'], ['móc', 'can; to be able to'], ['rachunek', 'the check'],
      ['płacić', 'to pay'], ['karta', 'card; menu'], ['gotówka', 'cash'], ['stolik', 'table (at a café)'],
      ['smacznego', 'enjoy your meal'], ['na zdrowie', 'cheers; bless you'],
    ],
  },
  {
    // Goal: Buy food in the amounts you want, ask what they have, and say what's missing.
    id: 'pl-shopping',
    title: 'Food shopping',
    level: 'A1',
    scene: 'Buying food for dinner at a corner shop',
    tools: [{ tool: 'counting' }, { tool: 'cases' }],
    points: ['pl.negation', 'pl.genitive', 'pl.numbers'],
    frames: ['how-much', 'do-you-have'],
    words: [
      ['sklep', 'shop'], ['chleb', 'bread'], ['ser', 'cheese'], ['masło', 'butter'], ['jajko', 'egg'],
      ['mięso', 'meat'], ['kurczak', 'chicken'], ['ryba', 'fish'], ['ziemniak', 'potato'], ['ryż', 'rice'],
      ['makaron', 'pasta'], ['jabłko', 'apple'], ['owoc', 'fruit'], ['warzywo', 'vegetable'], ['kupić', 'to buy'],
      ['kupować', 'to buy (often)'], ['potrzebować', 'to need'], ['ile', 'how much; how many'],
      ['kosztować', 'to cost'], ['złoty', 'zloty'], ['kilo', 'kilo'], ['torba', 'bag'], ['jeden', 'one'],
      ['dwa', 'two'], ['trzy', 'three'], ['cztery', 'four'], ['pięć', 'five'], ['dziesięć', 'ten'],
      ['sto', 'hundred'],
    ],
  },
  {
    // Goal: Show someone around: what's in each room and where things are.
    id: 'pl-home',
    title: 'At home',
    level: 'A1',
    scene: 'Showing a guest around your apartment',
    tools: [{ tool: 'cases' }],
    points: ['pl.locative', 'pl.plural'],
    words: [
      ['dom', 'house; home'], ['mieszkanie', 'apartment'], ['pokój', 'room'], ['kuchnia', 'kitchen'],
      ['łazienka', 'bathroom'], ['sypialnia', 'bedroom'], ['stół', 'table'], ['krzesło', 'chair'], ['łóżko', 'bed'],
      ['szafa', 'wardrobe'], ['okno', 'window'], ['drzwi', 'door'], ['ściana', 'wall'],
      ['piętro', 'floor (of a building)'], ['telewizor', 'TV'], ['klucz', 'key'], ['mieszkać', 'to live'],
      ['gdzie', 'where'], ['tu', 'here'], ['tam', 'there'], ['w', 'in'], ['na', 'on'], ['pod', 'under'],
      ['nad', 'above'], ['obok', 'next to'],
    ],
  },
  {
    // Goal: Say what you did and on which day.
    id: 'pl-time',
    title: 'Days and time',
    level: 'A1',
    scene: 'Telling a friend what you did this week',
    tools: [{ tool: 'time' }, { tool: 'dates' }],
    points: ['pl.past'],
    frames: ['last'],
    words: [
      ['poniedziałek', 'Monday'], ['wtorek', 'Tuesday'], ['środa', 'Wednesday'], ['czwartek', 'Thursday'],
      ['piątek', 'Friday'], ['sobota', 'Saturday'], ['niedziela', 'Sunday'], ['dzień', 'day'], ['tydzień', 'week'],
      ['weekend', 'weekend'], ['dziś', 'today'], ['jutro', 'tomorrow'], ['wczoraj', 'yesterday'], ['teraz', 'now'],
      ['rano', 'in the morning'], ['wieczór', 'evening'], ['noc', 'night'], ['kiedy', 'when'],
      ['robić', 'to do; to make'], ['zeszły', 'last (week, year)'], ['potem', 'then; later'],
    ],
  },
  {
    // Goal: Ask the way, follow directions, and say where you're going.
    id: 'pl-town',
    title: 'Around town',
    level: 'A1',
    scene: 'Asking the way in a new city',
    tools: [{ tool: 'numbers' }],
    points: ['pl.motion'],
    frames: ['where-is', 'get-to'],
    words: [
      ['miasto', 'city; town'], ['ulica', 'street'], ['plac', 'square'], ['centrum', 'center; downtown'],
      ['park', 'park'], ['szkoła', 'school'], ['kino', 'movie theater'], ['szpital', 'hospital'], ['bank', 'bank'],
      ['poczta', 'post office'], ['kościół', 'church'], ['dworzec', 'station'], ['iść', 'to go (on foot)'],
      ['pójść', 'to go (on foot, once)'], ['chodzić', 'to go (on foot, often)'], ['prosto', 'straight on'],
      ['w prawo', 'to the right'], ['w lewo', 'to the left'], ['skręcić', 'to turn'], ['róg', 'corner'],
      ['daleko', 'far'], ['blisko', 'near'], ['mapa', 'map'], ['do', 'to'],
    ],
  },
  {
    // Goal: Say what you do, where you work, and what your day there involves.
    id: 'pl-work',
    title: 'Work',
    level: 'A1',
    scene: 'Talking about your job at a party',
    tools: [{ tool: 'mixups' }],
    points: ['pl.instrumental'],
    frames: ['need-to', 'work-at'],
    words: [
      ['praca', 'work; job'], ['pracować', 'to work'], ['zawód', 'occupation'], ['nauczyciel', 'teacher'],
      ['lekarz', 'doctor'], ['student', 'student'], ['programista', 'programmer'], ['szef', 'boss'],
      ['biuro', 'office'], ['firma', 'company'], ['kolega', 'coworker; friend'],
      ['koleżanka', 'coworker; friend (a woman)'], ['komputer', 'computer'], ['spotkanie', 'meeting'],
      ['zadanie', 'task'], ['projekt', 'project'], ['klient', 'client'], ['pieniądze', 'money'],
      ['zarabiać', 'to earn'], ['zajęty', 'busy'], ['zwykle', 'usually'],
    ],
  },
  {
    // Goal: Say what you like doing, give your opinion of it, and suggest going out.
    id: 'pl-free-time',
    title: 'Free time',
    level: 'A1',
    scene: 'Planning the weekend with a friend',
    tools: [{ tool: 'cases' }],
    points: ['pl.that'],
    frames: ['shall-we'],
    words: [
      ['muzyka', 'music'], ['koncert', 'concert'], ['książka', 'book'], ['czytać', 'to read'], ['film', 'movie'],
      ['oglądać', 'to watch'], ['słuchać', 'to listen'], ['lubić', 'to like'], ['grać', 'to play'], ['gra', 'game'],
      ['sport', 'sport'], ['piłka nożna', 'soccer'], ['basen', 'swimming pool'], ['pływać', 'to swim'],
      ['tańczyć', 'to dance'], ['impreza', 'party'], ['pomysł', 'idea'], ['myśleć', 'to think'],
      ['ciekawy', 'interesting'], ['nudny', 'boring'], ['świetny', 'great'],
    ],
  },
  {
    // Goal: Talk about the people around you: who you know, who you help, who you call.
    id: 'pl-friends',
    title: 'Friends',
    level: 'A1',
    scene: 'Telling a friend about your neighbors',
    tools: [{ tool: 'cases' }],
    points: ['pl.dative'],
    frames: ['visit', 'go-with'],
    words: [
      ['przyjaciel', 'friend'], ['przyjaciółka', 'friend (a woman)'], ['znajomy', 'acquaintance'],
      ['sąsiad', 'neighbor'], ['dziewczyna', 'girlfriend; girl'], ['chłopak', 'boyfriend; boy'],
      ['człowiek', 'person'], ['ludzie', 'people'], ['kobieta', 'woman'], ['mężczyzna', 'man'], ['miły', 'nice'],
      ['znać', 'to know (someone)'], ['pomagać', 'to help'], ['dzwonić', 'to call'], ['dawać', 'to give'],
      ['pokazywać', 'to show'], ['pożyczać', 'to lend; to borrow'], ['odwiedzać', 'to visit'],
      ['wiadomość', 'message'], ['telefon', 'phone'],
    ],
  },
  {
    // Goal: Shop for clothes: point to this one or that one, say if it fits, and choose.
    id: 'pl-clothes',
    title: 'Clothes',
    level: 'A1',
    scene: 'Buying a jacket in a clothes shop',
    tools: [{ tool: 'money' }],
    points: ['pl.demonstratives'],
    frames: ['favorite', 'too'],
    words: [
      ['ubranie', 'clothes'], ['koszula', 'shirt'], ['spodnie', 'pants'], ['sukienka', 'dress'], ['kurtka', 'jacket'],
      ['płaszcz', 'coat'], ['buty', 'shoes'], ['czapka', 'hat'], ['rozmiar', 'size'], ['kolor', 'color'],
      ['czarny', 'black'], ['biały', 'white'], ['czerwony', 'red'], ['niebieski', 'blue'], ['zielony', 'green'],
      ['duży', 'big'], ['mały', 'small'], ['nowy', 'new'], ['drogi', 'expensive'], ['tani', 'cheap'], ['ten', 'this'],
      ['tamten', 'that'], ['przymierzyć', 'to try on'], ['pasować', 'to fit; to suit'],
    ],
  },
  {
    // Goal: Talk about the weather now and what it will be like.
    id: 'pl-weather',
    title: 'Weather',
    level: 'A1',
    scene: 'Talking about the weather before a trip',
    tools: [{ tool: 'dates' }],
    points: ['pl.future'],
    frames: ['not-anymore'],
    words: [
      ['pogoda', 'weather'], ['prognoza', 'forecast'], ['słońce', 'sun'], ['świecić', 'to shine'], ['deszcz', 'rain'],
      ['padać', 'to fall (rain, snow)'], ['śnieg', 'snow'], ['wiatr', 'wind'], ['chmura', 'cloud'], ['zimno', 'cold'],
      ['ciepło', 'warm'], ['gorąco', 'hot'], ['temperatura', 'temperature'], ['stopień', 'degree'],
      ['wiosna', 'spring'], ['lato', 'summer'], ['jesień', 'fall'], ['zima', 'winter'], ['miesiąc', 'month'],
      ['ładny', 'nice; pretty'], ['brzydki', 'ugly; nasty'],
    ],
  },
  // A2
  {
    // Goal: Describe your usual day in order and how often you do things.
    id: 'pl-routine',
    title: 'A day in my life',
    level: 'A2',
    scene: 'Telling a new friend about your weekday',
    tools: [{ tool: 'time' }, { tool: 'journal' }],
    points: ['pl.imperfective'],
    words: [
      ['budzić się', 'to wake up'], ['wstawać', 'to get up'], ['myć się', 'to wash'],
      ['ubierać się', 'to get dressed'], ['śniadanie', 'breakfast'], ['obiad', 'lunch; dinner'],
      ['kolacja', 'supper'], ['wychodzić', 'to go out; to leave'], ['wracać', 'to come back'],
      ['zaczynać', 'to start'], ['kończyć', 'to finish'], ['godzina', 'hour'], ['minuta', 'minute'],
      ['wcześnie', 'early'], ['późno', 'late'], ['najpierw', 'first'], ['codziennie', 'every day'],
      ['zawsze', 'always'], ['często', 'often'], ['czasami', 'sometimes'], ['nigdy', 'never'], ['czas', 'time'],
      ['spać', 'to sleep'], ['kłaść się', 'to lie down; to go to bed'],
    ],
  },
  {
    // Goal: Cook with someone: say what to do, what's needed, and how it tastes.
    id: 'pl-cooking',
    title: 'Cooking',
    level: 'A2',
    scene: 'Cooking dinner with a friend',
    tools: [{ tool: 'counting' }],
    points: ['pl.imperative', 'pl.impersonal'],
    frames: ['craving', 'allergic'],
    words: [
      ['gotować', 'to cook'], ['przepis', 'recipe'], ['zupa', 'soup'], ['sałatka', 'salad'], ['cebula', 'onion'],
      ['czosnek', 'garlic'], ['sól', 'salt'], ['pieprz', 'pepper'], ['olej', 'oil'], ['garnek', 'pot'],
      ['nóż', 'knife'], ['talerz', 'plate'], ['kroić', 'to cut'], ['dodać', 'to add'], ['mieszać', 'to stir; to mix'],
      ['piec', 'to bake'], ['smakować', 'to taste'], ['smaczny', 'tasty'], ['głodny', 'hungry'],
      ['trzeba', "you have to; it's necessary"], ['można', "you can; it's allowed"],
    ],
  },
  {
    // Goal: Buy a ticket and get somewhere: when it leaves, how long it takes, where to change.
    id: 'pl-transport',
    title: 'Getting around',
    level: 'A2',
    scene: 'Buying a train ticket to Kraków',
    tools: [{ tool: 'time' }],
    points: [],
    frames: ['how-long', 'dont-forget'],
    words: [
      ['pociąg', 'train'], ['autobus', 'bus'], ['tramwaj', 'streetcar'], ['samochód', 'car'], ['rower', 'bike'],
      ['samolot', 'plane'], ['taksówka', 'taxi'], ['bilet', 'ticket'], ['przystanek', 'stop'], ['peron', 'platform'],
      ['lotnisko', 'airport'], ['jechać', 'to go (by vehicle)'], ['pojechać', 'to go (by vehicle, once)'],
      ['wsiadać', 'to get on'], ['wysiadać', 'to get off'], ['przesiadać się', 'to change (trains)'],
      ['odjeżdżać', 'to leave (a vehicle)'], ['przyjeżdżać', 'to arrive'], ['spóźniać się', 'to be late'],
      ['droga', 'road; way'], ['jak długo', 'how long'],
    ],
  },
  {
    // Goal: Talk about trips: where you've been, what you saw, and the best of it.
    id: 'pl-vacation',
    title: 'On vacation',
    level: 'A2',
    scene: 'Checking in at a hotel by the sea',
    tools: [{ tool: 'dates' }, { tool: 'money' }],
    points: ['pl.superlative'],
    frames: ['please-do', 'been-to'],
    words: [
      ['wakacje', 'vacation'], ['urlop', 'time off'], ['hotel', 'hotel'], ['rezerwacja', 'reservation'],
      ['walizka', 'suitcase'], ['paszport', 'passport'], ['morze', 'sea'], ['plaża', 'beach'], ['góry', 'mountains'],
      ['jezioro', 'lake'], ['zwiedzać', 'to go sightseeing'], ['zabytek', 'historic sight'], ['widok', 'view'],
      ['turysta', 'tourist'], ['zagranica', 'abroad'], ['piękny', 'beautiful'], ['kiedyś', 'once; ever'],
      ['spędzać', 'to spend (time)'], ['zostawać', 'to stay'], ['wycieczka', 'trip; tour'],
    ],
  },
  {
    // Goal: Say what hurts, since when, and what you should do about it.
    id: 'pl-health',
    title: 'Health',
    level: 'A2',
    scene: 'Telling a doctor what hurts',
    tools: [{ tool: 'sentences' }],
    points: [],
    frames: ['should'],
    words: [
      ['ciało', 'body'], ['głowa', 'head'], ['ręka', 'hand; arm'], ['noga', 'leg'], ['oko', 'eye'], ['ucho', 'ear'],
      ['brzuch', 'stomach'], ['plecy', 'back'], ['ząb', 'tooth'], ['gardło', 'throat'], ['boleć', 'to hurt'],
      ['chory', 'sick'], ['zdrowy', 'healthy'], ['gorączka', 'fever'], ['przeziębienie', 'cold'],
      ['lekarstwo', 'medicine'], ['apteka', 'pharmacy'], ['recepta', 'prescription'], ['czuć się', 'to feel'],
      ['wizyta', 'appointment'], ['powinien', 'should'], ['od', 'since; from'],
    ],
  },
  {
    // Goal: Describe animals and places, saying which one you mean.
    id: 'pl-nature',
    title: 'Animals and nature',
    level: 'A2',
    scene: 'A walk in the forest with a dog',
    tools: [{ tool: 'hearing' }],
    points: ['pl.relative'],
    frames: ['afraid-of', 'hate'],
    words: [
      ['zwierzę', 'animal'], ['pies', 'dog'], ['kot', 'cat'], ['ptak', 'bird'], ['koń', 'horse'], ['krowa', 'cow'],
      ['las', 'forest'], ['drzewo', 'tree'], ['kwiat', 'flower'], ['trawa', 'grass'], ['rzeka', 'river'],
      ['góra', 'mountain'], ['pole', 'field'], ['wieś', 'village; countryside'], ['ogród', 'garden'],
      ['ziemia', 'ground; earth'], ['niebo', 'sky'], ['spacer', 'walk'], ['dziki', 'wild'],
      ['bać się', 'to be afraid'], ['który', 'which; who'],
    ],
  },
  {
    // Goal: Say how you feel and why.
    id: 'pl-feelings',
    title: 'Feelings',
    level: 'A2',
    scene: 'Talking with a friend after a hard week',
    tools: [{ tool: 'journal' }],
    points: ['pl.because'],
    frames: ['worried', 'proud-of'],
    words: [
      ['szczęśliwy', 'happy'], ['smutny', 'sad'], ['zły', 'angry; bad'], ['zdenerwowany', 'upset; nervous'],
      ['spokojny', 'calm'], ['zadowolony', 'pleased'], ['zmęczony', 'tired'], ['dumny', 'proud'],
      ['martwić się', 'to worry'], ['cieszyć się', 'to be glad'], ['nienawidzić', 'to hate'], ['płakać', 'to cry'],
      ['śmiać się', 'to laugh'], ['uczucie', 'feeling'], ['strach', 'fear'], ['radość', 'joy'],
      ['problem', 'problem'], ['przykro mi', "I'm sorry"], ['dlaczego', 'why'], ['bo', 'because'],
      ['ponieważ', 'because; since'],
    ],
  },
  {
    // Goal: Describe people and compare them: taller, younger, more fun.
    id: 'pl-people',
    title: 'Describing people',
    level: 'A2',
    scene: 'Describing a friend you want someone to meet',
    tools: [{ tool: 'mixups' }],
    points: ['pl.comparative'],
    frames: ['very'],
    words: [
      ['wysoki', 'tall'], ['niski', 'short'], ['młody', 'young'], ['stary', 'old'], ['gruby', 'fat'],
      ['szczupły', 'slim'], ['włosy', 'hair'], ['twarz', 'face'], ['broda', 'beard'], ['okulary', 'glasses'],
      ['przystojny', 'handsome'], ['mądry', 'smart'], ['zabawny', 'funny'], ['nieśmiały', 'shy'], ['ciemny', 'dark'],
      ['jasny', 'light; fair'], ['wyglądać', 'to look'], ['charakter', 'personality'], ['wiek', 'age'],
      ['podobny', 'similar'], ['niż', 'than'], ['bardziej', 'more'], ['mniej', 'less'],
    ],
  },
  {
    // Goal: Talk about plans and hopes: what you'll do, why, and what you'd do if you could.
    id: 'pl-plans',
    title: 'Plans and wishes',
    level: 'A2',
    scene: 'Talking about what you would do with a year off',
    tools: [{ tool: 'dates' }, { tool: 'journal' }],
    points: ['pl.conditional', 'pl.if', 'pl.purpose'],
    frames: ['planning'],
    words: [
      ['plan', 'plan'], ['marzenie', 'dream'], ['marzyć', 'to dream'], ['mieć ochotę', 'to feel like'],
      ['musieć', 'to have to'], ['woleć', 'to prefer'], ['zamierzać', 'to intend'], ['postanowić', 'to decide'],
      ['przyszłość', 'the future'], ['przyszły', 'next; future'], ['rok', 'year'], ['może', 'maybe'],
      ['na pewno', 'for sure'], ['jeśli', 'if'], ['gdyby', 'if (it were so)'], ['żeby', 'so that'],
      ['podróżować', 'to travel'], ['oszczędzać', 'to save (money)'], ['zmienić', 'to change'],
      ['nauczyć się', 'to learn'],
    ],
  },
  {
    // Goal: Join in a celebration: give wishes and thanks, and know what people do.
    id: 'pl-celebrations',
    title: 'Celebrations',
    level: 'A2',
    scene: 'Christmas Eve dinner with a Polish family',
    tools: [{ tool: 'dates' }],
    points: [],
    frames: ['wish-you'],
    words: [
      ['święto', 'holiday'], ['święta', 'Christmas; Easter (the holidays)'], ['Wigilia', 'Christmas Eve'],
      ['Wielkanoc', 'Easter'], ['urodziny', 'birthday'], ['imieniny', 'name day'], ['ślub', 'wedding'],
      ['prezent', 'present'], ['życzenia', 'wishes'], ['życzyć', 'to wish'], ['gość', 'guest'],
      ['zapraszać', 'to invite'], ['świętować', 'to celebrate'], ['tort', 'cake (layered)'],
      ['choinka', 'Christmas tree'], ['zdrowie', 'health'], ['szczęście', 'happiness; luck'],
      ['wszystkiego najlepszego', 'all the best'], ['wesołych świąt', 'merry Christmas'],
      ['sto lat', 'happy birthday (a song)'],
    ],
  },
  {
    // Goal: Manage a conversation in Polish: ask what a word means, ask people to repeat, say what you know.
    id: 'pl-school',
    title: 'Learning Polish',
    level: 'A2',
    scene: 'Your first Polish class',
    tools: [{ tool: 'mixups' }],
    points: [],
    frames: ['call-in-thai'],
    words: [
      ['język', 'language'], ['po polsku', 'in Polish'], ['lekcja', 'lesson'], ['słowo', 'word'],
      ['zdanie', 'sentence'], ['pytanie', 'question'], ['odpowiedź', 'answer'], ['błąd', 'mistake'],
      ['uczyć się', 'to learn; to study'], ['rozumieć', 'to understand'], ['wiedzieć', 'to know'],
      ['pamiętać', 'to remember'], ['zapominać', 'to forget'], ['pisać', 'to write'], ['powtarzać', 'to repeat'],
      ['pytać', 'to ask'], ['odpowiadać', 'to answer'], ['znaczyć', 'to mean'],
      ['tłumaczyć', 'to translate; to explain'], ['trudny', 'difficult'], ['łatwy', 'easy'], ['wolno', 'slowly'],
      ['jeszcze raz', 'once more'], ['że', 'that'],
    ],
  },
  {
    // Goal: Tell what happened, in order, and how it ended.
    id: 'pl-story',
    title: 'Telling a story',
    level: 'A2',
    scene: 'Telling friends what happened on your trip',
    tools: [{ tool: 'journal' }],
    points: ['pl.perfective'],
    frames: ['just', 'almost'],
    words: [
      ['historia', 'story; history'], ['zdarzyć się', 'to happen'], ['stać się', 'to happen; to become'],
      ['nagle', 'suddenly'], ['wtedy', 'then'], ['później', 'later'], ['na początku', 'at first'],
      ['w końcu', 'in the end; finally'], ['niestety', 'unfortunately'], ['na szczęście', 'luckily'],
      ['spotkać', 'to meet'], ['zgubić', 'to lose'], ['znaleźć', 'to find'], ['zobaczyć', 'to see'],
      ['usłyszeć', 'to hear'], ['powiedzieć', 'to say; to tell'], ['zapytać', 'to ask'], ['wrócić', 'to come back'],
      ['temu', 'ago'], ['ostatni', 'last'], ['właśnie', 'just'], ['prawie', 'almost'],
    ],
  },
];
