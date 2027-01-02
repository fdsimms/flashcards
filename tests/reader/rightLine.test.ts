import { describe, expect, it } from 'vitest';
import { rightNote } from '../../src/reader/rightLine';

const meant = "Not yet, I'm very hungry, and you?";

describe('the note on a right line', () => {
  it('is what the line did well', () => {
    for (const note of ['แล้วคุณล่ะ is how to ask it back.', 'Good: ยังเลย is a friendly way to say not yet.']) expect(rightNote({ note, meant })).toBe(note);
  });

  it('is only Right. when it says no more than what the line means, or there’s none', () => {
    for (const note of ['Natural reply: not yet, very hungry, and you?', 'Not yet, very hungry, and you?', '']) expect(rightNote({ note, meant })).toBe('Right.');
    expect(rightNote({ note: 'Well put.', meant: undefined })).toBe('Well put.');
  });
});
