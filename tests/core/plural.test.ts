import { describe, expect, it } from 'vitest';
import { pluralByRule, regularPlural } from '../../src/core/plural';

const each = (language: string, pairs: Record<string, string | undefined>) =>
  expect(Object.fromEntries(Object.keys(pairs).map((w) => [w, regularPlural(language, w)]))).toEqual(pairs);

describe("a noun's plural by rule", () => {
  it('adds s after a vowel and es after a consonant in Spanish', () => {
    each('es', { café: 'cafés', mesa: 'mesas', mamá: 'mamás', menú: 'menús', taxi: 'taxis', pan: 'panes', hotel: 'hoteles', ciudad: 'ciudades', reloj: 'relojes', sándwich: 'sándwiches', suéter: 'suéteres', ley: 'leyes', árbol: 'árboles' });
  });

  it('moves the accent as the added syllable asks', () => {
    each('es', { canción: 'canciones', jardín: 'jardines', autobús: 'autobuses', país: 'países', maíz: 'maíces', baúl: 'baúles', joven: 'jóvenes', examen: 'exámenes', imagen: 'imágenes', orden: 'órdenes', lápiz: 'lápices', luz: 'luces', mes: 'meses' });
  });

  it('leaves a word whose last syllable is an unstressed -s as it is', () => {
    each('es', { lunes: 'lunes', paraguas: 'paraguas', crisis: 'crisis' });
  });

  it('writes French plurals, -eau and -al and the ones that already end in s among them', () => {
    each('fr', { pomme: 'pommes', gâteau: 'gâteaux', jeu: 'jeux', journal: 'journaux', festival: 'festivals', bras: 'bras', prix: 'prix', genou: 'genoux', clou: 'clous', œil: 'yeux', travail: 'travaux', détail: 'détails', 'grand-mère': 'grands-mères' });
  });

  it('changes the first word of a phrase joined by de, and gives nothing for one it cannot read', () => {
    each('es', { 'estación de tren': 'estaciones de tren', 'tarjeta de crédito': 'tarjetas de crédito', 'pelota roja': undefined });
    each('fr', { 'pomme de terre': 'pommes de terre', "salle d'attente": "salles d'attente", 'petit déjeuner': 'petits déjeuners', 'carte postale': undefined });
  });

  it('is only for the languages whose notes have no Plural line', () => {
    expect(['es', 'fr', 'de', 'el', 'nb', 'pl'].filter(pluralByRule)).toEqual(['es', 'fr']);
    expect(regularPlural('de', 'Hund')).toBeUndefined();
  });
});
