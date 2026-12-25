import { wordFactsOf, type WordFacts } from './words';

/** What the learner simulation has to know of the German course's words, a line a word as words.ts writes Polish's. */
const TABLE = `
hallo: x - greetings +
guten Morgen: x - greetings +
guten Tag: x - greetings
guten Abend: x - greetings
gute Nacht: x - greetings +
tschüss: x - greetings
auf Wiedersehen: x - greetings
bis später: x - greetings
bitte: x - -
danke: x - - +
Entschuldigung: x - -
ich verstehe nicht: x - -
noch einmal, bitte: x - -
freut mich: x - greetings
wie geht's?: x - greetings
ja: x - - +
nein: x - - +
ich heiße: x - -
woher kommst du?: x question -
sein: v- - be
aus: x - preposition
ich: x - pronouns
du: x - pronouns
Sie: x - pronouns
kommen: v- action coming +
sprechen: v- action say
lesen: v- action hobbies
schreiben: v- action hobbies
hören: v-t action senses
lernen: v- action hobbies +
singen: v- action hobbies +
Deutsch: nu - -
Englisch: nu - - +
gut: a quality opinions +
viel: x - -
auch: x - -
und: x - link +
hier: x - where +
oft: x - frequency +
Student: mc person - +
Deutschland: na place -
Österreich: na place -
Amerika: na place - +
Kanada: na place - +
England: na place - +
Familie: fg person family +
Mutter: fc person family +
Vater: mc person family +
Eltern: pp person family
Schwester: fc person family +
Bruder: mc person family +
Oma: fc person family
Opa: mc person family
Tochter: fc person family +
Sohn: mc person family +
Frau: fc person family
Mann: mc person family +
Kind: nc person family
Mädchen: nc person people
Junge: mc person people
Baby: nc person people +
Tante: fc person family +
Onkel: mc person family +
Cousin: mc person family +
haben: v-t - - +
mein: x - possessive +
dein: x - possessive
ihr: x - possessive
unser: x - possessive
er: x - pronouns
wir: x - pronouns +
wollen: v- - modal
lieben: v-t - - +
Foto: nc thing - +
Buch: nc thing - +
Handy: nc thing -
Haus: nc place rooms +
wer: x - question
was: x - question +
aber: x - link
zusammen: x - -
wie alt bist du?: x - -
Hund: mc thing pets +
Katze: fc thing pets +
Café: nc place - +
Kaffee: mu food drinks +
Tee: mu food drinks +
Wasser: nu food drinks +
Milch: fu food drinks +
Saft: mu food drinks
Bier: nu food drinks +
Wein: mu food drinks +
Limonade: fu food drinks +
Kuchen: mc food -
Keks: mc food -
Sandwich: nc food - +
Salat: mc food - +
Eis: nu food -
Zucker: mu food - +
Restaurant: nc place - +
Kellner: mc person -
mögen: v-t - -
ich möchte: x - -
essen: v- task eat +
trinken: v- task eat +
nehmen: v-t task -
bestellen: v-t task -
bezahlen: v- task -
können: v- - modal +
Rechnung: fc thing -
Karte: fc thing - +
Bargeld: nu thing -
etwas: x - -
sonst nichts: x - -
zum Mitnehmen: x - -
guten Appetit: x - - +
mit: x - preposition
nicht: x - - +
sehr: x - -
Laden: mc place shops
Markt: mc place shops +
Supermarkt: mc place shops +
Brot: nu food foods +
Brötchen: nc food foods
Käse: mu food foods +
Butter: fu food foods +
Ei: nc food foods +
Fleisch: nu food foods
Wurst: fc food foods +
Hähnchen: nu food foods
Fisch: mu food foods +
Kartoffel: fc food foods
Reis: mu food foods +
Apfel: mc food foods +
Orange: fc food foods +
Banane: fc food foods +
Zitrone: fc food foods
Tomate: fc food foods +
Gemüse: np food foods
Obst: nu food foods
kaufen: v-t task buy
verkaufen: v-t task buy
suchen: v- - - +
brauchen: v-t - -
wie viel: x - question
kosten: v- - - +
Euro: mc - - +
Kilo: nc - - +
Tüte: fc thing -
Flasche: fc thing -
es gibt: x - -
kein: x - -
eins: x - numbers
zwei: x - numbers
drei: x - numbers +
vier: x - numbers +
fünf: x - numbers +
zehn: x - numbers
hundert: x - numbers +
ohne: x - preposition
Geld: nu thing -
Wohnung: fc place rooms
Zimmer: nc place rooms
Küche: fc place rooms
Bad: nc place rooms +
Schlafzimmer: nc place rooms
Wohnzimmer: nc place rooms
Balkon: mc place rooms +
Tisch: mc thing furniture
Stuhl: mc thing furniture
Bett: nc thing furniture +
Sofa: nc thing furniture +
Schrank: mc thing furniture
Kühlschrank: mc thing furniture
Lampe: fc thing furniture +
Fenster: nc thing furniture
Tür: fc thing furniture +
Wand: fc thing furniture
Boden: mc place -
Fernseher: mc thing furniture
Schlüssel: mc thing -
wohnen: v- - -
in: x - preposition +
auf: x - preposition
unter: x - where +
oben: x - where
dort: x - where
wo: x - question
es: x - pronouns
neu: a quality - +
alt: a quality - +
groß: a quality size
klein: a quality size
Montag: ma time weekdays +
Dienstag: ma time weekdays
Mittwoch: ma time weekdays
Donnerstag: ma time weekdays
Freitag: ma time weekdays +
Samstag: ma time weekdays +
Sonntag: ma time weekdays +
Tag: mc time spans +
Woche: fc time spans +
Monat: mc time spans +
Jahr: nc time spans +
Wochenende: nc time spans +
heute: x - whenwords
morgen: x - whenwords
gestern: x - whenwords
jetzt: x - whenwords
schon: x - -
morgens: x - dayparts
Nachmittag: mc time dayparts
Abend: mc time dayparts
Nacht: fc time dayparts +
wann: x - question +
am: x - preposition
um: x - preposition
machen: v-t action - +
arbeiten: v- activity -
kochen: v- activity cooking +
letzte: a - - +
dann: x - whenwords +
Stadt: fc place town
Straße: fc place town +
Platz: mc place town
Zentrum: nc place town +
Park: mc place town +
Schule: fc place town +
Museum: nc place town +
Krankenhaus: nc place town
Bank: fc place town +
Post: fc place town +
Kirche: fc place town +
Bahnhof: mc place town
Apotheke: fc place town
U-Bahn: fc thing vehicles
Auto: nc thing vehicles +
gehen: v- action going +
fahren: v- action going
zu Fuß: x - -
geradeaus: x - directions
nach rechts: x - directions +
nach links: x - directions
abbiegen: v- action -
Ecke: fc place -
weit: x - directions
nah: x - directions +
neben: x - directions
zu: x - preposition +
Eingang: mc place inout
Ausgang: mc place inout
drücken: x - pushpull
ziehen: x - pushpull
Arbeit: fu activity -
Lehrer: mc person jobs
Arzt: mc person jobs
Ingenieur: mc person jobs +
Chef: mc person jobs
Kollege: mc person friends +
Kunde: mc person jobs
Büro: nc place -
Fabrik: fc place - +
Firma: fc place - +
Computer: mc thing - +
Besprechung: fc activity -
Aufgabe: fc thing -
Projekt: nc thing - +
E-Mail: fc thing - +
verdienen: v- action -
helfen: v- task - +
warten: v- action - +
beginnen: v- task startstop +
schicken: v-t task -
telefonieren: v- action say +
müssen: v- - modal +
beschäftigt: a feeling -
gerade: x - -
noch: x - -
schwierig: a quality opinions
einfach: a quality opinions
normalerweise: x - frequency +
Musik: fu thing - +
Konzert: nc activity - +
Kino: nc place town
Film: mc thing - +
sehen: v-t activity hobbies +
Spiel: nc activity -
spielen: v- action hobbies
Sport: mu activity - +
Fußball: mu activity - +
Schwimmbad: nc place - +
schwimmen: v- activity hobbies +
tanzen: v- activity hobbies +
Lied: nc thing -
Musik hören: v- activity hobbies +
Gitarre: fc thing - +
Party: fc activity - +
Idee: fc thing - +
spazieren gehen: v- activity hobbies
laufen: v- activity hobbies
glauben: v-t action thinking
dass: x - link +
interessant: a quality opinions +
langweilig: a quality opinions
lustig: a quality opinions
Spaß: mu - -
frei: a - - +
Zeit: fu thing -
gern: x - -
Freund: mc person friends +
Freundin: fc person friends +
Nachbar: mc person friends +
Person: fc person people +
Leute: pp person people
Name: mc thing - +
nett: a quality opinions
freundlich: a quality opinions +
kennen: v-t - -
wissen: v- - -
anrufen: v- task -
vermissen: v- - - +
besuchen: v-t activity -
einladen: v-t task -
treffen: v-t action -
geben: v-t - giving +
zeigen: v-t - giving
Nachricht: fc thing -
jemand: x - -
niemand: x - -
kein Problem: x - - +
Bescheid sagen: v- - -
Kleidung: fp thing clothes +
Hemd: nc thing clothes
T-Shirt: nc thing clothes +
Pullover: mc thing clothes +
Hose: fp thing clothes
Kleid: nc thing clothes
Rock: mc thing clothes
Jacke: fc thing clothes +
Mantel: mc thing clothes
Schuh: mc thing clothes +
Mütze: fc thing clothes
Größe: fc thing -
Farbe: fc thing -
schwarz: a quality colors
weiß: a quality colors +
rot: a quality colors +
blau: a quality colors +
grün: a quality colors +
teuer: a quality price
billig: a quality price
Favorit: mc - - +
dieser: x - -
ihn: x - pronouns
tragen: v-t action -
anprobieren: v- - -
passen: v- - -
gefallen: v- - -
hübsch: a quality looks
hässlich: a quality looks
Wetter: nu thing weather +
Vorhersage: fc thing weather
Sonne: fc thing weather +
Regen: mu thing weather +
regnen: v- - - +
Schnee: mu thing weather +
schneien: v- - - +
Wind: mu thing weather +
Wolke: fc thing weather
Regenschirm: mc thing -
kalt: a quality temperature +
warm: a quality temperature +
heiß: a quality temperature +
sonnig: a - - +
windig: a - - +
Hunger: mu - - +
Durst: mu - -
Temperatur: fu thing weather +
Grad: mc - - +
Frühling: ma time seasons
Sommer: ma time seasons +
Herbst: ma time seasons
Winter: ma time seasons +
mir: x - pronouns
schlecht: a quality opinions
so: x - - +
aufwachen: v- action routine +
aufstehen: v- action routine
sich waschen: v- action routine +
duschen: v- action routine
sich anziehen: v- action routine
sich beeilen: v- action -
sich ausruhen: v- action routine
sich hinlegen: v- action routine
schlafen: v- action routine +
einschlafen: v- action routine +
frühstücken: v- task meals
Frühstück: nu food meals
Mittagessen: nu food meals
Abendessen: nu food meals
einkaufen: v- task buy
aufräumen: v- task -
ausgehen: v- action coming +
zurückkommen: v- action coming
fernsehen: v- activity -
anfangen: v- task startstop
Stunde: fc time spans
Minute: fc time spans +
früh: x - -
spät: x - -
zuerst: x - -
jeden Tag: x - frequency
immer: x - frequency
manchmal: x - frequency
nie: x - frequency
Rezept: nc thing - +
Suppe: fc food foods +
Zwiebel: fc food foods
Knoblauch: mu food foods
Salz: nu food foods +
Pfeffer: mu food foods +
Öl: nu food foods +
Nuss: fc food foods +
Garnele: fc food foods
Topf: mc thing kitchen
Pfanne: fc thing kitchen +
Messer: nc thing kitchen
Gabel: fc thing kitchen
Löffel: mc thing kitchen
Teller: mc thing kitchen
Glas: nc thing kitchen +
schneiden: v-t task cooking
dazugeben: v-t task cooking
mischen: v-t task cooking +
backen: v- task cooking +
probieren: v-t task - +
aufmachen: v-t action openclose
zumachen: v-t action openclose
lecker: a quality -
scharf: a quality - +
Lust haben: v- - -
allergisch: a - - +
rauchen: v- action -
man: x - pronouns
dürfen: v- - modal
Zug: mc thing vehicles
Bus: mc thing vehicles +
Fahrrad: nc thing vehicles
Flugzeug: nc thing vehicles
Taxi: nc thing vehicles +
Straßenbahn: fc thing vehicles
Fahrkarte: fc thing -
Haltestelle: fc place stations
Gleis: nc place stations
Flughafen: mc place stations
reisen: v- activity -
einsteigen: v- action onoff
aussteigen: v- action onoff
umsteigen: v- action onoff
dauern: v- - -
vergessen: v-t action - +
sparen: v- task -
Weg: mc place - +
Hilfe: fu thing - +
Sitzplatz: mc thing -
für: x - preposition +
bis: x - preposition
Vorsicht: x - -
außer Betrieb: x - -
Rauchen verboten: x - -
Urlaub: mu activity -
Hotel: nc place - +
Reservierung: fc thing - +
Koffer: mc thing -
Pass: mc thing - +
Meer: nc place nature
Strand: mc place nature
Insel: fc place nature +
Berg: mc place nature
See: mc place nature
Schloss: nc place -
Aussicht: fc thing -
Tourist: mc person - +
im Ausland: x - -
Reise: fc activity -
schön: a quality looks
berühmt: a quality -
schon mal: x - -
verbringen: v- - -
bleiben: v- action -
am besten: x - compare +
Berlin: na place - +
München: na place -
Wien: na place -
Körper: mc thing body
Kopf: mc thing body
Arm: mc thing body +
Hand: fc thing body +
Bein: nc thing body
Fuß: mc thing body +
Auge: nc thing body
Ohr: nc thing body +
Bauch: mc thing body
Rücken: mc thing body
Zahn: mc thing body
Hals: mc thing body
wehtun: v- - -
krank: a feeling states
gesund: a feeling states
Fieber: nu thing illness +
Erkältung: fc thing illness
Grippe: fu thing illness
Husten: mu thing illness
Medikament: nc thing - +
Tablette: fc thing - +
Termin: mc thing -
seit: x - preposition
sich fühlen: v- - - +
sollen: v- - modal
besser: x - compare +
gute Besserung: x - -
Tier: nc thing animals
Vogel: mc thing animals
Pferd: nc thing animals
Kuh: fc thing animals +
Bär: mc thing animals +
Schlange: fc thing animals
Spinne: fc thing animals
Mücke: fc thing animals
Maus: fc thing animals +
Wald: mc place nature
Baum: mc thing nature
Blume: fc thing nature
Pflanze: fc thing nature +
Fluss: mc place nature
Feld: nc place nature +
Dorf: nc place -
Garten: mc place - +
Erde: fu thing nature +
Himmel: mc thing nature
wild: a quality - +
Angst: fu thing - +
hassen: v-t - - +
glücklich: a feeling states
traurig: a feeling states
wütend: a feeling states
ruhig: a feeling states
müde: a feeling states
nervös: a feeling states +
aufgeregt: a feeling states
gestresst: a feeling states +
zufrieden: a feeling states
stolz: a feeling states
sich Sorgen machen: v- - -
sich freuen: v- - -
weinen: v- action -
lachen: v- action - +
Gefühl: nc thing -
Laune: fc thing -
Freude: fu thing -
Problem: nc thing - +
es tut mir leid: x - -
warum: x - question
weil: x - link
obwohl: x - link
jung: a quality looks +
dick: a quality looks +
schlank: a quality looks
gut aussehend: a quality looks
Haar: nu thing body +
Gesicht: nc thing body
Bart: mc thing body +
Brille: fp thing -
klug: a quality opinions
ernst: a quality opinions
schüchtern: a quality opinions
höflich: a quality opinions
stark: a quality -
schwach: a quality - +
aussehen: v- - -
vertrauen: v- - -
Charakter: mu thing - +
Alter: nu thing -
ähnlich: a - -
als: x - compare
mehr: x - compare +
weniger: x - compare
lieber: x - compare
Geschichte: fc thing -
früher: x - whenwords
während: x - link
danach: x - whenwords
plötzlich: x - -
am Anfang: x - -
endlich: x - -
leider: x - -
zum Glück: x - -
passieren: v- - -
verlieren: v-t action losefind +
finden: v-t action losefind +
stehlen: v-t action - +
sagen: v-t action say +
erzählen: v- - say
fragen: v- task say
hinfallen: v- action - +
weglaufen: v- action -
kaputt: a quality -
laut: a quality - +
fast: x - -
Dieb: mc person - +
Polizei: fg person - +
Geburtstag: mc time -
Weihnachten: na time -
Silvester: na time -
Ostern: na time - +
Hochzeit: fc activity -
Geschenk: nc thing -
Gast: mc person - +
feiern: v- activity -
wünschen: v-t - - +
schenken: v- - giving
hoffen: v- - - +
mitkommen: v- action coming
Spaß haben: v- action -
Kerze: fc thing -
Luftballon: mc thing - +
Weihnachtsbaum: mc thing -
Gesundheit: fu thing -
Glück: nu thing - +
Erfolg: mu thing -
Liebe: fu thing - +
Frieden: mu thing -
dir: x - pronouns
herzlichen Glückwunsch: x - -
alles Gute zum Geburtstag: x - -
frohe Weihnachten: x - -
Prost: x - -
Plan: mc thing - +
Zukunft: fu thing -
nächste: a - - +
vielleicht: x - -
sicher: a - -
wenn: x - link +
werden: v- - -
träumen: v- - - +
Traum: mc thing - +
denken: v- action thinking +
entscheiden: v- task -
vorhaben: v- - -
ändern: v-t task -
umziehen: v- action -
heiraten: v- action -
kündigen: v- action -
schaffen: v-t task -
versuchen: v-t task -
Welt: fc thing - +
Leben: nc thing - +
bald: x - whenwords
eines Tages: x - whenwords
Sprache: fc thing -
auf Deutsch: x - -
Kurs: mc activity - +
Wort: nc thing - +
Satz: mc thing -
Frage: fc thing -
Antwort: fc thing - +
Fehler: mc thing -
Beispiel: nc thing -
Wörterbuch: nc thing -
Grammatik: fu thing - +
verstehen: v- action thinking +
sich erinnern: v- action thinking
wiederholen: v-t task -
erklären: v-t task -
übersetzen: v-t task -
unterrichten: v- task -
antworten: v- task say +
bedeuten: v- - -
üben: v- task -
langsam: x - -
noch einmal: x - -
richtig: a quality - +
falsch: a quality - +
`;

/** Each course word's facts, by its entry. */
export const GERMAN_WORD_FACTS: ReadonlyMap<string, WordFacts> = wordFactsOf(TABLE);
