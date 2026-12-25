import { wordFactsOf, type WordFacts } from './words';

/** What the learner simulation has to know of the French course's words, a line a word as words.ts writes Polish's. */
const TABLE = `
bonjour: x - greetings
bonsoir: x - greetings
salut: x - greetings
au revoir: x - greetings
à plus tard: x - greetings
s'il vous plaît: x - -
merci: x - - +
de rien: x - -
je ne comprends pas: x - -
vous pouvez répéter ?: x - -
excusez-moi: x - -
pardon: x - - +
enchanté: x - greetings
comment allez-vous ?: x - greetings
oui: x - -
non: x - - +
je m'appelle: x - -
vous venez d'où ?: x question -
être: v- - be
venir: v- action coming
de: x - preposition
je: x - pronouns
tu: x - pronouns
vous: x - pronouns
parler: v- action say
lire: v- action hobbies
écrire: v- action hobbies
écouter: v- action hobbies
étudier: v- action hobbies +
chanter: v- action hobbies
monsieur: mc person greetings +
madame: fc person greetings +
français: mu - - +
anglais: mu - - +
bien: x - -
beaucoup: x - -
aussi: x - -
et: x - link
étudiant: mc person - +
France: fa place - +
États-Unis: pa place - +
Canada: ma place - +
Angleterre: fa place - +
famille: fg person family +
maman: fc person family +
papa: mc person family +
parents: pp person family +
sœur: fc person family
frère: mc person family
grand-mère: fc person family +
grand-père: mc person family +
fille: fc person family
fils: mc person family
femme: fc person family
mari: mc person family
garçon: mc person people
enfant: mc person people +
bébé: mc person people +
tante: fc person family +
oncle: mc person family +
cousin: mc person family +
avoir: v-t - -
mon: x - possessive +
ton: x - possessive
son: x - possessive
notre: x - possessive
votre: x - possessive
il: x - pronouns
elle: x - pronouns
photo: fc thing - +
livre: mc thing -
téléphone: mc thing - +
maison: fc place rooms
qui: x - question
quoi: x - question
mais: x - link
ensemble: x - -
tu as quel âge ?: x - -
chien: mc thing pets
chat: mc thing pets +
café: mu food drinks +
thé: mu food drinks +
eau: fu food drinks
lait: mu food drinks
jus: mu food drinks +
bière: fu food drinks +
vin: mu food drinks +
soda: mu food drinks +
gâteau: mc food -
biscuit: mc food - +
croissant: mc food - +
sandwich: mc food - +
salade: fc food - +
glace: fu food -
sucre: mu food - +
restaurant: mc place - +
serveur: mc person - +
aimer: v-t - -
vouloir: v-t - -
manger: v- task eat
boire: v- task eat
prendre: v-t task -
commander: v-t task -
payer: v- task - +
pouvoir: v- - modal
addition: fc thing -
carte: fc thing - +
espèces: pu thing -
quelque chose: x - -
rien d'autre: x - -
à emporter: x - -
bon appétit: x - - +
avec: x - preposition
magasin: mc place shops
marché: mc place shops +
supermarché: mc place shops +
boulangerie: fc place shops
pain: mu food foods
fromage: mu food foods
beurre: mu food foods +
œuf: mc food foods
viande: fu food foods
poulet: mu food foods
poisson: mu food foods
pomme de terre: fc food foods
riz: mu food foods +
pomme: fc food foods
orange: fc food foods +
banane: fc food foods +
citron: mc food foods
tomate: fc food foods +
carotte: fc food foods +
légume: mc food foods
fruit: mc food foods +
acheter: v-t task buy
vendre: v-t task buy
chercher: v- - -
avoir besoin de: v- - -
combien: x - question
coûter: v- - - +
euro: mc - - +
kilo: mc - - +
sac: mc thing - +
bouteille: fc thing - +
il y a: x - -
ici: x - where
un: x - numbers
deux: x - numbers
trois: x - numbers +
quatre: x - numbers
cinq: x - numbers
dix: x - numbers
cent: x - numbers +
sans: x - preposition
argent: mu thing -
appartement: mc place rooms +
pièce: fc place rooms
cuisine: fc place rooms +
salle de bain: fc place rooms
chambre: fc place rooms
salon: mc place rooms
table: fc thing furniture +
chaise: fc thing furniture +
lit: mc thing furniture
canapé: mc thing furniture
placard: mc thing furniture
tiroir: mc thing furniture
frigo: mc thing furniture +
lampe: fc thing furniture +
fenêtre: fc thing furniture
porte: fc thing furniture
mur: mc thing furniture
sol: mc - -
télé: fc thing furniture +
clé: fc thing -
habiter: v- - -
dans: x - preposition
sur: x - where
sous: x - where
là-bas: x - where
où: x - question
nouveau: a quality -
vieux: a quality -
grand: a quality size +
petit: a quality size
lundi: ma time weekdays
mardi: ma time weekdays
mercredi: ma time weekdays
jeudi: ma time weekdays
vendredi: ma time weekdays
samedi: ma time weekdays
dimanche: ma time weekdays
jour: mc time spans
semaine: fc time spans
mois: mc time spans
année: fc time spans
week-end: mc time spans +
aujourd'hui: x - whenwords
demain: x - whenwords
hier: x - whenwords
maintenant: x - whenwords
déjà: x - -
matin: mc time dayparts
après-midi: mc time dayparts
soir: mc time dayparts
nuit: fc time dayparts
quand: x - question
tard: x - -
faire: v-t action -
arriver: v- action coming +
sortir: v- action coming
travailler: v- activity -
cuisiner: v- activity cooking
dernier: a - -
après: x - whenwords
ils: x - pronouns
nous: x - pronouns
ville: fc place town
rue: fc place town
place: fc place town +
centre-ville: mc place town +
parc: mc place town +
école: fc place town
musée: mc place town +
hôpital: mc place town +
banque: fc place town +
poste: fc place town +
église: fc place town
gare: fc place town
pharmacie: fc place town +
métro: mc thing vehicles +
voiture: fc thing vehicles
aller: v- action going
marcher: v- action going +
tourner: v- action - +
tout droit: x - directions
à droite: x - directions
à gauche: x - directions
coin: mc place -
loin: x - directions
près: x - directions
à côté de: x - directions
à: x - preposition
entrée: fc place inout +
sortie: fc place inout
poussez: x - pushpull
tirez: x - pushpull
travail: mu activity -
professeur: mc person jobs +
médecin: mc person jobs +
ingénieur: mc person jobs +
chef: mc person jobs +
bureau: mc place -
usine: fc place -
entreprise: fc place - +
collègue: mc person friends +
ordinateur: mc thing -
réunion: fc activity - +
devoirs: pu thing -
projet: mc thing - +
client: mc person jobs +
mail: mc thing - +
devoir: v- - modal
gagner: v- action -
aider: v- task - +
attendre: v- action -
finir: v-t task startstop +
commencer: v- task startstop +
occupé: a feeling - +
encore: x - -
difficile: a quality opinions +
facile: a quality opinions
d'habitude: x - frequency +
est-ce que: x - -
musique: fu thing - +
concert: mc activity - +
cinéma: mc place town +
film: mc thing - +
voir: v-t activity hobbies
regarder: v-t activity hobbies
jeu: mc activity -
jouer: v- action hobbies
sport: mu activity - +
foot: mu activity -
piscine: fc place -
nager: v- activity hobbies
danser: v- activity hobbies +
chanson: fc thing -
guitare: fc thing - +
fête: fc activity -
idée: fc thing - +
se promener: v- activity hobbies
courir: v- activity hobbies
penser: v- action thinking
que: x - link
on: x - pronouns
souvent: x - frequency
tous les jours: x - frequency
intéressant: a quality opinions +
ennuyeux: a quality opinions
amusant: a quality opinions +
libre: a - -
temps: mu thing -
ami: mc person friends
amie: fc person friends
copain: mc person friends
copine: fc person friends
voisin: mc person friends
personne: fc person people +
gens: pp person people
homme: mc person people
nom: mc thing - +
prénom: mc thing -
gentil: a quality opinions
sympa: a quality opinions
connaître: v-t - -
savoir: v- - -
appeler: v- task -
rencontrer: v-t -  -
manquer: v- - -
inviter: v-t task - +
donner: v-t - giving
montrer: v-t - giving
message: mc thing - +
quelqu'un: x - -
pas de problème: x - - +
prévenir: v- - -
chez: x - preposition
y: x - where
vêtements: pp thing clothes
chemise: fc thing clothes
t-shirt: mc thing clothes +
pull: mc thing clothes +
pantalon: mp thing clothes +
robe: fc thing clothes
jupe: fc thing clothes
veste: fc thing clothes
manteau: mc thing clothes
chaussure: fc thing clothes
chapeau: mc thing clothes
taille: fc thing -
couleur: fc thing - +
noir: a quality colors
blanc: a quality colors
rouge: a quality colors
bleu: a quality colors +
vert: a quality colors
cher: a quality price
bon marché: x - price
préféré: a - - +
ce: x - -
ça: x - -
porter: v-t action -
essayer: v-t task -
trop: x - -
joli: a quality looks
moche: a quality looks
beau: a quality looks
météo: fu thing weather +
soleil: mc thing weather
pluie: fu thing weather
pleuvoir: v- - -
neige: fu thing weather
neiger: v- - -
vent: mu thing weather
nuage: mc thing weather
orage: mc thing weather
parapluie: mc thing -
froid: mu - temperature
chaud: mu - temperature
faim: fu - -
soif: fu - -
sommeil: mu - -
température: fu thing weather +
degré: mc - - +
printemps: mc time seasons
été: mc time seasons
automne: mc time seasons +
hiver: mc time seasons
bon: a quality opinions
mauvais: a quality opinions
il fait: x - -
tellement: x - -
se réveiller: v- action routine
se lever: v- action routine
se doucher: v- action routine
s'habiller: v- action routine
se coucher: v- action routine
s'endormir: v- action routine
se reposer: v- action routine
partir: v- action coming
dormir: v- action routine
rentrer: v- action coming
petit déjeuner: mu food meals
déjeuner: mu food meals
dîner: mu food meals +
heure: fc time spans +
minute: fc time spans +
tôt: x - -
d'abord: x - -
ensuite: x - whenwords
toujours: x - frequency
parfois: x - frequency
jamais: x - frequency
nettoyer: v-t task -
ranger: v- task -
recette: fc thing - +
soupe: fc food foods +
oignon: mc food foods +
ail: mu food foods
sel: mu food foods
poivre: mu food foods +
huile: fu food foods
noix: fc food foods
crevette: fc food foods
fraise: fc food foods
casserole: fc thing kitchen
poêle: fc thing kitchen
couteau: mc thing kitchen
cuillère: fc thing kitchen
fourchette: fc thing kitchen +
assiette: fc thing kitchen
verre: mc thing kitchen
couper: v-t task cooking
ajouter: v-t task cooking
mélanger: v-t task cooking
goûter: v-t task -
ouvrir: v-t action openclose
fermer: v-t action openclose
délicieux: a quality - +
épicé: a quality - +
il faut: x - -
en: x - -
avoir envie de: v- - -
allergie: fc thing - +
fumer: v- action - +
train: mc thing vehicles +
bus: mc thing vehicles +
vélo: mc thing vehicles +
avion: mc thing vehicles +
taxi: mc thing vehicles +
bateau: mc thing vehicles
billet: mc thing -
arrêt: mc place stations +
quai: mc place stations
aéroport: mc place stations +
voyager: v- activity - +
monter: v- action onoff
descendre: v- action onoff +
conduire: v- action going
oublier: v-t action -
économiser: v- task - +
chemin: mc place -
aide: fu thing - +
siège: mc thing -
pour: x - preposition
par: x - preposition
en retard: x - -
attention: x - - +
hors service: x - -
défense de fumer: x - -
vacances: pp activity - +
hôtel: mc place - +
réservation: fc thing - +
valise: fc thing -
passeport: mc thing - +
mer: fc place nature
plage: fc place nature
île: fc place nature +
montagne: fc place nature +
lac: mc place nature +
château: mc place -
vue: fc thing - +
touriste: mc person - +
étranger: mc person - +
voyage: mc activity - +
magnifique: a quality looks +
célèbre: a quality -
rester: v- action -
revenir: v- action coming
passer: v- - - +
plus: x - compare
Paris: ma place - +
Lyon: ma place - +
corps: mc thing body
tête: fc thing body
bras: mc thing body
main: fc thing body
jambe: fc thing body
pied: mc thing body
œil: mc thing body
oreille: fc thing body
ventre: mc thing body
dos: mc thing body
dent: fc thing body +
gorge: fc thing body
avoir mal: v- - -
malade: a feeling states
en forme: x - -
fièvre: fu thing illness +
rhume: mc thing illness
grippe: fu thing illness +
tousser: v- action -
médicament: mc thing - +
comprimé: mc thing -
rendez-vous: mc thing - +
depuis: x - preposition
se sentir: v- - -
mieux: x - compare
au secours !: x - -
animal: mc thing animals +
oiseau: mc thing animals
cheval: mc thing animals
vache: fc thing animals
ours: mc thing animals
serpent: mc thing animals +
araignée: fc thing animals
moustique: mc thing animals +
souris: fc thing animals
forêt: fc place nature +
arbre: mc thing nature
fleur: fc thing nature +
plante: fc thing nature +
rivière: fc place nature +
campagne: fc place nature
village: mc place - +
jardin: mc place - +
terre: fu thing nature
ciel: mc thing nature
sauvage: a quality - +
peur: fu thing -
détester: v-t - - +
content: a feeling states +
triste: a feeling states
en colère: x - states
calme: a feeling states +
fatigué: a feeling states +
inquiet: a feeling states
stressé: a feeling states +
déçu: a feeling states
fier: a feeling states
seul: a feeling -
s'inquiéter: v- - -
pleurer: v- action -
rire: v- action -
sentiment: mc thing - +
humeur: fc thing - +
joie: fu thing - +
problème: mc thing - +
désolé: x - -
pourquoi: x - question
parce que: x - link
très: x - -
jeune: a quality looks
âgé: a quality looks +
gros: a quality looks
mince: a quality looks
cheveux: pu thing body
visage: mc thing body
barbe: fc thing body +
lunettes: pp thing -
intelligent: a quality opinions +
sérieux: a quality opinions +
timide: a quality opinions +
drôle: a quality opinions
fort: a quality -
patient: a quality opinions +
paresseux: a quality opinions
ressembler: v- - - +
faire confiance: v- - -
caractère: mu thing - +
âge: mu thing - +
pareil: a - -
moins: x - compare
célibataire: a - -
histoire: fc thing - +
avant: x - whenwords
pendant que: x - link
alors: x - whenwords
tout à coup: x - -
au début: x - -
enfin: x - -
malheureusement: x - -
heureusement: x - -
arrêter: v-t task startstop +
perdre: v-t action losefind
trouver: v-t action losefind
entendre: v-t action senses
dire: v-t action say
raconter: v- - say
demander: v- task say
casser: v-t action -
tomber: v- action -
se passer: v- - -
presque: x - -
voleur: mc person -
police: fg person - +
anniversaire: mc time - +
Noël: ma time - +
Nouvel An: ma time -
Pâques: pa time -
mariage: mc activity - +
cadeau: mc thing -
invité: mc person - +
fêter: v-t activity -
souhaiter: v-t - -
espérer: v- - -
s'amuser: v- action - +
bougie: fc thing -
ballon: mc thing - +
santé: fu thing -
bonheur: mu thing -
chance: fu thing - +
amour: mu thing - +
réussite: fu thing -
courage: mu thing - +
paix: fu thing - +
félicitations: x - -
bon anniversaire: x - -
joyeux Noël: x - -
plan: mc thing - +
avenir: mu thing -
prochain: a - -
peut-être: x - -
sûr: a - - +
si: x - link
rêver: v- - -
réfléchir: v- action thinking
décider: v- task - +
préférer: v-t - - +
changer: v-t task - +
déménager: v- action -
se marier: v- action - +
apprendre: v- task -
réussir: v- task -
compter: v- task - +
monde: mc thing -
vie: fc thing -
bientôt: x - whenwords
un jour: x - whenwords
langue: fc thing - +
en français: x - -
cours: mc activity - +
mot: mc thing -
phrase: fc thing - +
question: fc thing - +
réponse: fc thing - +
erreur: fc thing - +
exemple: mc thing - +
dictionnaire: mc thing - +
comprendre: v- action thinking +
se souvenir: v- - thinking
répéter: v-t task - +
expliquer: v-t task - +
traduire: v-t task -
enseigner: v- task -
répondre: v- task say +
vouloir dire: v- - -
lentement: x - -
encore une fois: x - -
correct: a quality - +
`;

/** Each course word's facts, by its entry. */
export const FRENCH_WORD_FACTS: ReadonlyMap<string, WordFacts> = wordFactsOf(TABLE);
