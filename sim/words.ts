/**
 * What the learner simulation has to know of the Polish course's words beyond the entry and meaning the course gives:
 * what a well-made note's tags and fields say (part of speech, gender, aspect, what kind of word it is for a sentence
 * frame), and what makes a word easier or harder for an English speaker to learn (a cognate, a set of near twins).
 *
 * One line a word: `entry: kind category set +`
 * - kind: a noun is its gender (m, f, n, or p for one that has only a plural) then how it counts in English (c count, u mass, p plural, g group, a name);
 *   a verb is v, then i or p for its aspect (- in a language with none), then t when it takes an object; an adjective is a; anything else is x.
 * - category: the `cat::` tag a frame's slot takes, `-` for none.
 * - set: words of one kind that are easily mixed up with each other (family, colors, days), `-` for none.
 * - `+` marks a word an English speaker can guess (kawa isn't, telefon is).
 */
const TABLE = `
cześć: x - greetings
dzień dobry: x - greetings
dobry wieczór: x - greetings
do widzenia: x - greetings
proszę: x - -
dziękuję: x - -
nie rozumiem: x - -
proszę powtórzyć: x - -
przepraszam: x - -
miło mi: x - greetings
jak się masz?: x - greetings
tak: x - -
nie: x - -
być: vi - -
nazywać się: vi - -
imię: nc thing -
skąd: x - question
z: x - preposition
pan: mc person -
pani: fc person -
mówić: vi action say
polski: a - - +
angielski: a - -
kto: x - question
co: x - question
jak: x - question
dobrze: x - -
też: x - -
i: x - link
a: x - link
ale: x - link
rodzina: fg person family
mama: fc person family +
tata: mc person family
rodzice: mp person family
siostra: fc person family +
brat: mc person family +
babcia: fc person family
dziadek: mc person family
syn: mc person family +
córka: fc person family
żona: fc person family
mąż: mc person family
dziecko: nc person family
ciocia: fc person family
wujek: mc person family
mieć: vit - -
mój: x - possessive +
twój: x - possessive
jego: x - possessive
jej: x - possessive
nasz: x - possessive
kochać: vit - -
zdjęcie: nc thing -
razem: x - -
starszy: a quality -
młodszy: a quality -
ile masz lat?: x - -
kawa: fu food drinks
herbata: fu food drinks
woda: fu food drinks +
sok: mu food drinks
mleko: nu food drinks +
piwo: nu food drinks
wino: nu food drinks +
ciasto: nc food -
kanapka: fc food -
cukier: mu food - +
kawiarnia: fc place -
restauracja: fc place - +
kelner: mc person -
jeść: vi task -
pić: vi task -
chcieć: vi - modal
móc: vi - modal
rachunek: mc thing -
płacić: vi task -
karta: fc thing - +
gotówka: fu thing -
stolik: mc thing -
smacznego: x - -
na zdrowie: x - -
nawzajem: x - -
toaleta: fc place - +
sklep: mc place shops
chleb: mu food foods
ser: mu food foods
masło: nu food foods
jajko: nc food foods
mięso: nu food foods
kurczak: mu food foods
ryba: fu food foods
ziemniak: mc food foods
ryż: mu food foods +
makaron: mu food foods
jabłko: nc food foods
owoc: mc food foods
warzywo: nc food foods
kupić: vpt task buy
kupować: vit task buy
potrzebować: vi - -
ile: x - question
kosztować: vi - - +
złoty: mc thing -
kilo: nc - - +
torba: fc thing -
jeden: x - numbers
dwa: x - numbers
trzy: x - numbers +
cztery: x - numbers
pięć: x - numbers
dziesięć: x - numbers
sto: x - numbers
butelka: fc thing - +
otwarty: a - openclosed
zamknięty: a - openclosed
dom: mc place rooms
mieszkanie: nc place rooms
pokój: mc place rooms
kuchnia: fc place rooms
łazienka: fc place rooms
sypialnia: fc place rooms
stół: mc thing furniture
krzesło: nc thing furniture
łóżko: nc thing furniture
szafa: fc thing furniture
okno: nc thing furniture
drzwi: mc thing furniture
ściana: fc thing furniture
piętro: nc place -
telewizor: mc thing furniture +
klucz: mc thing -
mieszkać: vi - -
gdzie: x - question
tu: x - where
tam: x - where
w: x - preposition
na: x - preposition
pod: x - preposition
nad: x - preposition
obok: x - preposition
poniedziałek: ma time weekdays
wtorek: ma time weekdays
środa: fa time weekdays
czwartek: ma time weekdays
piątek: ma time weekdays
sobota: fa time weekdays
niedziela: fa time weekdays
dzień: mc time spans
tydzień: mc time spans
weekend: mc time - +
dziś: x - whenwords
jutro: x - whenwords
wczoraj: x - whenwords
teraz: x - whenwords
rano: x - dayparts
wieczór: mc time dayparts
noc: fc time dayparts
kiedy: x - question
robić: vit action -
zeszły: a - -
potem: x - whenwords
miasto: nc place town
ulica: fc place town
plac: mc place town
centrum: nc place town +
park: mc place town +
szkoła: fc place town +
kino: nc place town
szpital: mc place town +
bank: mc place town +
poczta: fc place town
kościół: mc place town
dworzec: mc place town
iść: vi action going
pójść: vp action going
chodzić: vi action going
prosto: x - directions
w prawo: x - directions
w lewo: x - directions
skręcić: vp action -
róg: mc place -
daleko: x - directions
blisko: x - directions
mapa: fc thing - +
do: x - preposition
wejście: nc place inout
wyjście: nc place inout
pchać: vit task pushpull
ciągnąć: vit task pushpull
praca: fu activity -
pracować: vi activity -
zawód: mc - -
nauczyciel: mc person jobs
lekarz: mc person jobs
student: mc person jobs +
programista: mc person jobs +
szef: mc person jobs +
biuro: nc place -
firma: fc place - +
kolega: mc person friends
koleżanka: fc person friends
komputer: mc thing - +
spotkanie: nc activity -
zadanie: nc thing -
projekt: mc thing - +
klient: mc person jobs +
pieniądze: mu thing -
zarabiać: vi - -
zajęty: a quality -
zwykle: x - frequency
muzyka: fu thing - +
koncert: mc activity - +
książka: fc thing -
czytać: vi action hobbies
film: mc thing - +
oglądać: vit activity hobbies
słuchać: vi action hobbies
tęsknić: vi - -
szukać: vi - -
bez: x - -
rozmawiać: vi action -
już: x - -
interesować się: vi - - +
wolny: a quality -
ufać: vi - -
wziąć: vpt action -
cały: a - -
lubić: vit - -
grać: vi action hobbies
gra: fc activity -
sport: mu activity - +
piłka nożna: fu activity -
basen: mc place -
pływać: vi activity hobbies
tańczyć: vi activity hobbies +
impreza: fc activity -
pomysł: mc thing -
myśleć: vi action thinking
ciekawy: a quality opinions
nudny: a quality opinions
świetny: a quality opinions
przyjaciel: mc person friends
przyjaciółka: fc person friends
znajomy: mc person friends
sąsiad: mc person friends
dziewczyna: fc person people
chłopak: mc person people
człowiek: mc person people
ludzie: mp person people
kobieta: fc person people
mężczyzna: mc person people
miły: a quality opinions
znać: vit - -
pomagać: vi task -
dzwonić: vi task -
dawać: vit - giving
pokazywać: vit - giving
pożyczać: vit - giving
odwiedzać: vit activity -
wiadomość: fc thing -
hej: x - greetings
ktoś: x - question
nie ma sprawy: x - -
daj znać: x - -
telefon: mc thing - +
Polska: fa place countries +
Warszawa: fa place - +
Kraków: ma place - +
Anglia: fa place countries +
Ameryka: fa place countries +
Kanada: fa place countries +
ubranie: nu thing clothes
koszula: fc thing clothes
spodnie: mp thing clothes
sukienka: fc thing clothes
kurtka: fc thing clothes
płaszcz: mc thing clothes
buty: mp thing clothes +
czapka: fc thing clothes
rozmiar: mc thing -
kolor: mc thing - +
czarny: a quality colors
biały: a quality colors
czerwony: a quality colors
niebieski: a quality colors
zielony: a quality colors
duży: a quality size
mały: a quality size
nowy: a quality - +
drogi: a quality price
tani: a quality price
ten: x - -
tamten: x - -
przymierzyć: vpt task -
pasować: vi - -
pogoda: fu thing weather
prognoza: fc thing weather +
słońce: nu thing weather
świecić: vi - -
deszcz: mu thing weather
padać: vi - -
śnieg: mu thing weather +
wiatr: mu thing weather
chmura: fc thing weather
zimno: x - temperature
ciepło: x - temperature
gorąco: x - temperature
temperatura: fu thing weather +
stopień: mc - -
wiosna: fa time seasons
lato: na time seasons
jesień: fa time seasons
zima: fa time seasons
miesiąc: mc time spans
ładny: a quality looks
brzydki: a quality looks
budzić się: vi action routine
wstawać: vi action routine
myć się: vi action routine
ubierać się: vi action routine
śniadanie: nu food meals
obiad: mu food meals
kolacja: fu food meals
wychodzić: vi action coming
wracać: vi action coming
zaczynać: vit task startstop
kończyć: vit task startstop
godzina: fc time spans
minuta: fc time spans +
wcześnie: x - -
późno: x - -
najpierw: x - -
codziennie: x - frequency
zawsze: x - frequency
często: x - frequency
czasami: x - frequency
nigdy: x - frequency
czas: mu thing -
spać: vi action routine
kłaść się: vi action routine
gotować: vi activity cooking
przepis: mc thing -
zupa: fu food foods +
sałatka: fu food foods +
cebula: fu food foods
czosnek: mu food foods
sól: fu food foods +
pieprz: mu food foods
olej: mu food foods +
garnek: mc thing kitchen
nóż: mc thing kitchen
talerz: mc thing kitchen
kroić: vit task cooking
dodać: vpt task cooking
mieszać: vit task cooking +
piec: vit task cooking
smakować: vi - -
smaczny: a quality -
głodny: a feeling states
trzeba: x - modal
można: x - modal
pociąg: mc thing vehicles
autobus: mc thing vehicles +
tramwaj: mc thing vehicles +
samochód: mc thing vehicles
rower: mc thing vehicles
samolot: mc thing vehicles
taksówka: fc thing vehicles +
bilet: mc thing -
przystanek: mc place stations
peron: mc place stations
lotnisko: nc place stations
jechać: vi action going
pojechać: vp action going
wsiadać: vi action onoff
wysiadać: vi action onoff
przesiadać się: vi action onoff
odjeżdżać: vi - coming
przyjeżdżać: vi - coming
spóźniać się: vi action -
droga: fc place -
jak długo: x - question
uwaga: x - -
nieczynny: a - openclosed
zakaz palenia: x - -
wakacje: fu activity -
urlop: mu activity -
hotel: mc place - +
rezerwacja: fc thing - +
walizka: fc thing -
paszport: mc thing - +
morze: nc place nature
plaża: fc place nature
góry: fp place nature
jezioro: nc place nature
zwiedzać: vi activity -
zabytek: mc place -
widok: mc thing -
turysta: mc person - +
zagranica: x - -
piękny: a quality looks
kiedyś: x - -
spędzać: vit - -
zostawać: vi action -
wycieczka: fc activity -
ciało: nc thing body
głowa: fc thing body
ręka: fc thing body
noga: fc thing body
oko: nc thing body
ucho: nc thing body
brzuch: mc thing body
plecy: mp thing body
ząb: mc thing body
gardło: nc thing body
boleć: vi - -
chory: a quality states
zdrowy: a quality states
gorączka: fc thing illness
przeziębienie: nc thing illness
lekarstwo: nc thing illness
apteka: fc place shops
recepta: fc thing illness +
czuć się: vi action -
wizyta: fc activity - +
powinien: x - modal
od: x - preposition
tabletka: fc thing illness +
zwierzę: nc thing animals
pies: mc thing animals
kot: mc thing animals +
ptak: mc thing animals
koń: mc thing animals
krowa: fc thing animals +
las: mc place nature
drzewo: nc thing plants +
kwiat: mc thing plants
trawa: fu thing plants
rzeka: fc place nature
góra: fc place nature
pole: nc place nature
wieś: fc place nature
ogród: mc place nature
ziemia: fu place nature
niebo: nu place nature
spacer: mc activity -
dziki: a quality -
bać się: vi - -
który: x - question
szczęśliwy: a feeling moods
smutny: a feeling moods
zły: a feeling moods
zdenerwowany: a feeling moods +
spokojny: a feeling moods
zadowolony: a feeling moods
zmęczony: a feeling moods
dumny: a feeling moods
martwić się: vi action moodverbs
cieszyć się: vi action moodverbs
nienawidzić: vi - -
płakać: vi action moodverbs
śmiać się: vi action moodverbs
uczucie: nc thing -
strach: mu thing -
radość: fu thing -
problem: mc thing - +
przykro mi: x - -
dlaczego: x - question
bo: x - because
ponieważ: x - because
wysoki: a quality looks
niski: a quality looks
młody: a quality age
stary: a quality age
gruby: a quality looks
szczupły: a quality looks
włosy: mu thing body
twarz: fc thing body
broda: fc thing body +
okulary: mp thing -
przystojny: a quality looks
mądry: a quality opinions
zabawny: a quality opinions
nieśmiały: a quality opinions
ciemny: a quality colors
jasny: a quality colors
wyglądać: vi - -
charakter: mc thing - +
wiek: mu thing -
podobny: a quality -
niż: x - -
bardziej: x - compare
mniej: x - compare
plan: mc thing - +
marzenie: nc thing -
marzyć: vi action thinking
mieć ochotę: vi - -
musieć: vi - modal +
woleć: vi - -
zamierzać: vi - -
postanowić: vp action -
przyszłość: fa thing -
przyszły: a - -
rok: mc time spans
może: x - maybe
na pewno: x - maybe
jeśli: x - if
gdyby: x - if
żeby: x - if
podróżować: vi activity -
oszczędzać: vi task -
zmienić: vpt task -
nauczyć się: vp task -
święto: nc time holidays
święta: np time holidays
Wigilia: fa time holidays
Wielkanoc: fa time holidays
urodziny: fc time holidays
imieniny: fc time holidays
ślub: mc activity -
prezent: mc thing - +
życzenia: np thing -
życzyć: vi - -
gość: mc person - +
zapraszać: vit task -
świętować: vi activity -
tort: mu food -
choinka: fc thing -
zdrowie: nu thing -
szczęście: nu thing -
wszystkiego najlepszego: x - wishes
wesołych świąt: x - wishes
sto lat: x - wishes
miłość: fu thing -
sukces: mc thing - +
powodzenia: x - wishes
język: mc thing -
po polsku: x - -
lekcja: fc activity - +
słowo: nc thing language
zdanie: nc thing language
pytanie: nc thing language
odpowiedź: fc thing language
błąd: mc thing language
uczyć się: vi activity study
rozumieć: vi - study
wiedzieć: vi - study
pamiętać: vi - study
zapominać: vi - study
pisać: vi action study
powtarzać: vit task study
pytać: vi task study
odpowiadać: vi task study
znaczyć: vi - study
tłumaczyć: vit task study
trudny: a quality hardeasy
łatwy: a quality hardeasy
wolno: x - -
jeszcze raz: x - -
że: x - link
historia: fc thing - +
zdarzyć się: vp - -
stać się: vp - -
nagle: x - story
wtedy: x - story
później: x - story
na początku: x - story
w końcu: x - story
niestety: x - luck
na szczęście: x - luck
spotkać: vpt action -
zgubić: vpt action -
znaleźć: vpt action -
zobaczyć: vpt action seehear
usłyszeć: vpt action seehear
powiedzieć: vpt action say
zapytać: vp action say
wrócić: vp action coming
temu: x - -
ostatni: a - -
właśnie: x - -
prawie: x - -
`;

