import { describe, expect, it } from 'vitest';
import { graded, inFormOf, pluralOf, presentParticiple, pastParticiple, simplePast } from '../../src/tools/englishVerbs';

describe('pastParticiple', () => {
  it('knows the irregular verbs a learner meets', () => {
    for (const [verb, participle] of [['eat', 'eaten'], ['drink', 'drunk'], ['buy', 'bought'], ['sleep', 'slept'], ['pay', 'paid'], ['go', 'gone'], ['do', 'done'], ['take', 'taken'], ['write', 'written'], ['read', 'read']]) {
      expect(pastParticiple(verb)).toBe(participle);
    }
  });
  it('knows "spit" is "spat" and the other irregular verbs that are easy to get wrong', () => {
    for (const [verb, past, participle] of [['spit', 'spat', 'spat'], ['hide', 'hid', 'hidden'], ['shake', 'shook', 'shaken'], ['bite', 'bit', 'bitten'], ['fly', 'flew', 'flown'], ['hurt', 'hurt', 'hurt'], ['dig', 'dug', 'dug']]) {
      expect(simplePast(verb)).toBe(past);
      expect(pastParticiple(verb)).toBe(participle);
    }
  });
  it('follows the regular rules', () => {
    for (const [verb, participle] of [['wait', 'waited'], ['open', 'opened'], ['order', 'ordered'], ['arrive', 'arrived'], ['study', 'studied'], ['stay', 'stayed'], ['stop', 'stopped'], ['plan', 'planned'], ['book', 'booked'], ['check', 'checked'], ['work', 'worked'], ['park', 'parked'], ['print', 'printed']]) {
      expect(pastParticiple(verb)).toBe(participle);
    }
  });
  it('doubles the last letter of a short verb and of the longer ones stressed there, and drops the e of -ue before -ing', () => {
    for (const [verb, participle, gerund] of [['scrub', 'scrubbed', 'scrubbing'], ['submit', 'submitted', 'submitting'], ['transfer', 'transferred', 'transferring'], ['control', 'controlled', 'controlling'], ['babysit', 'babysat', 'babysitting'], ['split', 'split', 'splitting'], ['quit', 'quit', 'quitting'], ['argue', 'argued', 'arguing'], ['continue', 'continued', 'continuing'], ['visit', 'visited', 'visiting'], ['fix', 'fixed', 'fixing'], ['train', 'trained', 'training']]) {
      expect(pastParticiple(verb)).toBe(participle);
      expect(presentParticiple(verb)).toBe(gerund);
    }
  });
  it('changes only the first word, and keeps the rest as written', () => {
    expect(pastParticiple('wake up')).toBe('woken up');
    expect(pastParticiple('open it')).toBe('opened it');
    expect(pastParticiple('check in')).toBe('checked in');
    expect(pastParticiple('take a photo')).toBe('taken a photo');
    expect(pastParticiple('Lower the price')).toBe('lowered the price');
    expect(pastParticiple('')).toBe('');
  });
  it('takes a bare "lie" as telling an untruth, and "lie down" as resting', () => {
    expect(simplePast('lie')).toBe('lied');
    expect(pastParticiple('lie')).toBe('lied');
    expect(simplePast('lie down')).toBe('lay down');
    expect(pastParticiple('lie down')).toBe('lain down');
  });
});

describe('presentParticiple', () => {
  it('adds -ing the way English spells it', () => {
    for (const [verb, gerund] of [['eat', 'eating'], ['make', 'making'], ['write', 'writing'], ['stop', 'stopping'], ['swim', 'swimming'], ['open', 'opening'], ['wait', 'waiting'], ['see', 'seeing'], ['be', 'being'], ['lie', 'lying'], ['begin', 'beginning'], ['stay', 'staying'], ['fix', 'fixing']]) {
      expect(presentParticiple(verb)).toBe(gerund);
    }
    expect(presentParticiple('wait for')).toBe('waiting for');
  });
});

