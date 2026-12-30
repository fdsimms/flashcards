import { describe, expect, it } from 'vitest';
import { htmlToLine, htmlToText, soundFiles } from '../../src/core/html';

describe('soundFiles', () => {
  it('lists the files [sound:] tags name, in order, ignoring empty ones', () => {
    expect(soundFiles('a [sound:one.mp3] b [sound: two words.ogg ][sound:]')).toEqual(['one.mp3', 'two words.ogg']);
    expect(soundFiles(undefined)).toEqual([]);
  });
});

describe('htmlToText', () => {
  it('drops a script, a style and a comment with their contents', () => {
    expect(htmlToText('Og <!-- x --><style>.a { color: red; }</style>Oganesson<SCRIPT type="text/javascript">var a = 1 < 2;</SCRIPT>!')).toBe('Og Oganesson!');
  });

  it('reads numeric character references, as a plain-text CSV import writes an apostrophe', () => {
    expect(htmlToText('l&#x27;eau &#39;n&#233; &amp; &#X2014; &#0; &bogus;')).toBe("l'eau 'né & \u2014 &#0; &bogus;");
  });

  it('numbers an ordered list and bullets an unordered one', () => {
    expect(htmlToText('<ol><li>as soon as; when</li><li>enough</li></ol>')).toBe('1. as soon as; when\n2. enough');
    expect(htmlToText('<ul><li>a</li><li>b</li></ul>')).toBe('• a\n• b');
  });
});

describe('htmlToLine', () => {
  it('puts a field with line breaks on one line', () => {
    expect(htmlToLine('1. ear<br>2. crust; edge (of bread)')).toBe('1. ear 2. crust; edge (of bread)');
  });
});