export type Kind = 'noun' | 'verb' | 'adjective' | 'other';
const ENGLISH = { c: 'count', u: 'mass', p: 'plural', g: 'group', a: 'name' } as const;

export interface WordFacts {
  kind: Kind;
  gender?: 'm' | 'f' | 'n';
  /** The `en::` tag of a noun. */
  english?: (typeof ENGLISH)[keyof typeof ENGLISH];
  aspect?: 'perfective' | 'imperfective';
  transitive?: boolean;
  /** A verb whose note's English for a sentence has "it" ("open it"): `eng::`. */
  withIt?: boolean;
  /** A verb whose note's English for a sentence is a phrase without "it" ("tell a story"): `eng::`. */
  said?: boolean;
  /** A noun's counting word, for a language that counts with one. */
  classifier?: string;
  /** Its `cat::` tag, or none. */
  category?: string;
  /** The set of near twins it belongs to. */
  set?: string;
  cognate: boolean;
}

function facts(line: string): [string, WordFacts] {
  const colon = line.lastIndexOf(': ');
  const [kind, category, set, cognate] = line.slice(colon + 2).split(' ');
  const rest = { ...(category === '-' ? {} : { category }), ...(set === '-' ? {} : { set }), cognate: cognate === '+' };
  const entry = line.slice(0, colon);
  if (kind === 'x') return [entry, { kind: 'other', ...rest }];
  if (kind === 'a') return [entry, { kind: 'adjective', ...rest }];
  if (kind[0] === 'v') return [entry, { kind: 'verb', ...(kind[1] === '-' ? {} : { aspect: kind[1] === 'p' ? 'perfective' as const : 'imperfective' as const }), transitive: kind[2] === 't', ...rest }];
  return [entry, { kind: 'noun', ...(kind[0] === 'p' ? {} : { gender: kind[0] as 'm' | 'f' | 'n' }), english: ENGLISH[kind[1] as keyof typeof ENGLISH], ...rest }];
}

/** A table's facts, by each line's entry. Russian's (russianWords.ts) is written the same way. */
export const wordFactsOf = (table: string): ReadonlyMap<string, WordFacts> => new Map(table.trim().split('\n').map(facts));

/** Each course word's facts, by its entry. */
export const WORD_FACTS: ReadonlyMap<string, WordFacts> = wordFactsOf(TABLE);
