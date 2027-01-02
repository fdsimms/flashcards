import { describe, expect, it } from 'vitest';
import { needsFullWidth } from '../../src/core/bubbleWidth';

describe('needsFullWidth', () => {
  it('lets a short line keep a bubble its own size', () => {
    expect(needsFullWidth('สวัสดีค่ะ', 24, 390)).toBe(false);
    expect(needsFullWidth('¡Hola! ¿Qué tal?', 20, 390)).toBe(false);
  });

  it('gives one that takes two rows the full width', () => {
    expect(needsFullWidth('หาดใหญ่หรือคะ ว่าแต่เฟิร์นทำงานอะไรคะ', 24, 390)).toBe(true);
    expect(needsFullWidth('Soy de Valencia, pero vivo aquí desde hace un año.', 20, 390)).toBe(true);
  });

  it('goes by the room there is and the size of the text', () => {
    const line = 'เรามาจากหาดใหญ่ค่ะ';
    expect(needsFullWidth(line, 20, 390)).toBe(false);
    expect(needsFullWidth(line, 20, 320)).toBe(true);
    expect(needsFullWidth(line, 32, 390)).toBe(true);
  });
});
