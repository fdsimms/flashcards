import { describe, expect, it } from 'vitest';
import { onlyHesitation } from '../../src/reader/hesitation';

describe('onlyHesitation', () => {
  it.each(['', '  ', 'um', 'Uh...', 'er, um', 'hmm', 'Eee', 'yyy', 'euh', 'heu', 'ähm', 'äh', 'øh', 'эм', 'ммм', 'э', 'εεε', 'อ่า', 'อ่าๆ'.slice(0, 3), 'เอ่อ', 'อืม', 'อ่าอืม', 'อ่า เอ่อ', 'えっと', 'ええと', 'うーん', 'んー'])('takes %j as thinking', (line) => {
    expect(onlyHesitation(line)).toBe(true);
  });
  it.each(['ใช่ครับอ่า', 'อ่า ใช่', 'อ๋อ', 'อาหาร', 'เออ', 'no', 'um, tak', 'I', 'a', 'он', 'мама', 'me', 'he', 'eh bien', 'うん', 'はい', '[cake]', 'el', 'aha', 'hun', 'ham', 'am', 'em casa', 'у', 'а'])('takes %j as something said', (line) => {
    expect(onlyHesitation(line)).toBe(false);
  });
});
