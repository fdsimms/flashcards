import { describe, expect, it } from 'vitest';
import { createSessionHold } from '../../src/reader/sessionHold';

describe('the audio session hold', () => {
  const idle = () => 'idle';

  it('gives the idle mode when nothing is listened to', () => {
    expect(createSessionHold<string>().mode(idle)).toBe('idle');
  });

  it("gives the listener's mode, as it is now, until it lets go", () => {
    const session = createSessionHold<string>();
    let mode = 'listening';
    session.hold(() => mode);
    expect(session.mode(idle)).toBe('listening');
    mode = 'recording';
    expect(session.mode(idle)).toBe('recording');
    session.release();
    expect(session.mode(idle)).toBe('idle');
  });
});
