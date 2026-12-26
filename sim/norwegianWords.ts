import { wordFactsOf, type WordFacts } from './words';

/** What the learner simulation has to know of the Norwegian course's words, a line a word as words.ts writes Polish's. */
const TABLE = `
hei: x - greetings
god morgen: x - greetings +
god dag: x - greetings
god kveld: x - greetings
god natt: x - greetings +
ha det: x - greetings
vi ses: x - greetings
takk: x - -
vær så snill: x - -
bare hyggelig: x - -
unnskyld: x - -
jeg forstår ikke: x - -
kan du si det igjen?: x - -
hyggelig å møte deg: x - greetings
hvordan går det?: x - greetings
ja: x - - +
nei: x - - +
jeg heter: x - -
hvor kommer du fra?: x question -
være: v- - be
her: x - where +
hvor: x - question
fra: x - preposition +
jeg: x - pronouns
du: x - pronouns
snakke: v- action say
lese: v- action hobbies
skrive: v- action hobbies
lytte: v- action hobbies
studere: v- action hobbies +
synge: v- action hobbies +
norsk: mu - -
engelsk: mu - - +
bra: x - -
mye: x - -
også: x - -
og: x - link
student: mc person - +
Norge: na place - +
Oslo: na place - +
Bergen: na place - +
Sverige: na place -
USA: na place - +
Canada: na place - +
England: na place - +
familie: mg person family +
mor: fc person family +
far: mc person family +
foreldre: pp person family
søster: fc person family +
bror: mc person family +
bestemor: fc person family
bestefar: mc person family
datter: fc person family +
sønn: mc person family +
kone: fc person family
mann: mc person family +
jente: fc person people
gutt: mc person people
barn: nc person people
tante: fc person family +
onkel: mc person family +
fetter: mc person family
ha: v-t - - +
min: x - possessive +
din: x - possessive
hans: x - possessive
hennes: x - possessive
vår: x - possessive
han: x - pronouns
hun: x - pronouns
bilde: nc thing -
bok: fc thing - +
telefon: mc thing - +
hus: nc place rooms +
hund: mc thing pets
katt: mc thing pets +
hvem: x - question
hva: x - question
men: x - link
sammen: x - -
hvor gammel er du?: x - -
kaffe: mu food drinks +
te: mu food drinks +
vann: nu food drinks +
melk: mu food drinks +
juice: mu food drinks +
øl: nu food drinks
vin: mu food drinks +
brus: mu food drinks
kake: fc food - +
vaffel: mc food - +
kjeks: mc food -
smørbrød: nc food -
salat: mc food - +
iskrem: mu food - +
sukker: nu food - +
restaurant: mc place - +
kafé: mc place - +
servitør: mc person -
like: v-t - - +
spise: v- task eat
drikke: v- task eat +
ta: v-t task - +
få: v-t - -
bestille: v-t task -
betale: v- task -
kunne: v- - modal +
ville: v- - modal +
regning: mc thing -
kort: nc thing - +
kontanter: mu thing -
meny: mc thing - +
noe: x - -
ikke: x - -
ikke noe mer: x - -
å ta med: x - -
takk for maten: x - -
med: x - preposition
butikk: mc place shops
marked: nc place shops +
mat: mu food foods
brød: nu food foods +
ost: mu food foods
smør: nu food foods
egg: nc food foods +
kjøtt: nu food foods
kylling: mu food foods
fisk: mu food foods +
potet: mc food foods +
ris: mu food foods +
gulrot: fc food foods
eple: nc food foods +
appelsin: mc food foods
banan: mc food foods +
tomat: mc food foods +
grønnsak: mc food foods
frukt: mu food foods +
kjøpe: v-t task buy
selge: v-t task buy +
lete etter: v-t - -
trenge: v-t - -
koste: v- - - +
hvor mye: x - question
krone: fc - - +
kilo: mc - - +
pose: mc thing -
flaske: fc thing - +
det finnes: x - -
en: x - numbers
to: x - numbers +
tre: x - numbers +
fire: x - numbers
fem: x - numbers +
ti: x - numbers +
hundre: x - numbers +
uten: x - preposition
penger: mu thing -
god: a quality opinions +
leilighet: mc place rooms
rom: nc place rooms +
kjøkken: nc place rooms +
bad: nc place rooms +
soverom: nc place rooms
stue: fc place rooms
bord: nc thing furniture +
stol: mc thing furniture
seng: fc thing furniture
sofa: mc thing furniture +
skap: nc thing furniture
skuff: mc thing furniture
kjøleskap: nc thing furniture
lampe: fc thing furniture +
vindu: nc thing furniture +
dør: fc thing furniture +
vegg: mc thing furniture
gulv: nc place -
TV: mc thing furniture +
nøkkel: mc thing -
bo: v- - -
i: x - preposition +
på: x - preposition
under: x - where +
over: x - where +
der: x - where +
hjemme: x - where +
ny: a quality - +
gammel: a quality -
stor: a quality size
liten: a quality size
mandag: ma time weekdays +
tirsdag: ma time weekdays
onsdag: ma time weekdays
torsdag: ma time weekdays
fredag: ma time weekdays +
lørdag: ma time weekdays
søndag: ma time weekdays +
dag: mc time spans +
uke: fc time spans +
måned: mc time spans +
år: nc time spans +
helg: fc time spans
i dag: x - whenwords
i morgen: x - whenwords
i går: x - whenwords
hver dag: x - frequency
nå: x - whenwords +
allerede: x - -
ettermiddag: mc time dayparts
kveld: mc time dayparts
natt: mc time dayparts +
når: x - question
gjøre: v-t action -
komme: v- action coming +
gå ut: v- action coming +
jobbe: v- activity -
lage mat: v- activity cooking
forrige: a - -
så: x - whenwords +
de: x - pronouns
vi: x - pronouns +
by: mc place town
gate: fc place town
torg: nc place town
sentrum: x - town
park: mc place town +
skole: mc place town +
museum: nc place town +
bibliotek: nc place town
sykehus: nc place town
bank: mc place town +
postkontor: nc place town +
kirke: fc place town
stasjon: mc place town +
apotek: nc place town
T-bane: mc thing vehicles
bil: mc thing vehicles
gå: v- action going +
dra: v- action going
kjøre: v- action going
rett fram: x - directions
til høyre: x - directions
til venstre: x - directions
svinge: v- action -
hjørne: nc place -
langt: x - directions
nær: x - directions +
ved siden av: x - directions
til: x - preposition +
kart: nc thing -
inngang: mc place inout
utgang: mc place inout
skyv: x - pushpull
trekk: x - pushpull
snill: a quality opinions
jobb: mu activity - +
lærer: mc person jobs
lege: mc person jobs
sykepleier: mc person jobs
ingeniør: mc person jobs +
sjef: mc person jobs +
kontor: nc place -
fabrikk: mc place - +
firma: nc place - +
kollega: mc person friends +
datamaskin: mc thing -
møte: nc activity - +
oppgave: mc thing -
prosjekt: nc thing - +
kunde: mc person jobs
e-post: mc thing - +
tjene: v- action -
hjelpe: v- task - +
vente: v- action -
begynne: v- task startstop +
slutte: v- task startstop
planlegge: v-t task - +
måtte: v- - modal +
opptatt: a feeling -
klar: a feeling -
fortsatt: x - -
vanskelig: a quality opinions
lett: a quality opinions
musikk: mu thing - +
konsert: mc activity - +
kino: mc place town
film: mc thing - +
se: v-t activity hobbies +
spill: nc activity -
spille: v- action hobbies
idrett: mu activity -
fotball: mu activity - +
svømmehall: mc place - +
svømme: v- activity hobbies +
danse: v- activity hobbies +
sang: mc thing - +
gitar: mc thing - +
fest: mc activity - +
idé: mc thing - +
gå tur: v- activity hobbies
løpe: v- activity hobbies
gå på ski: v- activity hobbies +
skulle: v- - modal
tro: v- action thinking
håpe: v- - - +
at: x - link +
ha lyst til: v- - -
interessant: a quality opinions +
kjedelig: a quality opinions
morsom: a quality opinions
ledig: a - -
tid: mu thing - +
venn: mc person friends
venninne: fc person friends
kjæreste: mc person friends
nabo: mc person friends +
person: mc person people +
folk: mu person people +
kvinne: fc person people
navn: nc thing - +
hyggelig: a quality opinions
meg: x - pronouns +
deg: x - pronouns
henne: x - pronouns
ham: x - pronouns +
for: x - preposition +
kjenne: v-t - -
vite: v- - -
treffe: v-t activity -
ringe: v- task - +
savne: v- - -
besøke: v-t activity -
invitere: v-t task - +
gi: v-t - giving +
vise: v-t - giving
melding: mc thing -
noen: x - -
ingen: x - -
ikke noe problem: x - - +
klær: pp thing clothes
skjorte: fc thing clothes +
T-skjorte: fc thing clothes +
genser: mc thing clothes
bukse: fp thing clothes
kjole: mc thing clothes
skjørt: nc thing clothes +
jakke: fc thing clothes +
kåpe: fc thing clothes
sko: mc thing clothes +
lue: fc thing clothes
skjerf: nc thing clothes +
størrelse: mc thing -
farge: mc thing -
svart: a quality colors
hvit: a quality colors +
rød: a quality colors +
blå: a quality colors +
grønn: a quality colors +
dyr: a quality price
billig: a quality price
favoritt: mc - - +
denne: x - - +
den: x - -
det: x - -
passe: v- - -
prøve: v-t task -
ha på seg: v-t - -
fin: a quality looks +
stygg: a quality looks
vær: nu thing weather +
værmelding: mc thing weather
sol: fc thing weather +
regn: nu thing weather +
det regner: x - weather
snø: mu thing weather +
det snør: x - weather
vind: mu thing weather +
sky: fc thing weather
paraply: mc thing -
kald: a feeling temperature +
varm: a feeling temperature +
sulten: a feeling states
tørst: a feeling states +
trøtt: a feeling states
litt: x - -
temperatur: mu thing weather +
grad: mc - - +
om våren: x - seasons
sommer: ma time seasons +
høst: ma time seasons
vinter: ma time seasons +
dårlig: a quality opinions
veldig: x - -
våkne: v- action routine +
stå opp: v- action routine
dusje: v- action routine
kle på seg: v- action routine
vaske seg: v- action routine +
barbere seg: v- action routine
legge seg: v- action routine
sette seg: v- action - +
skynde seg: v- action -
sovne: v- action routine
sove: v- action routine
spise frokost: v- task meals
frokost: mu food meals
lunsj: mu food meals +
middag: mu food meals
komme hjem: v- action coming +
time: mc time spans
minutt: nc time spans +
klokka: x - whenwords +
tidlig: x - -
sent: x - -
før: x - whenwords
først: x - - +
alltid: x - frequency
ofte: x - frequency +
av og til: x - frequency
aldri: x - frequency
pleie: v- - -
hvile: v- action routine
vaske: v-t task - +
oppskrift: mc thing -
suppe: fc food foods +
løk: mc food foods
hvitløk: mu food foods
salt: nu food foods +
pepper: nu food foods +
olje: mu food foods +
nøtt: fc food foods +
reke: fc food foods
gryte: fc thing kitchen
stekepanne: fc thing kitchen +
kniv: mc thing kitchen +
skje: fc thing kitchen
gaffel: mc thing kitchen
tallerken: mc thing kitchen
glass: nc thing kitchen +
kopp: mc thing kitchen +
kutte: v-t task cooking +
blande: v-t task cooking
bake: v- task cooking +
steke: v-t task cooking
koke: v-t task cooking
smake: v-t task -
åpne: v-t action openclose +
lukke: v-t action openclose
deilig: a quality -
krydret: a quality -
allergi: mc thing - +
røyke: v- action -
man: x - pronouns
tog: nc thing vehicles
buss: mc thing vehicles +
trikk: mc thing vehicles
sykkel: mc thing vehicles
fly: nc thing vehicles
båt: mc thing vehicles +
ferge: fc thing vehicles +
drosje: fc thing vehicles
billett: mc thing -
holdeplass: mc place stations
perrong: mc place stations
flyplass: mc place stations
reise: v- activity -
gå på: v- action onoff
gå av: v- action onoff
glemme: v-t action -
spare: v- task -
bruke: v-t task -
vei: mc place - +
hjelp: mu thing - +
sete: nc thing - +
hvor lang tid: x - question
forsinket: a - -
pass på!: x - -
i ustand: x - -
røyking forbudt: x - -
ferie: mu activity -
hotell: nc place - +
reservasjon: mc thing - +
koffert: mc thing -
pass: nc thing - +
hav: nc place nature
strand: fc place nature
øy: fc place nature
fjell: nc place nature
innsjø: mc place nature
fjord: mc place nature +
hytte: fc place - +
utsikt: mu thing -
turist: mc person - +
i utlandet: x - where
tur: mc activity - +
vakker: a quality looks
kjent: a quality -
noen gang: x - -
en gang: x - -
bli: v- - -
best: x - compare +
mest: x - compare +
Tromsø: na place - +
Lofoten: na place - +
Danmark: na place - +
kropp: mc thing body
hode: nc thing body +
arm: mc thing body +
hånd: fc thing body +
bein: nc thing body
fot: mc thing body +
øye: nc thing body
øre: nc thing body +
mage: mc thing body
rygg: mc thing body
tann: fc thing body
hals: mc thing body
vondt: nu - -
syk: a feeling states +
frisk: a feeling states
feber: mu thing illness +
influensa: mu thing illness +
hoste: mu thing illness
forkjølet: a - -
medisin: mu thing - +
pille: fc thing - +
legetime: mc thing -
siden: x - preposition +
føle seg: v- - - +
burde: v- - modal
bedre: x - compare +
kjæledyr: nc thing animals
fugl: mc thing animals
hest: mc thing animals
ku: fc thing animals +
bjørn: mc thing animals +
elg: mc thing animals +
slange: mc thing animals
edderkopp: mc thing animals
mygg: mc thing animals
mus: fc thing animals +
skog: mc place nature
bjørk: fc thing nature +
blomst: mc thing nature
plante: fc thing nature +
elv: fc place nature
åker: mc place nature
landsby: mc place -
hage: mc place -
jord: fu thing nature +
himmel: mc thing nature
stein: mc thing nature +
vill: a quality - +
redd: a feeling states
som: x - link
hate: v-t - - +
glad: a feeling states +
trist: a feeling states
sint: a feeling states
rolig: a feeling states
sliten: a feeling states
bekymret: a feeling states
nervøs: a feeling states +
spent: a feeling states
stolt: a feeling states
ensom: a feeling states
bekymre seg: v- - -
glede seg: v- - -
gråte: v- action -
le: v- action - +
smile: v- action - +
følelse: mc thing - +
humør: nu thing - +
glede: mu thing -
problem: nc thing - +
beklager: x - -
hvorfor: x - question
fordi: x - link
av: x - preposition +
bli hjemme: v- action -
høy: a quality looks +
lav: a quality looks +
ung: a quality looks +
tynn: a quality looks +
tykk: a quality looks +
kjekk: a quality looks
pen: a quality looks
hår: nu thing body +
ansikt: nc thing body
skjegg: nc thing body
briller: pp thing -
smart: a quality opinions +
alvorlig: a quality opinions
sjenert: a quality opinions
flink: a quality opinions
sterk: a quality -
se ut: v- - -
ligne på: v-t - -
stole på: v-t - -
personlighet: mu thing - +
alder: mu thing -
lik: a - - +
enn: x - compare +
mer: x - compare +
mindre: x - compare
eldre: a - compare +
yngre: a - compare +
høyere: a - compare +
historie: mc thing - +
etterpå: x - whenwords
mens: x - link
da: x - whenwords
plutselig: x - -
nettopp: x - -
til slutt: x - -
dessverre: x - -
heldigvis: x - -
hende: v- - - +
finne: v-t action losefind +
miste: v-t action losefind +
høre: v-t action senses +
si: v-t action say +
fortelle: v- task say +
spørre: v- task say
ødelegge: v-t action -
falle: v- action - +
stjele: v-t action - +
siste: a - -
nesten: x - -
tyv: mc person - +
politi: nu person - +
bursdag: mc time -
jul: ma time -
nyttår: na time - +
påske: ma time -
syttende mai: x - -
bryllup: nc activity -
gave: mc thing -
gjest: mc person - +
feire: v- activity -
ønske: v-t - - +
ha det gøy: v- action -
kose seg: v- action -
lys: nc thing - +
ballong: mc thing - +
flagg: nc thing - +
juletre: nc thing - +
helse: mu thing -
lykke: mu thing -
flaks: mu thing -
kjærlighet: mu thing -
fred: mu thing -
skål!: x - -
gratulerer: x - - +
gratulerer med dagen: x - -
god jul: x - -
plan: mc thing - +
framtid: mu thing -
neste: a - - +
kanskje: x - -
sikker: a - - +
hvis: x - link
drømme: v- - - +
tenke: v- action thinking +
bestemme seg: v- task -
foretrekke: v-t - -
endre: v-t task -
flytte: v- action -
gifte seg: v- action -
lære: v- task - +
klare: v-t task -
prøve igjen: v- task -
si fra: v- task -
verden: mc thing - +
liv: nc thing - +
mål: nc thing -
mulighet: mc thing -
snart: x - whenwords
en dag: x - whenwords
språk: nc thing -
på norsk: x - -
kurs: nc activity - +
ord: nc thing - +
setning: mc thing -
spørsmål: nc thing -
svar: nc thing -
feil: mc thing - +
eksempel: nc thing - +
ordbok: fc thing -
uttale: mu thing -
lekse: fc thing -
forstå: v- action thinking
huske: v-t action thinking
gjenta: v-t task -
forklare: v-t task -
oversette: v-t task -
undervise: v- task -
svare: v- task say
bety: v- - -
øve: v- task -
sakte: x - -
igjen: x - - +
riktig: a quality - +
`;

/** Each course word's facts, by its entry. */
export const NORWEGIAN_WORD_FACTS: ReadonlyMap<string, WordFacts> = wordFactsOf(TABLE);
