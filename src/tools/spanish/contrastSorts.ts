import { plainSentences as m } from '../contrastBuild';
import type { SortMeanings } from '../contrastSort';

/**
 * The meanings Spanish's Which word fits sets are sorted by (src/tools/contrastSort.ts says how to write one). Hand-written; a
 * Spanish speaker's check is worth more than the tests. One for lo or la names the Spanish noun, whose gender decides it, and never
 * a man seen or known, who is "le" to much of Spain.
 */
export const SPANISH_SORTS: SortMeanings = {
  'es-be': m([
    ['Ana _ mi prima.', 0, 'Ana is my cousin.', 'es'],
    ['Este vino _ de Chile.', 0, 'This wine is from Chile.', 'es'],
    ['¿Qué hora _?', 0, 'What time is it?', 'es'],
    ['El concierto _ en el parque.', 0, 'The concert is in the park.', 'es'],
    ['Las llaves _ en la mesa.', 1, 'The keys are on the table.', 'están'],
    ['El café ya _ frío.', 1, 'The coffee is cold already.', 'está'],
    ['Los niños _ durmiendo.', 1, 'The kids are sleeping.', 'están'],
    ['Mi padre _ enfermo.', 1, 'My dad is sick.', 'está'],
  ]),
  'es-for': m([
    ['El tren pasa _ Madrid.', 0, 'The train goes through Madrid.'],
    ['Cancelaron el partido _ la lluvia.', 0, 'They canceled the game because of the rain.'],
    ['Vendió la moto _ mil euros.', 0, 'He sold the motorcycle for a thousand euros.'],
    ['Me mandó las fotos _ correo.', 0, 'She sent me the photos by email.'],
    ['Estas flores son _ mi madre.', 1, 'These flowers are for my mom.'],
    ['Usa gafas _ leer.', 1, 'She wears glasses to read.'],
    ['Tiene que estar listo _ el viernes.', 1, 'It has to be ready by Friday.'],
    ['Mañana salimos _ Sevilla.', 1, 'Tomorrow we leave for Seville.'],
  ]),
  'es-past': m([
    ['Anoche _ una pizza.', 0, 'Last night we ate a pizza.', 'comimos'],
    ['Mi abuela _ en 1950.', 0, 'My grandmother was born in 1950.', 'nació'],
    ['Ayer _ el teléfono dos veces.', 0, 'The phone rang twice yesterday.', 'sonó'],
    ['De pronto se _ la luz.', 0, 'Suddenly the light went out.', 'apagó'],
    ['Mi abuela _ muy alta.', 1, 'My grandmother was very tall.', 'era'],
    ['Cada verano _ a la playa.', 1, 'Every summer we used to go to the beach.', 'íbamos'],
    ['Cuando llamaste, yo _.', 1, 'When you called, I was sleeping.', 'dormía'],
    ['Aquella noche _ mucho frío.', 1, 'It was very cold that night.', 'hacía'],
  ]),
  'es-object': m([
    ['¿El coche? Ya _ vendí.', 0, 'The car (el coche)? I already sold it.'],
    ['El vino _ compró Luis.', 0, 'Luis bought the wine (el vino).'],
    ['¿El pan? _ hice yo.', 0, 'The bread (el pan)? I made it.', 'Lo'],
    ['¿La puerta? Ya _ cerré.', 1, 'The door (la puerta)? I already closed it.'],
    ['La cena _ hizo mi padre.', 1, 'My dad made dinner (la cena).'],
    ['¿Marta? _ vi ayer.', 1, 'Marta? I saw her yesterday.', 'La'],
    ['_ mandé una carta a Luis.', 2, 'I sent Luis a letter.', 'Le'],
    ['¿Qué _ regalaste a tu hermana?', 2, 'What did you give your sister?'],
    ['_ enseñé las fotos a mi jefe.', 2, 'I showed my boss the photos.', 'Le'],
  ]),
};
