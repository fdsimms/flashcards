import { wordFactsOf, type WordFacts } from './words';

/** What the learner simulation has to know of the Spanish course's words, a line a word as words.ts writes Polish's. */
const TABLE = `
hola: x - greetings
buenos días: x - greetings
buenas tardes: x - greetings
buenas noches: x - greetings
adiós: x - greetings
hasta luego: x - greetings
por favor: x - -
gracias: x - -
de nada: x - -
no entiendo: x - -
¿me lo repite?: x - -
disculpe: x - -
mucho gusto: x - greetings
¿cómo está?: x - greetings
sí: x - -
no: x - - +
me llamo: x - -
¿de dónde es?: x question -
ser: v- - be
de: x - preposition
yo: x - pronouns
tú: x - pronouns
usted: x - pronouns
hablar: v- action say
leer: v- action hobbies
escribir: v- action hobbies
escuchar: v- action hobbies
estudiar: v- action hobbies +
cantar: v- action hobbies
español: mu - - +
inglés: mu - - +
bien: x - -
mucho: x - -
también: x - -
y: x - link
estudiante: mc person - +
México: ma place - +
España: fa place - +
Estados Unidos: ma place - +
Canadá: ma place - +
Inglaterra: fa place - +
familia: fg person family +
mamá: fc person family +
papá: mc person family +
padres: pp person family
hermana: fc person family
hermano: mc person family
abuela: fc person family
abuelo: mc person family
hija: fc person family
hijo: mc person family
esposa: fc person family
esposo: mc person family
niña: fc person people
niño: mc person people
bebé: mc person people +
tía: fc person family
tío: mc person family
primo: mc person family
tener: v-t - -
mi: x - possessive +
tu: x - possessive
su: x - possessive
nuestro: x - possessive
él: x - pronouns
ella: x - pronouns
querer: v-t - -
foto: fc thing - +
libro: mc thing -
teléfono: mc thing - +
casa: fc place rooms
quién: x - question
qué: x - question
pero: x - link
juntos: x - -
¿cuántos años tienes?: x - -
perro: mc thing pets
gato: mc thing pets +
café: mu food drinks +
té: mu food drinks +
agua: fu food drinks
leche: fu food drinks
jugo: mu food drinks +
cerveza: fu food drinks
vino: mu food drinks +
refresco: mu food drinks
pastel: mc food - +
galleta: fc food -
sándwich: mc food - +
ensalada: fc food - +
taco: mc food - +
helado: mu food -
azúcar: mu food - +
restaurante: mc place - +
mesero: mc person -
gustar: v- - -
comer: v- task eat
beber: v- task eat
tomar: v-t task -
pedir: v-t task -
pagar: v- task - +
poder: v- - modal
cuenta: fc thing -
tarjeta: fc thing - +
efectivo: mu thing -
menú: mc thing - +
algo: x - -
nada más: x - -
para llevar: x - -
buen provecho: x - -
con: x - preposition
tienda: fc place shops
mercado: mc place shops +
supermercado: mc place shops +
pan: mu food foods
queso: mu food foods
mantequilla: fu food foods
huevo: mc food foods
carne: fu food foods
pollo: mu food foods
pescado: mu food foods
papa: fc food foods +
arroz: mu food foods +
frijol: mc food foods
tortilla: fc food foods +
manzana: fc food foods
naranja: fc food foods +
plátano: mc food foods
limón: mc food foods +
tomate: mc food foods +
verdura: fc food foods
fruta: fu food foods +
comprar: v-t task buy
vender: v-t task buy
buscar: v- - -
necesitar: v-t - - +
cuánto: x - question
costar: v- - - +
peso: mc - - +
kilo: mc - - +
bolsa: fc thing -
botella: fc thing - +
hay: x - -
aquí: x - where
uno: x - numbers
dos: x - numbers
tres: x - numbers +
cuatro: x - numbers
cinco: x - numbers
diez: x - numbers
cien: x - numbers
sin: x - preposition
dinero: mu thing -
departamento: mc place rooms
cuarto: mc place rooms
cocina: fc place rooms
baño: mc place rooms
recámara: fc place rooms
sala: fc place rooms
mesa: fc thing furniture
silla: fc thing furniture
cama: fc thing furniture
sofá: mc thing furniture +
clóset: mc thing furniture +
cajón: mc thing furniture
refrigerador: mc thing furniture +
lámpara: fc thing furniture +
ventana: fc thing furniture
puerta: fc thing furniture
pared: fc thing furniture
piso: mc place -
televisión: fc thing furniture +
llave: fc thing -
estar: v- - be
vivir: v- - -
en: x - preposition
debajo: x - where
arriba: x - where
ahí: x - where
dónde: x - question
nuevo: a quality -
viejo: a quality -
grande: a quality size +
pequeño: a quality size
lunes: ma time weekdays
martes: ma time weekdays
miércoles: ma time weekdays
jueves: ma time weekdays
viernes: ma time weekdays
sábado: ma time weekdays
domingo: ma time weekdays
día: mc time spans
semana: fc time spans
mes: mc time spans
año: mc time spans
fin de semana: mc time spans
hoy: x - whenwords
mañana: x - whenwords
ayer: x - whenwords
ahora: x - whenwords
ya: x - -
tarde: fc time dayparts
noche: fc time dayparts
cuándo: x - question
hacer: v-t action -
llegar: v- action coming
salir: v- action coming
trabajar: v- activity -
cocinar: v- activity cooking
pasado: a - - +
después: x - whenwords
ellos: x - pronouns
nosotros: x - pronouns
ciudad: fc place town +
calle: fc place town
plaza: fc place town +
centro: mc place town +
parque: mc place town +
escuela: fc place town
museo: mc place town +
hospital: mc place town +
banco: mc place town +
correo: mc place town
iglesia: fc place town
estación: fc place town +
farmacia: fc place town +
metro: mc thing vehicles +
coche: mc thing vehicles
ir: v- action going
caminar: v- action going
derecho: x - directions
a la derecha: x - directions
a la izquierda: x - directions
dar vuelta: v- action -
esquina: fc place -
lejos: x - directions
cerca: x - directions
al lado: x - directions
a: x - preposition
entrada: fc place inout
salida: fc place inout
empuje: x - pushpull
jale: x - pushpull
trabajo: mu activity -
maestro: mc person jobs
doctor: mc person jobs +
ingeniero: mc person jobs +
jefe: mc person jobs +
oficina: fc place - +
fábrica: fc place -
empresa: fc place -
compañero: mc person friends +
computadora: fc thing - +
junta: fc activity -
tarea: fc thing -
proyecto: mc thing - +
cliente: mc person jobs +
correo electrónico: mc thing - +
ganar: v- action -
ayudar: v- task -
esperar: v- action -
terminar: v-t task startstop
empezar: v- task startstop
ocupado: a feeling - +
todavía: x - -
difícil: a quality opinions +
fácil: a quality opinions
normalmente: x - frequency +
música: fu thing - +
concierto: mc activity - +
cine: mc place town
película: fc thing -
ver: v-t activity hobbies
juego: mc activity -
jugar: v- action hobbies
deporte: mu activity -
futbol: mu activity - +
alberca: fc place -
nadar: v- activity hobbies
bailar: v- activity hobbies
canción: fc thing -
guitarra: fc thing - +
fiesta: fc activity -
idea: fc thing - +
pasear: v- activity hobbies
correr: v- activity hobbies
creer: v- action thinking
que: x - link
interesante: a quality opinions +
aburrido: a quality opinions
divertido: a quality opinions
libre: a - -
tiempo: mu thing -
amigo: mc person friends +
amiga: fc person friends +
novio: mc person friends
novia: fc person friends
vecino: mc person friends
persona: fc person people +
gente: fu person people
mujer: fc person people
hombre: mc person people
nombre: mc thing -
amable: a quality opinions
simpático: a quality opinions
conocer: v-t - -
saber: v- - -
llamar: v- task -
extrañar: v- - -
visitar: v-t activity - +
invitar: v-t task - +
dar: v-t - giving
mostrar: v-t - giving
mensaje: mc thing - +
alguien: x - -
nadie: x - -
no hay problema: x - - +
avisar: v- - -
ropa: fp thing clothes
camisa: fc thing clothes
camiseta: fc thing clothes
suéter: mc thing clothes +
pantalones: pp thing clothes +
vestido: mc thing clothes
falda: fc thing clothes
chamarra: fc thing clothes
abrigo: mc thing clothes
zapato: mc thing clothes
gorra: fc thing clothes
talla: fc thing -
color: mc thing - +
negro: a quality colors
blanco: a quality colors
rojo: a quality colors
azul: a quality colors
verde: a quality colors
caro: a quality price
barato: a quality price
favorito: a - - +
este: x - -
ese: x - -
llevar: v-t action -
probarse: v- - -
quedar: v- - -
demasiado: x - -
bonito: a quality looks
feo: a quality looks
clima: mu thing weather +
pronóstico: mc thing weather
sol: mc thing weather +
lluvia: fu thing weather
llover: v- - -
nieve: fu thing weather
nevar: v- - -
viento: mu thing weather
nube: fc thing weather
paraguas: mc thing -
frío: mu - temperature
calor: mu - temperature
hambre: fu - -
sed: fu - -
sueño: mu - -
temperatura: fu thing weather +
grado: mc - - +
primavera: fc time seasons
verano: mc time seasons
otoño: mc time seasons
invierno: mc time seasons
bueno: a quality opinions
malo: a quality opinions
hace: x - -
hoy en día: x - whenwords
despertarse: v- action routine
levantarse: v- action routine
bañarse: v- action routine
vestirse: v- action routine
acostarse: v- action routine
dormirse: v- action routine
irse: v- action coming
dormir: v- action routine
desayunar: v- task meals
desayuno: mu food meals
comida: fu food meals
cena: fu food meals
regresar: v- action coming
hora: fc time spans +
minuto: mc time spans +
temprano: x - -
primero: x - -
todos los días: x - frequency
siempre: x - frequency
a menudo: x - frequency
a veces: x - frequency
nunca: x - frequency
descansar: v- action routine
limpiar: v-t task -
receta: fc thing - +
sopa: fc food foods +
cebolla: fc food foods
ajo: mu food foods
sal: fu food foods +
pimienta: fu food foods
chile: mc food foods +
aceite: mu food foods
nuez: fc food foods
camarón: mc food foods
olla: fc thing kitchen
sartén: mc thing kitchen
cuchillo: mc thing kitchen
cuchara: fc thing kitchen
plato: mc thing kitchen +
vaso: mc thing kitchen +
cortar: v-t task cooking
agregar: v-t task cooking
mezclar: v-t task cooking
hornear: v- task cooking
probar: v-t task -
abrir: v-t action openclose
cerrar: v-t action openclose
rico: a quality -
picante: a quality -
antojarse: v- - -
alergia: fc thing - +
fumar: v- action - +
tren: mc thing vehicles +
autobús: mc thing vehicles +
bicicleta: fc thing vehicles +
avión: mc thing vehicles
taxi: mc thing vehicles +
boleto: mc thing -
parada: fc place stations
andén: mc place stations
aeropuerto: mc place stations +
viajar: v- activity -
subir: v- action onoff
bajar: v- action onoff
manejar: v- action going
tardar: v- - -
olvidar: v-t action -
ahorrar: v-t task -
camino: mc place -
ayuda: fu thing -
asiento: mc thing -
por: x - preposition
para: x - preposition
cuidado: x - -
fuera de servicio: x - -
prohibido fumar: x - -
vacaciones: pp activity - +
hotel: mc place - +
reservación: fc thing - +
maleta: fc thing -
pasaporte: mc thing - +
mar: mc place nature
playa: fc place nature
isla: fc place nature +
montaña: fc place nature +
lago: mc place nature +
pirámide: fc place - +
vista: fc thing - +
turista: mc person - +
extranjero: mc person -
viaje: mc activity -
hermoso: a quality looks
famoso: a quality - +
alguna vez: x - -
pasar: v- - -
quedarse: v- action -
más: x - compare
Oaxaca: fa place - +
Cancún: ma place - +
cuerpo: mc thing body
cabeza: fc thing body
brazo: mc thing body
mano: fc thing body
pierna: fc thing body
pie: mc thing body
ojo: mc thing body
oído: mc thing body
estómago: mc thing body +
espalda: fc thing body
diente: mc thing body +
garganta: fc thing body
doler: v- - -
enfermo: a feeling states
sano: a feeling states
fiebre: fu thing illness +
gripa: fu thing illness +
tos: fu thing illness
medicina: fu thing - +
pastilla: fc thing -
cita: fc thing -
desde: x - preposition
sentirse: v- - -
mejor: x - compare
¡auxilio!: x - -
animal: mc thing animals +
pájaro: mc thing animals
caballo: mc thing animals
vaca: fc thing animals
oso: mc thing animals
serpiente: fc thing animals +
araña: fc thing animals
mosquito: mc thing animals +
ratón: mc thing animals
bosque: mc place nature
árbol: mc thing nature
flor: fc thing nature +
planta: fc thing nature +
río: mc place nature +
campo: mc place nature
pueblo: mc place -
jardín: mc place - +
tierra: fu thing nature
cielo: mc thing nature
salvaje: a quality -
miedo: mu thing -
odiar: v-t - -
contento: a feeling states +
triste: a feeling states
enojado: a feeling states
tranquilo: a feeling states +
cansado: a feeling states
preocupado: a feeling states
nervioso: a feeling states +
emocionado: a feeling states
orgulloso: a feeling states
preocuparse: v- - -
llorar: v- action -
reír: v- action -
sentimiento: mc thing -
humor: mc thing - +
alegría: fu thing -
problema: mc thing - +
lo siento: x - -
por qué: x - question
porque: x - link
muy: x - -
alto: a quality looks
bajo: a quality looks
joven: a quality looks
gordo: a quality looks
delgado: a quality looks
guapo: a quality looks
pelo: mu thing body
cara: fc thing body
barba: fc thing body +
lentes: pp thing - +
inteligente: a quality opinions +
serio: a quality opinions +
tímido: a quality opinions +
fuerte: a quality -
parecer: v- - -
confiar: v- - -
carácter: mu thing - +
edad: fu thing -
parecido: a - -
menos: x - compare
mayor: a - compare +
menor: a - compare
historia: fc thing - +
antes: x - whenwords
mientras: x - link
entonces: x - whenwords
de repente: x - -
al principio: x - -
por fin: x - -
por desgracia: x - -
por suerte: x - -
acabar: v- - startstop
perder: v-t action losefind
encontrar: v-t action losefind
oír: v-t action senses
decir: v-t action say
contar: v- - say
preguntar: v- task say
romper: v-t action -
caerse: v- action -
último: a - -
casi: x - -
ladrón: mc person -
policía: fg person - +
cumpleaños: mc time -
Navidad: fa time -
Año Nuevo: ma time -
Pascua: fa time -
Día de Muertos: ma time -
boda: fc activity -
regalo: mc thing -
invitado: mc person - +
celebrar: v- activity - +
desear: v-t - -
venir: v- action coming
divertirse: v- action -
vela: fc thing -
globo: mc thing -
salud: fu thing -
felicidad: fu thing -
suerte: fu thing -
amor: mu thing - +
éxito: mu thing -
paz: fu thing - +
¡felicidades!: x - -
¡feliz cumpleaños!: x - -
¡feliz Navidad!: x - -
plan: mc thing - +
futuro: mu thing - +
próximo: a - -
quizás: x - -
seguro: a - - +
si: x - link
soñar: v- - -
pensar: v- action thinking
decidir: v- task - +
preferir: v-t - - +
cambiar: v-t task - +
mudarse: v- action -
casarse: v- action -
aprender: v- task -
lograr: v-t task -
intentar: v- task -
mundo: mc thing -
vida: fc thing -
pronto: x - whenwords
algún día: x - whenwords
idioma: mc thing - +
en español: x - -
clase: fc activity - +
palabra: fc thing -
oración: fc thing -
pregunta: fc thing -
respuesta: fc thing -
error: mc thing - +
ejemplo: mc thing - +
diccionario: mc thing - +
entender: v- action thinking
recordar: v-t action thinking
repetir: v-t task - +
explicar: v-t task - +
traducir: v-t task -
enseñar: v- task -
contestar: v- task say
significar: v- - -
despacio: x - -
otra vez: x - -
correcto: a quality - +
`;

/** Each course word's facts, by its entry. */
export const SPANISH_WORD_FACTS: ReadonlyMap<string, WordFacts> = wordFactsOf(TABLE);
