import { describe, expect, it } from 'vitest';
import { registerLook } from '../../src/core/register';

describe('registerLook', () => {
  it('sets apart a word that can offend, a dated or bookish one, and a casual one', () => {
    expect(registerLook('vulgar')).toBe('warning');
    expect(registerLook('dated')).toBe('muted');
    expect(registerLook('Literary')).toBe('muted');
    expect(registerLook('slang')).toBe('casual');
    expect(registerLook(' casual ')).toBe('casual');
  });

  it('reads the older spellings the MCP renames as the values they became', () => {
    expect(registerLook('archaic')).toBe('muted');
    expect(registerLook('colloquial')).toBe('casual');
  });

  it('leaves formal, technical and anything else plain', () => {
    expect(registerLook('formal')).toBeUndefined();
    expect(registerLook('technical')).toBeUndefined();
    expect(registerLook('Isan')).toBeUndefined();
  });
});
