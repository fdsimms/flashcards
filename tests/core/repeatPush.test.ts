import { describe, expect, it } from 'vitest';
import { isRepeatPush } from '../../src/core/repeatPush';

const stack = (...routes: { name: string; params?: object }[]) => ({ key: 'root', index: routes.length - 1, routes });
const push = (name: string, params?: object, target?: string) => ({ type: 'PUSH', target, payload: { name, params } });

describe('isRepeatPush', () => {
  it('drops a second push of the screen already on top with the same params', () => {
    const state = stack({ name: '(tabs)' }, { name: 'settings-page', params: { page: 'decks' } });
    expect(isRepeatPush(state, push('settings-page', { page: 'decks' }))).toBe(true);
  });

  it('drops one with no params on a screen with none', () => {
    expect(isRepeatPush(stack({ name: '(tabs)' }, { name: 'settings' }), push('settings'))).toBe(true);
    expect(isRepeatPush(stack({ name: '(tabs)' }, { name: 'settings', params: {} }), push('settings'))).toBe(true);
  });

  it('lets the same screen through with other params', () => {
    const state = stack({ name: '(tabs)' }, { name: 'settings-page', params: { page: 'decks' } });
    expect(isRepeatPush(state, push('settings-page', { page: 'today' }))).toBe(false);
    expect(isRepeatPush(state, push('settings-page', { page: 'decks', setting: 'hints' }))).toBe(false);
  });

  it('lets a different screen through', () => {
    const state = stack({ name: '(tabs)' }, { name: 'settings' });
    expect(isRepeatPush(state, push('settings-page', { page: 'decks' }))).toBe(false);
  });

  it('only looks at the screen on top, not one further down', () => {
    const state = stack({ name: '(tabs)' }, { name: 'settings' }, { name: 'voices' });
    expect(isRepeatPush(state, push('settings'))).toBe(false);
  });

  it("ignores Expo Router's internal params and undefined values", () => {
    const state = stack({ name: 'deck-overview', params: { deck: 'Thai', __internal__expo_router_is_preview_navigation: true } });
    expect(isRepeatPush(state, push('deck-overview', { deck: 'Thai', extra: undefined }))).toBe(true);
  });

  it('compares nested params by value', () => {
    const state = stack({ name: 'browse', params: { ids: ['1', '2'] } });
    expect(isRepeatPush(state, push('browse', { ids: ['1', '2'] }))).toBe(true);
    expect(isRepeatPush(state, push('browse', { ids: ['1', '3'] }))).toBe(false);
  });

  it('leaves navigate, replace and pushes meant for another navigator alone', () => {
    const state = stack({ name: 'settings' });
    expect(isRepeatPush(state, { type: 'NAVIGATE', payload: { name: 'settings' } })).toBe(false);
    expect(isRepeatPush(state, { type: 'REPLACE', payload: { name: 'settings' } })).toBe(false);
    expect(isRepeatPush(state, push('settings', undefined, 'other'))).toBe(false);
  });
});
