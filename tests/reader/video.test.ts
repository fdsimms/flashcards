import { describe, expect, it } from 'vitest';
import { KEEP_PLAYING_JS, lineAt, loopBack, searchLines, parsePlayerMessage, playerErrorText, playerHtml, videoIdOf, videoLength } from '../../src/reader/video';

const ID = 'dQw4w9WgXcQ';
const TIMES: [number, number][] = [[1000, 3000], [3000, 5500], [7000, 9000]];

describe('KEEP_PLAYING_JS', () => {
  it('is valid script that reports the page visible and swallows the hidden events', () => {
    expect(() => new Function(KEEP_PLAYING_JS)).not.toThrow();
    expect(KEEP_PLAYING_JS).toContain("'hidden'");
    expect(KEEP_PLAYING_JS).toContain("'visibilityState'");
    expect(KEEP_PLAYING_JS).toContain('visibilitychange');
  });
});

describe('videos', () => {
  it('reads the id out of the links people share, as the server does', () => {
    for (const link of [`https://www.youtube.com/watch?v=${ID}`, `https://m.youtube.com/watch?feature=share&v=${ID}`, `https://youtu.be/${ID}?si=x`, `https://www.youtube.com/shorts/${ID}`, ` ${ID} `]) {
      expect(videoIdOf(link)).toBe(ID);
    }
    expect(videoIdOf('https://vimeo.com/1')).toBeNull();
    expect(videoIdOf('https://www.youtube.com/@channel')).toBeNull();
  });

  it('finds the line playing, keeping the last one between lines', () => {
    expect(lineAt(TIMES, 500)).toBe(-1);
    expect(lineAt(TIMES, 1000)).toBe(0);
    expect(lineAt(TIMES, 3000)).toBe(1);
    expect(lineAt(TIMES, 6000)).toBe(1);
    expect(lineAt(TIMES, 20000)).toBe(2);
  });

  it('loops a line back to its start once it has played past its end', () => {
    expect(loopBack(TIMES, 1, 4000)).toBeNull();
    expect(loopBack(TIMES, 1, 5600)).toBeNull();
    expect(loopBack(TIMES, 1, 5800)).toBe(3);
    // Sought away from it (a tap on another line turns the loop off first): back too.
    expect(loopBack(TIMES, 1, 500)).toBe(3);
    expect(loopBack(TIMES, 9, 500)).toBeNull();
  });

  it('finds the lines holding a search, ignoring case and spaces', () => {
    const w = (...texts: string[]) => texts.map((text) => ({ text }));
    const lines = [
      { words: w('สวัสดี', ' ', 'ค่ะ'), english: 'Hello' },
      { words: w('ครู', 'เอ'), english: 'Teacher Ae' },
      { words: w('Hello', ' ', 'World'), english: '' },
    ];
    expect(searchLines(lines, 'สวัสดีค่ะ')).toEqual([0]);
    expect(searchLines(lines, ' ครู ')).toEqual([1]);
    expect(searchLines(lines, 'helloworld')).toEqual([2]);
    // The translation is searched too.
    expect(searchLines(lines, 'teacher')).toEqual([1]);
    expect(searchLines(lines, '  ')).toEqual([]);
  });

  it('says a length and what an error means', () => {
    expect(videoLength(522)).toBe('8:42');
    expect(videoLength(3725)).toBe('1:02:05');
    expect(playerErrorText(150)).toContain('Open it in YouTube');
    expect(playerErrorText(2)).toContain("couldn't play");
  });

  it('builds the player for an id only, and reads its messages leniently', () => {
    expect(playerHtml(ID)).toContain(`videoId:"${ID}"`);
    expect(() => playerHtml('"><script>')).toThrow();
    // YouTube's own fullscreen is off: it would hand the video to iOS's player, with no subtitles over it (theater mode replaces it).
    expect(playerHtml(ID)).toContain('fs:0');
    expect(playerHtml(ID)).toContain('autoplay:0');
    expect(playerHtml(ID, true)).toContain('autoplay:1');
    expect(playerHtml(ID)).not.toContain('start:');
    expect(playerHtml(ID, true, 83.6)).toContain('start:83,');
    expect(parsePlayerMessage('{"type":"time","ms":1200,"dur":60000}')).toEqual({ type: 'time', ms: 1200, durationMs: 60000 });
    expect(parsePlayerMessage('{"type":"time","ms":1200,"dur":0}')).toEqual({ type: 'time', ms: 1200 });
    expect(parsePlayerMessage('{"type":"time","ms":1200}')).toEqual({ type: 'time', ms: 1200 });
    expect(parsePlayerMessage('{"type":"error","code":150}')).toEqual({ type: 'error', code: 150 });
    expect(parsePlayerMessage('{"type":"time"}')).toBeNull();
    expect(parsePlayerMessage('nope')).toBeNull();
  });
});
