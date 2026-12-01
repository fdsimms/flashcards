import { describe, expect, it } from 'vitest';
import { falseFriendOf, falseFriendText } from '../../src/core/falseFriend';

describe('falseFriendOf', () => {
  it('reads the English word the tag names, underscores as spaces, in any case', () => {
    expect(falseFriendOf(['noun', 'false-friend::gift'])).toBe('gift');
    expect(falseFriendOf(['False-Friend::eventually_happen'])).toBe('eventually happen');
  });

  it('is empty for the tag alone, and undefined without it', () => {
    expect(falseFriendOf(['false-friend'])).toBe('');
    expect(falseFriendOf(['friend', 'source::false-friends-show'])).toBeUndefined();
  });
});

describe('falseFriendText', () => {
  it('names the word to avoid when there is one', () => {
    expect(falseFriendText('gift')).toBe('False friend: not "gift"');
    expect(falseFriendText('')).toBe('False friend');
  });
});