describe('graded', () => {
  it('uses -er and -est on short words and more and most on long ones', () => {
    expect(graded('big', false)).toBe('bigger');
    expect(graded('big', true)).toBe('biggest');
    expect(graded('nice', false)).toBe('nicer');
    expect(graded('easy', true)).toBe('easiest');
    expect(graded('cheap', false)).toBe('cheaper');
    expect(graded('expensive', false)).toBe('more expensive');
    expect(graded('delicious', true)).toBe('most delicious');
    expect(graded('spicy', false)).toBe('spicier');
    expect(graded('good', false)).toBe('better');
    expect(graded('bad', true)).toBe('worst');
  });
  it('puts more or most before a phrase of several words', () => {
    expect(graded('very hot', false)).toBe('more very hot');
  });
});

describe('inFormOf', () => {
  it('leaves a phrase as it is when no form is asked', () => {
    expect(inFormOf('eat', undefined)).toBe('eat');
    expect(inFormOf('eat', 'participle')).toBe('eaten');
    expect(inFormOf('eat', 'past')).toBe('ate');
    expect(inFormOf('eat', 'gerund')).toBe('eating');
    expect(inFormOf('big', 'comparative')).toBe('bigger');
    expect(inFormOf('big', 'superlative')).toBe('biggest');
    // The -le of "simple" isn't a syllable more, and "terrible" has two without it.
    expect(['simple', 'terrible', 'comfortable', 'bitter', 'sour'].map((w) => inFormOf(w, 'comparative'))).toEqual(['simpler', 'more terrible', 'more comfortable', 'more bitter', 'more sour']);
    expect(inFormOf('coffee', 'plural')).toBe('coffees');
  });
});

describe('the plural', () => {
  it('changes only the last word, and leaves a word with no plural as it is', () => {
    for (const [one, many] of [['glass', 'glasses'], ['box', 'boxes'], ['sandwich', 'sandwiches'], ['cherry', 'cherries'], ['day', 'days'], ['person', 'people'], ['child', 'children'], ['rice', 'rice'], ['ice cream', 'ice creams']]) expect(pluralOf(one), one).toBe(many);
  });

  it.each([
    ['policeman', 'policemen'], ['businesswoman', 'businesswomen'], ['Frenchman', 'Frenchmen'], ['grandchild', 'grandchildren'], ['knife', 'knives'],
    ['housewife', 'housewives'], ['moose', 'moose'], ['leaf', 'leaves'], ['bookshelf', 'bookshelves'], ['thief', 'thieves'], ['wolf', 'wolves'], ['hero', 'heroes'], ['shrimp', 'shrimp'], ['souvlaki', 'souvlaki'],
    ['mother-in-law', 'mothers-in-law'], ['series', 'series'],
  ])('of %s is %s', (one, many) => expect(pluralOf(one)).toBe(many));

  it('is only an added -s for a word that just looks like one of those', () => {
    for (const w of ['human', 'German', 'Roman', 'talisman', 'shaman', 'roof', 'chief', 'handkerchief', 'belief', 'chef', 'cliff', 'giraffe', 'photo', 'piano', 'cafe']) expect(pluralOf(w)).toBe(`${w}s`);
  });
});

describe('the simple past', () => {
  it('differs from the participle only for the verbs that have both', () => {
    for (const [verb, past] of [['eat', 'ate'], ['drink', 'drank'], ['go', 'went'], ['do', 'did'], ['take', 'took'], ['write', 'wrote'], ['see', 'saw'], ['give', 'gave'], ['get up', 'got up']]) expect(simplePast(verb), verb).toBe(past);
    for (const [verb, past] of [['buy', 'bought'], ['sleep', 'slept'], ['pay', 'paid'], ['read', 'read'], ['open', 'opened'], ['stop', 'stopped'], ['study', 'studied']]) expect(simplePast(verb), verb).toBe(past);
  });
  it('changes only the first word', () => {
    expect(simplePast('wake up')).toBe('woke up');
    expect(simplePast('open it')).toBe('opened it');
    expect(simplePast('')).toBe('');
  });
});
